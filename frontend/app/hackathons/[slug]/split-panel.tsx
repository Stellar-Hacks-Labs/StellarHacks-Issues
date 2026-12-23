"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "../../components/primitives";
import { arg, send, type Arg } from "../../../lib/send";
import {
  evenPercent,
  openProposal,
  percentages,
  sharesFromPercent,
  splitOf,
  waitingOn,
  type TeamSplit,
} from "../../../lib/split";
import type { Team } from "../../../lib/teams";

/**
 * How your own team divides what it wins, and the way to change it.
 *
 * Shown only to its members, on their own card. Everybody signs for
 * themselves, one transaction each, so nobody has to be online at the same
 * moment and the contract is what notices the last signature.
 */
export function SplitPanel({
  contractId,
  team,
  address,
  onRosterChange,
}: {
  contractId: string;
  team: Team;
  address: string;
  onRosterChange: () => Promise<void>;
}) {
  const [split, setSplit] = useState<TeamSplit | null>(null);
  const [read, setRead] = useState(false);
  const [now, setNow] = useState(0);
  const [typed, setTyped] = useState<string[] | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  const reread = useCallback(async () => {
    setSplit(await splitOf(contractId, team.id));
    setNow(Math.floor(Date.now() / 1000));
    setRead(true);
  }, [contractId, team.id]);

  useEffect(() => {
    void reread();
  }, [reread, team.members.length]);

  if (!read) {
    return null;
  }

  if (split === null) {
    return (
      <p className="mt-4 border-t border-rule pt-4 text-[0.875rem] text-ink-faint">
        The prize split could not be read from the contract. Reload to try again.
      </p>
    );
  }

  const proposal = openProposal(split, now);

  async function run(method: string, args: Promise<Arg>[], done: string): Promise<boolean> {
    setBusy(true);
    setSaid(null);

    const sent = await send(contractId, method, await Promise.all(args), address);

    if (sent.ok) {
      setSaid({ ok: true, text: done });
    } else if (!sent.refused) {
      setSaid({ ok: false, text: sent.why });
    }

    await reread();
    setBusy(false);

    return sent.ok;
  }

  async function propose() {
    const parsed = sharesFromPercent(team.members, typed ?? []);

    if ("why" in parsed) {
      setSaid({ ok: false, text: parsed.why });
      return;
    }

    const sent = await run(
      "propose_split",
      [arg.u32(team.id), arg.address(address), arg.shares(parsed.shares)],
      team.members.length === 1
        ? "Recorded."
        : "Proposed, and signed by you. It takes effect once everybody else signs too.",
    );

    if (sent) {
      setTyped(null);
    }
  }

  async function leave() {
    if (
      await run("leave_team", [arg.u32(team.id), arg.address(address)], "You are off the team.")
    ) {
      await onRosterChange();
    }
  }

  return (
    <div className="mt-4 grid gap-4 border-t border-rule pt-4 text-[0.875rem]">
      <div>
        <p className="font-medium text-ink">
          {split.agreed === null ? "Prize split: equal shares" : "Prize split, signed by the team"}
        </p>

        {split.agreed !== null && (
          <Parts rows={percentages(split.agreed.shares)} address={address} />
        )}
      </div>

      {proposal !== null && (
        <div className="bg-paper-sunk p-3">
          <p className="font-medium text-ink">
            Proposed, {proposal.approvals.length} of {proposal.shares.length} signed
          </p>

          <Parts rows={percentages(proposal.shares)} address={address} />

          <p className="mt-2 text-ink-soft">
            Open until {new Date(proposal.expiresAt * 1000).toLocaleString()}. Nothing changes
            unless everybody signs before then.
          </p>

          {waitingOn(proposal).includes(address) ? (
            <Button
              size="sm"
              className="mt-3"
              disabled={busy}
              onClick={() =>
                void run(
                  "approve_split",
                  [arg.u32(team.id), arg.address(address), arg.u32(proposal.id)],
                  "Signed.",
                )
              }
            >
              {busy ? "Signing" : "Sign this split"}
            </Button>
          ) : (
            <p className="mt-2 text-ink-faint">You have signed this one.</p>
          )}
        </div>
      )}

      {typed === null ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            intent="quiet"
            disabled={busy}
            onClick={() => setTyped(evenPercent(team.members.length))}
          >
            {proposal === null ? "Propose a split" : "Propose another"}
          </Button>

          {team.members.length > 1 && (
            <Button size="sm" intent="quiet" disabled={busy} onClick={() => setLeaving(!leaving)}>
              {leaving ? "Stay" : "Leave the team"}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          {team.members.map((member, index) => (
            <label key={member} className="flex items-center justify-between gap-3">
              <span className="tabular">{nameOf(member, address)}</span>

              <span className="flex items-center gap-1">
                <input
                  value={typed[index] ?? ""}
                  inputMode="decimal"
                  aria-label={`Share for ${nameOf(member, address)}, in percent`}
                  onChange={(event) =>
                    setTyped(typed.map((was, at) => (at === index ? event.target.value : was)))
                  }
                  className="tabular h-9 w-20 bg-paper-sunk px-2 text-right text-ink outline-none ring-1 ring-inset ring-rule focus:ring-ink"
                />
                %
              </span>
            </label>
          ))}

          <div className="mt-1 flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void propose()}>
              {busy ? "Signing" : "Sign and propose"}
            </Button>

            <Button size="sm" intent="quiet" disabled={busy} onClick={() => setTyped(null)}>
              Never mind
            </Button>
          </div>
        </div>
      )}

      {leaving && typed === null && (
        <div>
          <p className="text-ink-soft">
            You give up your share of anything this team wins. The others keep theirs in the same
            proportion to one another, and a split still being signed is dropped.
          </p>

          <Button size="sm" className="mt-3" disabled={busy} onClick={() => void leave()}>
            {busy ? "Signing" : "Sign and leave"}
          </Button>
        </div>
      )}

      <p className="text-ink-faint">Shares and members lock at the submission deadline.</p>

      {said !== null && (
        <p role="status" className={said.ok ? "text-verified" : "text-broken"}>
          {said.text}
        </p>
      )}
    </div>
  );
}

function Parts({
  rows,
  address,
}: {
  rows: { member: string; percent: string }[];
  address: string;
}) {
  return (
    <ul className="mt-2 grid gap-1">
      {rows.map((row) => (
        <li key={row.member} className="tabular flex justify-between gap-3 text-ink-soft">
          <span>{nameOf(row.member, address)}</span>
          <span>{row.percent}</span>
        </li>
      ))}
    </ul>
  );
}

function nameOf(member: string, address: string): string {
  return member === address ? "You" : `${member.slice(0, 4)}…${member.slice(-4)}`;
}
