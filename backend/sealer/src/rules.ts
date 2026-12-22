import type { VoteChoice } from "@stelhacks/sdk";

import { core } from "./core.js";

/**
 * How large a ballot is at one hackathon, read from the frozen rules.
 *
 * The contract is the authority on this and refuses a ballot that does not fit,
 * but it only gets to say so at the reveal, weeks after the voter pressed send.
 * By then the ballot is sealed under a published root and there is nothing
 * anybody can do about it. So the same check runs here, on intake, where a
 * refusal is still an answer somebody can act on.
 *
 * Cached for the life of the process, which is safe in the one direction that
 * matters: these values are inside the constitution, and a constitution that
 * could be edited after the lock would make the whole product meaningless.
 */
const known = new Map<string, BallotRules>();

export interface BallotRules {
  /** The points one wallet has to place, all of which it must spend. */
  power: number;
  /** The most projects one ballot may be spread across. */
  maxChoices: number;
  /** Zero for points, one for ranked preferences, two for quadratic credits. */
  method: number;
}

export async function ballotRules(contract: string): Promise<BallotRules> {
  const held = known.get(contract);
  if (held !== undefined) {
    return held;
  }

  const read = (await core(contract).constitution()).result;

  if (!read.isOk()) {
    throw new Error(`${contract} has no readable constitution yet`);
  }

  const { vote } = read.unwrap();
  const rules = {
    power: Number(vote.power),
    maxChoices: Number(vote.max_choices),
    method: voteMethodOf(vote.method),
  };

  known.set(contract, rules);

  return rules;
}

/** Whether this ballot spends exactly what the rules hand out, no wider than
 * they allow. The shape itself — order, repeats, positive weights — is settled
 * before this is asked. */
export function fits(choices: readonly VoteChoice[], rules: BallotRules): boolean {
  if (choices.length === 0 || choices.length > rules.maxChoices) {
    return false;
  }

  if (rules.method === 1) {
    const ranks = choices.map((choice) => choice.weight).sort((left, right) => left - right);
    return ranks.every((rank, index) => rank === index + 1);
  }

  if (rules.method === 2) {
    let spent = 0;
    for (const choice of choices) {
      if (choice.weight <= 0) {
        return false;
      }
      spent += choice.weight * choice.weight;
      if (spent > rules.power) {
        return false;
      }
    }
    return true;
  }

  const spent = choices.reduce((total, choice) => total + choice.weight, 0);

  return spent === rules.power;
}

function voteMethodOf(raw: unknown): number {
  if (raw === 2 || raw === "2" || raw === "Quadratic") {
    return 2;
  }

  if (typeof raw === "object" && raw !== null && (raw as { tag?: string }).tag === "Quadratic") {
    return 2;
  }

  if (raw === 1 || raw === "1" || raw === "Ranked") {
    return 1;
  }

  if (typeof raw === "object" && raw !== null && (raw as { tag?: string }).tag === "Ranked") {
    return 1;
  }

  return Number(raw ?? 0) === 1 ? 1 : 0;
}
