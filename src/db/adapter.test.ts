// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReadingSession } from "../session/types";

// Real sql.js, but loading its wasm from node_modules instead of the web root.
vi.mock("sql.js", async (importOriginal) => {
  const actual = await importOriginal<{ default: () => Promise<unknown> }>();
  return { default: () => actual.default() };
});

// Just enough IndexedDB for the snapshot load/save, always starting empty.
function fakeIndexedDb() {
  const request = (result: unknown) => {
    const req: Record<string, unknown> = { result };
    queueMicrotask(() => (req.onsuccess as (() => void) | undefined)?.());
    return req;
  };
  const transaction = () => {
    const tx: Record<string, unknown> = {
      objectStore: () => ({ get: () => request(undefined), put: () => undefined }),
    };
    queueMicrotask(() => (tx.oncomplete as (() => void) | undefined)?.());
    return tx;
  };
  return { open: () => request({ transaction }) };
}

function session(id: string, xpAwarded: number): ReadingSession {
  return {
    id,
    bookId: "job",
    chapter: 1,
    startedAt: "2026-01-01T00:00:00.000Z",
    endedAt: "2026-01-01T00:01:00.000Z",
    dwellSeconds: 60,
    reflection: null,
    comprehensionPassed: true,
    xpAwarded,
    verified: xpAwarded > 0,
  };
}

describe("hasEarnedChapterXp", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("indexedDB", fakeIndexedDb());
  });

  it("ignores sessions that earned nothing, then turns true once one earns XP", async () => {
    const db = await import("./adapter");
    expect(await db.hasEarnedChapterXp("job", 1)).toBe(false);

    await db.logReadingSession(session("a", 0));
    expect(await db.hasEarnedChapterXp("job", 1)).toBe(false);

    await db.logReadingSession(session("b", 38));
    expect(await db.hasEarnedChapterXp("job", 1)).toBe(true);
    expect(await db.hasEarnedChapterXp("job", 2)).toBe(false);
  });
});
