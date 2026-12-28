/**
 * Creating a passkey and asking it to sign, in the browser.
 *
 * The ceremony is the browser's. This file only names the relying party, turns
 * the authenticator's DER signature into the 64 bytes the account contract
 * checks, and never sees a private key.
 */

import { derToRaw, fromBase64Url, sha256Text, toBase64Url } from "./encoding";
import { readPasskeySession } from "./session";

export interface CreatedPasskey {
  credentialId: string;
  publicKey: Uint8Array;
}

export interface BrowserAssertion {
  authenticatorData: string;
  clientDataJSON: string;
  signature: string;
}

export async function createPasskey(userName: string): Promise<CreatedPasskey> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: "StelHacks", id: rpId() },
      user: {
        id: userId,
        name: userName,
        displayName: userName,
      },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (credential === null) {
    throw new Error("the passkey was not created");
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const publicKey = uncompressedKey(response);

  return {
    credentialId: toBase64Url(new Uint8Array(credential.rawId)),
    publicKey,
  };
}

export async function assertPasskey(message: string): Promise<BrowserAssertion> {
  const session = readPasskeySession();

  if (session === null) {
    throw new Error("no passkey wallet is active");
  }

  return assertWith(session.credentialId, await sha256Text(message));
}

export async function assertPasskeyPayload(payload: Uint8Array, credentialId?: string): Promise<BrowserAssertion> {
  const id = credentialId ?? readPasskeySession()?.credentialId;

  if (id === undefined) {
    throw new Error("no passkey wallet is active");
  }

  return assertWith(id, payload);
}

async function assertWith(credentialId: string, challenge: Uint8Array): Promise<BrowserAssertion> {
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: challenge as BufferSource,
      rpId: rpId(),
      allowCredentials: [{ type: "public-key", id: fromBase64Url(credentialId) as BufferSource }],
      userVerification: "preferred",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (credential === null) {
    throw new Error("the passkey did not sign");
  }

  const response = credential.response as AuthenticatorAssertionResponse;
  const raw = derToRaw(new Uint8Array(response.signature));

  return {
    authenticatorData: toBase64Url(new Uint8Array(response.authenticatorData)),
    clientDataJSON: toBase64Url(new Uint8Array(response.clientDataJSON)),
    signature: toBase64Url(raw),
  };
}

export function rpId(): string {
  return window.location.hostname;
}

export async function rpIdHash(): Promise<Uint8Array> {
  return sha256Text(rpId());
}

/**
 * The uncompressed P-256 point from an attestation.
 *
 * `getPublicKey` is the short path and every current browser has it. The SPKI
 * it returns ends in the 65 byte point, which is what the account constructor
 * stores.
 */
function uncompressedKey(response: AuthenticatorAttestationResponse): Uint8Array {
  const spki = response.getPublicKey();

  if (spki === null) {
    throw new Error("this browser did not return the passkey's public key");
  }

  const bytes = new Uint8Array(spki);

  if (bytes.length < 65) {
    throw new Error("the passkey public key is too short");
  }

  const point = bytes.slice(bytes.length - 65);

  if (point[0] !== 0x04) {
    throw new Error("the passkey public key is not an uncompressed point");
  }

  return point;
}
