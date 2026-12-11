#!/usr/bin/env python3
"""Chinese measurements for prose_stats.py.

The browser editor cannot take a HanLP model, and this script should stay a
stdlib diagnostic. Segmentation is bidirectional maximum matching over the
same small lexicon the editor uses. It measures tokens. It does not rewrite
the draft, and it does not pretend to be a named-entity tagger.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

MAX_WORD = 8
HAN_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
LEGACY_WORD_RE = re.compile(r"[0-9A-Za-z\u00C0-\u024f]+(?:['’-][0-9A-Za-z\u00C0-\u024f]+)*")
LEXICON_PATH = (
    Path(__file__).resolve().parent.parent
    / "site"
    / "src"
    / "lib"
    / "editor"
    / "zh-lexicon.js"
)


@lru_cache(maxsize=1)
def lexicon() -> dict:
    raw = LEXICON_PATH.read_text(encoding="utf-8")
    marker = "export const lexicon = "
    payload = raw.split(marker, 1)[1].strip()
    if payload.endswith(";"):
        payload = payload[:-1].strip()
    return json.loads(payload)


@lru_cache(maxsize=1)
def dictionary() -> set[str]:
    data = lexicon()
    tells = data["tells"]
    items: list[str] = list(data["words"])
    for key in (
        "phrases",
        "words",
        "transitions",
        "weakeners",
        "vague",
        "importance",
        "mechanism",
        "extremes",
        "openings",
        "endings",
        "hedges",
        "boosters",
    ):
        items.extend(tells[key])
    items.extend(pair[0] for pair in tells["complex"])
    return {word for word in items if 2 <= len(word) <= MAX_WORD}


def han_count(text: str) -> int:
    return len(HAN_RE.findall(text or ""))


def _longest(words: set[str], run: str, index: int, direction: int) -> int:
    room = len(run) - index if direction > 0 else index
    length = min(MAX_WORD, room)
    while length > 1:
        start = index if direction > 0 else index - length
        if run[start : start + length] in words:
            return length
        length -= 1
    return 1


def _match(run: str, direction: str) -> list[str]:
    words = dictionary()
    out: list[str] = []
    if direction == "forward":
        index = 0
        while index < len(run):
            taken = _longest(words, run, index, 1)
            out.append(run[index : index + taken])
            index += taken
        return out
    index = len(run)
    while index > 0:
        taken = _longest(words, run, index, -1)
        out.append(run[index - taken : index])
        index -= taken
    out.reverse()
    return out


def _prefer(forward: list[str], backward: list[str]) -> list[str]:
    def singles(tokens: list[str]) -> int:
        return sum(1 for token in tokens if len(token) == 1)

    if singles(forward) != singles(backward):
        return forward if singles(forward) < singles(backward) else backward
    if len(forward) != len(backward):
        return forward if len(forward) < len(backward) else backward
    return forward


def segment_words(text: str) -> list[str]:
    words: list[str] = []
    for run in re.findall(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+", text or ""):
        words.extend(_prefer(_match(run, "forward"), _match(run, "backward")))
    return words


def detect_script(text: str) -> dict:
    text = text or ""
    han_chars = han_count(text)
    latin_chars = len(re.findall(r"[A-Za-z\u00C0-\u024f]", text))
    legacy = LEGACY_WORD_RE.findall(text)
    cjk_words = len(segment_words(text))
    latin_words = len(legacy)
    letters = han_chars + latin_chars
    if letters == 0:
        script = "empty"
    elif han_chars == 0:
        script = "en"
    elif latin_chars == 0:
        script = "zh"
    elif (
        han_chars >= 12
        and latin_chars >= 12
        and han_chars / letters >= 0.2
        and latin_chars / letters >= 0.2
    ):
        script = "mixed"
    elif han_chars >= latin_chars:
        script = "zh"
    else:
        script = "en"
    if script == "zh":
        measure = cjk_words
    elif script == "mixed":
        measure = latin_words + cjk_words
    else:
        measure = latin_words
    return {
        "script": script,
        "han_chars": han_chars,
        "latin_chars": latin_chars,
        "latin_words": latin_words,
        "cjk_words": cjk_words,
        "measure": measure,
    }
