/**
 * How a team divides what it wins, read from the contract that pays it.
 *
 * Equal unless every member signed something else. Nothing here decides
 * anything: the contract counts the signatures and refuses a change after the
 * submission deadline, and this puts what it recorded in front of people.
 */

const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

/** What the parts of a proposed split have to add up to. */
export const WHOLE_BPS = 10_000;

export interface Share {
  member: string;
  bps: number;
}

export interface Agreed {
  proposal: number;
  /** Seconds since the epoch. */
  agreedAt: number;
  shares: Share[];
}

export interface Proposal {
  id: number;
  proposer: string;
  shares: Share[];
  /** Seconds since the epoch, and the last second still counts. */
  expiresAt: number;
  approvals: string[];
}

export interface TeamSplit {
  /** Null while the team shares equally. */
  agreed: Agreed | null;
  /** The split being signed, expired or not. */
  proposal: Proposal | null;
}

function sharesFrom(raw: unknown): Share[] {
  return Array.isArray(raw)
    ? raw.map((entry: { member?: unknown; bps?: unknown }) => ({
        member: String(entry.member),
        bps: Number(entry.bps),
      }))
    : [];
}

export function agreedFrom(raw: unknown): Agreed | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  const split = raw as Record<string, unknown>;

  return {
    proposal: Number(split["proposal"]),
    agreedAt: Number(split["agreed_at"]),
    shares: sharesFrom(split["shares"]),
  };
}

export function proposalFrom(raw: unknown): Proposal | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  const proposal = raw as Record<string, unknown>;

  return {
    id: Number(proposal["id"]),
    proposer: String(proposal["proposer"]),
    shares: sharesFrom(proposal["shares"]),
    expiresAt: Number(proposal["expires_at"]),
    approvals: Array.isArray(proposal["approvals"]) ? proposal["approvals"].map(String) : [],
  };
}

/** The proposal, if somebody can still sign it. */
export function openProposal(split: TeamSplit, nowSeconds: number): Proposal | null {
  return split.proposal !== null && nowSeconds <= split.proposal.expiresAt ? split.proposal : null;
}

/** Who has not signed yet, in roster order. */
export function waitingOn(proposal: Proposal): string[] {
  return proposal.shares
    .map((share) => share.member)
    .filter((member) => !proposal.approvals.includes(member));
}

/**
 * Each part as a percentage of what is actually shared out.
 *
 * Measured against the sum rather than against ten thousand, because somebody
 * who left took their part with them and the contract divides by what remains.
 */
export function percentages(shares: Share[]): { member: string; percent: string }[] {
  const whole = shares.reduce((sum, share) => sum + share.bps, 0);

  return shares.map((share) => ({
    member: share.member,
    percent: whole === 0 ? "0%" : `${Number(((share.bps * 100) / whole).toFixed(2))}%`,
  }));
}

/**
 * What somebody typed, as basis points, or the reason it cannot be sent.
 *
 * Read digit by digit rather than multiplied as a float: 14.35 times a hundred
 * is 1434.9999999999998, and a split that is one basis point short is refused.
 */
export function sharesFromPercent(
  members: string[],
  typed: string[],
): { shares: Share[] } | { why: string } {
  const shares: Share[] = [];

  for (const [index, member] of members.entries()) {
    const found = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec((typed[index] ?? "").trim());

    if (found === null) {
      return { why: "Each share is a percentage with at most two decimals." };
    }

    shares.push({ member, bps: Number(found[1]) * 100 + Number((found[2] ?? "").padEnd(2, "0")) });
  }

  const total = shares.reduce((sum, share) => sum + share.bps, 0);

  return total === WHOLE_BPS
    ? { shares }
    : { why: `The shares add up to ${total / 100}%, and they have to add up to 100%.` };
}

/** An equal split in basis points, with what does not divide going to the first members. */
export function evenPercent(size: number): string[] {
  const base = Math.floor(WHOLE_BPS / size);

  return Array.from({ length: size }, (_, index) =>
    String((base + (index < WHOLE_BPS % size ? 1 : 0)) / 100),
  );
}

/**
 * What one team agreed and what it is still signing.
 *
 * Null when the contract could not be asked, which is not the same as "equal"
 * and must not be shown as it. An event deployed before splits existed answers
 * that it has no such function, and that one does mean equal.
 */
export async function splitOf(contractId: string, team: number): Promise<TeamSplit | null> {
  if (rpcUrl === undefined || passphrase === undefined) {
    return null;
  }

  const [{ Account, Contract, TransactionBuilder, BASE_FEE, nativeToScVal, scValToNative }, rpc] =
    await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);

  const server = new rpc.Server(rpcUrl);

  async function ask(method: string): Promise<unknown> {
    const tx = new TransactionBuilder(
      new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"),
      { fee: BASE_FEE, networkPassphrase: passphrase },
    )
      .addOperation(new Contract(contractId).call(method, nativeToScVal(team, { type: "u32" })))
      .setTimeout(30)
      .build();
    const simulated = await server.simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated)) {
      if (/non-existent contract function/i.test(simulated.error)) {
        return null;
      }

      throw new Error(simulated.error);
    }

    return simulated.result === undefined ? null : scValToNative(simulated.result.retval);
  }

  try {
    const [agreed, proposal] = await Promise.all([ask("team_split"), ask("split_proposal")]);

    return { agreed: agreedFrom(agreed), proposal: proposalFrom(proposal) };
  } catch {
    return null;
  }
}
