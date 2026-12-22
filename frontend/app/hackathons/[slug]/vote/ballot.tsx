"use client";

import { useEffect, useState } from "react";

import { Button } from "../../../components/primitives";
import { SpecRow, SpecRows, SpecValue } from "../../../components/spec";
import { useWallet } from "../../../components/wallet-context";
import { sealingConfigured } from "../../../../lib/judge";
import type { Card } from "../../../../lib/project";
import { proveAddress } from "../../../../lib/wallet";
import { toHex } from "../../../../lib/hex";
import { titleOf } from "../../../../lib/words";
import {
  leafOf,
  mayVote,
  membershipOf,
  moveRank,
  nextVoteCost,
  ordered,
  payloadFor,
  quadraticChoices,
  quadraticFits,
  quadraticSpent,
  rankedChoices,
  submitBallot,
  type Choice,
} from "../../../../lib/vote";

/**
 * Ten points, and somewhere to put them.
 *
 * The whole surface is one decision taken in one pass, so it is one screen: the
 * projects with a control each, and what is left to place held in view the
 * whole time. Nothing is submitted until every point is placed, because the
 * contract refuses a ballot that spends less and finding that out at the wallet
 * prompt would be the worst place to learn it.
 *
 * Points rather than a ranking. A voter who has to order the field is being
 * asked about projects they never opened; a voter with an amount to place is
 * being asked what they actually think, and the two projects they liked can end
 * up five and five without either being called second.
 */

export interface Standing {
  team: number;
  track: string;
  card: Card | null;
}

export function Ballot({
  contractId,
  entries,
  power,
  maxChoices,
  method,
  communityBps,
  revealAt,
}: {
  contractId: string;
  entries: Standing[];
  power: number;
  maxChoices: number;
  method: number;
  communityBps: number;
  revealAt: number | null;
}) {
  const { wallet } = useWallet();
  const address = wallet?.address;

  const [placed, setPlaced] = useState<Record<number, number>>({});
  const [admitted, setAdmitted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [sealed, setSealed] = useState<{
    leaf: string;
    receipt: string;
  } | null>(null);

  useEffect(() => {
    if (address === undefined) {
      setAdmitted(null);

      return;
    }

    let current = true;
    void mayVote(contractId, address).then((may) => {
      if (current) {
        setAdmitted(may);
      }
    });

    return () => {
      current = false;
    };
  }, [address, contractId]);

  const spent = Object.values(placed).reduce((total, points) => total + points, 0);
  const left = power - spent;
  const backing = Object.values(placed).filter((points) => points > 0).length;
  const complete = left === 0 && backing > 0;

  /**
   * Whether this project can take another point.
   *
   * Two limits, and they read as one refusal to the voter: nothing left to
   * place, or the ballot is already spread as wide as the rules allow and this
   * project is not one of the ones it names.
   */
  function canAdd(team: number): boolean {
    if (left <= 0) {
      return false;
    }

    return (placed[team] ?? 0) > 0 || backing < maxChoices;
  }

  function move(team: number, by: number) {
    setRefused(null);
    setPlaced((held) => {
      const now = Math.max(0, (held[team] ?? 0) + by);

      return { ...held, [team]: now };
    });
  }

  async function seal() {
    if (address === undefined || !complete || revealAt === null) {
      return;
    }

    setBusy(true);
    setRefused(null);

    try {
      const choices: Choice[] = ordered(
        Object.entries(placed).map(([team, weight]) => ({
          team: Number(team),
          weight,
        })),
      );

      const leaf = await leafOf(address, choices);

      /* The wallet signs the leaf's hexadecimal text, so what a voter approves
         is a digest rather than a form they would have to reread. */
      const signature = await proveAddress(address, payloadFor(leaf));
      const receipt = await submitBallot(
        contractId,
        address,
        choices,
        leaf,
        hexFrom(signature),
        revealAt,
      );

      setSealed({ leaf: toHex(leaf), receipt: receipt.signature });
    } catch (error) {
      const said = error instanceof Error ? error.message : "";

      setRefused(
        said.includes("Failed to fetch") || said.length === 0
          ? "Could not reach the collection service. It may not be running."
          : said,
      );
    } finally {
      setBusy(false);
    }
  }

  if (communityBps === 0) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          This hackathon is decided by its judges. Its rules give the community no share of the
          score, so there is no ballot to cast.
        </p>
      </Sheet>
    );
  }

  if (method === 1) {
    return (
      <RankedBallot
        contractId={contractId}
        entries={entries}
        maxRanks={maxChoices}
        revealAt={revealAt}
      />
    );
  }

  if (method === 2) {
    return (
      <QuadraticBallot
        contractId={contractId}
        entries={entries}
        budget={power}
        maxChoices={maxChoices}
        revealAt={revealAt}
      />
    );
  }

  if (!sealingConfigured()) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          No collection service is configured for this deployment, so a ballot has nowhere to go.
        </p>
      </Sheet>
    );
  }

  if (sealed !== null) {
    return (
      <Sheet>
        <h2 className="text-[1.25rem]">Your ballot is sealed</h2>

        <p className="mt-3 text-ink-soft">
          It stays sealed until the reveal, when it is opened on chain with everybody else&apos;s.
          Keep the receipt: it is what proves your ballot was counted, and it is checkable against
          the published root by anybody, including you.
        </p>

        <div className="mt-6">
          <SpecRows>
            <SpecRow label="Your leaf">
              <SpecValue>{sealed.leaf}</SpecValue>
            </SpecRow>
            <SpecRow label="Service signature">
              <SpecValue>{sealed.receipt}</SpecValue>
            </SpecRow>
          </SpecRows>
        </div>
      </Sheet>
    );
  }

  if (address === undefined) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          Connect the wallet you were admitted with. A ballot is signed by a key rather than by an
          account, so that is what decides whether it counts.
        </p>
      </Sheet>
    );
  }

  if (admitted === false) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          This wallet was not admitted to this hackathon, so it holds no ballot here. The electorate
          was fixed when sign-ups closed.
        </p>
      </Sheet>
    );
  }

  return (
    <div className="mt-8">
      <div className="sticky top-4 z-10 rounded-lg bg-paper/95 ring-1 ring-rule px-5 py-4 backdrop-blur">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-[1.125rem]">
            <span className="tabular-nums">{left}</span> of {power} points left
          </p>

          <p className="text-[0.9375rem] text-ink-faint">
            Backing {backing} of at most {maxChoices} projects
          </p>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-rule">
          <div
            className="h-full rounded-full bg-ink transition-[width] duration-200"
            style={{ width: `${power === 0 ? 0 : (spent / power) * 100}%` }}
          />
        </div>
      </div>

      <ul className="mt-6 space-y-3">
        {entries.map((entry) => {
          const points = placed[entry.team] ?? 0;

          return (
            <li
              key={entry.team}
              className={`rounded-lg px-5 py-4 ring-1 transition-colors ${
                points > 0 ? "bg-paper-sunk ring-ink/40" : "ring-rule"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-[1.0625rem]">
                    {entry.card?.title ?? entry.card?.teamName ?? `Team ${entry.team}`}
                  </p>

                  {entry.card?.summary !== undefined && entry.card.summary !== null ? (
                    <p className="mt-1 line-clamp-2 max-w-[38rem] text-[0.9375rem] text-ink-soft">
                      {entry.card.summary}
                    </p>
                  ) : null}

                  <p className="mt-1 text-[0.8125rem] text-ink-faint">{titleOf(entry.track)}</p>
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    intent="quiet"
                    onClick={() => move(entry.team, -1)}
                    disabled={points === 0 || busy}
                    aria-label={`Take a point off ${entry.card?.title ?? `team ${entry.team}`}`}
                  >
                    −
                  </Button>

                  <span className="w-8 text-center text-[1.125rem] tabular-nums">{points}</span>

                  <Button
                    type="button"
                    intent="quiet"
                    onClick={() => move(entry.team, 1)}
                    disabled={!canAdd(entry.team) || busy}
                    aria-label={`Put a point on ${entry.card?.title ?? `team ${entry.team}`}`}
                  >
                    +
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {entries.length === 0 ? (
        <p className="mt-6 text-ink-soft">
          Nothing is standing in this hackathon yet, so there is nothing to place points on.
        </p>
      ) : null}

      {refused !== null ? <p className="mt-6 text-[0.9375rem] text-danger">{refused}</p> : null}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button
          type="button"
          onClick={() => void seal()}
          disabled={!complete || busy || revealAt === null}
        >
          {busy ? "Sealing…" : "Seal and send"}
        </Button>

        <p className="text-[0.9375rem] text-ink-faint">
          {complete
            ? "One signature. Nothing is paid and nothing goes on chain until the reveal."
            : `Place all ${power} points to send.`}
        </p>
      </div>
    </div>
  );
}

/**
 * Quadratic voting: remaining credits, and the cost of one more vote.
 *
 * The next vote on a project that already holds n votes costs 2n+1 credits.
 * The page refuses a placement that would exceed the frozen budget, which is
 * the same refusal the contract repeats at the reveal.
 */
function QuadraticBallot({
  contractId,
  entries,
  budget,
  maxChoices,
  revealAt,
}: {
  contractId: string;
  entries: Standing[];
  budget: number;
  maxChoices: number;
  revealAt: number | null;
}) {
  const { wallet } = useWallet();
  const address = wallet?.address;

  const [placed, setPlaced] = useState<Record<number, number>>({});
  const [admitted, setAdmitted] = useState<boolean | null>(null);
  const [ownTeams, setOwnTeams] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [sealed, setSealed] = useState<{ leaf: string; receipt: string } | null>(null);

  useEffect(() => {
    if (address === undefined) {
      setAdmitted(null);
      return;
    }

    let current = true;
    void mayVote(contractId, address).then((may) => {
      if (current) {
        setAdmitted(may);
      }
    });
    void membershipOf(contractId, address).then((teams) => {
      if (current) {
        setOwnTeams(teams);
      }
    });

    return () => {
      current = false;
    };
  }, [address, contractId]);

  const spent = quadraticSpent(placed);
  const left = budget - spent;
  const backing = Object.values(placed).filter((votes) => votes > 0).length;
  const complete = backing > 0 && quadraticFits(placed, budget);

  function canAdd(team: number): boolean {
    if (ownTeams.includes(team)) {
      return false;
    }
    if ((placed[team] ?? 0) === 0 && backing >= maxChoices) {
      return false;
    }
    return nextVoteCost(placed[team] ?? 0) <= left;
  }

  function move(team: number, by: number) {
    setRefused(null);
    setPlaced((held) => {
      const now = Math.max(0, (held[team] ?? 0) + by);
      const next = { ...held, [team]: now };
      if (!quadraticFits(next, budget)) {
        setRefused("That vote would spend more credits than this ballot holds.");
        return held;
      }
      return next;
    });
  }

  async function seal() {
    if (address === undefined || !complete || revealAt === null) {
      return;
    }

    if (!quadraticFits(placed, budget)) {
      setRefused("That vote would spend more credits than this ballot holds.");
      return;
    }

    setBusy(true);
    setRefused(null);

    try {
      const choices: Choice[] = quadraticChoices(placed);
      const leaf = await leafOf(address, choices);
      const signature = await proveAddress(address, payloadFor(leaf));
      const receipt = await submitBallot(
        contractId,
        address,
        choices,
        leaf,
        hexFrom(signature),
        revealAt,
      );

      setSealed({ leaf: toHex(leaf), receipt: receipt.signature });
    } catch (error) {
      const said = error instanceof Error ? error.message : "";
      setRefused(
        said.includes("Failed to fetch") || said.length === 0
          ? "Could not reach the collection service. It may not be running."
          : said,
      );
    } finally {
      setBusy(false);
    }
  }

  if (!sealingConfigured()) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          No collection service is configured for this deployment, so a ballot has nowhere to go.
        </p>
      </Sheet>
    );
  }

  if (sealed !== null) {
    return (
      <Sheet>
        <h2 className="text-[1.25rem]">Your ballot is sealed</h2>
        <p className="mt-3 text-ink-soft">
          It stays sealed until the reveal, when it is opened on chain with everybody else&apos;s.
        </p>
      </Sheet>
    );
  }

  if (address === undefined) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          Connect the wallet you were admitted with. A ballot is signed by a key rather than by an
          account, so that is what decides whether it counts.
        </p>
      </Sheet>
    );
  }

  if (admitted === false) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          This wallet was not admitted to this hackathon, so it holds no ballot here.
        </p>
      </Sheet>
    );
  }

  return (
    <div className="mt-8">
      <div className="sticky top-4 z-10 rounded-lg bg-paper/95 px-5 py-4 ring-1 ring-rule backdrop-blur">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="text-[1.125rem]">
            <span className="tabular-nums">{left}</span> of {budget} credits left
          </p>
          <p className="text-[0.9375rem] text-ink-faint">
            Backing {backing} of at most {maxChoices} projects
          </p>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-rule">
          <div
            className="h-full rounded-full bg-ink transition-[width] duration-200"
            style={{ width: `${budget === 0 ? 0 : (spent / budget) * 100}%` }}
          />
        </div>
      </div>

      <ul className="mt-6 space-y-3">
        {entries.map((entry) => {
          const votes = placed[entry.team] ?? 0;
          const own = ownTeams.includes(entry.team);
          const next = nextVoteCost(votes);

          return (
            <li
              key={entry.team}
              className={`rounded-lg px-5 py-4 ring-1 ${votes > 0 ? "bg-paper-sunk ring-ink/40" : "ring-rule"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-[1.0625rem]">
                    {entry.card?.title ?? entry.card?.teamName ?? `Team ${entry.team}`}
                  </p>
                  <p className="mt-1 text-[0.8125rem] text-ink-faint">
                    {own
                      ? "Your own project cannot receive a vote."
                      : `Next vote costs ${next} credit${next === 1 ? "" : "s"}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    intent="quiet"
                    onClick={() => move(entry.team, -1)}
                    disabled={votes === 0 || busy}
                    aria-label={`Take a vote off ${entry.card?.title ?? `team ${entry.team}`}`}
                  >
                    −
                  </Button>
                  <span className="w-8 text-center text-[1.125rem] tabular-nums">{votes}</span>
                  <Button
                    type="button"
                    intent="quiet"
                    onClick={() => move(entry.team, 1)}
                    disabled={!canAdd(entry.team) || busy}
                    aria-label={`Put a vote on ${entry.card?.title ?? `team ${entry.team}`}`}
                  >
                    +
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {refused !== null ? <p className="mt-6 text-[0.9375rem] text-danger">{refused}</p> : null}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button type="button" onClick={() => void seal()} disabled={!complete || busy || revealAt === null}>
          {busy ? "Sealing…" : "Seal and send"}
        </Button>
        <p className="text-[0.9375rem] text-ink-faint">
          {complete
            ? "One signature. Unused credits stay unused. Nothing goes on chain until the reveal."
            : "Cast at least one vote, and stay inside the credit budget."}
        </p>
      </div>
    </div>
  );
}

/**
 * Ranked preferences: a shortlist ordered by the voter, sealed as ranks.
 *
 * Keyboard users add a project with a button, then move it with labelled up
 * and down controls. Own projects stay off the list, matching the contract.
 */
export function RankedBoard({
  entries,
  order,
  maxRanks,
  ownTeams,
  busy,
  onChange,
}: {
  entries: Standing[];
  order: number[];
  maxRanks: number;
  ownTeams: readonly number[];
  busy: boolean;
  onChange: (next: number[]) => void;
}) {
  const held = new Set(order);
  const mine = new Set(ownTeams);

  return (
    <div className="mt-8">
      <p className="text-ink-soft" aria-live="polite">
        Ranked {order.length} of at most {maxRanks} projects. First place is worth {maxRanks} points
        under the Borda count.
      </p>

      <ol className="mt-6 space-y-3">
        {order.map((team, index) => {
          const entry = entries.find((item) => item.team === team);
          const title = entry?.card?.title ?? entry?.card?.teamName ?? `Team ${team}`;

          return (
            <li key={team} className="rounded-lg bg-paper-sunk px-5 py-4 ring-1 ring-ink/40">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="truncate text-[1.0625rem]">
                  {index + 1}. {title}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    intent="quiet"
                    disabled={busy || index === 0}
                    onClick={() => onChange(moveRank(order, team, -1))}
                    aria-label={`Move ${title} up`}
                  >
                    Up
                  </Button>
                  <Button
                    type="button"
                    intent="quiet"
                    disabled={busy || index === order.length - 1}
                    onClick={() => onChange(moveRank(order, team, 1))}
                    aria-label={`Move ${title} down`}
                  >
                    Down
                  </Button>
                  <Button
                    type="button"
                    intent="quiet"
                    disabled={busy}
                    onClick={() => onChange(order.filter((id) => id !== team))}
                    aria-label={`Remove ${title} from the ranking`}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <ul className="mt-6 space-y-3">
        {entries
          .filter((entry) => !held.has(entry.team) && !mine.has(entry.team))
          .map((entry) => {
            const title = entry.card?.title ?? entry.card?.teamName ?? `Team ${entry.team}`;

            return (
              <li key={entry.team} className="rounded-lg px-5 py-4 ring-1 ring-rule">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="truncate text-[1.0625rem]">{title}</p>
                  <Button
                    type="button"
                    disabled={busy || order.length >= maxRanks}
                    onClick={() => onChange([...order, entry.team])}
                    aria-label={`Rank ${title}`}
                  >
                    Rank
                  </Button>
                </div>
              </li>
            );
          })}
      </ul>
    </div>
  );
}

function RankedBallot({
  contractId,
  entries,
  maxRanks,
  revealAt,
}: {
  contractId: string;
  entries: Standing[];
  maxRanks: number;
  revealAt: number | null;
}) {
  const { wallet } = useWallet();
  const address = wallet?.address;

  const [order, setOrder] = useState<number[]>([]);
  const [ownTeams, setOwnTeams] = useState<number[]>([]);
  const [admitted, setAdmitted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [sealed, setSealed] = useState<{ leaf: string; receipt: string } | null>(null);

  useEffect(() => {
    if (address === undefined) {
      setAdmitted(null);
      setOwnTeams([]);
      return;
    }

    let current = true;
    void mayVote(contractId, address).then((may) => {
      if (current) {
        setAdmitted(may);
      }
    });
    void membershipOf(contractId, address).then((teams) => {
      if (current) {
        setOwnTeams(teams);
      }
    });

    return () => {
      current = false;
    };
  }, [address, contractId]);

  async function seal() {
    if (address === undefined || order.length === 0 || revealAt === null) {
      return;
    }

    setBusy(true);
    setRefused(null);

    try {
      const choices: Choice[] = rankedChoices(order);
      const leaf = await leafOf(address, choices);
      const signature = await proveAddress(address, payloadFor(leaf));
      const receipt = await submitBallot(
        contractId,
        address,
        choices,
        leaf,
        hexFrom(signature),
        revealAt,
      );

      setSealed({ leaf: toHex(leaf), receipt: receipt.signature });
    } catch (error) {
      const said = error instanceof Error ? error.message : "";

      setRefused(
        said.includes("Failed to fetch") || said.length === 0
          ? "Could not reach the collection service. It may not be running."
          : said,
      );
    } finally {
      setBusy(false);
    }
  }

  if (!sealingConfigured()) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          No collection service is configured for this deployment, so a ballot has nowhere to go.
        </p>
      </Sheet>
    );
  }

  if (sealed !== null) {
    return (
      <Sheet>
        <h2 className="text-[1.25rem]">Your ballot is sealed</h2>
        <p className="mt-3 text-ink-soft">
          It stays sealed until the reveal, when it is opened on chain with everybody else&apos;s.
        </p>
      </Sheet>
    );
  }

  if (address === undefined) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          Connect the wallet you were admitted with. A ballot is signed by a key rather than by an
          account, so that is what decides whether it counts.
        </p>
      </Sheet>
    );
  }

  if (admitted === false) {
    return (
      <Sheet>
        <p className="text-ink-soft">
          This wallet was not admitted to this hackathon, so it holds no ballot here.
        </p>
      </Sheet>
    );
  }

  return (
    <>
      <RankedBoard
        entries={entries}
        order={order}
        maxRanks={maxRanks}
        ownTeams={ownTeams}
        busy={busy}
        onChange={setOrder}
      />

      {refused !== null ? <p className="mt-6 text-[0.9375rem] text-danger">{refused}</p> : null}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button type="button" onClick={() => void seal()} disabled={order.length === 0 || busy || revealAt === null}>
          {busy ? "Sealing…" : "Seal and send"}
        </Button>
        <p className="text-[0.9375rem] text-ink-faint">
          {order.length === 0
            ? "Rank at least one project to send. Your own project cannot be ranked."
            : "One signature. Nothing is paid and nothing goes on chain until the reveal."}
        </p>
      </div>
    </>
  );
}

function Sheet({ children }: { children: React.ReactNode }) {
  return <div className="mt-8 rounded-lg px-6 py-6 ring-1 ring-rule">{children}</div>;
}

/** The service wants the signature as hex; a wallet returns base64. */
function hexFrom(signature: string): string {
  return toHex(Uint8Array.from(atob(signature), (character) => character.charCodeAt(0)));
}
