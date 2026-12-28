/**
 * Whether a passkey assertion really covers this message for this account.
 *
 * Linking a smart wallet is the same claim as linking a classic one: the
 * person holds the key the address names. For a contract that key is the
 * secp256r1 point stored at deployment, so the check is an assertion over the
 * server's challenge plus a read of that point. A signature from some other
 * passkey, or a challenge the browser invented, fails here.
 */

import { createPublicKey, verify as verifySignature } from "node:crypto";

import { isContractAddress } from "../address";
import { fromBase64Url, hexToBytes, sha256, sha256Text } from "./encoding";

export interface PasskeyAssertion {
  authenticatorData: string;
  clientDataJSON: string;
  signature: string;
}

export function decodeAssertion(signatureHex: string): PasskeyAssertion | null {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(hexToBytes(signatureHex))) as Partial<PasskeyAssertion>;

    if (
      typeof parsed.authenticatorData !== "string" ||
      typeof parsed.clientDataJSON !== "string" ||
      typeof parsed.signature !== "string"
    ) {
      return null;
    }

    return {
      authenticatorData: parsed.authenticatorData,
      clientDataJSON: parsed.clientDataJSON,
      signature: parsed.signature,
    };
  } catch {
    return null;
  }
}

export async function assertionHolds({
  publicKey,
  message,
  assertion,
  rpId,
  origin,
}: {
  publicKey: Uint8Array;
  message: string;
  assertion: PasskeyAssertion;
  rpId?: string;
  origin?: string;
}): Promise<boolean> {
  if (publicKey.length !== 65 || publicKey[0] !== 0x04) {
    return false;
  }

  let authenticator: Uint8Array;
  let clientJson: Uint8Array;
  let signature: Uint8Array;

  try {
    authenticator = fromBase64Url(assertion.authenticatorData);
    clientJson = fromBase64Url(assertion.clientDataJSON);
    signature = fromBase64Url(assertion.signature);
  } catch {
    return false;
  }

  if (authenticator.length < 37 || (authenticator[32]! & 0x01) === 0) {
    return false;
  }

  if (rpId !== undefined) {
    const expected = await sha256Text(rpId);

    if (!equal(authenticator.slice(0, 32), expected)) {
      return false;
    }
  }

  let client: { type?: unknown; challenge?: unknown; origin?: unknown };

  try {
    client = JSON.parse(new TextDecoder().decode(clientJson)) as typeof client;
  } catch {
    return false;
  }

  if (client.type !== "webauthn.get") {
    return false;
  }

  const challenge = await sha256Text(message);
  const offered = typeof client.challenge === "string" ? fromBase64Url(client.challenge) : null;

  if (offered === null || !equal(offered, challenge)) {
    return false;
  }

  if (origin !== undefined && client.origin !== origin) {
    return false;
  }

  if (signature.length !== 64) {
    return false;
  }

  const clientHash = await sha256(clientJson);
  const signed = new Uint8Array(authenticator.length + clientHash.length);
  signed.set(authenticator);
  signed.set(clientHash, authenticator.length);
  const digest = await sha256(signed);

  try {
    const key = createPublicKey({
      key: Buffer.concat([
        Buffer.from("3059301306072a8648ce3d020106082a8648ce3d030107034200", "hex"),
        Buffer.from(publicKey),
      ]),
      format: "der",
      type: "spki",
    });

    /* `null` because the authenticator already signed a digest. Asking Node to
       hash again would check a signature nobody made. */
    return verifySignature(null, Buffer.from(digest), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature));
  } catch {
    return false;
  }
}

export async function publicKeyOf(contractId: string): Promise<Uint8Array | null> {
  const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
  const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

  if (rpcUrl === undefined || passphrase === undefined || !isContractAddress(contractId)) {
    return null;
  }

  const [{ Account, Contract, TransactionBuilder, BASE_FEE, scValToNative }, rpc] = await Promise.all([
    import("@stellar/stellar-sdk/base"),
    import("@stellar/stellar-sdk/rpc"),
  ]);

  try {
    const tx = new TransactionBuilder(new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(new Contract(contractId).call("public_key"))
      .setTimeout(30)
      .build();

    const simulated = await new rpc.Server(rpcUrl).simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
      return null;
    }

    const value = scValToNative(simulated.result.retval);

    if (value instanceof Uint8Array) {
      return value;
    }

    if (Buffer.isBuffer(value)) {
      return new Uint8Array(value);
    }

    return null;
  } catch {
    return null;
  }
}

export async function passkeySigned(
  address: string,
  message: string,
  signatureHex: string,
  expectedPublicKey?: Uint8Array | null,
): Promise<boolean> {
  if (!isContractAddress(address)) {
    return false;
  }

  const assertion = decodeAssertion(signatureHex);

  if (assertion === null) {
    return false;
  }

  const publicKey = expectedPublicKey === undefined ? await publicKeyOf(address) : expectedPublicKey;

  if (publicKey === null) {
    return false;
  }

  return assertionHolds({ publicKey, message, assertion });
}

function equal(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let diff = 0;

  for (let index = 0; index < left.length; index += 1) {
    diff |= left[index]! ^ right[index]!;
  }

  return diff === 0;
}
