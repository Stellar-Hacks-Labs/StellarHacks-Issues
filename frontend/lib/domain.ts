/**
 * Custom domains for one hackathon or one organizer space.
 *
 * A domain is not a second copy of the rules. It only decides which public
 * page a verified host opens. Proof and constitution links stay on the
 * canonical StelHacks record, so a white-labelled host cannot become the
 * place a reader is sent to check a result.
 */

export type DomainTarget =
  | { kind: "hackathon"; slug: string }
  | { kind: "organizer"; organizer: string };

export interface DomainRecord {
  host: string;
  verified: boolean;
  target: DomainTarget;
}

export type DomainRoute =
  | { action: "pass" }
  | { action: "rewrite"; pathname: string }
  | { action: "redirect"; location: string };

const HOST = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ORGANIZER = /^G[A-Z2-7]{55}$/;

/** Lowercase host with no port, or null when it is not a domain name. */
export function normalizeHost(host: string): string | null {
  const bare = host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

  return HOST.test(bare) ? bare : null;
}

export function txtName(host: string): string {
  return `_stel-hacks.${host}`;
}

export function txtValue(token: string): string {
  return `stel-hacks-verify=${token}`;
}

/** True when one of the published TXT strings carries this token. */
export function txtProves(records: string[], token: string): boolean {
  const expected = txtValue(token);

  return records.some((record) => record.replace(/^"|"$/g, "") === expected);
}

export function planTarget(input: unknown): DomainTarget | null {
  if (typeof input !== "object" || input === null) {
    return null;
  }

  const body = input as Record<string, unknown>;

  if (body["kind"] === "hackathon" && typeof body["slug"] === "string" && SLUG.test(body["slug"])) {
    return { kind: "hackathon", slug: body["slug"] };
  }

  if (
    body["kind"] === "organizer" &&
    typeof body["organizer"] === "string" &&
    ORGANIZER.test(body["organizer"])
  ) {
    return { kind: "organizer", organizer: body["organizer"] };
  }

  return null;
}

/** Canonical proof URL. Absolute when an origin is configured, otherwise the StelHacks path. */
export function canonicalProof(slug: string, origin: string): string {
  const path = `/hackathons/${slug}/proof`;

  return origin === "" ? path : `${origin.replace(/\/$/, "")}${path}`;
}

/** Canonical constitution record, which is the rules section of the proof page. */
export function canonicalConstitution(slug: string, origin: string): string {
  return `${canonicalProof(slug, origin)}#rules`;
}

function canonicalLocation(path: string, origin: string): string {
  return origin === "" ? path : `${origin.replace(/\/$/, "")}${path}`;
}

/**
 * Where a request on this host should go.
 *
 * An unverified or unknown host is left alone. A verified host opens its one
 * target. Paths that are the proof or the constitution are redirected to the
 * canonical record rather than rendered as a white-labelled copy.
 */
export function routeDomain(
  host: string,
  pathname: string,
  records: DomainRecord[],
  canonicalOrigin: string,
): DomainRoute {
  const normalized = normalizeHost(host);
  const record = records.find((entry) => entry.verified && entry.host === normalized);

  if (record === undefined) {
    return { action: "pass" };
  }

  if (record.target.kind === "organizer") {
    if (pathname === "/" || pathname === "") {
      return { action: "rewrite", pathname: `/spaces/${record.target.organizer}` };
    }

    return { action: "pass" };
  }

  const slug = record.target.slug;
  const proof = canonicalProof(slug, canonicalOrigin);
  const constitution = canonicalConstitution(slug, canonicalOrigin);

  if (pathname === "/proof" || pathname === `/hackathons/${slug}/proof`) {
    return { action: "redirect", location: proof };
  }

  if (pathname === "/constitution" || pathname === `/hackathons/${slug}/constitution`) {
    return { action: "redirect", location: constitution };
  }

  if (pathname === "/" || pathname === "") {
    return { action: "rewrite", pathname: `/hackathons/${slug}` };
  }

  if (pathname.startsWith(`/hackathons/${slug}`)) {
    return { action: "pass" };
  }

  if (pathname.startsWith("/hackathons/")) {
    return { action: "redirect", location: canonicalLocation(`/hackathons/${slug}`, canonicalOrigin) };
  }

  return { action: "pass" };
}
