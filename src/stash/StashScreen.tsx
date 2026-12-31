import { useEffect, useState } from "react";
import { ITEMS } from "../data/items";
import { getCapsBalance, listInventoryItems, setItemEquipped, tradeItem } from "../db/adapter";
import { generateId } from "../lib/id";
import { applyEquippedTheme } from "../loot/applyEquippedTheme";
import { REROLL_COST, rollReplacement } from "../loot/reroll";
import type { InventoryItem, ItemDef, ItemTier } from "../loot/types";

const TIER_ORDER: ItemTier[] = ["Relic", "Rare", "Marked", "Common"];

const buttonClass = "chrome-label border border-current px-2 py-1 disabled:opacity-40";

type Entry = { inv: InventoryItem; def: ItemDef };

export function StashScreen() {
  const [items, setItems] = useState<InventoryItem[] | null>(null);

  const [caps, setCaps] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const [inventory, balance] = await Promise.all([listInventoryItems(), getCapsBalance()]);
    setItems(inventory);
    setCaps(balance);
  }

  useEffect(() => {
    void refresh();
  }, []);

  if (items === null) {
    return (
      <div className="chrome chrome-label min-h-screen px-8 py-10 text-sm">Loading stash…</div>
    );
  }

  async function toggleEquipped(item: InventoryItem) {
    setConfirmingId(null);
    setMessage(null);
    await setItemEquipped(item.id, !item.equipped);
    await applyEquippedTheme();
    await refresh();
  }

  async function reroll({ inv, def }: Entry) {
    setBusy(true);
    setMessage(null);
    try {
      const next = rollReplacement(def.id);
      const traded =
        next !== null &&
        (await tradeItem(
          inv.id,
          { id: generateId(), defId: next.id },
          REROLL_COST,
          new Date().toISOString(),
        ));
      setMessage(
        traded
          ? `${def.name} traded. Received: ${next.name} (${next.tier}).`
          : "Trade not made. Nothing was spent.",
      );
    } catch (err) {
      console.error(err);
      setMessage("TRADE FAILED — nothing was spent.");
    } finally {
      await refresh();
      setConfirmingId(null);
      setBusy(false);
    }
  }

  const grouped = TIER_ORDER.map((tier) => ({
    tier,
    entries: items
      .map((inv): Entry | null => {
        const def = ITEMS.find((d) => d.id === inv.defId);
        return def ? { inv, def } : null;
      })
      .filter((e): e is Entry => e !== null && e.def.tier === tier),
  })).filter((g) => g.entries.length > 0);

  return (
    <div className="chrome min-h-screen px-8 py-10 text-sm">
      <h1 className="chrome-label mb-6 text-lg" style={{ color: "var(--amber)" }}>
        Stash
      </h1>

      {items.length === 0 ? (
        <p className="chrome-label" style={{ color: "var(--phosphor-dim)" }}>
          STASH EMPTY — complete a chapter to pull a drop
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          <p style={{ color: "var(--phosphor-dim)" }}>
            One item per slot. Equipping another swaps it out. A reroll trades an unequipped item and{" "}
            {REROLL_COST} caps for a random different one.
          </p>
          <div className="sticky top-0 py-2" style={{ background: "var(--vault)" }}>
            <div className="chrome-label" style={{ color: "var(--amber)" }}>
              {caps} CAPS
            </div>
            <p role="status">{message}</p>
          </div>
          {grouped.map(({ tier, entries }) => (
            <section key={tier}>
              <h2 className="chrome-label mb-3" style={{ color: "var(--amber)" }}>
                {tier}
              </h2>
              <ul className="flex flex-col gap-2">
                {entries.map(({ inv, def }) => (
                  <li key={inv.id} className="flex flex-wrap items-center gap-3">
                    <span className="chrome-label w-48 shrink-0">
                      {def.name}
                      <span className="block text-xs" style={{ color: "var(--phosphor-dim)" }}>
                        {def.slot.replace("-", " ")}
                      </span>
                    </span>
                    <span className="min-w-48 flex-1">
                      <span style={{ color: "var(--phosphor-dim)" }}>{def.flavor}</span>
                      {def.effect && (
                        <span className="chrome-label ml-2" style={{ color: "var(--amber)" }}>
                          +{Math.round((def.effect.xpBonus - 1) * 100)}% XP WHILE EQUIPPED
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={busy}
                        onClick={() => void toggleEquipped(inv)}
                      >
                        {inv.equipped ? "Unequip" : "Equip"}
                      </button>
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={busy || inv.equipped || caps < REROLL_COST}
                        onClick={() => {
                          setMessage(null);
                          setConfirmingId(inv.id);
                        }}
                      >
                        Reroll
                      </button>
                    </span>
                    {confirmingId === inv.id && (
                      <div
                        role="group"
                        aria-label={`Confirm reroll of ${def.name}`}
                        className="w-full border border-current p-3"
                      >
                        <p className="mb-2" style={{ color: "var(--amber)" }}>
                          Trade {def.name} and {REROLL_COST} caps for a random item? It can be of any
                          tier, lower ones included. This cannot be undone.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className={buttonClass}
                            disabled={busy}
                            onClick={() => void reroll({ inv, def })}
                          >
                            Trade
                          </button>
                          <button
                            type="button"
                            className={buttonClass}
                            disabled={busy}
                            onClick={() => setConfirmingId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
