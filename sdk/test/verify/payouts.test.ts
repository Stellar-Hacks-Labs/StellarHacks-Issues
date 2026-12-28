import { describe, expect, it } from "vitest";

import { checkPayouts, recomputePayouts, splitByWeight, splitEvenly } from "../../src/verify/payouts.js";
import { recomputeRankings } from "../../src/verify/ranking.js";
import { loadReference } from "./fixtures.js";

describe("payouts follow the prize table and even shares", () => {
  it("matches the reference payout amounts and shares", async () => {
    const loaded = await loadReference();
    const rankings = recomputeRankings({
      constitution: loaded.constitution,
      projects: loaded.projects,
      topVotes: loaded.topVotes,
    });

    const expected = recomputePayouts(loaded.constitution, rankings, loaded.payouts);
    expect(expected.find((row) => row.track === "payments" && row.rank === 1)?.amount).toBe(5000n);

    const checks = checkPayouts(loaded.constitution, rankings, loaded.payouts);
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("gives remainder units to the earliest members", () => {
    expect(splitEvenly(5_000n, 3)).toEqual([1667n, 1667n, 1666n]);
  });

  /* The same four numbers the contract's own payout tests reach, in
     `contracts/hackathon-core/src/test/shares.rs`. */
  it("divides an agreed split the way the vault does", () => {
    expect(splitByWeight(5_000n, [5_000, 3_000, 2_000])).toEqual([2_500n, 1_500n, 1_000n]);
    expect(splitByWeight(5_000n, [0, 3_333, 6_667])).toEqual([0n, 1_667n, 3_333n]);
    expect(splitByWeight(5_000n, [5_000, 2_000])).toEqual([3_572n, 1_428n]);
    expect(() => splitByWeight(5_000n, [0, 0])).toThrow("at least one member");
  });

  it("reports a page that ignored the split a team agreed on", async () => {
    const loaded = await loadReference();
    const rankings = recomputeRankings({
      constitution: loaded.constitution,
      projects: loaded.projects,
      topVotes: loaded.topVotes,
    });
    const winner = rankings["payments"]!.find((row) => row.rank === 1)!.team;
    const snapshot = (shares: bigint[]) => ({
      teams: [{ id: winner, members: ["A", "B"], split: [7_000, 3_000] }],
      payouts: [{ track: "payments", rank: 1, amount: 5_000n, shares }],
    });
    const verdict = (shares: bigint[]) =>
      checkPayouts(loaded.constitution, rankings, snapshot(shares)).find(
        (check) => check.name === "payouts.payments:1.shares",
      )?.ok;

    expect(verdict([3_500n, 1_500n])).toBe(true);
    expect(verdict([2_500n, 2_500n])).toBe(false);
  });
});
