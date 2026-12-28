/**
 * Optional GitHub OAuth link on a profile, from the browser.
 *
 * Distinct from the free-text `github_username` field. Typing a handle is a
 * claim; this flow asks GitHub who the person is and records the answer in
 * `github_links`. Submission verification reads that table when it decides
 * whether a repository badge is earned.
 */

import { browserClient } from "./supabase/client";

export type GithubLinkState =
  | { kind: "unknown" }
  | { kind: "signed-out" }
  | { kind: "unlinked" }
  | { kind: "linked"; login: string; verifiedAt: string | null }
  | { kind: "failed"; message: string };

export async function githubLinkState(): Promise<GithubLinkState> {
  try {
    const asked = await fetch("/api/github");

    if (asked.status === 401) {
      return { kind: "signed-out" };
    }

    if (!asked.ok) {
      return { kind: "failed", message: "could not read the linked GitHub account" };
    }

    const body = (await asked.json()) as {
      linked?: boolean;
      login?: string | null;
      verifiedAt?: string | null;
    };

    if (body.linked === true && typeof body.login === "string" && body.login.length > 0) {
      return { kind: "linked", login: body.login, verifiedAt: body.verifiedAt ?? null };
    }

    return { kind: "unlinked" };
  } catch {
    return { kind: "failed", message: "could not reach the link service" };
  }
}

/**
 * Start the OAuth link. Supabase adds the GitHub identity to the existing
 * session; the callback lands back on the account page, which then POSTs to
 * `/api/github` to write the proved login.
 */
export async function startGithubLink(next = "/account"): Promise<"started" | "failed" | "signed-out"> {
  const db = browserClient();

  if (db === null) {
    return "failed";
  }

  const { data: session } = await db.auth.getSession();

  if (session.session === null) {
    return "signed-out";
  }

  const { error } = await db.auth.linkIdentity({
    provider: "github",
    options: {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}&github_link=1`,
    },
  });

  return error === null ? "started" : "failed";
}

/** Copy the session's GitHub identity into `github_links`. */
export async function confirmGithubLink(): Promise<"linked" | "failed" | "signed-out"> {
  try {
    const answered = await fetch("/api/github", { method: "POST" });

    if (answered.status === 401) {
      return "signed-out";
    }

    return answered.ok ? "linked" : "failed";
  } catch {
    return "failed";
  }
}

export async function unlinkGithub(): Promise<"cleared" | "failed" | "signed-out"> {
  try {
    const answered = await fetch("/api/github", { method: "DELETE" });

    if (answered.status === 401) {
      return "signed-out";
    }

    return answered.ok ? "cleared" : "failed";
  } catch {
    return "failed";
  }
}
