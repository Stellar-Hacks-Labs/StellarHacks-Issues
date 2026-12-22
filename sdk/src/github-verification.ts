/**
 * Whether a submission's repository is controlled by the team that entered it.
 *
 * A free-text GitHub handle on a profile is a claim. A linked OAuth account is
 * a proof that this person can sign in as that login. The check here asks
 * GitHub whether that login owns the repository or is a collaborator on it,
 * which is the only thing that connects "the team says this is our code" to
 * "GitHub says so too".
 *
 * The result is a badge by default. The constitution may freeze
 * `require_verified_repository` so an unverified repository is refused at the
 * submission gate; without that flag the entry still lands and the badge says
 * what was true when it was checked.
 *
 * Every network call goes through an injectable `ask`, so the suite never
 * needs a live GitHub token and a deployment can point at a stub.
 */

export interface RepositoryRef {
  owner: string;
  name: string;
}

export type GitHubAsk = (path: string) => Promise<{ status: number; body: unknown }>;

export type VerificationStanding = "verified" | "unverified" | "unchecked";

export interface VerificationResult {
  standing: VerificationStanding;
  /** The linked login that matched, when one did. */
  matchedLogin: string | null;
  repository: RepositoryRef | null;
  /** Seconds since the epoch when this answer was produced. */
  checkedAt: number;
}

/** A github.com repository link, or nothing for anything else. */
export function repositoryOf(url: string | null | undefined): RepositoryRef | null {
  if (url === null || url === undefined) {
    return null;
  }

  const found =
    /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(
      url.trim(),
    );

  return found === null ? null : { owner: found[1]!, name: found[2]! };
}

/**
 * Ask GitHub whether any of the linked logins owns or collaborates on the repo.
 *
 * Owner is checked first from the repository metadata. Collaborator checks use
 * the membership endpoint, which answers 204 when the login has access and 404
 * when it does not. Anything else (rate limit, private repo without a token) is
 * treated as unchecked rather than as a failed verification: a temporary API
 * failure must not look like the team does not control the code.
 */
export async function verifyRepositoryControl(
  repositoryUrl: string,
  linkedLogins: readonly string[],
  ask: GitHubAsk,
  now = (): number => Math.floor(Date.now() / 1000),
): Promise<VerificationResult> {
  const checkedAt = now();
  const repository = repositoryOf(repositoryUrl);
  const logins = linkedLogins.map((login) => login.trim().toLowerCase()).filter(Boolean);

  if (repository === null || logins.length === 0) {
    return { standing: "unverified", matchedLogin: null, repository, checkedAt };
  }

  const meta = await ask(`/repos/${repository.owner}/${repository.name}`);

  if (meta.status === 404) {
    return { standing: "unverified", matchedLogin: null, repository, checkedAt };
  }

  if (meta.status < 200 || meta.status >= 300) {
    return { standing: "unchecked", matchedLogin: null, repository, checkedAt };
  }

  const ownerLogin = String(
    (meta.body as { owner?: { login?: string } } | null)?.owner?.login ?? "",
  ).toLowerCase();

  if (ownerLogin.length > 0 && logins.includes(ownerLogin)) {
    return {
      standing: "verified",
      matchedLogin: ownerLogin,
      repository,
      checkedAt,
    };
  }

  for (const login of logins) {
    const membership = await ask(
      `/repos/${repository.owner}/${repository.name}/collaborators/${encodeURIComponent(login)}`,
    );

    if (membership.status === 204 || membership.status === 200) {
      return { standing: "verified", matchedLogin: login, repository, checkedAt };
    }

    if (membership.status !== 404) {
      return { standing: "unchecked", matchedLogin: null, repository, checkedAt };
    }
  }

  return { standing: "unverified", matchedLogin: null, repository, checkedAt };
}

/**
 * Re-check at submission freeze and fold the answer into the hashed metadata.
 *
 * The badge a judge sees has to be the one that was true when the window
 * closed, not the one that was true when somebody first pressed submit. This
 * function is what the freeze step calls: it asks GitHub again, writes the
 * boolean onto the metadata that will be hashed, and returns both so the
 * caller can store the standing beside the digest.
 */
export async function freezeRepositoryVerification<T extends { repository_url: string; repository_verified: boolean }>(
  metadata: T,
  linkedLogins: readonly string[],
  ask: GitHubAsk,
  now = (): number => Math.floor(Date.now() / 1000),
): Promise<{ metadata: T; verification: VerificationResult }> {
  const verification = await verifyRepositoryControl(
    metadata.repository_url,
    linkedLogins,
    ask,
    now,
  );

  return {
    metadata: {
      ...metadata,
      repository_verified: verification.standing === "verified",
    },
    verification,
  };
}

/** A thin wrapper around `fetch` that speaks the GitHub REST shape. */
export function githubAsk(token?: string, fetchImpl: typeof fetch = fetch): GitHubAsk {
  return async (path) => {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "stelhacks-github-verification",
    };

    if (token !== undefined && token.length > 0) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const answer = await fetchImpl(`https://api.github.com${path}`, { headers });
    const text = await answer.text();
    let body: unknown = null;

    if (text.length > 0) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }

    return { status: answer.status, body };
  };
}
