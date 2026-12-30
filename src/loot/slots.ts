import { ITEMS } from "../data/items";
import type { InventoryItem, ItemDef } from "./types";

const DEFS = new Map<string, ItemDef>(ITEMS.map((d) => [d.id, d]));

export function idsInSameSlot(items: InventoryItem[], id: string): string[] {
  const target = items.find((i) => i.id === id);
  const slot = target && DEFS.get(target.defId)?.slot;
  if (!slot) return [id];
  return items.filter((i) => DEFS.get(i.defId)?.slot === slot).map((i) => i.id);
}

// Saves and backups from before the one-per-slot rule can hold several
// equipped items in a slot. Only one counts: the best XP bonus, then the
// last in the list, which is the theme or typeface that was already showing.
export function onePerSlot(items: InventoryItem[]): InventoryItem[] {
  const kept = new Map<string, { id: string; bonus: number }>();
  for (const item of items) {
    const def = DEFS.get(item.defId);
    if (!item.equipped || !def) continue;
    const bonus = def.effect?.xpBonus ?? 1;
    const current = kept.get(def.slot);
    if (!current || bonus >= current.bonus) kept.set(def.slot, { id: item.id, bonus });
  }
  const keptIds = new Set([...kept.values()].map((k) => k.id));
  return items.map((i) => (i.equipped && !keptIds.has(i.id) ? { ...i, equipped: false } : i));
}
