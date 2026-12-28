import { NextResponse } from "next/server";

import { currentUser } from "../../../../lib/supabase/server";
import {
  githubAsk,
  verifyRepositoryControl,
  type VerificationResult,
} from "../../../../lib/github-verification";

/**
 * Check whether a repository is controlled by a team's linked GitHub logins.
 *
 * The browser could call GitHub itself, but collaborator checks need a token
 * and the linked logins live in `github_links`. This route gathers the logins
 * for the signed-in person's team (or just their own link when no team is
 * named), asks GitHub through the injectable SDK helper, and returns the
 * standing the form hashes into the submission metadata.
 */

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const githubToken = process.env["GITHUB_TOKEN"] ?? process.env["GITHUB_API_TOKEN"];

export async function POST(request: Request) {
  if (url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  let body: { repositoryUrl?: string; profileIds?: string[] };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "unreadable" }, { status: 400 });
  }

  const repositoryUrl = String(body.repositoryUrl ?? "").trim();

  if (repositoryUrl.length === 0) {
    return NextResponse.json({ error: "a repository URL is required" }, { status: 400 });
  }

  const profileIds = Array.isArray(body.profileIds)
    ? body.profileIds.map(String).filter(Boolean)
    : [user.id];

  if (!profileIds.includes(user.id)) {
    profileIds.push(user.id);
  }

  const logins = await linkedLogins(profileIds);
  const verification = await verifyRepositoryControl(
    repositoryUrl,
    logins,
    githubAsk(githubToken),
  );

  return NextResponse.json(asJson(verification));
}

async function linkedLogins(profileIds: string[]): Promise<string[]> {
  if (profileIds.length === 0 || url === undefined || serviceRole === undefined) {
    return [];
  }

  const filter = profileIds.map(encodeURIComponent).join(",");
  const asked = await fetch(
    `${url}/rest/v1/github_links?profile_id=in.(${filter})&select=login`,
    { headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` } },
  );

  if (!asked.ok) {
    return [];
  }

  const rows = (await asked.json()) as { login: string }[];

  return rows.map((row) => row.login);
}

function asJson(verification: VerificationResult) {
  return {
    standing: verification.standing,
    matchedLogin: verification.matchedLogin,
    checkedAt: verification.checkedAt,
    repository: verification.repository,
    verified: verification.standing === "verified",
  };
}
