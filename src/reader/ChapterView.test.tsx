import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book, Chapter } from "../data/bible/types";
import { ChapterView } from "./ChapterView";

const logReadingSession = vi.fn().mockResolvedValue(undefined);
const hasEarnedChapterXp = vi.fn().mockResolvedValue(false);
const listSelectedPerks = vi.fn().mockResolvedValue([]);
const listInventoryItems = vi.fn().mockResolvedValue([]);
vi.mock("../db/adapter", () => ({
  logReadingSession: (...args: unknown[]) => logReadingSession(...args),
  hasEarnedChapterXp: (...args: unknown[]) => hasEarnedChapterXp(...args),
  listSelectedPerks: (...args: unknown[]) => listSelectedPerks(...args),
  listInventoryItems: (...args: unknown[]) => listInventoryItems(...args),
}));

const runPostSessionEffects = vi.fn().mockResolvedValue({
  leveledUp: false,
  newLevel: 1,
  itemsDropped: [],
  capsEarned: 0,
});
vi.mock("../game/onSessionLogged", () => ({
  runPostSessionEffects: (...args: unknown[]) => runPostSessionEffects(...args),
}));

const loadChapterQuestions = vi.fn().mockResolvedValue(null);
vi.mock("../data/questions", () => ({
  loadChapterQuestions: (...args: unknown[]) => loadChapterQuestions(...args),
}));

const threeQuestions = [
  { question: "Q1?", choices: ["right1", "wrong1"], correctIndex: 0 },
  { question: "Q2?", choices: ["right2", "wrong2"], correctIndex: 0 },
  { question: "Q3?", choices: ["right3", "wrong3"], correctIndex: 0 },
];

class MockIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly scrollMargin = "";
  readonly thresholds: number[] = [];
  callback: IntersectionObserverCallback;
  static instances: MockIntersectionObserver[] = [];

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = () => [];

  fireIntersecting() {
    this.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      this,
    );
  }
}

const book: Book = { id: "psa", name: "Psalms", testament: "OT", genre: "Wisdom", chapters: [] };
const chapter: Chapter = {
  number: 134,
  wordCount: 40, // expectedSeconds = 10
  verses: [
    { number: 1, text: "Look! Praise Yahweh." },
    { number: 2, text: "Lift up your hands." },
  ],
};

const fifteenWords = "word ".repeat(15);

beforeEach(() => {
  vi.useFakeTimers();
  logReadingSession.mockClear();
  hasEarnedChapterXp.mockClear();
  listSelectedPerks.mockClear();
  listInventoryItems.mockClear().mockResolvedValue([]);
  runPostSessionEffects.mockClear();
  loadChapterQuestions.mockClear().mockResolvedValue(null);
  MockIntersectionObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ChapterView", () => {
  it("logs an unverified session when nothing has happened yet", async () => {
    render(<ChapterView book={book} chapter={chapter} />);

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    expect(logReadingSession).toHaveBeenCalledTimes(1);
    const session = logReadingSession.mock.calls[0][0];
    expect(session.verified).toBe(false);
    expect(session.xpAwarded).toBe(0);
    expect(screen.getByText(
        "Logged. No XP — verification incomplete: last verse not reached; no passed check or 15-word reflection.",
      )).toBeTruthy();
  });

  it("logs a verified session once dwell, scroll, and reflection all clear, awarding real XP", async () => {
    render(<ChapterView book={book} chapter={chapter} />);

    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(10_000);
    });

    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });

    fireEvent.change(screen.getByLabelText(/Reflection/), { target: { value: fifteenWords } });

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    expect(logReadingSession).toHaveBeenCalledTimes(1);
    const session = logReadingSession.mock.calls[0][0];
    expect(session.verified).toBe(true);
    expect(session.dwellSeconds).toBeGreaterThanOrEqual(10);
    expect(session.reflection).toBe(fifteenWords.trim());
    // baseXP=ceil(40/25)=2, depth=1x (dwell==expected), first read=1.5x -> round(2*1.5)=3
    expect(session.xpAwarded).toBe(3);
    expect(screen.getByText(/^Logged\. Verified — \+3 XP\.$/)).toBeTruthy();
  });

  it("applies an equipped item's XP bonus", async () => {
    listInventoryItems.mockResolvedValue([
      {
        id: "inv-1",
        defId: "holotape-hum", // Vault Hum Loop, effect.xpBonus 1.1
        acquiredAt: "2026-01-01T00:00:00.000Z",
        equipped: true,
      },
    ]);

    // wordCount 100 -> expectedSeconds 25 -> baseXP=4; picked so the 1.1x
    // item bonus actually changes the rounded result (4*1.5=6 without it,
    // round(4*1.5*1.1)=7 with it), unlike the smaller default chapter
    // fixture where rounding would hide the difference.
    const bigChapter: Chapter = { ...chapter, wordCount: 100 };

    render(<ChapterView book={book} chapter={bigChapter} />);

    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(25_000);
    });
    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });
    fireEvent.change(screen.getByLabelText(/Reflection/), { target: { value: fifteenWords } });

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    const session = logReadingSession.mock.calls[0][0];
    expect(session.xpAwarded).toBe(7);
  });

  it("does not show a comprehension check when none is authored for this chapter", async () => {
    render(<ChapterView book={book} chapter={chapter} />);
    await act(async () => {});
    expect(screen.queryByText(/Comprehension Check/)).toBeNull();
  });

  it("verifies via a passed comprehension check even with an empty reflection", async () => {
    loadChapterQuestions.mockResolvedValue(threeQuestions);
    render(<ChapterView book={book} chapter={chapter} />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(10_000);
    });
    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });

    // 2 of 3 correct clears the 2/3 pass threshold.
    fireEvent.click(screen.getByText("right1"));
    fireEvent.click(screen.getByText("right2"));
    fireEvent.click(screen.getByText("wrong3"));
    fireEvent.click(screen.getByText("SUBMIT ANSWERS"));

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    const session = logReadingSession.mock.calls[0][0];
    expect(session.comprehensionPassed).toBe(true);
    expect(session.verified).toBe(true);
    expect(session.reflection).toBeNull();
  });

  it("still verifies and awards XP on a good reflection after a failed comprehension check", async () => {
    loadChapterQuestions.mockResolvedValue(threeQuestions);
    render(<ChapterView book={book} chapter={chapter} />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(10_000);
    });
    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });
    fireEvent.change(screen.getByLabelText(/Reflection/), { target: { value: fifteenWords } });

    // Only 1 of 3 correct — fails the 2/3 threshold.
    fireEvent.click(screen.getByText("wrong1"));
    fireEvent.click(screen.getByText("wrong2"));
    fireEvent.click(screen.getByText("right3"));
    fireEvent.click(screen.getByText("SUBMIT ANSWERS"));

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    const session = logReadingSession.mock.calls[0][0];
    expect(session.comprehensionPassed).toBe(false);
    expect(session.verified).toBe(true);
    expect(session.xpAwarded).toBe(3);
  });

  it("scores a submitted check, reveals correct answers, and locks it", async () => {
    loadChapterQuestions.mockResolvedValue(threeQuestions);
    render(<ChapterView book={book} chapter={chapter} />);
    await act(async () => {});

    expect(screen.getByText("SUBMIT ANSWERS")).toBeDisabled();
    fireEvent.click(screen.getByText("right1"));
    fireEvent.click(screen.getByText("right2"));
    expect(screen.getByText("SUBMIT ANSWERS")).toBeDisabled();
    fireEvent.click(screen.getByText("wrong3"));
    expect(screen.queryByText(/correct answer/)).toBeNull();
    fireEvent.click(screen.getByText("SUBMIT ANSWERS"));

    expect(screen.getByText("SCORE: 2/3 — CHECK PASSED")).toBeTruthy();
    expect(screen.getAllByText("CORRECT")).toHaveLength(2);
    expect(screen.getByText("INCORRECT — correct answer: right3")).toBeTruthy();
    expect(screen.getByText("right3")).toBeDisabled();
    expect(screen.queryByText("SUBMIT ANSWERS")).toBeNull();
  });

  it("awards full XP for a perfect check on a chapter of Job 1's length, however quickly it was read", async () => {
    loadChapterQuestions.mockResolvedValue(threeQuestions);
    render(<ChapterView book={book} chapter={{ ...chapter, wordCount: 623 }} />);
    await act(async () => {});
    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(5_000);
    });
    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });
    for (const c of ["right1", "right2", "right3"]) fireEvent.click(screen.getByText(c));
    fireEvent.click(screen.getByText("SUBMIT ANSWERS"));

    expect(screen.getByText("[X] Last verse reached")).toBeTruthy();
    expect(screen.getByText("[X] Check passed or 15-word reflection")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });
    // ceil(623/25)=25 base, 1.5x first read -> 38
    expect(logReadingSession.mock.calls[0][0].xpAwarded).toBe(38);
    expect(screen.getByText("Logged. Verified — +38 XP.")).toBeTruthy();
  });

  it("drops the first-read bonus once the chapter has already earned XP", async () => {
    hasEarnedChapterXp.mockResolvedValueOnce(true);
    render(<ChapterView book={book} chapter={{ ...chapter, wordCount: 623 }} />);
    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });
    fireEvent.change(screen.getByLabelText(/Reflection/), { target: { value: fifteenWords } });
    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });
    expect(logReadingSession.mock.calls[0][0].xpAwarded).toBe(25);
  });

  it("ignores answers that were selected but never submitted", async () => {
    loadChapterQuestions.mockResolvedValue(threeQuestions);
    render(<ChapterView book={book} chapter={chapter} />);
    await act(async () => {});

    for (const c of ["right1", "right2", "right3"]) fireEvent.click(screen.getByText(c));
    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    expect(logReadingSession.mock.calls[0][0].comprehensionPassed).toBeNull();
  });

  it("falls back to the reflection when the comprehension check is left unanswered", async () => {
    loadChapterQuestions.mockResolvedValue(threeQuestions);
    render(<ChapterView book={book} chapter={chapter} />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(10_000);
    });
    act(() => {
      MockIntersectionObserver.instances[0].fireIntersecting();
    });
    fireEvent.change(screen.getByLabelText(/Reflection/), { target: { value: fifteenWords } });
    // Leave all comprehension questions unanswered.

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    const session = logReadingSession.mock.calls[0][0];
    expect(session.comprehensionPassed).toBeNull();
    expect(session.verified).toBe(true);
  });

  it("disables the reflection field and button after logging", async () => {
    render(<ChapterView book={book} chapter={chapter} />);

    await act(async () => {
      fireEvent.click(screen.getByText("LOG SESSION"));
    });

    expect(screen.getByLabelText(/Reflection/)).toBeDisabled();
    expect(screen.getByText("LOG SESSION")).toBeDisabled();
  });
});
