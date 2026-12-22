import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  bordaPoints,
  checkBallotTallies,
  quadraticCost,
  quadraticFits,
  tallyBallots,
  tallyDelegatedBallots,
} from "../../src/verify/ballots.js";
import { loadReference } from "./fixtures.js";

describe("ballot tallies recount from disclosures", () => {
  it("reaches the published weights and top count", async () => {
    const loaded = await loadReference();
    const tally = tallyBallots(loaded.disclosures);

    expect(tally.weights).toEqual(loaded.voteWeights);
    expect(tally.topVotes).toBe(loaded.topVotes);

    const checks = checkBallotTallies(
      loaded.disclosures,
      loaded.voteWeights,
      loaded.constitution,
    );
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("flags a weight the disclosure does not support", async () => {
    const loaded = await loadReference();
    const checks = checkBallotTallies(loaded.disclosures, { 1: 99, 2: 7 }, loaded.constitution);

    expect(checks.some((check) => !check.ok)).toBe(true);
  });

  it("recounts ranked ballots to the Borda totals the contract publishes", () => {
    const path = join(import.meta.dirname, "..", "..", "..", "fixtures", "ranked-borda.txt");
    const lines = readFileSync(path, "utf8").trim().split("\n");
    const maxRanks = Number(lines[0]!.split("=")[1]);
    const ballots = lines
      .filter((line) => line.startsWith("ballot "))
      .map((line) => {
        const fields = line.split(" ").slice(1);
        const choices = [];
        for (let i = 0; i < fields.length; i += 2) {
          choices.push({
            team: Number(fields[i]!.split("=")[1]),
            weight: Number(fields[i + 1]!.split("=")[1]),
          });
        }
        return { voter: "G", choices };
      });
    const expected: Record<number, number> = {};
    for (const line of lines.filter((entry) => entry.startsWith("weight "))) {
      const team = Number(line.split(" ")[1]!.split("=")[1]);
      expected[team] = Number(line.split(" ")[2]!.split("=")[1]);
    }
    const top = Number(lines.find((line) => line.startsWith("top_weight="))!.split("=")[1]);

    const tally = tallyBallots(
      { scorecards: [], ballots },
      {
        vote: { method: 1, max_choices: maxRanks },
      } as never,
    );

    expect(tally.weights).toEqual(expected);
    expect(tally.topVotes).toBe(top);
    expect(bordaPoints(1, 3)).toBe(3);
    expect(bordaPoints(3, 3)).toBe(1);
  });

  it("adds delegated weight and drops a delegator who belongs to the project", () => {
    const tally = tallyDelegatedBallots(
      {
        scorecards: [],
        ballots: [{ voter: "delegate", choices: [{ team: 1, weight: 10 }] }],
      },
      [
        { voter: "outsider", delegate: "delegate" },
        { voter: "member", delegate: "delegate" },
      ],
      { member: [1], delegate: [], outsider: [] },
    );

    // Delegate 10 + outsider 10; the member's weight cannot land on their own project.
    expect(tally.weights).toEqual({ 1: 20 });
    expect(tally.topVotes).toBe(20);
  });

  it("costs quadratic votes as their square and refuses a ballot over budget", () => {
    expect(quadraticCost(1)).toBe(1);
    expect(quadraticCost(3)).toBe(9);
    expect(quadraticFits([{ weight: 3 }], 10)).toBe(true);
    expect(quadraticFits([{ weight: 3 }, { weight: 2 }], 10)).toBe(false);
    expect(quadraticFits([{ weight: 3 }, { weight: 1 }], 10)).toBe(true);
  });

  it("recounts quadratic ballots as the votes, not the credits", () => {
    const tally = tallyBallots(
      {
        scorecards: [],
        ballots: [
          { voter: "G1", choices: [{ team: 1, weight: 3 }] },
          { voter: "G2", choices: [{ team: 1, weight: 1 }, { team: 2, weight: 1 }] },
        ],
      },
      { vote: { method: 2, max_choices: 3, power: 10 } } as never,
    );

    expect(tally.weights).toEqual({ 1: 4, 2: 1 });
    expect(tally.topVotes).toBe(4);
  });
});
