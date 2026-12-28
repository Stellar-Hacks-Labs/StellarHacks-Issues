/**
 * A software stand-in for an authenticator, used by tests.
 *
 * It holds a P-256 key, answers a get ceremony the way a browser would, and
 * never talks to WebAuthn. Linking tests use it to show that a signature from
 * the key the account names is accepted and a signature from any other key is
 * not.
 */

import { generateKeyPairSync, sign } from "node:crypto";

import { derToRaw, sha256, sha256Text, toBase64Url } from "./encoding";
import type { PasskeyAssertion } from "./verify";

export interface SoftwarePasskey {
  publicKey: Uint8Array;
  rpId: string;
  origin: string;
  assert: (message: string) => Promise<PasskeyAssertion>;
}

export function softwarePasskey(rpId = "localhost", origin = "http://localhost"): SoftwarePasskey {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const spki = publicKey.export({ type: "spki", format: "der" });
  const point = new Uint8Array(spki.subarray(spki.length - 65));

  return {
    publicKey: point,
    rpId,
    origin,
    async assert(message: string) {
      const challenge = toBase64Url(await sha256Text(message));
      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }),
        "utf8",
      );
      const rpHash = await sha256Text(rpId);
      const authenticatorData = Buffer.concat([Buffer.from(rpHash), Buffer.from([0x05, 0, 0, 0, 0])]);
      const clientHash = await sha256(clientDataJSON);
      const signed = Buffer.concat([authenticatorData, Buffer.from(clientHash)]);
      const digest = Buffer.from(await sha256(signed));
      const der = sign(null, digest, privateKey);
      const raw = derToRaw(new Uint8Array(der));

      return {
        authenticatorData: toBase64Url(authenticatorData),
        clientDataJSON: toBase64Url(clientDataJSON),
        signature: toBase64Url(raw),
      };
    },
  };
}

export function assertionHex(assertion: PasskeyAssertion): string {
  return Buffer.from(JSON.stringify(assertion), "utf8").toString("hex");
}
