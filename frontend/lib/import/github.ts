/**
 * GitHub logins, as the claim check compares them.
 *
 * A Devpost gallery or DoraHacks BUIDL names members by whatever handle they published. A claim
 * is only allowed against a GitHub identity the signed-in account actually
 * holds, so both sides have to be reduced to the same bare login before they
 * are compared. The typed `github_username` on a profile is not that proof:
 * anybody can type a handle they do not own.
 */

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export function githubLogin(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim().replace(/^@/, "");

  if (trimmed.length === 0) {
    return null;
  }

  const fromUrl =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38})(?:\/|$)/i.exec(
      trimmed,
    );

  const login = fromUrl?.[1] ?? trimmed;

  return LOGIN.test(login) ? login : null;
}

export function sameGithub(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = githubLogin(a);
  const right = githubLogin(b);

  return left !== null && right !== null && left.toLowerCase() === right.toLowerCase();
}

/**
 * The GitHub login proved by the session, or nothing.
 *
 * Only a GitHub identity counts. A Google session may have a typed GitHub
 * field on the profile, and treating that as verified would let somebody claim
 * another person's imported entry.
 */
export function verifiedGithubLogin(user: {
  identities?: { provider?: string; identity_data?: Record<string, unknown> }[] | null;
} | null): string | null {
  if (user === null) {
    return null;
  }

  const github = user.identities?.find((identity) => identity.provider === "github");
  const data = github?.identity_data ?? {};

  for (const key of ["user_name", "preferred_username", "login", "nickname"]) {
    const login = githubLogin(typeof data[key] === "string" ? data[key] : null);
    if (login !== null) {
      return login;
    }
  }

  return null;
}
