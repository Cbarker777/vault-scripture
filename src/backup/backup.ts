import { getStoredPlanId, setStoredPlanId } from "../data/plans/planStorage";
import { exportTables, replaceTables } from "../db/adapter";
import { applyEquippedTheme } from "../loot/applyEquippedTheme";
import { applyReadingTheme } from "../reader/applyReadingTheme";
import { getStoredReadingThemeId, setStoredReadingThemeId } from "../reader/readingThemeStorage";
import type { ReadingThemeId } from "../reader/readingThemes";
import { useGameEventsStore } from "../store/gameEvents";
import { useReaderStore } from "../store/reader";
import { BACKUP_FORMAT, BACKUP_VERSION, type Backup } from "./backupFile";

export async function createBackup(now: Date): Promise<Backup> {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    settings: { planId: getStoredPlanId(), readingThemeId: getStoredReadingThemeId() },
    tables: await exportTables(),
  };
}

export async function restoreBackup(backup: Backup): Promise<void> {
  await replaceTables(backup.tables);
  // Unknown ids are safe to store: both getters fall back to the default.
  setStoredPlanId(backup.settings.planId);
  setStoredReadingThemeId(backup.settings.readingThemeId as ReadingThemeId);

  // Everything held in memory from the old profile.
  applyReadingTheme(getStoredReadingThemeId());
  await applyEquippedTheme();
  await useReaderStore.getState().hydrate();
  await useGameEventsStore.getState().refreshPerkPick();
}

export function downloadBackup(backup: Backup, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
