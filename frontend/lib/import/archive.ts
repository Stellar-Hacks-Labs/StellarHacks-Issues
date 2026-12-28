/**
 * The shape every imported hackathon is stored and shown as.
 *
 * Devpost and DoraHacks describe the same weekend in different words. Pages,
 * the claim flow and the import job all read this shape, so a second adapter
 * cannot invent a second archive. Nothing here has a contract address, a
 * phase, a ranking or a prize paid: those belong to events that ran on chain,
 * and putting them on an imported record would let a page present history as
 * a result.
 */

export const IMPORT_PROVIDERS = ["devpost", "dorahacks"] as const;

export type ImportProvider = (typeof IMPORT_PROVIDERS)[number];

export interface ArchiveMember {
  /** The public handle as the source published it. */
  handle: string;
  /** Bare GitHub login when the source named one, otherwise null. */
  github: string | null;
}

export interface ArchiveProject {
  sourceId: string;
  slug: string;
  title: string;
  summary: string | null;
  sourceUrl: string;
  repositoryUrl: string | null;
  demoUrl: string | null;
  liveUrl: string | null;
  tracks: string[];
  /**
   * Prize names as the source listed them. They are labels from another
   * platform, not a ranking this product computed.
   */
  listedPrizes: string[];
  members: ArchiveMember[];
}

export interface ArchiveHackathon {
  provider: ImportProvider;
  sourceId: string;
  slug: string;
  name: string;
  tagline: string | null;
  sourceUrl: string;
  projects: ArchiveProject[];
}

export interface ImportInput {
  sourceUrl: string;
  body: string;
  /** When omitted, the adapter sniffs JSON, CSV or HTML from the body. */
  format?: "json" | "csv" | "html";
}

export interface ImportAdapter {
  provider: ImportProvider;
  parse(input: ImportInput): ArchiveHackathon;
}

const SLUG = /^[a-z0-9][a-z0-9-]{2,59}$/;

export function isImportProvider(value: unknown): value is ImportProvider {
  return (IMPORT_PROVIDERS as readonly unknown[]).includes(value);
}

/** A URL-safe slug from a title, falling back when the title has nothing usable. */
export function slugFrom(value: string, fallback: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  if (SLUG.test(slug)) {
    return slug;
  }

  const safe = fallback
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  return SLUG.test(safe) ? safe : "imported-event";
}

export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Fields every archive must carry, and fields it must never carry.
 *
 * Used by the contract tests both adapters have to pass, so a later DoraHacks
 * mapping cannot quietly add a ranking or drop the source URL.
 */
export function archiveProblems(archive: ArchiveHackathon): string[] {
  const problems: string[] = [];

  if (!isImportProvider(archive.provider)) {
    problems.push("provider");
  }
  if (archive.sourceId.trim().length === 0) {
    problems.push("sourceId");
  }
  if (!SLUG.test(archive.slug)) {
    problems.push("slug");
  }
  if (archive.name.trim().length === 0) {
    problems.push("name");
  }
  if (!isHttpsUrl(archive.sourceUrl)) {
    problems.push("sourceUrl");
  }

  const seen = new Set<string>();

  for (const project of archive.projects) {
    if (project.sourceId.trim().length === 0) {
      problems.push("project.sourceId");
    }
    if (seen.has(project.sourceId)) {
      problems.push(`duplicate:${project.sourceId}`);
    }
    seen.add(project.sourceId);

    if (!SLUG.test(project.slug)) {
      problems.push(`project.slug:${project.sourceId}`);
    }
    if (project.title.trim().length === 0) {
      problems.push(`project.title:${project.sourceId}`);
    }
    if (!isHttpsUrl(project.sourceUrl)) {
      problems.push(`project.sourceUrl:${project.sourceId}`);
    }
  }

  const forbidden = archive as ArchiveHackathon & Record<string, unknown>;
  for (const key of ["contractId", "contract_id", "phase", "ranking", "prizePaid", "onChain"]) {
    if (key in forbidden) {
      problems.push(`forbidden:${key}`);
    }
  }

  return problems;
}
