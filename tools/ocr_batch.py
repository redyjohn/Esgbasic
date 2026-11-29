# -*- coding: utf-8 -*-
"""
ESG 題庫 PDF OCR 批次工具
- 引擎 A: Windows OCR (zh-Hant，快速)
- 引擎 B: PaddleOCR PP-OCRv5 mobile (校驗／補英文縮寫)
- 合併後輸出與第一章相同格式的純文字，低可信處標 【待核對：…】
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
import time
from pathlib import Path

os.environ.setdefault("FLAGS_use_mkldnn", "0")
os.environ.setdefault("PADDLE_PDX_MODEL_SOURCE", "huggingface")
os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

import fitz
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ORIPDF = ROOT / "oripdf"
OUT_DIR = ROOT / "ocr_work"
CHAPTERS = {
    2: ORIPDF / "第二章題目.pdf",
    3: ORIPDF / "第三章題目.pdf",
    4: ORIPDF / "第四章題目.pdf",
}
CHAPTER_TITLES = {
    2: "第二章 永續資訊揭露 題庫與解析",
    3: "第三章 永續風險管理與治理 題庫與解析",
    4: "第四章 永續金融 題庫與解析",
}

# 常見 Windows OCR 錯字（僅明確高頻錯誤）
WIN_FIXES = [
    (r"G心", "GRI"),
    (r"G 心", "GRI"),
    (r"第二童", "第二章"),
    (r"第三童", "第三章"),
    (r"第四童", "第四章"),
    (r"鑑另刂", "鑑別"),
    (r"1&", "18."),
    (r"准則", "準則"),
    (r"主题", "主題"),
    (r"叙述", "敘述"),
    (r"当中", "當中"),
    (r"同上题", "同上題"),
]

SUSPICIOUS = [
    (r"G心|G 心", "疑似 GRI 誤辨"),
    (r"[童]", "疑似章字誤辨"),
    (r"另刂", "疑似鑑別誤辨"),
    (r"[囧囝囗]", "疑似損壞字元"),
    (r"[?]{2,}", "多個問號連串"),
]


def extract_page_image(doc: fitz.Document, page_index: int, out_path: Path) -> Path:
    page = doc[page_index]
    imgs = sorted(page.get_images(full=True), key=lambda x: x[2] * x[3], reverse=True)
    if not imgs:
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        pix.save(str(out_path))
        return out_path
    xref = imgs[0][0]
    pix = fitz.Pixmap(doc, xref)
    if pix.n >= 5:
        pix = fitz.Pixmap(fitz.csRGB, pix)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pix.save(str(out_path))
    return out_path


async def win_ocr_image(img_path: Path) -> dict:
    from winocr import recognize_pil

    im = Image.open(img_path)
    result = await recognize_pil(im, "zh-Hant-TW")
    lines = []
    for line in result.lines:
        text = "".join(w.text for w in line.words)
        lines.append(text)
    return {"engine": "winocr", "lines": lines, "text": "\n".join(lines)}


def paddle_ocr_image(img_path: Path, ocr) -> dict:
    res = list(ocr.predict(str(img_path)))[0]
    texts = list(res["rec_texts"])
    scores = [float(s) for s in res["rec_scores"]]
    return {
        "engine": "paddle",
        "lines": texts,
        "scores": scores,
        "text": "\n".join(texts),
    }


def apply_fixes(text: str) -> str:
    for pat, rep in WIN_FIXES:
        text = re.sub(pat, rep, text)
    return text


def mark_suspicious(text: str) -> str:
    reasons = []
    for pat, reason in SUSPICIOUS:
        if re.search(pat, text):
            reasons.append(reason)
    if not reasons:
        return text
    # 避免重複標記
    if "【待核對：" in text:
        return text
    return text + f"【待核對：{'；'.join(reasons)}】"


def merge_page(win: dict, paddle: dict | None, score_thresh: float = 0.88) -> str:
    """以 Windows OCR 行為主（繁中較穩），Paddle 用於低分／英文縮寫校正提示。"""
    win_text = apply_fixes(win.get("text") or "")
    if not paddle:
        lines = [mark_suspicious(ln) for ln in win_text.splitlines() if ln.strip()]
        return "\n".join(lines)

    paddle_text = apply_fixes(paddle.get("text") or "")
    scores = paddle.get("scores") or []
    low_ratio = 0
    if scores:
        low_ratio = sum(1 for s in scores if s < score_thresh) / max(len(scores), 1)

    # 若 paddle 平均信心高且含較完整 GRI 等拉丁字，優先採 paddle 行再轉繁
    try:
        from opencc import OpenCC

        cc = OpenCC("s2t")
        paddle_text = cc.convert(paddle_text)
    except Exception:
        pass

    avg = sum(scores) / len(scores) if scores else 0
    # 選擇主文：paddle 平均高且低分行比例不高 → paddle；否則 win
    primary = paddle_text if avg >= 0.90 and low_ratio <= 0.25 else win_text

    # 兩邊明顯分歧時加總註
    def norm(s: str) -> str:
        return re.sub(r"\s+", "", s)

    if abs(len(norm(win_text)) - len(norm(paddle_text))) > max(40, int(0.25 * len(norm(win_text)) or 1)):
        primary = primary.rstrip() + "【待核對：雙引擎文字長度差異大，請對照原 PDF】"

    lines_out = []
    for ln in primary.splitlines():
        if not ln.strip():
            continue
        # paddle 低分對應粗標：若此行在 paddle 原文且對應分數低
        marked = mark_suspicious(ln)
        lines_out.append(marked)

    # 低信心總標
    if scores and avg < 0.90:
        lines_out.append(f"【待核對：本頁 Paddle 平均信心 {avg:.2f}，請抽查】")
    return "\n".join(lines_out)


def assemble_chapter_text(chapter: int, page_texts: list[str]) -> str:
    header = (
        f"{CHAPTER_TITLES[chapter]}\n"
        "本模擬試題為單一選擇題，每題試題有(1)、(2)、(3)、(4)四個選項，"
        "請依題意選出一個最適當的答案\n"
    )
    body = "\n\n".join(t for t in page_texts if t.strip())
    # 去掉純頁碼行
    cleaned_lines = []
    for line in (header + "\n" + body).splitlines():
        if re.fullmatch(r"\d{1,4}", line.strip()):
            continue
        cleaned_lines.append(line)
    return "\n".join(cleaned_lines).strip() + "\n"


def get_paddle():
    from paddleocr import PaddleOCR

    return PaddleOCR(
        text_detection_model_name="PP-OCRv5_mobile_det",
        text_recognition_model_name="PP-OCRv5_server_rec",
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
        enable_mkldnn=False,
    )


async def process_chapter(chapter: int, engines: str, resume: bool = True) -> Path:
    pdf_path = CHAPTERS[chapter]
    if not pdf_path.exists():
        raise FileNotFoundError(pdf_path)

    work = OUT_DIR / f"ch{chapter}"
    img_dir = work / "pages"
    raw_dir = work / "raw"
    img_dir.mkdir(parents=True, exist_ok=True)
    raw_dir.mkdir(parents=True, exist_ok=True)

    doc = fitz.open(pdf_path)
    n = doc.page_count
    print(f"[ch{chapter}] pages={n} pdf={pdf_path.name}", flush=True)

    use_win = engines in ("win", "both")
    use_paddle = engines in ("paddle", "both")
    ocr = get_paddle() if use_paddle else None

    page_texts: list[str] = []
    t0 = time.time()
    for i in range(n):
        img_path = img_dir / f"p{i+1:04d}.png"
        raw_path = raw_dir / f"p{i+1:04d}.json"
        if not img_path.exists():
            extract_page_image(doc, i, img_path)

        data = {}
        if resume and raw_path.exists():
            data = json.loads(raw_path.read_text(encoding="utf-8"))
            print(f"  [{i+1}/{n}] resume raw", flush=True)
        else:
            if use_win:
                print(f"  [{i+1}/{n}] winocr...", flush=True)
                data["win"] = await win_ocr_image(img_path)
            if use_paddle:
                print(f"  [{i+1}/{n}] paddle...", flush=True)
                data["paddle"] = paddle_ocr_image(img_path, ocr)
            data["page"] = i + 1
            raw_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

        merged = merge_page(data.get("win") or {"text": ""}, data.get("paddle"))
        page_texts.append(merged)

        elapsed = time.time() - t0
        avg = elapsed / (i + 1)
        eta = avg * (n - i - 1)
        print(
            f"  [{i+1}/{n}] done  elapsed={elapsed/60:.1f}m  eta={eta/60:.1f}m",
            flush=True,
        )

    name_map = {2: "第二章題目.txt", 3: "第三章題目.txt", 4: "第四章題目.txt"}
    out_txt = ROOT / name_map[chapter]
    text = assemble_chapter_text(chapter, page_texts)
    out_txt.write_text(text, encoding="utf-8")
    print(f"[ch{chapter}] wrote {out_txt} ({len(text)} chars)", flush=True)
    return out_txt


async def amain():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chapters", default="2,3,4")
    ap.add_argument("--engines", choices=["win", "paddle", "both"], default="both")
    ap.add_argument("--no-resume", action="store_true")
    args = ap.parse_args()
    chapters = [int(x) for x in args.chapters.split(",") if x.strip()]
    for ch in chapters:
        await process_chapter(ch, args.engines, resume=not args.no_resume)


if __name__ == "__main__":
    asyncio.run(amain())
