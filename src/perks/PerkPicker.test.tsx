import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { xpForLevel } from "../progression/level";
import { useGameEventsStore } from "../store/gameEvents";
import { PerkPicker } from "./PerkPicker";
import type { PerkId, SelectedPerk } from "./types";

// Stands in for the saved database, which outlives any one app session.
const { saved, selectPerk } = vi.hoisted(() => {
  const saved = { xp: 0, perks: [] as SelectedPerk[] };
  return {
    saved,
    selectPerk: vi.fn((level: number, perkId: PerkId, selectedAt: string) => {
      saved.perks.push({ level, perkId, selectedAt });
      return Promise.resolve();
    }),
  };
});
vi.mock("../db/adapter", () => ({
  selectPerk,
  listSelectedPerks: () => Promise.resolve([...saved.perks]),
  listReadingSessions: () => Promise.resolve([{ xpAwarded: saved.xp }]),
}));

async function openApp() {
  useGameEventsStore.setState({ perkPick: null });
  render(<PerkPicker />);
  await act(() => useGameEventsStore.getState().refreshPerkPick());
}

describe("PerkPicker", () => {
  beforeEach(() => {
    saved.xp = xpForLevel(1);
    saved.perks = [];
    selectPerk.mockClear();
  });
  afterEach(cleanup);

  it("offers an unclaimed pick again after the app is closed, and stops once chosen", async () => {
    await openApp();
    expect(screen.getByText(/Level 2 — choose a perk/)).toBeTruthy();

    cleanup();
    await openApp();
    await act(async () => {
      fireEvent.click(screen.getByText("Night Shift"));
    });
    expect(selectPerk).toHaveBeenCalledWith(2, "night-shift", expect.any(String));
    expect(screen.queryByText(/choose a perk/)).toBeNull();

    cleanup();
    await openApp();
    expect(screen.queryByText(/choose a perk/)).toBeNull();
  });

  it("goes straight on to the next owed level with working buttons", async () => {
    saved.xp = xpForLevel(1) + xpForLevel(2);
    await openApp();
    await act(async () => {
      fireEvent.click(screen.getByText("Night Shift"));
    });
    expect(screen.getByText(/Level 3 — choose a perk/)).toBeTruthy();
    expect(screen.queryByText("Night Shift")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByText("Lectionary"));
    });
    expect(saved.perks.map((p) => p.level)).toEqual([2, 3]);
    expect(screen.queryByText(/choose a perk/)).toBeNull();
  });

  it("keeps the pick open and usable when saving it fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    selectPerk.mockRejectedValueOnce(new Error("disk full"));
    await openApp();
    await act(async () => {
      fireEvent.click(screen.getByText("Night Shift"));
    });
    expect(screen.getByRole("alert").textContent).toContain("not saved");
    await act(async () => {
      fireEvent.click(screen.getByText("Night Shift"));
    });
    expect(saved.perks).toHaveLength(1);
  });
});
