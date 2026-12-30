import { useState } from "react";
import { selectPerk } from "../db/adapter";
import { useGameEventsStore } from "../store/gameEvents";
import type { PerkId } from "./types";

export function PerkPicker() {
  const perkPick = useGameEventsStore((s) => s.perkPick);
  const refreshPerkPick = useGameEventsStore((s) => s.refreshPerkPick);
  const [picking, setPicking] = useState(false);
  const [failed, setFailed] = useState(false);

  if (perkPick === null) return null;
  const { level, available } = perkPick;

  async function pick(perkId: PerkId) {
    setPicking(true);
    setFailed(false);
    try {
      await selectPerk(level, perkId, new Date().toISOString());
      await refreshPerkPick();
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setPicking(false);
    }
  }

  return (
    <div
      className="chrome"
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 60,
        padding: 24,
      }}
    >
      <div style={{ maxWidth: 480, width: "100%" }}>
        <h2 className="chrome-label mb-4 text-lg" style={{ color: "var(--amber)" }}>
          Level {level} — choose a perk
        </h2>
        <ul className="flex flex-col gap-3">
          {available.map((perk) => (
            <li key={perk.id}>
              <button
                type="button"
                disabled={picking}
                className="chrome-label w-full border border-current px-3 py-2 text-left disabled:opacity-40"
                onClick={() => void pick(perk.id)}
              >
                {perk.name}
                <span
                  className="mt-1 block text-xs normal-case"
                  style={{ color: "var(--phosphor-dim)" }}
                >
                  {perk.description}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {failed && (
          <p role="alert" className="mt-3" style={{ color: "var(--amber)" }}>
            Pick not saved — choose again.
          </p>
        )}
      </div>
    </div>
  );
}
