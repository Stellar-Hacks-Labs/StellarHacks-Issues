/**
 * Browser/server copy of the SDK repository ownership check.
 *
 * Kept beside the account and submit surfaces so the Next route does not have
 * to depend on the SDK package. The SDK suite is the one measured against the
 * mocked GitHub API; this file stays in step with that shape.
 */

export interface RepositoryRef {
  owner: string;
  name: string;
}

export type GitHubAsk = (path: string) => Promise<{ status: number; body: unknown }>;

export type VerificationStanding = "verified" | "unverified" | "unchecked";

export interface VerificationResult {
  standing: VerificationStanding;
  matchedLogin: string | null;
  repository: RepositoryRef | null;
  checkedAt: number;
}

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
    return { standing: "verified", matchedLogin: ownerLogin, repository, checkedAt };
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
