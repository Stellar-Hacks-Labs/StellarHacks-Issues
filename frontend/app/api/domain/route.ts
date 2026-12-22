import { randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { NextResponse } from "next/server";

import { canWrite } from "../../../lib/authority";
import { normalizeHost, planTarget, txtName, txtProves, txtValue } from "../../../lib/domain";
import { proveOrganizer } from "../../../lib/organizer-write";

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

function headers() {
  return {
    apikey: serviceRole!,
    Authorization: `Bearer ${serviceRole!}`,
    "Content-Type": "application/json",
  };
}

async function slugOf(contract: string): Promise<string | null> {
  const answer = await fetch(
    `${url}/rest/v1/hackathons?contract_id=eq.${encodeURIComponent(contract)}&select=slug`,
    { headers: headers() },
  ).catch(() => null);

  if (answer === null || !answer.ok) {
    return null;
  }

  const rows = (await answer.json().catch(() => [])) as { slug?: unknown }[];
  const slug = rows[0]?.slug;

  return typeof slug === "string" ? slug : null;
}

/** Claim a domain. It does not route until the TXT record is checked. */
export async function POST(request: Request) {
  if (!canWrite() || url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "this deployment cannot write a domain" }, { status: 503 });
  }

  let body: Record<string, unknown>;

  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "that is not JSON" }, { status: 400 });
  }

  if (typeof body["contract"] !== "string" || typeof body["host"] !== "string") {
    return NextResponse.json({ error: "a contract and a host are needed" }, { status: 400 });
  }

  const host = normalizeHost(body["host"]);
  const target = planTarget(body["target"]);

  if (host === null || target === null) {
    return NextResponse.json({ error: "the host or the target is not usable" }, { status: 400 });
  }

  const proof = await proveOrganizer(body["contract"], body);

  if (!proof.ok) {
    return NextResponse.json({ error: proof.error }, { status: proof.status });
  }

  if (target.kind === "hackathon") {
    const slug = await slugOf(body["contract"]);

    if (slug === null || slug !== target.slug) {
      return NextResponse.json({ error: "that slug is not this hackathon" }, { status: 400 });
    }
  } else if (target.organizer !== proof.organizer) {
    return NextResponse.json({ error: "an organizer space has to be this organizer" }, { status: 400 });
  }

  const token = randomBytes(16).toString("hex");
  const saved = await fetch(`${url}/rest/v1/custom_domains`, {
    method: "POST",
    headers: { ...headers(), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      host,
      contract_id: body["contract"],
      target_kind: target.kind,
      target_slug: target.kind === "hackathon" ? target.slug : null,
      target_organizer: target.kind === "organizer" ? target.organizer : null,
      token,
      verified: false,
    }),
  });

  if (!saved.ok) {
    return NextResponse.json({ error: "the domain could not be saved" }, { status: 502 });
  }

  return NextResponse.json({ host, txtName: txtName(host), txtValue: txtValue(token), verified: false });
}

/** Mark a claimed domain verified when its TXT record carries the token. */
export async function PUT(request: Request) {
  if (!canWrite() || url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "this deployment cannot write a domain" }, { status: 503 });
  }

  let body: Record<string, unknown>;

  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "that is not JSON" }, { status: 400 });
  }

  if (typeof body["contract"] !== "string" || typeof body["host"] !== "string") {
    return NextResponse.json({ error: "a contract and a host are needed" }, { status: 400 });
  }

  const host = normalizeHost(body["host"]);

  if (host === null) {
    return NextResponse.json({ error: "the host is not usable" }, { status: 400 });
  }

  const proof = await proveOrganizer(body["contract"], body);

  if (!proof.ok) {
    return NextResponse.json({ error: proof.error }, { status: proof.status });
  }

  const found = await fetch(
    `${url}/rest/v1/custom_domains?host=eq.${encodeURIComponent(host)}&contract_id=eq.${encodeURIComponent(body["contract"])}&select=token`,
    { headers: headers() },
  );
  const rows = (await found.json().catch(() => [])) as { token?: unknown }[];
  const token = rows[0]?.token;

  if (typeof token !== "string") {
    return NextResponse.json({ error: "that domain has not been claimed" }, { status: 404 });
  }

  const records = await resolveTxt(txtName(host)).catch(() => []);
  const flat = records.map((parts) => parts.join(""));

  if (!txtProves(flat, token)) {
    return NextResponse.json({ error: "the TXT record does not carry the token yet" }, { status: 409 });
  }

  const updated = await fetch(
    `${url}/rest/v1/custom_domains?host=eq.${encodeURIComponent(host)}`,
    {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify({ verified: true }),
    },
  );

  if (!updated.ok) {
    return NextResponse.json({ error: "the domain could not be verified" }, { status: 502 });
  }

  return NextResponse.json({ host, verified: true });
}
