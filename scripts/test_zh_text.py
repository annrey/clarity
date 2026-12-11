#!/usr/bin/env python3
"""Checks for Chinese segmentation and prose_stats measurements."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from prose_stats import analyze, report
from zh_text import detect_script, segment_words


failures: list[str] = []


def check(name: str, cond: bool) -> None:
    print(("PASS  " if cond else "FAIL  ") + name)
    if not cond:
        failures.append(name)


def main() -> int:
    check(
        "segments 我们要赋能团队",
        segment_words("我们要赋能团队") == ["我们", "要", "赋能", "团队"],
    )

    english = analyze("The cat sat on the mat. It was warm.")
    check("English word count unchanged", english["size"]["words"] == 9)
    check("English sentence count unchanged", english["size"]["sentences"] == 2)
    check("English size has no script tag", "script" not in english["size"])
    english_report = report(english)
    check("English report header unchanged", english_report.startswith("9 words, 2 sentences, 1 paragraphs"))
    check("English report header is not a character count", not english_report.splitlines()[0].startswith("字") and "字," not in english_report.splitlines()[0])

    profile = detect_script("The cat sat.")
    check("English script detection", profile["script"] == "en" and profile["han_chars"] == 0)

    chinese = analyze("我们要赋能团队。值得注意的是，这很重要。")
    check("Chinese script", chinese["size"].get("script") == "zh")
    check("Chinese sentences", chinese["size"]["sentences"] == 2)
    check("Chinese characters", chinese["size"]["han_chars"] == len("我们要赋能团队值得注意的是这很重要"))
    check("Chinese word count is segmented", chinese["size"]["words"] >= 4)
    check("赋能 is a model-lexis hit", "赋能" in chinese["look_here"]["model_lexis"])
    check("值得注意的是 is a model-lexis hit", "值得注意的是" in chinese["look_here"]["model_lexis"])
    chinese_report = report(chinese)
    check("Chinese report leads with characters", chinese_report.startswith(f"{chinese['size']['han_chars']} 字,"))
    check("Chinese report explains the unit", "characters per sentence" in chinese_report)

    opener = analyze("在当今的实验室里，我记下了读数。")
    check("stock Chinese opener is listed", "在当今" in opener["look_here"]["stock_openers"])

    if failures:
        print(f"\n{len(failures)} FAILED")
        return 1
    print("\nAll passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
