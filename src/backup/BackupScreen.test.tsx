import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackupScreen } from "./BackupScreen";
import type { Backup } from "./backupFile";

const { createBackup, downloadBackup, restoreBackup, exportTables } = vi.hoisted(() => ({
  createBackup: vi.fn(),
  downloadBackup: vi.fn(),
  restoreBackup: vi.fn(),
  exportTables: vi.fn(),
}));
vi.mock("./backup", () => ({ createBackup, downloadBackup, restoreBackup }));
vi.mock("../db/adapter", () => ({ exportTables }));

const empty: Backup = {
  format: "vault-scripture-backup",
  version: 1,
  exportedAt: "2026-01-04T00:00:00.000Z",
  settings: { planId: "p", readingThemeId: "t" },
  tables: {
    reader_position: [],
    reading_sessions: [],
    caps_ledger: [],
    inventory_items: [],
    perks_selected: [],
    saved_verses: [],
  },
};
const inFile: Backup = {
  ...empty,
  tables: {
    ...empty.tables,
    caps_ledger: [{ reason: "r", amount: 75, created_at: "2026-01-01T00:00:00.000Z" }],
  },
};

function chooseFile(content: string) {
  const file = { text: () => Promise.resolve(content) };
  fireEvent.change(screen.getByLabelText("Backup file"), { target: { files: [file] } });
}

describe("BackupScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exportTables.mockResolvedValue(empty.tables);
    createBackup.mockResolvedValue(empty);
    restoreBackup.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it("saves the current progress to a dated file", async () => {
    render(<BackupScreen />);
    fireEvent.click(screen.getByText("Save to file"));
    await screen.findByText(/Backup sent to your downloads/);
    expect(downloadBackup).toHaveBeenCalledWith(
      empty,
      expect.stringMatching(/^vault-scripture-\d{4}-\d\d-\d\d\.json$/),
    );
  });

  it("changes nothing until the replacement is confirmed", async () => {
    render(<BackupScreen />);
    chooseFile(JSON.stringify(inFile));
    await screen.findByText("Replace everything in this browser?");
    expect(screen.getByText(/75 caps/)).toBeTruthy();
    expect(restoreBackup).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Replace and load"));
    await screen.findByText("Backup loaded.");
    expect(restoreBackup).toHaveBeenCalledWith(inFile);
  });

  it("does nothing on cancel", async () => {
    render(<BackupScreen />);
    chooseFile(JSON.stringify(inFile));
    fireEvent.click(await screen.findByText("Cancel"));
    expect(screen.queryByText("Replace and load")).toBeNull();
    expect(restoreBackup).not.toHaveBeenCalled();
  });

  it("refuses a bad file without offering to load it", async () => {
    render(<BackupScreen />);
    chooseFile("not a backup");
    expect((await screen.findByRole("alert")).textContent).toContain("Nothing was changed");
    expect(screen.queryByText("Replace and load")).toBeNull();
  });
});
