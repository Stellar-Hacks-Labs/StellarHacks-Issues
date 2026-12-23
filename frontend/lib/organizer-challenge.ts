/**
 * The challenge a wallet signs, kept apart from the verifier.
 *
 * Client surfaces only need the message. The verifier reads a passkey account
 * over RPC and checks a WebAuthn assertion with Node crypto, neither of which
 * belongs in a browser bundle.
 */

/** How long a signed challenge is worth anything, in seconds. */
export const WINDOW_SECONDS = 300;

export type Purpose = "metadata" | "team" | "calibration";

export function challengeFor(
  contract: string,
  account: string,
  issuedAt: number,
  /**
   * What the signature is for.
   *
   * Named in the message so one cannot be replayed as another. A signature
   * proving somebody holds the organizer's key long enough to edit an event
   * page should not also be a signature that names a team.
   */
  purpose: Purpose = "metadata",
): string {
  return `stelhacks.v1.${purpose}:${contract}:${account}:${issuedAt}`;
}

/**
 * Whether a challenge is still inside its window.
 *
 * Both directions. A challenge dated in the future is as suspect as an old one,
 * and a clock nobody bounds is a window nobody closes.
 */
export function timely(issuedAt: number, now = Math.floor(Date.now() / 1000)): boolean {
  if (!Number.isFinite(issuedAt)) {
    return false;
  }

  const age = now - issuedAt;

  return age <= WINDOW_SECONDS && age >= -WINDOW_SECONDS;
}
