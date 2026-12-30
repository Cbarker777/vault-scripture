import { describe, expect, it } from "vitest";
import { pendingPerkPick } from "./pendingPick";
import { PERKS } from "./perks";
import type { PerkId, SelectedPerk } from "./types";

function chosen(level: number, perkId: PerkId): SelectedPerk {
  return { level, perkId, selectedAt: "2026-01-01T00:00:00.000Z" };
}

describe("pendingPerkPick", () => {
  it("owes nothing at level 1", () => {
    expect(pendingPerkPick(1, [])).toBeNull();
  });

  it("owes a pick for a level with no perk, offering only finished perks", () => {
    const pick = pendingPerkPick(2, []);
    expect(pick?.level).toBe(2);
    expect(pick?.available.map((p) => p.id)).toEqual(["night-shift", "lectionary"]);
  });

  it("owes nothing once every level has its perk", () => {
    expect(pendingPerkPick(3, [chosen(2, "night-shift"), chosen(3, "lectionary")])).toBeNull();
  });

  it("finds a level that was skipped earlier, lowest first, without offering owned perks", () => {
    const pick = pendingPerkPick(5, [chosen(3, "night-shift")]);
    expect(pick?.level).toBe(2);
    expect(pick?.available.map((p) => p.id)).not.toContain("night-shift");
    expect(pendingPerkPick(5, [chosen(2, "marginalia"), chosen(3, "night-shift")])?.level).toBe(4);
  });

  it("does not refund a pick already spent on an unfinished perk", () => {
    expect(pendingPerkPick(2, [chosen(2, "cartographer")])).toBeNull();
  });

  it("offers nothing once both finished perks are owned, even with levels unclaimed", () => {
    expect(pendingPerkPick(9, [chosen(2, "night-shift"), chosen(3, "lectionary")])).toBeNull();
  });

  it("owes nothing when every perk is owned, however high the level", () => {
    const all = PERKS.map((p, i) => chosen(i + 2, p.id));
    expect(pendingPerkPick(20, all)).toBeNull();
  });
});
