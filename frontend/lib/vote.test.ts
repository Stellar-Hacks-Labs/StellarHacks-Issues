import { describe, expect, it } from "vitest";

import { moveRank, rankedChoices } from "./vote";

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
