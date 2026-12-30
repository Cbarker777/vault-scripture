// @vitest-environment node
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReadingSession } from "../session/types";

// Real sql.js, but loading its wasm from node_modules instead of the web root.
vi.mock("sql.js", async (importOriginal) => {
  const actual = await importOriginal<{ default: () => Promise<unknown> }>();
  return { default: () => actual.default() };
});

// Just enough IndexedDB for the snapshot load/save, starting empty.
function fakeIndexedDb() {
  let stored: unknown;
  let failWrites = false;
  const request = (result: unknown) => {
    const req: Record<string, unknown> = { result };
    queueMicrotask(() => (req.onsuccess as (() => void) | undefined)?.());
    return req;
  };
  const transaction = () => {
    const tx: Record<string, unknown> = {
      objectStore: () => ({
        get: () => request(stored),
        put: (value: unknown) => {
          if (!failWrites) stored = value;
        },
      }),
    };
    queueMicrotask(() =>
      (tx[failWrites ? "onabort" : "oncomplete"] as (() => void) | undefined)?.(),
    );
    return tx;
  };
  return {
    open: () => request({ transaction }),
    setFailWrites: (fail: boolean) => {
      failWrites = fail;
    },
  };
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

describe("exportTables and replaceTables", () => {
  let idb: ReturnType<typeof fakeIndexedDb>;

  beforeEach(() => {
    vi.resetModules();
    idb = fakeIndexedDb();
    vi.stubGlobal("indexedDB", idb);
  });

  async function fill(db: typeof import("./adapter")) {
    await db.setReaderPosition({ bookId: "job", chapter: 2 });
    await db.logReadingSession({ ...session("a", 38), reflection: "it's \"quoted\" — ✝\nline 2" });
    await db.logReadingSession({ ...session("b", 0), comprehensionPassed: null });
    await db.creditCaps("quest:job", 50, "2026-01-02T00:00:00.000Z");
    await db.addInventoryItem({
      id: "i1",
      defId: "vault-hum-loop",
      acquiredAt: "2026-01-02T00:00:00.000Z",
      equipped: true,
    });
    await db.selectPerk(2, "night-shift", "2026-01-03T00:00:00.000Z");
    await db.saveVerse({
      id: "v1",
      bookId: "job",
      chapter: 1,
      verse: 1,
      verseText: "text",
      note: null,
      savedAt: "2026-01-03T00:00:00.000Z",
    });
  }

  // Fails when a migration adds something the backup would silently leave out.
  it("covers every table and column the migrations create", async () => {
    const { BACKUP_TABLES } = await import("../backup/backupFile");
    const migrations = import.meta.glob<string>("./migrations/*.sql", {
      eager: true,
      query: "?raw",
      import: "default",
    });
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    for (const path of Object.keys(migrations).sort()) db.run(migrations[path]);

    const schema: Record<string, string[]> = {};
    const names = db.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    for (const [table] of names[0].values) {
      schema[String(table)] = db
        .exec(`PRAGMA table_info(${table})`)[0]
        .values.map((column) => String(column[1]))
        .filter((column) => !(table === "caps_ledger" && column === "id"));
    }
    expect(schema).toEqual(
      Object.fromEntries(Object.entries(BACKUP_TABLES).map(([t, c]) => [t, Object.keys(c)])),
    );
  });

  it("round-trips everything through a file, replacing newer data, and survives a reload", async () => {
    const db = await import("./adapter");
    const { parseBackup } = await import("../backup/backupFile");
    await fill(db);
    const saved = await db.exportTables();
    expect(Object.values(saved).every((rows) => rows.length > 0)).toBe(true);
    const file = parseBackup(
      JSON.stringify({
        format: "vault-scripture-backup",
        version: 1,
        exportedAt: "2026-01-04T00:00:00.000Z",
        settings: { planId: "x", readingThemeId: "y" },
        tables: saved,
      }),
    );
    if (!file.ok) throw new Error(file.error);

    await db.logReadingSession(session("later", 99));
    await db.replaceTables(file.backup.tables);
    expect(await db.exportTables()).toEqual(saved);

    vi.resetModules();
    const reloaded = await import("./adapter");
    expect(await reloaded.exportTables()).toEqual(saved);
  });

  it("keeps current progress when rows conflict or the save fails", async () => {
    const db = await import("./adapter");
    await fill(db);
    const saved = await db.exportTables();

    const duplicated = { ...saved, saved_verses: [...saved.saved_verses, ...saved.saved_verses] };
    await expect(db.replaceTables(duplicated)).rejects.toThrow();
    expect(await db.exportTables()).toEqual(saved);

    idb.setFailWrites(true);
    await expect(db.replaceTables({ ...saved, saved_verses: [] })).rejects.toBeUndefined();
    expect(await db.exportTables()).toEqual(saved);
  });
});

describe("setItemEquipped", () => {
  const at = "2026-01-01T00:00:00.000Z";

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("indexedDB", fakeIndexedDb());
  });

  async function setup(startEquipped: boolean) {
    const db = await import("./adapter");
    const add = (id: string, defId: string) =>
      db.addInventoryItem({ id, defId, acquiredAt: at, equipped: startEquipped });
    await add("hum1", "holotape-hum");
    await add("hum2", "holotape-hum");
    await add("chime", "holotape-chime");
    await add("theme", "theme-cold-blue");
    const equipped = async () =>
      (await db.listInventoryItems()).filter((i) => i.equipped).map((i) => i.id).sort();
    return { db, equipped };
  }

  it("swaps out whatever was in the slot and leaves other slots alone", async () => {
    const { db, equipped } = await setup(false);
    await db.setItemEquipped("theme", true);
    await db.setItemEquipped("hum1", true);
    await db.setItemEquipped("hum2", true);
    expect(await equipped()).toEqual(["hum2", "theme"]);
    await db.setItemEquipped("chime", true);
    expect(await equipped()).toEqual(["chime", "theme"]);
  });

  it("empties the slot on unequip, even in an old save with several equipped", async () => {
    const { db, equipped } = await setup(true);
    const before = await equipped();
    expect(before).toHaveLength(2);
    await db.setItemEquipped(before[0], false);
    expect(await equipped()).toEqual(["theme"]);
  });
});
