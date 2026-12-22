import { db } from "./chain";
import type { DomainRecord, DomainTarget } from "./domain";
import { THEME_FONTS, type Theme, type ThemeFont } from "./theme";

/**
 * Public reads of a saved theme and of verified domains.
 *
 * Both tables are readable by anybody, because a white-labelled page has to
 * render for a visitor with no account. Writes go through the service role in
 * the route handlers.
 */

function isFont(value: unknown): value is ThemeFont {
  return typeof value === "string" && (THEME_FONTS as readonly string[]).includes(value);
}

export async function themeOf(contractId: string): Promise<Theme | null> {
  if (db === null) {
    return null;
  }

  const { data } = await db
    .from("hackathon_themes")
    .select("logo_url, ink, paper, accent, display_font, body_font")
    .eq("contract_id", contractId)
    .maybeSingle();

  if (data === null || !isFont(data.display_font) || !isFont(data.body_font)) {
    return null;
  }

  return {
    logoUrl: data.logo_url === null ? null : String(data.logo_url),
    ink: String(data.ink),
    paper: String(data.paper),
    accent: String(data.accent),
    displayFont: data.display_font,
    bodyFont: data.body_font,
  };
}

export async function contractOfSlug(slug: string): Promise<string | null> {
  if (db === null) {
    return null;
  }

  const { data } = await db.from("hackathons").select("contract_id").eq("slug", slug).maybeSingle();

  return data === null ? null : String(data.contract_id);
}

export async function verifiedDomains(): Promise<DomainRecord[]> {
  if (db === null) {
    return [];
  }

  const { data } = await db
    .from("custom_domains")
    .select("host, verified, target_kind, target_slug, target_organizer")
    .eq("verified", true);

  return (data ?? []).flatMap((row) => {
    const target = targetOf(row);

    return target === null
      ? []
      : [{ host: String(row.host), verified: true, target }];
  });
}

function targetOf(row: {
  target_kind: unknown;
  target_slug: unknown;
  target_organizer: unknown;
}): DomainTarget | null {
  if (row.target_kind === "hackathon" && typeof row.target_slug === "string") {
    return { kind: "hackathon", slug: row.target_slug };
  }

  if (row.target_kind === "organizer" && typeof row.target_organizer === "string") {
    return { kind: "organizer", organizer: row.target_organizer };
  }

  return null;
}

export function canonicalOrigin(): string {
  return process.env["NEXT_PUBLIC_CANONICAL_ORIGIN"] ?? "";
}
