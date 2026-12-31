import { ITEMS } from "../data/items";
import { rollItem } from "./roll";
import type { ItemDef } from "./types";

export const REROLL_COST = 25;

// Normal drop odds, but never the item being traded in: paying to get the
// same thing back would make the trade worthless.
export function rollReplacement(tradedDefId: string, random?: () => number): ItemDef | null {
  return rollItem(
    ITEMS.filter((i) => i.id !== tradedDefId),
    { random },
  );
}
