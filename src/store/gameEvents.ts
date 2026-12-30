import { create } from "zustand";
import { listReadingSessions, listSelectedPerks } from "../db/adapter";
import { pendingPerkPick, type PerkPick } from "../perks/pendingPick";
import { deriveLevel } from "../progression/profile";

type GameEventsState = {
  levelUpTo: number | null;
  perkPick: PerkPick | null;
  announceLevelUp: (level: number) => void;
  clearLevelUp: () => void;
  // Re-reads the save for an unclaimed pick. Call it whenever XP, perks,
  // or the whole profile may have changed.
  refreshPerkPick: () => Promise<void>;
};

export const useGameEventsStore = create<GameEventsState>((set) => ({
  levelUpTo: null,
  perkPick: null,
  announceLevelUp: (level) => set({ levelUpTo: level }),
  clearLevelUp: () => set({ levelUpTo: null }),
  refreshPerkPick: async () => {
    const [sessions, perks] = await Promise.all([listReadingSessions(), listSelectedPerks()]);
    set({ perkPick: pendingPerkPick(deriveLevel(sessions), perks) });
  },
}));
