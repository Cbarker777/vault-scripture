import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StashScreen } from "./StashScreen";

const { getCapsBalance, listInventoryItems, setItemEquipped, tradeItem } = vi.hoisted(() => ({
  getCapsBalance: vi.fn(),
  listInventoryItems: vi.fn(),
  setItemEquipped: vi.fn(),
  tradeItem: vi.fn(),
}));
vi.mock("../db/adapter", () => ({ getCapsBalance, listInventoryItems, setItemEquipped, tradeItem }));

const mug = { id: "m", defId: "desk-object-mug", acquiredAt: "2026-01-01", equipped: false };

async function open(caps: number, items = [mug]) {
  getCapsBalance.mockResolvedValue(caps);
  listInventoryItems.mockResolvedValue(items);
  render(<StashScreen />);
  await act(async () => {});
}
const rerollButton = () => screen.getByText<HTMLButtonElement>("Reroll");

describe("StashScreen rerolls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tradeItem.mockResolvedValue(true);
  });
  afterEach(cleanup);

  it("trades only after confirming, then names what was received", async () => {
    await open(25);
    fireEvent.click(rerollButton());
    expect(tradeItem).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByText("Trade"));
    });
    expect(tradeItem).toHaveBeenCalledWith(
      "m",
      { id: expect.any(String), defId: expect.any(String) },
      25,
      expect.any(String),
    );
    expect(screen.getByRole("status").textContent).toMatch(/^Chipped Mug traded\. Received: /);
  });

  it("does nothing on cancel", async () => {
    await open(25);
    fireEvent.click(rerollButton());
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByText("Trade")).toBeNull();
    expect(tradeItem).not.toHaveBeenCalled();
  });

  it("is unavailable when caps are short or the item is equipped", async () => {
    await open(24);
    expect(rerollButton().disabled).toBe(true);
    cleanup();
    await open(100, [{ ...mug, equipped: true }]);
    expect(rerollButton().disabled).toBe(true);
  });

  it("says nothing was spent when the trade fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    tradeItem.mockRejectedValue(new Error("disk full"));
    await open(25);
    fireEvent.click(rerollButton());
    await act(async () => {
      fireEvent.click(screen.getByText("Trade"));
    });
    expect(screen.getByRole("status").textContent).toContain("nothing was spent");
  });
});
