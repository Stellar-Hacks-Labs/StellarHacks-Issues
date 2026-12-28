"use client";

import { useState } from "react";

import { Button } from "../../../components/primitives";
import { send, arg } from "../../../../lib/send";
import { useWallet } from "../../../components/wallet-context";

/**
 * Delegation before the snapshot.
 *
 * The contract refuses a change once the community vote opens, so this form
 * is only useful while that door is still open. Revocation uses the same door.
 */
export function DelegateForm({
  contractId,
  snapshotAt,
}: {
  contractId: string;
  snapshotAt: number | null;
}) {
  const { wallet } = useWallet();
  const [delegate, setDelegate] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const closed = snapshotAt !== null && Date.now() / 1000 >= snapshotAt;

  async function submit(kind: "delegate" | "revoke") {
    if (wallet?.address === undefined) {
      setSaid("Connect the wallet you were admitted with.");
      return;
    }

    setBusy(true);
    setSaid(null);

    const result =
      kind === "delegate"
        ? await send(
            contractId,
            "delegate_vote",
            [await arg.address(wallet.address), await arg.address(delegate)],
            wallet.address,
          )
        : await send(
            contractId,
            "revoke_delegation",
            [await arg.address(wallet.address)],
            wallet.address,
          );

    setBusy(false);
    setSaid(result.ok ? "The delegation is recorded on chain." : result.why);
  }

  return (
    <section className="mt-8 rounded-lg px-5 py-4 ring-1 ring-rule">
      <h2 className="text-[1.125rem]">Delegate your vote</h2>
      <p className="mt-2 text-[0.9375rem] text-ink-soft">
        One hop only. You can change or revoke this until the community vote opens. After that the
        snapshot is frozen and the proof page lists every delegation still in force.
      </p>

      {closed ? (
        <p className="mt-3 text-[0.9375rem] text-ink-faint">The snapshot has already been taken.</p>
      ) : (
        <div className="mt-4 grid gap-3">
          <label className="grid gap-1 text-[0.9375rem]">
            Delegate address
            <input
              className="rounded-md px-3 py-2 ring-1 ring-rule"
              value={delegate}
              onChange={(event) => setDelegate(event.target.value)}
              spellCheck={false}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={busy || delegate.length === 0} onClick={() => void submit("delegate")}>
              Delegate
            </Button>
            <Button type="button" intent="quiet" disabled={busy} onClick={() => void submit("revoke")}>
              Revoke
            </Button>
          </div>
        </div>
      )}

      {said !== null ? <p className="mt-3 text-[0.9375rem] text-ink-soft">{said}</p> : null}
    </section>
  );
}
