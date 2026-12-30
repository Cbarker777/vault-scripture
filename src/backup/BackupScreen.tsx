import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { exportTables } from "../db/adapter";
import { createBackup, downloadBackup, restoreBackup } from "./backup";
import {
  backupFileName,
  parseBackup,
  summarize,
  type Backup,
  type BackupSummary,
} from "./backupFile";

const buttonClass = "chrome-label border border-current px-3 py-1 disabled:opacity-40";

function describe(s: BackupSummary): string {
  return `${s.sessions} sessions · ${s.xp} XP · ${s.caps} caps · ${s.items} items · ${s.verses} saved verses`;
}

export function BackupScreen() {
  const [current, setCurrent] = useState<BackupSummary | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void exportTables().then((tables) => setCurrent(summarize(tables)));
  }, []);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      console.error(err);
      setMessage({ text: failure, error: true });
    } finally {
      setBusy(false);
    }
  }

  function handleSave() {
    return run(async () => {
      const now = new Date();
      const fileName = backupFileName(now);
      downloadBackup(await createBackup(now), fileName);
      setMessage({ text: `Backup sent to your downloads: ${fileName}`, error: false });
    }, "BACKUP FAILED — no file was saved.");
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so picking the same file again still fires a change.
    event.target.value = "";
    if (!file) return;
    setPending(null);
    return run(async () => {
      const result = parseBackup(await file.text());
      if (result.ok) setPending(result.backup);
      else setMessage({ text: `${result.error} Nothing was changed.`, error: true });
    }, "Could not read that file. Nothing was changed.");
  }

  function handleRestore(backup: Backup) {
    return run(async () => {
      await restoreBackup(backup);
      setCurrent(summarize(backup.tables));
      setPending(null);
      setMessage({ text: "Backup loaded.", error: false });
    }, "LOAD FAILED — reload the page and check your progress before trying again.");
  }

  return (
    <div className="chrome min-h-screen px-8 py-10 text-sm">
      <h1 className="chrome-label mb-6 text-lg" style={{ color: "var(--amber)" }}>
        Backup
      </h1>

      <section className="mb-8">
        <h2 className="chrome-label mb-1" style={{ color: "var(--amber)" }}>
          This browser
        </h2>
        <p>{current ? describe(current) : "Loading…"}</p>
      </section>

      <section className="mb-8">
        <p className="mb-3 max-w-xl" style={{ color: "var(--phosphor-dim)" }}>
          Progress is stored only in this browser. The backup file holds all of it, including your
          written reflections and notes as readable text.
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={buttonClass} disabled={busy} onClick={handleSave}>
            Save to file
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            Load from file
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            aria-label="Backup file"
            className="hidden"
            onChange={handleFile}
          />
        </div>
      </section>

      {pending && (
        <section className="mb-8 max-w-xl border border-current p-4" aria-label="Confirm load">
          <h2 className="chrome-label mb-2" style={{ color: "var(--amber)" }}>
            Replace everything in this browser?
          </h2>
          <p>File from {new Date(pending.exportedAt).toLocaleString()}:</p>
          <p className="mb-3">{describe(summarize(pending.tables))}</p>
          <p className="mb-3" style={{ color: "var(--amber)" }}>
            This replaces current progress; it does not merge. It cannot be undone unless you save
            the current progress to a file first. Close any other tabs of this app before loading.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={buttonClass}
              disabled={busy}
              onClick={() => handleRestore(pending)}
            >
              Replace and load
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={busy}
              onClick={() => setPending(null)}
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {message && (
        <p
          role={message.error ? "alert" : "status"}
          style={{ color: message.error ? "var(--amber)" : "var(--phosphor)" }}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
