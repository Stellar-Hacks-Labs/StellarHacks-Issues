import { NextResponse } from "next/server";

import { findArchiveProject } from "../../../../lib/archive";
import { decideClaim } from "../../../../lib/import/claim";
import { verifiedGithubLogin } from "../../../../lib/import/github";
import { currentUser } from "../../../../lib/supabase/server";

/**
 * Claiming an imported entry after the session proved a GitHub login.
 *
 * The write uses the service role because the schema grants clients no insert
 * on `imported_claims`. The check that matters is here: the GitHub identity
 * on the session, not a username the browser sent.
 */

export const dynamic = "force-dynamic";

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

export async function POST(request: Request) {
  if (url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  let body: { hackathonSlug?: string; projectSlug?: string };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "unreadable" }, { status: 400 });
  }

  const hackathonSlug = String(body.hackathonSlug ?? "");
  const projectSlug = String(body.projectSlug ?? "");
  const found = await findArchiveProject(hackathonSlug, projectSlug);

  if (found === null) {
    return NextResponse.json({ error: "that imported project was not found" }, { status: 404 });
  }

  const verified = verifiedGithubLogin(user);
  const decision = decideClaim({
    signedIn: true,
    verifiedGithub: verified,
    members: found.project.members,
    profileId: user.id,
  });

  if (!decision.ok) {
    const status = decision.reason === "unverified-github" ? 403 : 409;
    const error =
      decision.reason === "unverified-github"
        ? "verify a linked GitHub account first"
        : "that GitHub account is not on this imported team";

    return NextResponse.json({ error }, { status });
  }

  const written = await fetch(`${url}/rest/v1/imported_claims`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      project_id: found.project.id,
      profile_id: user.id,
      github_username: decision.github,
    }),
  });

  if (!written.ok) {
    return NextResponse.json({ error: (await written.text()).slice(0, 200) }, { status: 502 });
  }

  return NextResponse.json({ claimed: true, imported: true, onChain: false });
}
