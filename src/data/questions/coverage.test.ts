import { describe, expect, it } from "vitest";
import { BOOKS } from "../bible";
import { loadChapterQuestions } from "./index";

describe("authored comprehension questions", () => {
  it.each(BOOKS.map((b) => [b.name, b] as const))(
    "%s has 3-5 well-formed questions for every chapter",
    async (_name, book) => {
      for (let chapter = 1; chapter <= book.chapterCount; chapter++) {
        const where = `${book.name} ${chapter}`;
        const questions = await loadChapterQuestions(book.id, chapter);
        expect(questions, where).not.toBeNull();
        expect(questions!.length, where).toBeGreaterThanOrEqual(3);
        expect(questions!.length, where).toBeLessThanOrEqual(5);
        expect(new Set(questions!.map((q) => q.question)).size, where).toBe(questions!.length);
        for (const q of questions!) {
          expect(new Set(q.choices).size, `${where}: ${q.question}`).toBe(q.choices.length);
          expect(q.choices[q.correctIndex], `${where}: ${q.question}`).toBeTruthy();
        }
      }
    },
  );
});
