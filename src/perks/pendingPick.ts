import { PERKS } from "./perks";
import type { PerkDef, SelectedPerk } from "./types";

export type PerkPick = { level: number; available: PerkDef[] };

// Derived from the saved level and saved perks rather than remembered, so
// a pick stays owed until it is made: closing the app cannot lose it. The
// lowest unclaimed level comes first. With no finished perk left to offer,
// picks wait and appear once a new perk is finished. Level 1 is the start and has no pick.
export function pendingPerkPick(level: number, selected: SelectedPerk[]): PerkPick | null {
  const available = PERKS.filter(
    (perk) => !perk.unfinished && !selected.some((s) => s.perkId === perk.id),
  );
  if (available.length === 0) return null;
  const claimed = new Set(selected.map((s) => s.level));
  for (let l = 2; l <= level; l += 1) {
    if (!claimed.has(l)) return { level: l, available };
  }
  return null;
}
