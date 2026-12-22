import type { ArchiveMember } from "./archive";
import { githubLogin, sameGithub } from "./github";

/**
 * Whether a signed-in builder may attach their profile to an imported entry.
 *
 * The match is the GitHub login the session proved, against a GitHub login the
 * source published for a member of that project. A handle that is not a GitHub
 * login cannot be claimed this way: Devpost and DoraHacks usernames are not GitHub accounts,
 * and treating them as such would let the wrong person take the entry.
 */

export type ClaimDecision =
  | { ok: true; github: string; member: ArchiveMember }
  | { ok: false; reason: "signed-out" | "unverified-github" | "no-match" | "already-claimed" };

export function decideClaim(input: {
  signedIn: boolean;
  verifiedGithub: string | null;
  members: ArchiveMember[];
  alreadyClaimedBy?: string | null;
  profileId?: string | null;
}): ClaimDecision {
  if (!input.signedIn) {
    return { ok: false, reason: "signed-out" };
  }

  const github = githubLogin(input.verifiedGithub);

  if (github === null) {
    return { ok: false, reason: "unverified-github" };
  }

  if (
    input.alreadyClaimedBy !== undefined &&
    input.alreadyClaimedBy !== null &&
    input.profileId !== undefined &&
    input.alreadyClaimedBy === input.profileId
  ) {
    return { ok: false, reason: "already-claimed" };
  }

  const member = input.members.find(
    (one) => sameGithub(one.github, github) || sameGithub(one.handle, github),
  );

  if (member === undefined) {
    return { ok: false, reason: "no-match" };
  }

  return { ok: true, github, member };
}
