# -*- coding: utf-8 -*-
"""
將 OCR 原始頁面文字重整為與第一章相同的題目格式。
以【解析】切塊，較能對齊題數；不完整處標 【待核對：…】
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "ocr_work"

CHAPTER_INFO = {
    2: ("第二章題目.txt", "第二章 永續資訊揭露 題庫與解析"),
    3: ("第三章題目.txt", "第三章 永續風險管理與治理 題庫與解析"),
    4: ("第四章題目.txt", "第四章 永續金融 題庫與解析"),
}

WIN_FIXES = [
    (r"G心", "GRI"),
    (r"G 心", "GRI"),
    (r"第二童", "第二章"),
    (r"第三童", "第三章"),
    (r"第四童", "第四章"),
    (r"鑑另刂", "鑑別"),
    (r"准則", "準則"),
    (r"主题", "主題"),
    (r"叙述", "敘述"),
    (r"当中", "當中"),
    (r"同上题", "同上題"),
    (r"丮", "甲"),
    (r"1972018", "1971-2018"),
    (r"1971一2018", "1971-2018"),
    (r"19712018", "1971-2018"),
]

# (正解)題號 + 可選標點；題號 1~3 位，避免吃到西元年
Q_START = re.compile(r"\(([1-4])\)\s*(\d{1,3})\s*[\.．·、:：,]?\s*")
# 題號被 OCR 吃掉時：(正解)後直接接中文／英文題幹
Q_START_NO_ID = re.compile(r"\(([1-4])\)(?=[\u4e00-\u9fffA-Za-z「《])")


def apply_fixes(text: str) -> str:
    for pat, rep in WIN_FIXES:
        text = re.sub(pat, rep, text)
    return text


def load_raw_pages(chapter: int) -> str:
    raw_dir = OUT_DIR / f"ch{chapter}" / "raw"
    chunks = []
    for p in sorted(raw_dir.glob("p*.json")):
        data = json.loads(p.read_text(encoding="utf-8"))
        chunks.append((data.get("win") or {}).get("text") or "")
    return "\n".join(chunks)


def flatten(text: str) -> str:
    text = apply_fixes(text)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = []
    for ln in text.split("\n"):
        s = ln.strip()
        if not s:
            continue
        if re.fullmatch(r"\d{1,4}", s):
            continue
        if s in {"題庫與解析", "永續發展相關規範與實務"}:
            continue
        if s.startswith("本模擬試題"):
            continue
        if re.match(r"^第[一二三四]章", s):
            continue
        lines.append(s)
    # 保留【解析】作為分隔，其餘接起來
    flat = ""
    for s in lines:
        if s.startswith("【解析】"):
            flat += "【解析】" + s[len("【解析】") :]
        else:
            flat += s
    flat = re.sub(r"[ \t]+", "", flat)
    return flat


def _has_options(after: str) -> bool:
    return "(1)" in after and "(2)" in after and "(3)" in after


def find_question_start(seg: str):
    """在說明文字後找下一題開頭：需後面看得到選項 (1)(2)(3)。
    回傳 (match, missing_id, kind)
    kind: normal | no_id | garbled_ans | bare_num
    """
    for m in Q_START.finditer(seg):
        after = seg[m.end() : m.end() + 1000]
        if _has_options(after):
            return m, False, "normal"
    for m in Q_START_NO_ID.finditer(seg):
        after = seg[m.end() : m.end() + 1000]
        if _has_options(after):
            return m, True, "no_id"
    # (D17. / (O17. / (017. 正解括號被誤辨
    for m in re.finditer(
        r"[\(（]([DdOo0-9])(\d{1,3})[\.．·、:：]\s*", seg
    ):
        after = seg[m.end() : m.end() + 1000]
        if _has_options(after):
            return m, False, "garbled_ans"
    # (3)1&有關 → 題號數字被切斷
    for m in re.finditer(r"\(([1-4])\)\s*(\d{0,3})[&]\s*", seg):
        after = seg[m.end() : m.end() + 1000]
        if _has_options(after):
            return m, True, "broken_num"
    # 17.有關…（缺正解括號）
    for m in re.finditer(
        r"(?<![0-9\(（])(\d{1,3})[\.．·、:：]\s*(?=[\u4e00-\u9fffA-Za-z「《])",
        seg,
    ):
        after = seg[m.end() : m.end() + 1000]
        if _has_options(after):
            return m, False, "bare_num"
    return None, False, ""


def strip_header(seg: str) -> str:
    m, _, _ = find_question_start(seg)
    if m:
        return seg[m.start() :]
    return seg


def split_options(body: str) -> tuple[str, list[str], list[str]]:
    reasons = []
    m = re.search(r"\(1\)", body)
    if not m:
        return body.strip(), ["", "", "", ""], ["找不到選項(1)"]
    stem = body[: m.start()].strip(" ?？")
    rest = body[m.start() :]
    parts = re.split(r"(?=\([1-4]\))", rest)
    opts = {1: "", 2: "", 3: "", 4: ""}
    for p in parts:
        p = p.strip()
        om = re.match(r"\(([1-4])\)(.*)$", p, re.DOTALL)
        if not om:
            continue
        idx = int(om.group(1))
        val = om.group(2).strip()
        if "【解析】" in val:
            val = val.split("【解析】")[0].strip()
        opts[idx] = val
    options = [opts[i] for i in range(1, 5)]
    if any(not o for o in options):
        reasons.append("部分選項空白")
    return stem, options, reasons


def _finalize_item(item: dict, inferred: int) -> dict:
    if item["id"] <= 0:
        item["id"] = inferred
        note = "題號OCR缺失，已依序推斷"
        if note not in "".join(item["pending"]):
            item["pending"] = list(item["pending"]) + [note]
    return item


def parse_question_blob(blob: str, expl: str, inferred_id: int | None = None) -> dict | None:
    blob = blob.strip()
    if not blob:
        return None
    pending: list[str] = []
    ans = 0
    qid = inferred_id if inferred_id is not None else -1
    body = blob

    m = Q_START.match(blob)
    if m:
        ans = int(m.group(1))
        qid = int(m.group(2))
        body = blob[m.end() :]
    else:
        m2, missing_id, kind = find_question_start(blob)
        if m2:
            blob = blob[m2.start() :]
            if kind == "normal":
                m = Q_START.match(blob)
                ans = int(m.group(1))
                qid = int(m.group(2))
                body = blob[m.end() :]
            elif kind == "no_id":
                m_no = Q_START_NO_ID.match(blob)
                ans = int(m_no.group(1))
                qid = inferred_id if inferred_id is not None else -1
                body = blob[m_no.end() :]
                pending.append("題號OCR缺失，已依序推斷")
            elif kind == "garbled_ans":
                # group1=誤辨正解字元, group2=題號
                raw_ans = m2.group(1)
                qid = int(m2.group(2))
                body = blob[m2.end() :]
                # 嘗試把 D/O 對回 0-9；不可靠則 ans=0
                if raw_ans.isdigit():
                    ans = int(raw_ans)
                    if ans < 1 or ans > 4:
                        ans = 0
                        pending.append("正解OCR異常")
                else:
                    # D/O 常見於把 (2)/(0) 誤辨，無法可靠還原
                    ans = 0
                    pending.append(f"正解OCR異常({raw_ans})，請人工核對")
            elif kind == "broken_num":
                ans = int(m2.group(1))
                qid = inferred_id if inferred_id is not None else -1
                body = blob[m2.end() :]
                pending.append("題號OCR缺損，已依序推斷")
            elif kind == "bare_num":
                qid = int(m2.group(1))
                ans = 0
                body = blob[m2.end() :]
                pending.append("缺正解括號，請人工核對答案")
        else:
            pending.append("無法辨識題號與正解")
            stem, options, opt_reasons = split_options(blob)
            pending.extend(opt_reasons)
            return {
                "id": qid,
                "answer": 0,
                "stem": stem or blob[:80],
                "options": options,
                "explanation": expl.strip(),
                "pending": pending,
            }

    stem, options, opt_reasons = split_options(body)
    pending.extend(opt_reasons)
    if not stem:
        pending.append("題幹空白")
    if len([o for o in options if o]) < 4:
        pending.append("選項不足4個")
    if re.search(r"[囧囝]|G心|另刂|童永", stem + "".join(options) + expl):
        pending.append("含可疑誤辨字元")
    if not expl.strip():
        pending.append("缺少解析")
    if ans < 1 or ans > 4:
        if "正解" not in "".join(pending):
            pending.append("正解缺失或異常")

    return {
        "id": qid,
        "answer": ans,
        "stem": stem,
        "options": options,
        "explanation": expl.strip(),
        "pending": pending,
    }


def extract_by_explanations(flat: str) -> list[dict]:
    parts = re.split(r"【解析】", flat)
    if len(parts) < 2:
        return []

    items: list[dict] = []
    current_q = strip_header(parts[0])
    last_id = 0

    for i in range(1, len(parts)):
        seg = parts[i]
        m, missing_id, kind = find_question_start(seg)
        inferred = last_id + 1

        if m and current_q.strip():
            expl = seg[: m.start()]
            item = parse_question_blob(current_q, expl, inferred_id=inferred)
            if item:
                item = _finalize_item(item, inferred)
                items.append(item)
                last_id = item["id"]
            current_q = seg[m.start() :]
            continue

        if m and not current_q.strip():
            # 上一題已收尾，這段前半是游離解析，後半是新題
            current_q = seg[m.start() :]
            continue

        if not m and current_q.strip():
            # 找不到下一題：先把 current 配上本段解析收尾，繼續掃後面
            item = parse_question_blob(current_q, seg, inferred_id=inferred)
            if item:
                item = _finalize_item(item, inferred)
                items.append(item)
                last_id = item["id"]
            current_q = ""
            continue

        # 無 current、也找不到題首：跳過／累積為游離文字
        continue

    if current_q.strip():
        inferred = last_id + 1
        item = parse_question_blob(current_q, "", inferred_id=inferred)
        if item:
            item = _finalize_item(item, inferred)
            items.append(item)
    return items


def render(items: list[dict], title: str) -> str:
    # 過濾 id<=0 到文末待核對區，其餘按 id
    good = [it for it in items if it["id"] > 0]
    bad = [it for it in items if it["id"] <= 0]

    # 同號保留第一次，其餘標重複
    seen = set()
    unique = []
    for it in good:
        if it["id"] in seen:
            it = dict(it)
            it["pending"] = list(it.get("pending") or []) + ["題號重複"]
        seen.add(it["id"])
        unique.append(it)
    unique.sort(key=lambda x: x["id"])

    missing = []
    if unique:
        for i in range(min(x["id"] for x in unique), max(x["id"] for x in unique) + 1):
            if i not in seen:
                missing.append(i)

    lines = [
        title,
        "本模擬試題為單一選擇題，每題試題有(1)、(2)、(3)、(4)四個選項，請依題意選出一個最適當的答案",
        "",
    ]
    if missing:
        sample = missing[:30]
        more = f" 等共{len(missing)}題" if len(missing) > 30 else ""
        lines.append(f"【待核對：OCR後缺題號 {sample}{more}，請對照原PDF補齊】")
        lines.append("")

    for it in unique:
        o1, o2, o3, o4 = (it["options"] + ["", "", "", ""])[:4]
        ans_show = it["answer"] if 1 <= it["answer"] <= 4 else "?"
        qline = (
            f"({ans_show}) {it['id']}. {it['stem']} "
            f"(1){o1} (2){o2} (3){o3} (4){o4}"
        )
        if it["pending"]:
            qline += f"【待核對：{'；'.join(it['pending'])}】"
        lines.append(qline)
        expl = it["explanation"] or ""
        lines.append(f"【解析】{expl if expl else '【待核對：缺少解析】'}")
        lines.append("")

    if bad:
        lines.append("【待核對：以下區塊無法可靠辨識題號，請人工整理】")
        lines.append("")
        for i, it in enumerate(bad, 1):
            lines.append(f"—— 未辨識區塊 {i} ——")
            lines.append(it["stem"])
            if it["explanation"]:
                lines.append(f"【解析】{it['explanation']}")
            lines.append("")

    return "\n".join(lines).rstrip() + "\n"


JSON_PATHS = {
    2: ROOT / "public/data/Chapter2/MultipleChoice.json",
    3: ROOT / "public/data/Chapter3/MultipleChoice.json",
    4: ROOT / "public/data/Chapter4/MultipleChoice.json",
}
JSON_CATEGORY = {
    2: "第二章 永續資訊揭露",
    3: "第三章 永續風險管理與治理",
    4: "第四章 永續金融",
}


def export_json(chapter: int, items: list[dict]) -> Path:
    """網站題號改依擷取順序重新編號，避免 OCR 題號重複導致丟題。"""
    usable = [
        it
        for it in items
        if (it.get("stem") or "").strip()
        and sum(1 for o in it.get("options") or [] if o) >= 2
    ]
    questions = []
    for i, it in enumerate(usable, 1):
        q = {
            "id": i,
            "ocr_id": it["id"],
            "question": it["stem"],
            "options": (it["options"] + ["", "", "", ""])[:4],
            "correct_answer": it["answer"] if 1 <= it["answer"] <= 4 else 1,
            "explanation": it["explanation"],
        }
        if it["pending"] or not (1 <= it["answer"] <= 4):
            q["needs_review"] = True
            q["review_notes"] = it["pending"]
            if not (1 <= it["answer"] <= 4):
                q["correct_answer_uncertain"] = True
        questions.append(q)
    out = {
        "category": JSON_CATEGORY[chapter],
        "type": "選擇題",
        "region": "",
        "questions": questions,
    }
    path = JSON_PATHS[chapter]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def process(chapter: int) -> Path:
    out_name, title = CHAPTER_INFO[chapter]
    raw = load_raw_pages(chapter)
    flat = flatten(raw)
    items = extract_by_explanations(flat)
    text = render(items, title)
    out = ROOT / out_name
    out.write_text(text, encoding="utf-8")
    jpath = export_json(chapter, items)
    pending_n = sum(1 for it in items if it.get("pending"))
    ids = [it["id"] for it in items if it["id"] > 0]
    ans_ok = sum(1 for it in items if 1 <= it["answer"] <= 4)
    print(
        f"ch{chapter}: items={len(items)} valid_ids={len(ids)} ans_ok={ans_ok} "
        f"id_range={min(ids) if ids else '-'}..{max(ids) if ids else '-'} "
        f"pending={pending_n} expl_parts={flat.count('【解析】')} -> {out.name}, {jpath.name}"
    )
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chapters", default="2,3,4")
    args = ap.parse_args()
    for ch in [int(x) for x in args.chapters.split(",") if x.strip()]:
        process(ch)


if __name__ == "__main__":
    main()
