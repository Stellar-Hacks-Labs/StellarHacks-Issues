/**
 * Which kind of Stellar address a string is.
 *
 * A classic account is a `G…` key. A passkey wallet is a `C…` contract. Both
 * can enter a hackathon, hold a prize and sign; only the first can be checked
 * with `Keypair.fromPublicKey`. Callers that used to assume every address was
 * a key now ask this instead of matching a regular expression of their own.
 */

export function isAccountAddress(value: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(value);
}

export function isContractAddress(value: string): boolean {
  return /^C[A-Z2-7]{55}$/.test(value);
}

/** Either kind of address a participant may hold. */
export function isParticipantAddress(value: string): boolean {
  return isAccountAddress(value) || isContractAddress(value);
}
