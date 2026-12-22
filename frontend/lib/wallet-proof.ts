/**
 * Whether a signature over a server challenge really came from this address.
 *
 * Classic wallets produce an Ed25519 signature under SEP-53. Passkey wallets
 * produce a WebAuthn assertion over the same message. The linking route and
 * the team and project routes all ask this, so the two shapes cannot drift.
 */

import { isAccountAddress, isContractAddress } from "./address";
import { passkeySigned } from "./passkey/verify";

export async function proofHolds(address: string, message: string, signatureHex: string): Promise<boolean> {
  if (isAccountAddress(address)) {
    return classicHolds(address, message, signatureHex);
  }

  if (isContractAddress(address)) {
    return passkeySigned(address, message, signatureHex);
  }

  return false;
}

async function classicHolds(address: string, message: string, signatureHex: string): Promise<boolean> {
  const { Keypair, hash } = await import("@stellar/stellar-sdk/base");
  const payload = hash(Buffer.from(`Stellar Signed Message:\n${message}`, "utf8"));

  try {
    return Keypair.fromPublicKey(address).verify(Buffer.from(payload), Buffer.from(signatureHex, "hex"));
  } catch {
    return false;
  }
}
