import { scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { toHex } from "./hex";

export type EventRow = { name: string; payload: Record<string, unknown>; occurred_at: string };
export type Case = {
  team: number;
  openedAt: string;
  reason: string;
  evidence?: { digest: string; member: string; at: string };
  votes: { judge: string; at: string }[];
  decision?: { upheld: boolean; at: string; approvals: number };
};
function hex(value: unknown): string | null {
  return value instanceof Uint8Array && value.length === 32 ? toHex(value) : null;
}

export function indexCases(rows: EventRow[]): Case[] {
  const cases = new Map<number, Case>();
  for (const row of rows) {
    try {
      const { topics, value } = row.payload;
      if (!Array.isArray(topics) || topics.length !== 2 || typeof value !== "string") continue;
      const [kind, team] = topics.map(topic => scValToNative(xdr.ScVal.fromXdr(String(topic), "base64")));
      if (kind !== row.name || !Number.isSafeInteger(team) || team <= 0) continue;
      const fields = scValToNative(xdr.ScVal.fromXdr(value, "base64")) as Record<string, unknown>;
      if (kind === "disqualification_opened") {
        const reason = hex(fields.reason);
        if (reason) cases.set(team, { team, openedAt: row.occurred_at, reason, votes: [] });
        continue;
      }
      const item = cases.get(team);
      if (!item || item.decision) continue;
      if (kind === "appeal_submitted") {
        const digest = hex(fields.appeal);
        if (digest && typeof fields.member === "string") item.evidence = { digest, member: fields.member, at: row.occurred_at };
      } else if (kind === "disqualification_approved" && typeof fields.judge === "string") {
        item.votes.push({ judge: fields.judge, at: row.occurred_at });
      } else if (kind === "disqualification_resolved" && typeof fields.upheld === "boolean") {
        item.decision = { upheld: fields.upheld, at: row.occurred_at, approvals: Number(fields.approvals) };
      }
    } catch {
      // A malformed row is not evidence.
    }
  }
  return [...cases.values()];
}
