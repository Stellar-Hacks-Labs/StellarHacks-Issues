"use client";

import { useEffect, useState } from "react";

import { Button } from "../../components/primitives";
import { useWallet } from "../../components/wallet-context";
import { rulesFor } from "../../../lib/rules";
import { resultsOf, tracksOf } from "../../../lib/results";
import { arg, send, type Sent } from "../../../lib/send";
import { titleOf } from "../../../lib/words";

/**
 * Evidence, approval and payment for a prize held back until a milestone.
 *
 * The amounts and deadlines come from the frozen rules. A winner submits the
 * digest of what they shipped; the organizer and the announced number of
 * judges approve or reject with a reason; anybody may then pay each member
 * their share, which the contract caps at the amount frozen at the lock.
 */
export function Milestones({ contractId }: { contractId: string }) {
  const { wallet } = useWallet();
  const [plans, setPlans] = useState<
    {
      track: string;
      rank: number;
      members: string[];
      milestones: { amount: bigint; deadline: number; judgeApprovals: number }[];
    }[]
  >([]);
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const rules = await rulesFor(contractId);
      if (rules === null || rules.followOn.length === 0) {
        return;
      }

      const tracks = await tracksOf(contractId);
      const results = await resultsOf(contractId, tracks);
      if (cancelled) {
        return;
      }

      setPlans(
        rules.followOn.map((plan) => {
          const place = results
            .find((result) => result.track === plan.track)
            ?.places.find((entry) => entry.rank === plan.rank);

          return {
            track: plan.track,
            rank: plan.rank,
            members: place?.members ?? [],
            milestones: plan.milestones,
          };
        }),
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [contractId]);

  if (plans.length === 0) {
    return null;
  }

  async function act(method: string, args: Awaited<ReturnType<typeof arg.symbol>>[]) {
    if (wallet === null) {
      setOutcome("Connect a wallet to record this.");
      return;
    }

    const sent: Sent = await send(contractId, method, args, wallet.address);
    setOutcome(sent.ok ? null : sent.why);
  }

  function digest(hex: string): Uint8Array | null {
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
      return null;
    }

    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) {
      bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }

  return (
    <section className="mx-auto max-w-[96rem] px-6 py-10">
      <h2 className="text-[1.25rem]">Milestones</h2>
      <p className="mt-2 max-w-[42rem] text-[0.9375rem] text-ink-soft">
        Part of these prizes stays in the vault until the winner submits evidence and the
        organizer plus the announced judges approve it. After the deadline the unpaid
        remainder returns along the refund route frozen with the rules.
      </p>

      <label className="mt-6 grid max-w-[42rem] gap-1 text-[0.875rem]">
        Evidence or reason digest
        <input
          value={evidence}
          onChange={(event) => setEvidence(event.target.value.trim())}
          className="rounded border border-line px-3 py-2 font-mono text-[0.8125rem]"
          placeholder="64 hex characters"
        />
      </label>
      <label className="mt-3 grid max-w-[42rem] gap-1 text-[0.875rem]">
        Decision reason digest
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value.trim())}
          className="rounded border border-line px-3 py-2 font-mono text-[0.8125rem]"
          placeholder="64 hex characters"
        />
      </label>

      <div className="mt-6 grid gap-6">
        {plans.map((plan) =>
          plan.milestones.map((milestone, index) => (
            <div key={`${plan.track}-${plan.rank}-${index}`} className="grid gap-3">
              <p>
                {titleOf(plan.track)} · place {plan.rank} · milestone {index + 1} ·{" "}
                {milestone.amount.toString()} · {milestone.judgeApprovals} judge approvals ·
                deadline {milestone.deadline}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  intent="quiet"
                  onClick={() => {
                    const hash = digest(evidence);
                    if (hash === null || wallet === null) {
                      setOutcome("Evidence has to be a 32-byte digest.");
                      return;
                    }
                    void (async () => {
                      await act("submit_milestone_evidence", [
                        await arg.address(wallet.address),
                        await arg.symbol(plan.track),
                        await arg.u32(plan.rank),
                        await arg.u32(index),
                        await arg.bytes32(hash),
                      ]);
                    })();
                  }}
                >
                  Submit evidence
                </Button>
                <Button
                  size="sm"
                  intent="quiet"
                  onClick={() => {
                    const hash = digest(reason);
                    if (hash === null || wallet === null) {
                      setOutcome("A decision needs a 32-byte reason.");
                      return;
                    }
                    void (async () => {
                      await act("approve_milestone", [
                        await arg.address(wallet.address),
                        await arg.symbol(plan.track),
                        await arg.u32(plan.rank),
                        await arg.u32(index),
                        await arg.bytes32(hash),
                      ]);
                    })();
                  }}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  intent="quiet"
                  onClick={() => {
                    const hash = digest(reason);
                    if (hash === null || wallet === null) {
                      setOutcome("A decision needs a 32-byte reason.");
                      return;
                    }
                    void (async () => {
                      await act("reject_milestone", [
                        await arg.address(wallet.address),
                        await arg.symbol(plan.track),
                        await arg.u32(plan.rank),
                        await arg.u32(index),
                        await arg.bytes32(hash),
                      ]);
                    })();
                  }}
                >
                  Reject
                </Button>
                {plan.members.map((member) => (
                  <Button
                    key={member}
                    size="sm"
                    onClick={() => {
                      void (async () => {
                        await act("pay_milestone", [
                          await arg.symbol(plan.track),
                          await arg.u32(plan.rank),
                          await arg.u32(index),
                          await arg.address(member),
                        ]);
                      })();
                    }}
                  >
                    Pay member
                  </Button>
                ))}
                <Button
                  size="sm"
                  intent="quiet"
                  onClick={() => {
                    void (async () => {
                      await act("expire_milestone", [
                        await arg.symbol(plan.track),
                        await arg.u32(plan.rank),
                        await arg.u32(index),
                      ]);
                    })();
                  }}
                >
                  Route expired milestone
                </Button>
              </div>
            </div>
          )),
        )}
      </div>

      {outcome !== null && <p className="mt-4 text-[0.9375rem] text-broken">{outcome}</p>}
    </section>
  );
}
