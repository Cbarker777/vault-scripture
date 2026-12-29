// Compiles scripts/questions/{bookId}.txt into src/data/questions/{bookId}.json.
//
// One question per line, correct answer first:
//   chapter:verse[-verse]|Question|Correct answer|Wrong|Wrong
//
// The verse reference is what each answer is checked against: the script
// warns when an answer's words don't appear in the cited verses. Warnings are prompts to look, not failures
// (paraphrased answers trip them); malformed lines are failures.
//
//   npm run build:questions                  compile everything
//   npm run build:questions -- --review gen  also print every question beside its verse
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Book } from "../src/data/bible/types";
import type { ChapterQuestions } from "../src/data/questions/types";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_DIR = join(ROOT, "scripts/questions");
const OUTPUT_DIR = join(ROOT, "src/data/questions");
const BIBLE_DIR = join(ROOT, "src/data/bible");
const QUESTIONS_PER_CHAPTER = { min: 3, max: 5 };

const STOPWORDS = new Set(
  "a an the of to in on at by for from with and or his her their its he she they it was were is are be been that this as him them who had has have not into out up my your our".split(" "),
);

const ONES =
  " one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

function numberWords(n: number): string {
  if (n >= 1000) return `${numberWords(Math.floor(n / 1000))} thousand ${numberWords(n % 1000)}`;
  if (n >= 100) return `${ONES[Math.floor(n / 100)]} hundred ${numberWords(n % 100)}`;
  if (n >= 20) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`;
  return ONES[n];
}

function keywords(text: string): string[] {
  return text
    .replace(/\d[\d,]*/g, (digits) => numberWords(Number(digits.replaceAll(",", ""))))
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .split(/[^a-z]+/)
    .filter((w) => w.length > 0 && !STOPWORDS.has(w))
    .map((w) => w.slice(0, 4));
}

function missingWords(answer: string, passage: string): string[] {
  const present = new Set(keywords(passage));
  return keywords(answer).filter((w) => !present.has(w));
}

// Stable placement, so rebuilding never reshuffles the committed JSON.
function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

const args = process.argv.slice(2);
const reviewing = args[0] === "--review";
const only = new Set(reviewing ? args.slice(1) : args);
const errors: string[] = [];

for (const file of readdirSync(SOURCE_DIR).filter((f) => f.endsWith(".txt"))) {
  const bookId = file.replace(".txt", "");
  if (only.size > 0 && !only.has(bookId)) continue;

  const book = JSON.parse(readFileSync(join(BIBLE_DIR, `${bookId}.json`), "utf8")) as Book;
  const byChapter = new Map<number, ChapterQuestions>();

  for (const line of readFileSync(join(SOURCE_DIR, file), "utf8").split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const [ref, question, ...choices] = line.split("|").map((part) => part.trim());
    const match = /^(\d+):(\d+)(?:-(\d+))?$/.exec(ref);
    if (!match || !question || choices.length !== 3 || new Set(choices).size !== 3 || choices.includes("")) {
      errors.push(`${bookId}: malformed line: ${line}`);
      continue;
    }

    const chapterNumber = Number(match[1]);
    const from = Number(match[2]);
    const to = Number(match[3] ?? match[2]);
    const chapter = book.chapters.find((c) => c.number === chapterNumber);
    const verses = chapter?.verses.filter((v) => v.number >= from && v.number <= to) ?? [];
    if (!chapter || verses.length === 0) {
      errors.push(`${bookId}: no such verse: ${line}`);
      continue;
    }

    const passage = verses.map((v) => v.text).join(" ");
    const [answer, ...wrong] = choices;
    const missing = missingWords(answer, passage);
    if (missing.length > 0) {
      const elsewhere = chapter.verses
        .filter((v) => missingWords(answer, v.text).length === 0)
        .map((v) => v.number);
      console.log(
        `? ${bookId} ${ref} ${question} => ${answer}` +
          ` [not in verse; found at: ${elsewhere.slice(0, 6).join(",") || "-"}]` +
          `\n    ${passage.slice(0, 160)}`,
      );
    } else if (reviewing) {
      console.log(`${bookId} ${ref} ${question} => ${answer}\n    ${passage.slice(0, 260)}`);
    }

    const correctIndex = hash(line) % 3;
    const ordered = [...wrong];
    ordered.splice(correctIndex, 0, answer);

    const entry = byChapter.get(chapterNumber) ?? { chapter: chapterNumber, questions: [] };
    entry.questions.push({ question, choices: ordered, correctIndex });
    byChapter.set(chapterNumber, entry);
  }

  // Chapters authored directly in the JSON (the original seed set) are kept
  // unless the source file covers them.
  const outputPath = join(OUTPUT_DIR, `${bookId}.json`);
  if (existsSync(outputPath)) {
    for (const entry of JSON.parse(readFileSync(outputPath, "utf8")) as ChapterQuestions[]) {
      if (!byChapter.has(entry.chapter)) byChapter.set(entry.chapter, entry);
    }
  }

  for (const chapter of book.chapters) {
    const count = byChapter.get(chapter.number)?.questions.length ?? 0;
    if (count < QUESTIONS_PER_CHAPTER.min || count > QUESTIONS_PER_CHAPTER.max) {
      errors.push(`${bookId} ${chapter.number}: has ${count} questions`);
    }
  }

  const output = [...byChapter.values()].sort((a, b) => a.chapter - b.chapter);
  writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
