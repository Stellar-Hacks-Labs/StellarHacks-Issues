import { describe, expect, it } from "vitest";

import {
  moveRank,
  nextVoteCost,
  quadraticChoices,
  quadraticCost,
  quadraticFits,
  quadraticSpent,
  rankedChoices,
} from "./vote";

describe("ranked ballots", () => {
  it("spells a shortlist as team-ascending ranks the contract will hash", () => {
    expect(rankedChoices([5, 2, 4])).toEqual([
      { team: 2, weight: 2 },
      { team: 4, weight: 3 },
      { team: 5, weight: 1 },
    ]);
  });

  it("moves a project up and down without dropping the rest of the ranking", () => {
    expect(moveRank([1, 2, 3], 3, -1)).toEqual([1, 3, 2]);
    expect(moveRank([1, 2, 3], 1, 1)).toEqual([2, 1, 3]);
    expect(moveRank([1, 2, 3], 1, -1)).toEqual([1, 2, 3]);
  });
});

describe("quadratic ballots", () => {
  it("costs votes as their square and prices the next vote", () => {
    expect(quadraticCost(3)).toBe(9);
    expect(nextVoteCost(0)).toBe(1);
    expect(nextVoteCost(2)).toBe(5);
    expect(quadraticSpent({ 1: 3, 2: 1 })).toBe(10);
  });

  it("refuses a placement whose squared costs exceed the budget", () => {
    expect(quadraticFits({ 1: 3, 2: 1 }, 10)).toBe(true);
    expect(quadraticFits({ 1: 3, 2: 2 }, 10)).toBe(false);
  });

  it("spells votes as team-ascending weights the contract will hash", () => {
    expect(quadraticChoices({ 5: 1, 2: 3 })).toEqual([
      { team: 2, weight: 3 },
      { team: 5, weight: 1 },
    ]);
  });
});
