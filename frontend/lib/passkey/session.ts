/**
 * The passkey this browser is currently signing with.
 *
 * The credential id and the contract address are not secrets: the first is
 * what the authenticator needs to find the key, the second is what the chain
 * already published. The private key never leaves the authenticator, so there
 * is nothing here that would let a script sign.
 */

const KEY = "stelhacks.passkey.v1";

export interface PasskeySession {
  credentialId: string;
  contractId: string;
  publicKey: string;
}

export function readPasskeySession(): PasskeySession | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(KEY);

    if (raw === null) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PasskeySession>;

    if (
      typeof parsed.credentialId !== "string" ||
      typeof parsed.contractId !== "string" ||
      typeof parsed.publicKey !== "string"
    ) {
      return null;
    }

    return {
      credentialId: parsed.credentialId,
      contractId: parsed.contractId,
      publicKey: parsed.publicKey,
    };
  } catch {
    return null;
  }
}

export function writePasskeySession(session: PasskeySession): void {
  window.localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearPasskeySession(): void {
  window.localStorage.removeItem(KEY);
}

export function passkeyIsActive(): boolean {
  return readPasskeySession() !== null;
}
