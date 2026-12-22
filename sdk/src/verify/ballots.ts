import type { Constitution } from "hackathon-core";

import { compareCheck, type Check } from "./compare.js";
import type { Disclosures } from "./disclosures.js";

/**
 * Recount community ballots from disclosures.
 *
 * The sealed tally is the weight per team. Recomputing it from every disclosed
 * ballot is what makes the community share of the ranking auditable without
 * trusting the page that shows the totals.
 */

export interface BallotTally {
  /** Weight per team id. */
  weights: Record<number, number>;
  /** Highest weight any team reached; drives communityScore. */
  topVotes: number;
}

/**
 * Borda points for one rank on a ballot that may name `maxRanks` projects.
 *
 * First place is worth `maxRanks`, last place on a full ballot is worth one,
 * and a rank outside that range is worth nothing. The contract uses the same
 * arithmetic, so a recount of ranked ballots lands on the published weights.
 */
export function bordaPoints(rank: number, maxRanks: number): number {
  if (rank < 1 || rank > maxRanks) {
    return 0;
  }

  return maxRanks - rank + 1;
}

/**
 * Credits spent by casting `votes` for one project.
 *
 * Cost is `votes²`. The contract uses the same arithmetic, so a client can
 * refuse a ballot that would exceed the frozen budget before it is sealed.
 */
export function quadraticCost(votes: number): number {
  return votes * votes;
}

/**
 * Whether a quadratic ballot stays inside `budget`.
 *
 * Leftover credits are allowed. A negative or non-integer vote count is not
 * a ballot this method can cost.
 */
export function quadraticFits(
  choices: readonly { weight: number }[],
  budget: number,
): boolean {
  let spent = 0;
  for (const choice of choices) {
    if (!Number.isInteger(choice.weight) || choice.weight <= 0) {
      return false;
    }
    spent += quadraticCost(choice.weight);
    if (spent > budget) {
      return false;
    }
  }
  return choices.length > 0;
}

function rankedMethod(constitution?: Constitution): boolean {
  if (constitution === undefined) {
    return false;
  }

  const method = constitution.vote.method as unknown;
  return (
    method === 1 ||
    method === "Ranked" ||
    (typeof method === "object" &&
      method !== null &&
      (method as { tag?: string }).tag === "Ranked")
  );
}

export function tallyBallots(disclosures: Disclosures, constitution?: Constitution): BallotTally {
  const weights: Record<number, number> = {};
  const ranked = rankedMethod(constitution);
  const maxRanks = constitution?.vote.max_choices ?? 0;

  for (const ballot of disclosures.ballots) {
    for (const choice of ballot.choices) {
      const add = ranked ? bordaPoints(choice.weight, maxRanks) : choice.weight;
      weights[choice.team] = (weights[choice.team] ?? 0) + add;
    }
  }

  const topVotes = Object.values(weights).reduce((max, weight) => Math.max(max, weight), 0);

  return { weights, topVotes };
}

/**
 * Compare a recount against the published per-team weights.
 *
 * `published` is keyed by team id the same way the contract's `vote_weight`
 * answers are. Teams with no votes may be omitted; both sides treat missing as
 * zero so a sparse map still compares cleanly.
 */
export function checkBallotTallies(
  disclosures: Disclosures,
  published: Record<number, number>,
  constitution?: Constitution,
): Check[] {
  const derived = tallyBallots(disclosures, constitution);
  const teams = new Set([
    ...Object.keys(derived.weights).map(Number),
    ...Object.keys(published).map(Number),
  ]);

  const checks: Check[] = [];

  for (const team of [...teams].sort((a, b) => a - b)) {
    checks.push(
      compareCheck(
        `ballots.weight.${team}`,
        derived.weights[team] ?? 0,
        published[team] ?? 0,
      ),
    );
  }

  checks.push(compareCheck("ballots.topVotes", derived.topVotes, maxPublished(published)));

  return checks;
}

function maxPublished(published: Record<number, number>): number {
  return Object.values(published).reduce((max, weight) => Math.max(max, weight), 0);
}
