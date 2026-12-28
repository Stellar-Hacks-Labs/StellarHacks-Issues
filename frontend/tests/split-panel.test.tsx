import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { SplitPanel } from "../app/hackathons/[slug]/split-panel";
import { splitOf, type TeamSplit } from "../lib/split";

const send = vi.hoisted(() => vi.fn());

/* Arguments are kept as plain values, so a test can read what was signed. */
vi.mock("../lib/send", () => ({
  send,
  arg: { u32: async (v: number) => v, address: async (v: string) => v, shares: async (v: unknown) => v },
}));
vi.mock("../lib/split", async (original) => ({
  ...(await original<typeof import("../lib/split")>()),
  splitOf: vi.fn(),
}));

const ME = "GAME";
const MATE = "GAMATE";
const team = { id: 7, captain: ME, members: [ME, MATE] };

function proposed(approvals: string[], expiresIn = 3_600): TeamSplit {
  return {
    agreed: null,
    proposal: {
      id: 3,
      proposer: MATE,
      shares: [
        { member: ME, bps: 4_000 },
        { member: MATE, bps: 6_000 },
      ],
      expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
      approvals,
    },
  };
}

function show(split: TeamSplit | null) {
  vi.mocked(splitOf).mockResolvedValue(split);
  render(
    <SplitPanel contractId="C" team={team} address={ME} onRosterChange={async () => {}} />,
  );
}

beforeEach(() => {
  send.mockResolvedValue({ ok: true, hash: "h" });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("signing names the proposal that is on the screen", async () => {
  show(proposed([MATE]));
  fireEvent.click(await screen.findByRole("button", { name: "Sign this split" }));

  await waitFor(() =>
    expect(send).toHaveBeenCalledWith("C", "approve_split", [7, ME, 3], ME),
  );
});

test("somebody who signed is not asked again, and an expired proposal is not offered", async () => {
  show(proposed([MATE, ME]));
  await screen.findByText("You have signed this one.");
  cleanup();

  show(proposed([MATE], -10));
  await screen.findByText("Prize split: equal shares");
  expect(screen.queryByRole("button", { name: "Sign this split" })).toBeNull();
});

test("a split that does not add up never reaches the wallet", async () => {
  show({ agreed: null, proposal: null });
  fireEvent.click(await screen.findByRole("button", { name: "Propose a split" }));
  const [mine, theirs] = screen.getAllByRole("textbox");
  fireEvent.change(mine!, { target: { value: "70" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign and propose" }));

  await screen.findByText(/add up to 120%/);
  expect(send).not.toHaveBeenCalled();

  fireEvent.change(theirs!, { target: { value: "30" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign and propose" }));
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      "C",
      "propose_split",
      [7, ME, [{ member: ME, bps: 7_000 }, { member: MATE, bps: 3_000 }]],
      ME,
    ),
  );
});

test("a failed read is not shown as equal shares", async () => {
  show(null);
  await screen.findByText(/could not be read/);
  expect(screen.queryByText(/equal shares/)).toBeNull();
});
