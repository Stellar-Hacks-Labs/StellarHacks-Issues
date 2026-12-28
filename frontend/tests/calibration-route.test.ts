// @vitest-environment node
import { Keypair, hash } from "@stellar/stellar-sdk/base";
import { beforeEach, expect, test, vi } from "vitest";

import type { MarkRow, Round } from "../lib/calibration";
import { challengeFor } from "../lib/organizer-challenge";

/**
 * The calibration handler against an in memory store.
 *
 * The chain and the database are stood in for. The checks between them, which
 * are the reason the handler exists, are the real ones, signatures included.
 */

const contract = `C${"A".repeat(55)}`;
const [organizer, ada, ben, cem, stranger] = Array.from({ length: 5 }, () => Keypair.random());

const state = vi.hoisted(() => ({
  phase: 3 as number | null,
  user: "account" as string | null,
  linked: [] as string[],
  round: null as Round | null,
  rows: [] as MarkRow[],
}));

vi.mock("../lib/supabase/server", () => ({
  currentUser: async () => (state.user === null ? null : { id: state.user }),
}));
vi.mock("../lib/appeals-server", () => ({ linkedAppealWallets: async () => state.linked }));
vi.mock("../lib/authority", () => ({
  organizerOf: async () => organizer!.publicKey(),
  linkedToAccount: async (address: string) => state.linked.includes(address),
  rememberLink: async (address: string) => void state.linked.push(address),
}));
vi.mock("../lib/running", () => ({ phaseOf: async () => state.phase }));
vi.mock("../lib/rules", () => ({
  rulesFor: async () => ({
    tracks: [
      { id: "payments", criteria: [{ id: "technical", weightBps: 10_000 }] },
      { id: "tooling", criteria: [{ id: "technical", weightBps: 10_000 }] },
    ],
    judgeAddresses: [ada, ben, cem].map((key) => key!.publicKey()),
    judgeTracks: [ada, ben, cem].map((key) => ({ address: key!.publicKey(), tracks: ["payments"] })),
  }),
}));
vi.mock("../lib/calibration-server", () => ({
  roundOf: async () => state.round,
  marksOf: async () => state.rows,
  openRound: async (_: string, samples: Round["samples"]) => {
    if (state.round !== null) return false;
    state.round = { samples, closed: false };
    return true;
  },
  fileMarks: async (_: string, row: MarkRow) => {
    state.rows = [
      ...state.rows.filter((old) => old.judge !== row.judge || old.sample !== row.sample),
      row,
    ];
  },
  closeRound: async () => void (state.round = { ...state.round!, closed: true }),
  discardRound: async () => {
    state.round = null;
    state.rows = [];
  },
}));

const { GET, POST } = await import("../app/api/calibration/route");
const outside = vi.fn();

const samples = [
  { track: "payments", title: "Old project", url: "https://example.com" },
  { track: "tooling", title: "Another", url: "https://example.com/2" },
];

async function post(actor: Keypair, body: Record<string, unknown>) {
  const answer = await POST(
    new Request("https://site/api/calibration", {
      method: "POST",
      body: JSON.stringify({ contract, actor: actor.publicKey(), ...body }),
    }),
  );

  return { status: answer.status, said: (await answer.json()) as Record<string, unknown> };
}

async function view(reader: Keypair) {
  const answer = await GET(
    new Request(`https://site/api/calibration?contract=${contract}&address=${reader.publicKey()}`),
  );

  return ((await answer.json()) as { round: Record<string, unknown> }).round;
}

function signed(key: Keypair, purpose: "metadata" | "calibration") {
  const issuedAt = Math.floor(Date.now() / 1000);
  const message = challengeFor(contract, "account", issuedAt, purpose);
  const digest = hash(Buffer.from(`Stellar Signed Message:\n${message}`, "utf8"));

  return { issuedAt, signature: Buffer.from(key.sign(Buffer.from(digest))).toString("hex") };
}

const mark = (technical: number, sample = 0) => ({ action: "mark", sample, marks: { technical } });

beforeEach(() => {
  Object.assign(state, {
    phase: 3,
    user: "account",
    linked: [organizer, ada, ben, cem].map((key) => key!.publicKey()),
    round: null,
    rows: [],
  });
  outside.mockReset();
  vi.stubGlobal("fetch", outside);
});

test("a whole round shows judges the spread only after it is closed", async () => {
  expect((await post(organizer!, { action: "open", samples })).status).toBe(200);

  for (const [key, technical] of [[ada, 80], [ben, 60], [cem, 40]] as const) {
    expect((await post(key!, mark(technical))).status).toBe(200);
  }

  expect(await view(ada!)).toMatchObject({ open: true, marked: [3, 0], spreads: null });
  expect((await post(organizer!, { action: "close" })).status).toBe(200);
  expect(await view(ada!)).toMatchObject({
    open: false,
    mine: { 0: { technical: 80 } },
    spreads: [[{ criterion: "technical", average: 60, apart: 15 }], null],
  });
  expect((await post(ada!, mark(10))).status).toBe(409);

  /* No collection service, no indexer: a practice mark goes to its own store. */
  expect(outside).not.toHaveBeenCalled();
});

test("nothing can be written once judging has opened", async () => {
  await post(organizer!, { action: "open", samples });
  state.phase = 4;

  for (const body of [mark(50), { action: "close" }, { action: "discard" }]) {
    expect((await post(body.action === "mark" ? ada! : organizer!, body)).status).toBe(409);
  }

  expect(state.rows).toEqual([]);
});

test("only the organizer runs the round and only a judge of the track marks it", async () => {
  state.linked.push(stranger!.publicKey());

  expect((await post(ada!, { action: "open", samples })).status).toBe(403);
  expect((await post(organizer!, { action: "open", samples })).status).toBe(200);
  expect((await post(organizer!, { action: "open", samples })).status).toBe(409);
  expect((await post(stranger!, mark(50))).status).toBe(403);
  expect((await post(organizer!, mark(50))).status).toBe(403);
  expect((await post(ada!, mark(50, 1))).status).toBe(403);
  expect((await post(ada!, mark(50, 9))).status).toBe(400);
  expect(state.rows).toEqual([]);
});

test("a wallet nobody has proved needs a signature made for calibration", async () => {
  await post(organizer!, { action: "open", samples });
  state.linked = [];

  expect(await post(ada!, mark(50))).toMatchObject({ status: 403, said: { prove: true } });
  expect((await post(ada!, { ...mark(50), ...signed(ben!, "calibration") })).status).toBe(403);
  expect((await post(ada!, { ...mark(50), ...signed(ada!, "metadata") })).status).toBe(403);
  expect((await post(ada!, { ...mark(50), ...signed(ada!, "calibration") })).status).toBe(200);
  expect(state.linked).toEqual([ada!.publicKey()]);
});

test("a reader who has not proved a wallet gets no marks and no spread", async () => {
  await post(organizer!, { action: "open", samples });
  for (const key of [ada, ben, cem]) await post(key!, mark(70));
  await post(organizer!, { action: "close" });
  state.linked = [];

  expect(await view(ada!)).toMatchObject({ mine: {}, spreads: null });

  state.user = null;
  expect((await post(ada!, mark(50))).status).toBe(401);
});
