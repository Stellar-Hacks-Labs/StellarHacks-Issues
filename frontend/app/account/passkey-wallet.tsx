"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "../components/primitives";
import { useWallet } from "../components/wallet-context";
import { createPasskeyWallet } from "../../lib/passkey/create";
import { readPasskeySession } from "../../lib/passkey/session";

/**
 * A wallet for somebody who signed in and does not have one.
 *
 * The passkey lives in the device's password manager. Losing the laptop is
 * not losing the wallet if that manager syncs; losing the manager with no
 * second device is. Adding a classic wallet afterwards is the recovery this
 * product can actually offer without holding a key of its own.
 */
export function PasskeyWallet({ signedIn }: { signedIn: boolean }) {
  const { wallet, connect } = useWallet();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [hasPasskey, setHasPasskey] = useState(false);

  const reread = useCallback(() => {
    setHasPasskey(readPasskeySession() !== null);
  }, []);

  useEffect(() => {
    reread();
  }, [reread, wallet?.address]);

  async function create() {
    setBusy(true);
    setFailed(null);

    const outcome = await createPasskeyWallet("StelHacks participant");

    setBusy(false);

    if (!outcome.ok) {
      setFailed(outcome.why);
      return;
    }

    setCreated(outcome.address);
    reread();
    window.location.reload();
  }

  if (!signedIn) {
    return null;
  }

  return (
    <div className="grid gap-4">
      {wallet === null && !hasPasskey && (
        <div className="grid gap-3">
          <p className="max-w-[38rem] text-[1rem] leading-relaxed text-ink-soft">
            No Stellar wallet yet? Create one with a passkey. It takes one
            prompt, deploys a smart wallet on testnet, and pays the fee for
            you. After that you can register, submit, vote and claim with the
            same passkey.
          </p>

          <div>
            <Button size="sm" disabled={busy} onClick={() => void create()}>
              {busy ? "Creating" : "Create a passkey wallet"}
            </Button>
          </div>
        </div>
      )}

      {(hasPasskey || created !== null) && (
        <p className="max-w-[38rem] text-[0.9375rem] leading-relaxed text-ink-soft">
          This account signs with a passkey. If you lose this device, open the
          same password manager on another one and the passkey comes with it.
          If the passkey itself is gone, connect a wallet you already have and
          prove it: that address can take part from here on, and a prize still
          sitting on the passkey wallet can be moved after you recover it.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button size="sm" intent="quiet" onClick={() => void connect()}>
          Add an external wallet
        </Button>
      </div>

      {failed !== null && <p className="text-[0.875rem] text-broken">{failed}</p>}
    </div>
  );
}
