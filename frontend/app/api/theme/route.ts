import { NextResponse } from "next/server";

import { canWrite } from "../../../lib/authority";
import { proveOrganizer } from "../../../lib/organizer-write";
import { planTheme } from "../../../lib/theme";

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

/**
 * Save a theme only when the planner accepts it.
 *
 * Contrast is checked here as well as in the form, because a form is a
 * courtesy and a handler is the rule. A failing theme never reaches the table.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;

  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "that is not JSON" }, { status: 400 });
  }

  if (typeof body["contract"] !== "string") {
    return NextResponse.json({ error: "a contract is needed" }, { status: 400 });
  }

  const plan = planTheme(body);

  if (!plan.ok) {
    return NextResponse.json({ error: plan.error }, { status: 400 });
  }

  if (!canWrite() || url === undefined || serviceRole === undefined) {
    return NextResponse.json({ error: "this deployment cannot write a theme" }, { status: 503 });
  }

  const proof = await proveOrganizer(body["contract"], body);

  if (!proof.ok) {
    return NextResponse.json({ error: proof.error }, { status: proof.status });
  }

  const saved = await fetch(`${url}/rest/v1/hackathon_themes`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify({
      contract_id: body["contract"],
      logo_url: plan.theme.logoUrl,
      ink: plan.theme.ink,
      paper: plan.theme.paper,
      accent: plan.theme.accent,
      display_font: plan.theme.displayFont,
      body_font: plan.theme.bodyFont,
      updated_at: new Date().toISOString(),
    }),
  });

  if (!saved.ok) {
    return NextResponse.json({ error: "the theme could not be saved" }, { status: 502 });
  }

  return NextResponse.json({ theme: plan.theme });
}
