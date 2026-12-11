// Chinese text measurements for the editor.
//
// Tatoeba's useful pattern here is that language belongs to the text, not to
// the whole product: Chinese is stored and searched as characters, because
// spaces are not word boundaries. HanLP's useful pattern is that word-level
// stats come after segmentation. The editor runs in the browser, so this is
// bidirectional maximum matching over a small lexicon instead of a HanLP model.
// Segmentation is a measuring aid. It is not a rewrite of the author's text.

import { lexicon } from "./zh-lexicon.js";

const MAX_WORD = 8;
const LEGACY_WORD_RE = /[\p{L}\p{N}'’-]+/gu;

export const ZH_PHRASES = lexicon.tells.phrases;
export const ZH_WORDS = lexicon.tells.words;
export const ZH_TRANSITIONS = lexicon.tells.transitions;
export const ZH_WEAKENERS = lexicon.tells.weakeners;
export const ZH_COMPLEX = Object.fromEntries(lexicon.tells.complex);
export const ZH_VAGUE = lexicon.tells.vague;
export const ZH_IMPORTANCE = lexicon.tells.importance;
export const ZH_MECHANISM = lexicon.tells.mechanism;
export const ZH_EXTREMES = lexicon.tells.extremes;
export const ZH_OPENINGS = lexicon.tells.openings;
export const ZH_ENDINGS = lexicon.tells.endings;

export const ZH_SAMPLE = `在当今快节奏的时代，人工智能不仅仅是一种工具，更是一场变革。值得注意的是，这项技术具有重要意义。

我们赋能团队，对齐目标，补上闭环和抓手。此外，方案因此更完整。最后，综上所述，未来可期。

在缺乏具体例子的情况下，把一个含糊的判断反复说成趋势、机遇和挑战，会让读者走完很长的句子却仍然不知道是谁在什么时候做了什么决定。

我早上出门买豆浆。店还没开门。我就回去了。`;

let dictionarySet;

function dictionary() {
  if (dictionarySet) return dictionarySet;
  const items = [
    ...lexicon.words,
    ...ZH_PHRASES,
    ...ZH_WORDS,
    ...ZH_TRANSITIONS,
    ...ZH_WEAKENERS,
    ...Object.keys(ZH_COMPLEX),
    ...ZH_VAGUE,
    ...ZH_IMPORTANCE,
    ...ZH_MECHANISM,
    ...ZH_EXTREMES,
    ...ZH_OPENINGS,
    ...ZH_ENDINGS,
    ...lexicon.tells.hedges,
    ...lexicon.tells.boosters,
  ];
  dictionarySet = new Set(items.filter((word) => word.length >= 2 && word.length <= MAX_WORD));
  return dictionarySet;
}

export function hanCount(text) {
  return (String(text || "").match(/\p{Script=Han}/gu) || []).length;
}

export function cjkNgrams(text, size) {
  const chars = String(text || "").match(/\p{Script=Han}/gu) || [];
  const out = [];
  for (let i = 0; i + size <= chars.length; i++) out.push(chars.slice(i, i + size).join(""));
  return out;
}

function segmentHan(run) {
  const forward = matchHan(run, "forward");
  const backward = matchHan(run, "backward");
  return preferSegmentation(forward, backward);
}

function matchHan(run, direction) {
  const dict = dictionary();
  const out = [];
  if (direction === "forward") {
    let i = 0;
    while (i < run.length) {
      const taken = longestAt(dict, run, i, 1);
      out.push(run.slice(i, i + taken));
      i += taken;
    }
    return out;
  }
  let i = run.length;
  while (i > 0) {
    const taken = longestAt(dict, run, i, -1);
    out.push(run.slice(i - taken, i));
    i -= taken;
  }
  out.reverse();
  return out;
}

function longestAt(dict, run, index, direction) {
  const room = direction > 0 ? run.length - index : index;
  let length = Math.min(MAX_WORD, room);
  while (length > 1) {
    const start = direction > 0 ? index : index - length;
    if (dict.has(run.slice(start, start + length))) return length;
    length--;
  }
  return 1;
}

function preferSegmentation(forward, backward) {
  const singles = (tokens) => tokens.reduce((count, token) => count + (token.length === 1 ? 1 : 0), 0);
  const forwardSingles = singles(forward);
  const backwardSingles = singles(backward);
  if (forwardSingles !== backwardSingles) return forwardSingles < backwardSingles ? forward : backward;
  if (forward.length !== backward.length) return forward.length < backward.length ? forward : backward;
  return forward;
}

export function segmentWords(text) {
  const words = [];
  const re = /\p{Script=Han}+/gu;
  let match;
  while ((match = re.exec(String(text || ""))) !== null) words.push(...segmentHan(match[0]));
  return words;
}

export function inspect(text) {
  text = String(text || "");
  const hanChars = hanCount(text);
  const latinChars = (text.match(/\p{Script=Latin}/gu) || []).length;
  LEGACY_WORD_RE.lastIndex = 0;
  const legacy = text.match(LEGACY_WORD_RE) || [];
  const cjkWords = segmentWords(text).length;
  const latinWords = legacy.filter((word) => !/^\p{Script=Han}+$/u.test(word)).length;
  const letters = hanChars + latinChars;
  let script = "empty";
  if (letters === 0) script = "empty";
  else if (hanChars === 0) script = "en";
  else if (latinChars === 0) script = "zh";
  else if (hanChars >= 12 && latinChars >= 12 && hanChars / letters >= 0.2 && latinChars / letters >= 0.2) script = "mixed";
  else if (hanChars >= latinChars) script = "zh";
  else script = "en";
  const measure = script === "zh" ? cjkWords : script === "mixed" ? latinWords + cjkWords : legacy.length;
  return { script, hanChars, latinChars, latinWords, cjkWords, legacyWords: legacy.length, measure };
}

const SENTENCE_SOURCE = /[^.!?。！？]*[.!?。！？]+[\])'"”’]*\s*|[^.!?。！？]+$/u;

export function splitSentences(text) {
  const out = [];
  const re = new RegExp(SENTENCE_SOURCE.source, "gu");
  let match;
  while ((match = re.exec(String(text || ""))) !== null) {
    const raw = match[0];
    if (!raw.trim()) continue;
    out.push({ start: match.index, end: match.index + raw.length, text: raw });
  }
  return out;
}

export function sentenceContaining(text, index) {
  const breaks = [".", "!", "?", "。", "！", "？", "\n"];
  let left = -1;
  for (const mark of breaks) left = Math.max(left, text.lastIndexOf(mark, index - 1));
  const tails = breaks.map((mark) => text.indexOf(mark, index)).filter((at) => at >= 0);
  const right = tails.length ? Math.min(...tails) + 1 : text.length;
  return text.slice(left + 1, right).trim();
}

export function findTerms(text, terms) {
  const sorted = [...terms].filter(Boolean).sort((a, b) => b.length - a.length);
  const hits = [];
  const taken = [];
  for (const term of sorted) {
    let from = 0;
    while (from <= text.length - term.length) {
      const start = text.indexOf(term, from);
      if (start < 0) break;
      const end = start + term.length;
      from = end;
      if (taken.some((range) => start < range.end && end > range.start)) continue;
      taken.push({ start, end });
      hits.push({ start, end, text: term });
    }
  }
  return hits;
}

export function hasTerm(text, terms) {
  return terms.some((term) => term && text.includes(term));
}

export function hanSentenceLevel(text) {
  const han = hanCount(text);
  const latin = (text.match(/\p{Script=Latin}/gu) || []).length;
  if (han === 0 || han < latin) return null;
  const level = han >= 56 ? 16 : han >= 40 ? 12 : 0;
  return { words: han, level };
}

export function zhReadability(sentences) {
  const lengths = sentences.map((sentence) => hanCount(sentence.text)).filter((length) => length > 0);
  if (!lengths.length) return { grade: 0, gradeLabel: "顺畅", avg: 0 };
  const avg = lengths.reduce((sum, length) => sum + length, 0) / lengths.length;
  const rounded = Math.round(avg);
  if (avg <= 24) return { grade: 6, gradeLabel: "顺畅", avg: rounded };
  if (avg <= 38) return { grade: 11, gradeLabel: "尚可", avg: rounded };
  return { grade: 15, gradeLabel: "偏长", avg: rounded };
}

export function readingTimeSec(profile, legacyWords) {
  if (profile.script === "zh") return Math.round((profile.hanChars / 400) * 60);
  if (profile.script === "mixed") {
    return Math.round((profile.latinWords / 200) * 60 + (profile.hanChars / 400) * 60);
  }
  return Math.round((legacyWords / 200) * 60);
}

export function documentSizeLine(stats) {
  if (stats.script === "zh") {
    return `${stats.hanChars} Chinese characters, ${stats.cjkWords} segmented words, ${stats.sentences} sentences, ${stats.paragraphs} paragraphs`;
  }
  if (stats.script === "mixed") {
    return `${stats.words} words, ${stats.hanChars} Chinese characters, ${stats.sentences} sentences, ${stats.paragraphs} paragraphs`;
  }
  return `${stats.words} words, ${stats.sentences} sentences, ${stats.paragraphs} paragraphs`;
}

export const ZH_STRUCTURES = [
  {
    label: "不仅仅是…更是",
    tip: "“不仅仅是 X，更是 Y” 是套话。直接写出结论。",
    re: /不仅仅是[^。！？\n]{0,40}?更是|不只是[^。！？\n]{0,40}?(?:而是|更是)|不仅[^。！？\n]{0,30}?而且/g,
  },
  {
    label: "不是…而是",
    tip: "“不是 X，而是 Y” 常把对比写成公式。能直接说 Y 就直接说。",
    re: /不是[^。！？\n]{0,30}?，\s*而是/g,
  },
  {
    label: "从而/进而收束",
    tip: "逗号后面的“从而/进而”常用来补一层空泛的意义。留下真正的因果，删掉装饰。",
    re: /[，,]\s*(?:从而|进而)/g,
  },
  {
    label: "连续设问",
    tip: "连着几个问句会像在铺垫。回答其中一个，或改成直接的判断。",
    re: /(?:^|[。！]\s*)(?:[^？！\n]{2,80}？\s*){3,}/gm,
  },
];
