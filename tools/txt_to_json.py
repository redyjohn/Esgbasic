# -*- coding: utf-8 -*-
"""將章節純文字題庫轉成 taxiquiz 相容 JSON（含 explanation）。"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CHAPTER_META = {
    1: {
        "file": "第一章題目.txt",
        "category": "第一章 永續基本概念",
        "json": "public/data/Chapter1/MultipleChoice.json",
    },
    2: {
        "file": "第二章題目.txt",
        "category": "第二章 永續資訊揭露",
        "json": "public/data/Chapter2/MultipleChoice.json",
    },
    3: {
        "file": "第三章題目.txt",
        "category": "第三章 永續風險管理與治理",
        "json": "public/data/Chapter3/MultipleChoice.json",
    },
    4: {
        "file": "第四章題目.txt",
        "category": "第四章 永續金融",
        "json": "public/data/Chapter4/MultipleChoice.json",
    },
}

# (正解) 題號. 題幹...(1)...(2)...(3)...(4)...
Q_START = re.compile(
    r"^\(([1-4])\)\s*(\d+)\.\s*(.+)$",
    re.MULTILINE,
)
OPT_SPLIT = re.compile(r"(?=\([1-4]\))")


def normalize_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # 合併被斷行的題目：非題首／非解析行接到上一行
    lines = [ln.strip() for ln in text.split("\n")]
    merged: list[str] = []
    for ln in lines:
        if not ln:
            merged.append("")
            continue
        if ln.startswith("【解析】") or Q_START.match(ln) or ln.startswith("第") and "章" in ln[:6]:
            merged.append(ln)
            continue
        if ln.startswith("本模擬試題"):
            merged.append(ln)
            continue
        if merged and merged[-1] and not merged[-1].startswith("【解析】"):
            # 接續上一行
            if merged[-1].endswith("【待核對"):
                merged.append(ln)
            else:
                merged[-1] = merged[-1] + ln
        else:
            merged.append(ln)
    return "\n".join(merged)


def split_stem_options(body: str) -> tuple[str, list[str]]:
    """從『題幹(1)a(2)b(3)c(4)d』切出題幹與四選項。"""
    # 找第一個 (1)
    m = re.search(r"\(1\)", body)
    if not m:
        return body.strip(), []
    stem = body[: m.start()].strip()
    rest = body[m.start() :].strip()
    parts = OPT_SPLIT.split(rest)
    options = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        om = re.match(r"\(([1-4])\)\s*(.*)$", p, re.DOTALL)
        if om:
            options.append(om.group(2).strip())
    # 補齊到 4
    while len(options) < 4:
        options.append("")
    return stem, options[:4]


def parse_questions(text: str) -> list[dict]:
    text = normalize_text(text)
    # 以題目起始切塊
    matches = list(Q_START.finditer(text))
    questions = []
    for i, m in enumerate(matches):
        ans = int(m.group(1))
        qid = int(m.group(2))
        start = m.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        block = text[start:end].strip()
        # 分離解析
        expl = ""
        if "【解析】" in block:
            qpart, expl = block.split("【解析】", 1)
            expl = expl.strip()
            # 解析可能含待核對標記，保留
        else:
            qpart = block
        # 去掉開頭 (ans) id.
        qpart = re.sub(r"^\(([1-4])\)\s*\d+\.\s*", "", qpart.strip(), count=1)
        # 若題幹行後還有續行（已在 normalize 合併）
        qpart = re.sub(r"\n+", "", qpart)
        stem, options = split_stem_options(qpart)
        pending = "【待核對：" in block
        item = {
            "id": qid,
            "question": stem,
            "options": options,
            "correct_answer": ans,  # 1-based，與 taxiquiz 法規格式相同
            "explanation": expl,
        }
        if pending:
            item["needs_review"] = True
        questions.append(item)
    return questions


def build_ranges(n: int, size: int = 50) -> list[dict]:
    ranges = []
    start = 1
    while start <= n:
        end = min(start + size - 1, n)
        ranges.append({"start": start, "end": end, "label": f"{start}-{end}題"})
        start = end + 1
    return ranges


def convert_chapter(chapter: int) -> dict:
    meta = CHAPTER_META[chapter]
    path = ROOT / meta["file"]
    if not path.exists():
        raise FileNotFoundError(path)
    text = path.read_text(encoding="utf-8")
    questions = parse_questions(text)
    # 依 id 排序、檢查缺號
    questions.sort(key=lambda q: q["id"])
    out = {
        "category": meta["category"],
        "type": "選擇題",
        "region": "",
        "questions": questions,
    }
    out_path = ROOT / meta["json"]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"ch{chapter}: {len(questions)} questions -> {out_path}")
    if questions:
        ids = [q["id"] for q in questions]
        missing = [i for i in range(min(ids), max(ids) + 1) if i not in ids]
        if missing:
            print(f"  missing ids sample: {missing[:20]} (total {len(missing)})")
        print(f"  ranges: {build_ranges(max(ids))}")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chapters", default="1,2,3,4")
    args = ap.parse_args()
    for ch in [int(x) for x in args.chapters.split(",") if x.strip()]:
        if (ROOT / CHAPTER_META[ch]["file"]).exists():
            convert_chapter(ch)
        else:
            print(f"skip ch{ch}: txt not found")


if __name__ == "__main__":
    main()
