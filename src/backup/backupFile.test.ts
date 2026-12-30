import { describe, expect, it } from "vitest";
import { backupFileName, parseBackup, summarize, type Backup } from "./backupFile";

function backup(): Backup {
  return {
    format: "vault-scripture-backup",
    version: 1,
    exportedAt: "2026-01-04T00:00:00.000Z",
    settings: { planId: "p", readingThemeId: "t" },
    tables: {
      reader_position: [{ id: 1, book_id: "job", chapter: 1 }],
      reading_sessions: [
        {
          id: "a",
          book_id: "job",
          chapter: 1,
          started_at: "2026-01-01T00:00:00.000Z",
          ended_at: "2026-01-01T00:01:00.000Z",
          dwell_seconds: 60,
          reflection: null,
          comprehension_passed: 1,
          xp_awarded: 38,
          verified: 1,
        },
      ],
      caps_ledger: [
        { reason: "quest:job", amount: 50, created_at: "2026-01-01T00:00:00.000Z" },
        { reason: "spend:1", amount: -20, created_at: "2026-01-01T00:00:00.000Z" },
      ],
      inventory_items: [],
      perks_selected: [],
      saved_verses: [],
    },
  };
}

function withSession(change: Record<string, unknown>) {
  const b = backup();
  Object.assign(b.tables.reading_sessions[0], change);
  return JSON.stringify(b);
}

describe("parseBackup", () => {
  it("accepts a valid file unchanged", () => {
    expect(parseBackup(JSON.stringify(backup()))).toEqual({ ok: true, backup: backup() });
  });

  it("drops columns it does not know", () => {
    expect(parseBackup(withSession({ extra: "x" }))).toEqual({ ok: true, backup: backup() });
  });

  it.each([
    ["an empty file", ""],
    ["a cut-off file", JSON.stringify(backup()).slice(0, -40)],
    ["another app's JSON", '{"hello":1}'],
    ["a JSON null", "null"],
    ["a missing version", JSON.stringify({ ...backup(), version: undefined })],
    ["missing settings", JSON.stringify({ ...backup(), settings: undefined })],
    ["a missing table", JSON.stringify({ ...backup(), tables: { reading_sessions: [] } })],
    ["text where XP should be", withSession({ xp_awarded: "38" })],
    ["negative XP", withSession({ xp_awarded: -1 })],
    ["a bad date", withSession({ ended_at: "yesterday-ish" })],
    ["an unknown book", withSession({ book_id: "nope" })],
    ["a chapter past the end of the book", withSession({ chapter: 43 })],
    ["chapter zero", withSession({ chapter: 0 })],
  ])("rejects %s", (_name, text) => {
    expect(parseBackup(text).ok).toBe(false);
  });

  it("says to update when the file is from a newer version", () => {
    const result = parseBackup(JSON.stringify({ ...backup(), version: 2 }));
    expect(result.ok ? "" : result.error).toContain("newer version");
  });
});

describe("summarize and backupFileName", () => {
  it("totals sessions, XP, and net caps", () => {
    expect(summarize(backup().tables)).toEqual({ sessions: 1, xp: 38, caps: 30, items: 0, verses: 0 });
  });

  it("uses the local calendar date", () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 59))).toBe("vault-scripture-2026-01-05.json");
  });
});
