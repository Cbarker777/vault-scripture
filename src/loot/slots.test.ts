import { describe, expect, it } from "vitest";
import { idsInSameSlot, onePerSlot } from "./slots";
import type { InventoryItem } from "./types";
import { equippedXpMultiplier } from "./xpBonus";

function inv(id: string, defId: string, equipped = true): InventoryItem {
  return { id, defId, acquiredAt: "2026-01-01T00:00:00.000Z", equipped };
}
const equippedIds = (items: InventoryItem[]) => items.filter((i) => i.equipped).map((i) => i.id);

describe("onePerSlot", () => {
  it("counts only one of several equipped duplicates, so XP bonuses cannot stack", () => {
    const items = onePerSlot([inv("a", "holotape-hum"), inv("b", "holotape-hum")]);
    expect(items).toHaveLength(2);
    expect(equippedIds(items)).toHaveLength(1);
    expect(equippedXpMultiplier(items)).toBeCloseTo(1.1);
  });

  it("keeps the item with the XP bonus over one without, in either order", () => {
    const hum = inv("hum", "holotape-hum");
    const chime = inv("chime", "holotape-chime");
    expect(equippedIds(onePerSlot([hum, chime]))).toEqual(["hum"]);
    expect(equippedIds(onePerSlot([chime, hum]))).toEqual(["hum"]);
  });

  it("keeps the theme that was already showing: the last one in the list", () => {
    const items = [inv("a", "theme-amber-warning"), inv("b", "theme-cold-blue")];
    expect(equippedIds(onePerSlot(items))).toEqual(["b"]);
  });

  it("leaves items in different slots and unequipped items alone", () => {
    const items = [
      inv("a", "holotape-hum"),
      inv("b", "theme-cold-blue"),
      inv("c", "bookmark-brass", false),
    ];
    expect(onePerSlot(items)).toEqual(items);
  });
});

describe("idsInSameSlot", () => {
  it("finds every item sharing the slot, duplicates included", () => {
    const items = [
      inv("a", "holotape-hum"),
      inv("b", "holotape-hum"),
      inv("c", "holotape-chime"),
      inv("d", "bookmark-brass"),
    ];
    expect(idsInSameSlot(items, "a")).toEqual(["a", "b", "c"]);
  });

  it("falls back to the item itself when its definition is unknown", () => {
    expect(idsInSameSlot([inv("a", "gone")], "a")).toEqual(["a"]);
  });
});
