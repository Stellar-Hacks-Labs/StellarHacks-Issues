/**
 * Creating a passkey wallet after somebody has signed in.
 *
 * Three steps, and none of them can be skipped: the authenticator creates a
 * key, the sponsor deploys the account that key controls, and the existing
 * wallet challenge links that address to the profile. A deploy without the
 * challenge would leave a wallet the product cannot name; a challenge without
 * a deploy would try to link an address that does not exist yet.
 */

import { linkWallet } from "../link";
import { createPasskey, rpIdHash } from "./browser";
import { bytesToHex, toBase64Url } from "./encoding";
import { writePasskeySession } from "./session";

export type Created =
  | { ok: true; address: string }
  | { ok: false; why: string };

export async function createPasskeyWallet(userName: string): Promise<Created> {
  try {
    const created = await createPasskey(userName);
    const deployed = await fetch("/api/passkey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "deploy",
        publicKey: bytesToHex(created.publicKey),
        rpIdHash: bytesToHex(await rpIdHash()),
        credentialId: created.credentialId,
      }),
    });

    const said = (await deployed.json()) as { contractId?: string; error?: string };

    if (!deployed.ok || said.contractId === undefined) {
      return { ok: false, why: said.error ?? "the smart wallet could not be deployed" };
    }

    writePasskeySession({
      credentialId: created.credentialId,
      contractId: said.contractId,
      publicKey: toBase64Url(created.publicKey),
    });

    const linked = await linkWallet(said.contractId);

    if (linked !== "linked") {
      return {
        ok: false,
        why:
          linked === "signed-out"
            ? "Sign in again, then create the wallet once more."
            : "The wallet was deployed, but it could not be linked to this account.",
      };
    }

    return { ok: true, address: said.contractId };
  } catch (thrown) {
    const said = thrown instanceof Error ? thrown.message : String(thrown);

    if (/not allowed|abort|cancel/i.test(said)) {
      return { ok: false, why: "The passkey prompt was closed." };
    }

    return { ok: false, why: said };
  }
}
