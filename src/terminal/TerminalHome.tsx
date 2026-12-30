export type Screen =
  | "terminal"
  | "reader"
  | "archive"
  | "quests"
  | "stats"
  | "stash"
  | "verses"
  | "backup";

export function TerminalHome({
  onNavigate,
}: {
  onNavigate: (screen: Exclude<Screen, "terminal">) => void;
}) {
  return (
    <div className="chrome min-h-screen px-8 py-10 text-sm">
      <h1 className="chrome-label mb-8 text-lg" style={{ color: "var(--amber)" }}>
        Vault Scripture Terminal
      </h1>
      <nav className="flex flex-col items-start gap-3">
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("reader")}
        >
          Reader
        </button>
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("stats")}
        >
          Stats
        </button>
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("stash")}
        >
          Stash
        </button>
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("quests")}
        >
          Quests
        </button>
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("archive")}
        >
          Archive
        </button>
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("verses")}
        >
          Saved Verses
        </button>
        <button
          type="button"
          className="chrome-label hover:text-white"
          onClick={() => onNavigate("backup")}
        >
          Backup
        </button>
      </nav>
    </div>
  );
}
