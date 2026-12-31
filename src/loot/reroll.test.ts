import { describe, expect, it } from "vitest";
import { ITEMS } from "../data/items";
import { rollReplacement } from "./reroll";

describe("rollReplacement", () => {
  it("always gives an item, and never the one traded in, whatever the roll", () => {
    for (const traded of ITEMS) {
      for (let tierRoll = 0; tierRoll < 1; tierRoll += 0.01) {
        for (const itemRoll of [0, 0.5, 0.999]) {
          const rolls = [tierRoll, itemRoll];
          const item = rollReplacement(traded.id, () => rolls.shift() ?? 0);
          expect(item).not.toBeNull();
          expect(item?.id).not.toBe(traded.id);
        }
      }
    }
  });

  it("uses the normal drop odds, so a trade can go up or down in tier", () => {
    expect(rollReplacement("theme-ghost-white", () => 0)?.tier).toBe("Common");
    expect(rollReplacement("desk-object-mug", () => 0.99)?.tier).toBe("Relic");
  });
});
