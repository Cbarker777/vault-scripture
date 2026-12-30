import { BOOKS } from "../data/bible";

// A backup is one JSON file: every row of every table, plus the two
// settings kept outside the database. Bump BACKUP_VERSION only when an older
// app could no longer read the file correctly.
export const BACKUP_FORMAT = "vault-scripture-backup";
export const BACKUP_VERSION = 1;

type ColumnType = "text" | "text?" | "int" | "count" | "flag" | "flag?" | "date";
export type BackupValue = string | number | null;
export type BackupRow = Record<string, BackupValue>;

// caps_ledger's auto-increment id is left out: nothing refers to it, and
// rows are kept in order.
export const BACKUP_TABLES = {
  reader_position: { id: "count", book_id: "text", chapter: "count" },
  reading_sessions: {
    id: "text",
    book_id: "text",
    chapter: "count",
    started_at: "date",
    ended_at: "date",
    dwell_seconds: "count",
    reflection: "text?",
    comprehension_passed: "flag?",
    xp_awarded: "count",
    verified: "flag",
  },
  caps_ledger: { reason: "text", amount: "int", created_at: "date" },
  inventory_items: { id: "text", def_id: "text", acquired_at: "date", equipped: "flag" },
  perks_selected: { level: "count", perk_id: "text", selected_at: "date" },
  saved_verses: {
    id: "text",
    book_id: "text",
    chapter: "count",
    verse: "count",
    verse_text: "text",
    note: "text?",
    saved_at: "date",
  },
} as const satisfies Record<string, Record<string, ColumnType>>;

export type BackupTable = keyof typeof BACKUP_TABLES;
export type BackupTables = Record<BackupTable, BackupRow[]>;
export const BACKUP_TABLE_NAMES = Object.keys(BACKUP_TABLES) as BackupTable[];

export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  settings: { planId: string; readingThemeId: string };
  tables: BackupTables;
};

export type BackupSummary = { sessions: number; xp: number; caps: number; items: number; verses: number };

export function summarize(tables: BackupTables): BackupSummary {
  const sum = (rows: BackupRow[], column: string) =>
    rows.reduce((total, row) => total + Number(row[column]), 0);
  return {
    sessions: tables.reading_sessions.length,
    xp: sum(tables.reading_sessions, "xp_awarded"),
    caps: sum(tables.caps_ledger, "amount"),
    items: tables.inventory_items.length,
    verses: tables.saved_verses.length,
  };
}

// Local calendar date, so the name matches the day the user sees.
export function backupFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `vault-scripture-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; error: string };

const DAMAGED = "This backup file is damaged or incomplete.";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValid(value: unknown, type: ColumnType): boolean {
  switch (type) {
    case "text":
      return typeof value === "string";
    case "text?":
      return value === null || typeof value === "string";
    case "date":
      return typeof value === "string" && !Number.isNaN(Date.parse(value));
    case "int":
      return Number.isSafeInteger(value);
    case "count":
      return Number.isSafeInteger(value) && Number(value) >= 0;
    case "flag":
      return value === 0 || value === 1;
    case "flag?":
      return value === null || value === 0 || value === 1;
  }
}

const CHAPTER_COUNTS = new Map(BOOKS.map((b) => [b.id, b.chapterCount]));

function parseRow(row: unknown, columns: Record<string, ColumnType>): BackupRow | null {
  if (!isObject(row)) return null;
  const parsed: BackupRow = {};
  for (const [name, type] of Object.entries(columns)) {
    if (!isValid(row[name], type)) return null;
    parsed[name] = row[name] as BackupValue;
  }
  // A chapter that does not exist would leave the reader stuck on load.
  if ("book_id" in columns) {
    const chapterCount = CHAPTER_COUNTS.get(String(parsed.book_id));
    const chapter = Number(parsed.chapter);
    if (!chapterCount || chapter < 1 || chapter > chapterCount) return null;
  }
  return parsed;
}

export function parseBackup(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a Vault Scripture backup file, or it is damaged." };
  }
  if (!isObject(data) || data.format !== BACKUP_FORMAT) {
    return { ok: false, error: "This is not a Vault Scripture backup file." };
  }
  if (!Number.isSafeInteger(data.version) || Number(data.version) < 1) {
    return { ok: false, error: DAMAGED };
  }
  if (Number(data.version) > BACKUP_VERSION) {
    return { ok: false, error: "This backup was made by a newer version of the app. Update first." };
  }

  const { exportedAt, settings, tables } = data;
  if (
    !isValid(exportedAt, "date") ||
    !isObject(settings) ||
    typeof settings.planId !== "string" ||
    typeof settings.readingThemeId !== "string" ||
    !isObject(tables)
  ) {
    return { ok: false, error: DAMAGED };
  }

  const parsedTables = {} as BackupTables;
  for (const name of BACKUP_TABLE_NAMES) {
    const rows = tables[name];
    if (!Array.isArray(rows)) return { ok: false, error: DAMAGED };
    const parsedRows = rows.map((row) => parseRow(row, BACKUP_TABLES[name]));
    if (parsedRows.includes(null)) return { ok: false, error: DAMAGED };
    parsedTables[name] = parsedRows as BackupRow[];
  }

  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: Number(data.version),
      exportedAt: String(exportedAt),
      settings: { planId: settings.planId, readingThemeId: settings.readingThemeId },
      tables: parsedTables,
    },
  };
}
