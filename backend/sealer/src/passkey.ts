import { createHash, createPublicKey, verify } from "node:crypto";

import {
  Account,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";

import { settings } from "./config.js";

/**
 * Whether a passkey wallet signed this ballot leaf.
 *
 * A classic voter signs under SEP-53. A passkey voter signs a WebAuthn
 * assertion whose challenge is SHA-256 of the same hexadecimal leaf text the
 * wallet was shown. The public key is read from the account contract, so a
 * signature from some other passkey cannot stand in for this address.
 */

export function ballotSignatureShape(voter: string, signature: string): boolean {
  if (/^G[A-Z2-7]{55}$/.test(voter)) {
    return /^[0-9a-f]{128}$/.test(signature);
  }

  return /^[0-9a-f]+$/.test(signature) && signature.length >= 64 && signature.length % 2 === 0;
}

export async function passkeyBallotHolds(voter: string, leafHex: string, signatureHex: string): Promise<boolean> {
  const publicKey = await publicKeyOf(voter);

  if (publicKey === null) {
    return false;
  }

  let assertion: { authenticatorData?: unknown; clientDataJSON?: unknown; signature?: unknown };

  try {
    assertion = JSON.parse(Buffer.from(signatureHex, "hex").toString("utf8")) as typeof assertion;
  } catch {
    return false;
  }

  if (
    typeof assertion.authenticatorData !== "string" ||
    typeof assertion.clientDataJSON !== "string" ||
    typeof assertion.signature !== "string"
  ) {
    return false;
  }

  const authenticator = Buffer.from(assertion.authenticatorData, "base64url");
  const clientJson = Buffer.from(assertion.clientDataJSON, "base64url");
  const signature = Buffer.from(assertion.signature, "base64url");

  if (authenticator.length < 37 || (authenticator[32]! & 0x01) === 0 || signature.length !== 64) {
    return false;
  }

  let client: { type?: unknown; challenge?: unknown };

  try {
    client = JSON.parse(clientJson.toString("utf8")) as typeof client;
  } catch {
    return false;
  }

  if (client.type !== "webauthn.get" || typeof client.challenge !== "string") {
    return false;
  }

  const expected = createHash("sha256").update(leafHex, "utf8").digest();
  const offered = Buffer.from(client.challenge, "base64url");

  if (!expected.equals(offered)) {
    return false;
  }

  const clientHash = createHash("sha256").update(clientJson).digest();
  const digest = createHash("sha256").update(Buffer.concat([authenticator, clientHash])).digest();

  try {
    const key = createPublicKey({
      key: Buffer.concat([
        Buffer.from("3059301306072a8648ce3d020106082a8648ce3d030107034200", "hex"),
        publicKey,
      ]),
      format: "der",
      type: "spki",
    });

    return verify(null, digest, { key, dsaEncoding: "ieee-p1363" }, signature);
  } catch {
    return false;
  }
}

async function publicKeyOf(contractId: string): Promise<Buffer | null> {
  try {
    const tx = new TransactionBuilder(new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
      fee: BASE_FEE,
      networkPassphrase: settings.networkPassphrase,
    })
      .addOperation(new Contract(contractId).call("public_key"))
      .setTimeout(30)
      .build();

    const simulated = await new rpc.Server(settings.rpcUrl).simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
      return null;
    }

    const value = scValToNative(simulated.result.retval);

    if (Buffer.isBuffer(value)) {
      return value;
    }

    if (value instanceof Uint8Array) {
      return Buffer.from(value);
    }

    return null;
  } catch {
    return null;
  }
}
