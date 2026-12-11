// Chinese sentence, character, and tell checks for the editor.
import { analyze } from "../../src/lib/editor/patterns.js";
import { analyzeClarity } from "../../src/lib/editor/clarity.js";
import { buildEditingPrompt } from "../../src/lib/editor/prompt.js";
import { inspect, segmentWords } from "../../src/lib/editor/zh.js";

let failures = 0;
function check(name, cond) {
  console.log(`${cond ? "✓" : "✗"} ${name}`);
  if (!cond) failures++;
}
const textsOf = (result, cat) => result.marks.filter((mark) => mark.cat === cat).map((mark) => mark.text);

check(
  "segments a Chinese clause into words",
  segmentWords("我们要赋能团队").join("/") === "我们/要/赋能/团队",
);

const english = analyze("The cat sat on the mat. It was warm.");
check("English word count unchanged", english.stats.words === 9);
check("English sentence count unchanged", english.stats.sentences === 2);
check("English text stays on the English measure", english.stats.script === "en");
check("English grade label unchanged", english.stats.gradeLabel === "Good" || english.stats.gradeLabel === "OK" || english.stats.gradeLabel === "Hard to read");

const marked = analyze("我们要赋能团队。");
check("Chinese clause is not one word", marked.stats.cjkWords === 4);
check("Chinese character count", marked.stats.hanChars === 7);
check("Chinese script", marked.stats.script === "zh");
check("flags 赋能 inside a sentence", textsOf(marked, "aiword").includes("赋能"));
check("赋能 mark spans the word", marked.marks.some((mark) => mark.text === "赋能" && mark.start === "我们要赋能团队。".indexOf("赋能")));

const clean = analyze("我早上出门买豆浆。店还没开门。我就回去了。");
check("clean Chinese has three sentences", clean.stats.sentences === 3);
check("clean Chinese has no AI tells", clean.stats.aiTells === 0);
check("clean Chinese uses the character readability label", clean.stats.gradeLabel === "顺畅");
check("clean Chinese counts more words than sentences", clean.stats.cjkWords > clean.stats.sentences);

const phrase = analyze("值得注意的是，这只是开始。");
check("flags a Chinese stock phrase", textsOf(phrase, "phrase").includes("值得注意的是"));

const structure = analyze("人工智能不仅仅是一种工具，更是一场变革。");
check("flags 不仅仅是…更是", structure.marks.some((mark) => mark.label === "不仅仅是…更是"));

const simpler = analyze("在此基础上继续写。");
check("offers a shorter Chinese connective", simpler.marks.some((mark) => mark.cat === "complex" && mark.suggestion === "接着"));

const oneTransition = analyze("然而，店还是关着。");
check("one Chinese transition is not a pile", !oneTransition.marks.some((mark) => mark.cat === "transition"));
const piled = analyze("然而天冷。此外风大。因此我回去。");
check("piled Chinese transitions are flagged", piled.marks.some((mark) => mark.cat === "transition"));

const long = "在缺乏具体例子的情况下，把一个含糊的判断反复说成趋势、机遇和挑战，会让读者走完很长的句子却仍然不知道是谁在什么时候做了什么决定。";
check("a long Chinese sentence is very hard", analyze(long).marks.some((mark) => mark.cat === "veryhard"));
check("a long Chinese sentence is not graded as one easy English word", analyze(long).stats.gradeLabel === "偏长");

const timed = analyze("我".repeat(400));
check("Chinese reading time uses 400 characters a minute", timed.stats.readingTimeSec === 60);
check("repeated character is 400 字", timed.stats.hanChars === 400);

const uniform = Array.from({ length: 8 }, () => "我早上出门买豆浆。").join("");
const uniformSignal = analyze(uniform).stats.signals.find((signal) => signal.key === "burstiness");
check("even Chinese sentence lengths are reviewable", ["high", "review"].includes(uniformSignal.verdict));

const ordinary = "我早上出门，天还没亮。街上只有一家店开着门。我买了豆浆和油条，坐在门口慢慢吃完，才去赶车。到了单位，同事已经在讨论昨天的事故。我把看到的顺序写下来，并写清是谁做的决定。";
const ordinarySignal = analyze(ordinary).stats.signals.find((signal) => signal.key === "burstiness");
check("ordinary Chinese rhythm is not flagged high", ordinarySignal.verdict === "low");

let clarity = analyzeClarity("研究表明这很重要。");
const byId = (result, id) => result.checks.find((item) => item.id === id);
check("flags vague Chinese attribution", byId(clarity, "sources").status === "issue");
check("flags unsupported Chinese importance", byId(clarity, "support").status === "issue");

clarity = analyzeClarity("这很重要，因为实验少了两秒。");
check("Chinese mechanism satisfies the support check", byId(clarity, "support").status === "good");

clarity = analyzeClarity("在当今快节奏的时代，写作要有例子。");
check("flags a Chinese stock opening", byId(clarity, "opening").status === "issue");

clarity = analyzeClarity("我早上出门买豆浆。综上所述，未来可期。");
check("flags a Chinese stock ending", byId(clarity, "ending").status === "issue");

const prompt = buildEditingPrompt("我们要赋能团队。");
check("prompt names Chinese characters", prompt.includes("Chinese characters"));
check("prompt does not pretend the Chinese grade is English", prompt.includes("not an English grade"));

check("inspect keeps English measure on legacy words", inspect("The cat sat on the mat. It was warm.").measure === 9);

console.log(failures ? `\n${failures} FAILED` : "\nAll passed");
process.exit(failures ? 1 : 0);
