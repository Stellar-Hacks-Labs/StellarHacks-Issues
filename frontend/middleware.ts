import { NextResponse, type NextRequest } from "next/server";

import { routeDomain, type DomainRecord } from "./lib/domain";

/**
 * Open a verified custom domain on the hackathon or organizer space it names.
 *
 * The lookup uses the anonymous key. Domain rows are public, and a middleware
 * that held the service role would put that key on every request.
 */

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const key = process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"];

async function records(): Promise<DomainRecord[]> {
  if (url === undefined || key === undefined) {
    return [];
  }

  const answer = await fetch(
    `${url}/rest/v1/custom_domains?verified=eq.true&select=host,verified,target_kind,target_slug,target_organizer`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  ).catch(() => null);

  if (answer === null || !answer.ok) {
    return [];
  }

  const rows = (await answer.json().catch(() => [])) as {
    host?: unknown;
    target_kind?: unknown;
    target_slug?: unknown;
    target_organizer?: unknown;
  }[];

  const found: DomainRecord[] = [];

  for (const row of rows) {
    if (typeof row.host !== "string") {
      continue;
    }

    if (row.target_kind === "hackathon" && typeof row.target_slug === "string") {
      found.push({ host: row.host, verified: true, target: { kind: "hackathon", slug: row.target_slug } });
    } else if (row.target_kind === "organizer" && typeof row.target_organizer === "string") {
      found.push({
        host: row.host,
        verified: true,
        target: { kind: "organizer", organizer: row.target_organizer },
      });
    }
  }

  return found;
}

export async function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const route = routeDomain(
    host,
    request.nextUrl.pathname,
    await records(),
    process.env["NEXT_PUBLIC_CANONICAL_ORIGIN"] ?? "",
  );

  if (route.action === "rewrite") {
    const next = request.nextUrl.clone();
    next.pathname = route.pathname;
    return NextResponse.rewrite(next);
  }

  if (route.action === "redirect") {
    return NextResponse.redirect(new URL(route.location, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
