import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { reviewed, templateOf } from "./template";
import { createArgs, OPEN_TO_SPONSORS, type Draft } from "./constitution";
import type { Rules } from "./rules";

const source = {
  tracks: [{ id: "Tech", criteria: [{ id: "Quality", weightBps: 10000 }], noAwardAllowed: true }],
  judgeQuorum: 1, judgeAddresses: ["old judge"], missingJudgeFallback: { kind: "exclude" },
  tiers: [{ rank: 1, amount: BigInt(200) }], schedule: { registrationOpens: 10 },
  extensions: { times: 1, seconds: 86400 }, sponsorship: { topUps: false, maxNewTracks: 0 },
  metadataHash: "old hash", maxTeamSize: 3, multiTeamAllowed: false,
} as unknown as Rules;

it("copies only reusable fields and never aliases the source", () => {
  const draft = templateOf(source);
  expect(draft.tracks[0]?.prizes[0]?.amount).toBe("");
  expect(draft).not.toHaveProperty("judgeAddresses");
  expect(draft).not.toHaveProperty("schedule");
  expect(draft).not.toHaveProperty("metadataHash");
  draft.tracks[0]!.criteria[0]!.weightBps = 5;
  expect(source.tracks[0]!.criteria[0]!.weightBps).toBe(10000);
});

it("requires review again for different dates, prizes or organizer", () => {
  expect(reviewed("date1:50", null, "a", "a")).toBe(false);
  expect(reviewed("date1:50", "date1:50", "a", "a")).toBe(true);
  expect(reviewed("date2:50", "date1:50", "a", "a")).toBe(false);
  expect(reviewed("date1:51", "date1:50", "a", "a")).toBe(false);
  expect(reviewed("date1:50", "date1:50", "a", "b")).toBe(false);
});

it("recomputes the constitution digest independently from the source dates", async () => {
  const owner = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
  const draft: Draft = {
    tracks: templateOf(source).tracks, judges: [{ address: owner, tracks: [] }],
    judgeQuorum: 1, missingJudgeFallback: { kind: "exclude" }, visibility: 0, communityBps: 0,
    metadataHash: new Uint8Array(32), prizeAsset: "CAGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAZTCD",
    schedule: { registrationOpensAt: 10, registrationClosesAt: 20, submissionOpensAt: 10,
      submissionClosesAt: 30, screeningClosesAt: 40, judgingClosesAt: 50 },
    requires: { repository: "required", demoVideo: "optional", liveUrl: "optional",
      pitchDeck: "optional", deployedContract: "optional" },
    openRegistration: true, multiTeamAllowed: false, maxTeamSize: 3, settlementDelay: 60,
    extensions: source.extensions, platformFee: { bps: 0, collector: owner }, sponsorship: OPEN_TO_SPONSORS,
  };
  draft.tracks[0]!.prizes[0]!.amount = "100";
  const digest = async () => createHash("sha256").update((await createArgs(owner, draft))[1]!.toXDR()).digest("hex");
  const first = await digest();
  draft.schedule.judgingClosesAt = 55;
  expect(await digest()).not.toBe(first);
});
