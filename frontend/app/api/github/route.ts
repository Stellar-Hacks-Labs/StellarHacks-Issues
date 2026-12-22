import { NextResponse } from "next/server";

import { currentUser } from "../../../lib/supabase/server";

/**
 * Recording a linked GitHub login after OAuth.
 *
 * Supabase Auth already holds the identity once `linkIdentity` (or a GitHub
 * sign-in) has finished. This route copies the login into `github_links` with
 * the service key, which is the only role that may write that table. A client
 * that could insert there could claim any login and pass every repository
 * badge.
 *
 * GET returns the standing row for the signed-in person. POST reads the
 * session's GitHub identity and upserts the link. DELETE clears it.
 */

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

const LOGIN_SHAPE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export async function GET() {
  if (url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  const asked = await fetch(
    `${url}/rest/v1/github_links?profile_id=eq.${user.id}&select=github_id,login,verified_at&limit=1`,
    { headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` } },
  );

  const [row] = (await asked.json()) as {
    github_id: string;
    login: string;
    verified_at: string;
  }[];

  return NextResponse.json({
    linked: row !== undefined,
    login: row?.login ?? null,
    verifiedAt: row?.verified_at ?? null,
  });
}

export async function POST() {
  if (url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  const identity = githubIdentity(user);

  if (identity === null) {
    return NextResponse.json(
      { error: "link a GitHub account on this session first" },
      { status: 400 },
    );
  }

  if (!LOGIN_SHAPE.test(identity.login)) {
    return NextResponse.json({ error: "that GitHub login has an unexpected shape" }, { status: 400 });
  }

  /* Cleared for this profile and for this login, then written. An update grant
     does not exist on purpose; a re-link is a fresh proof with a fresh
     verified_at. */
  await fetch(`${url}/rest/v1/github_links?profile_id=eq.${user.id}`, {
    method: "DELETE",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      Prefer: "return=minimal",
    },
  });

  await fetch(`${url}/rest/v1/github_links?github_id=eq.${encodeURIComponent(identity.id)}`, {
    method: "DELETE",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      Prefer: "return=minimal",
    },
  });

  const linked = await fetch(`${url}/rest/v1/github_links`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      github_id: identity.id,
      login: identity.login,
      profile_id: user.id,
    }),
  });

  if (!linked.ok) {
    return NextResponse.json({ error: (await linked.text()).slice(0, 200) }, { status: 502 });
  }

  return NextResponse.json({ ok: true, login: identity.login });
}

export async function DELETE() {
  if (url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  await fetch(`${url}/rest/v1/github_links?profile_id=eq.${user.id}`, {
    method: "DELETE",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      Prefer: "return=minimal",
    },
  });

  return NextResponse.json({ ok: true });
}

function githubIdentity(user: {
  identities?: { provider?: string; id?: string; identity_data?: Record<string, unknown> }[];
  user_metadata?: Record<string, unknown>;
}): { id: string; login: string } | null {
  const identities = user.identities ?? [];
  const github = identities.find((identity) => identity.provider === "github");

  if (github === undefined) {
    return null;
  }

  const data = github.identity_data ?? {};
  const login = String(data["user_name"] ?? data["preferred_username"] ?? data["login"] ?? "").trim();
  const id = String(github.id ?? data["provider_id"] ?? data["sub"] ?? "").trim();

  if (login.length === 0 || id.length === 0) {
    return null;
  }

  return { id, login };
}
