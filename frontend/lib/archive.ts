import { db } from "./chain";
import type { ArchiveHackathon, ArchiveProject, ImportProvider } from "./import/archive";
import { isImportProvider } from "./import/archive";

/**
 * Imported galleries, read for the archive pages.
 *
 * These queries never touch `hackathons` or `hackathon_state`. An imported
 * event has no contract, and joining it to the chain tables is how a listing
 * would start treating history as a live result.
 */

export interface ArchiveSummary {
  slug: string;
  name: string;
  tagline: string | null;
  provider: ImportProvider;
  sourceUrl: string;
  projectCount: number;
}

export async function listArchives(): Promise<ArchiveSummary[]> {
  if (db === null) {
    return [];
  }

  const { data, error } = await db
    .from("imported_hackathons")
    .select("id, slug, name, tagline, provider, source_url")
    .order("name");

  if (error !== null || data === null) {
    return [];
  }

  const summaries: ArchiveSummary[] = [];

  for (const row of data as Record<string, unknown>[]) {
    if (!isImportProvider(row["provider"])) {
      continue;
    }

    const { count } = await db
      .from("imported_projects")
      .select("id", { count: "exact", head: true })
      .eq("hackathon_id", row["id"]);

    summaries.push({
      slug: String(row["slug"]),
      name: String(row["name"]),
      tagline: (row["tagline"] as string | null) ?? null,
      provider: row["provider"],
      sourceUrl: String(row["source_url"]),
      projectCount: count ?? 0,
    });
  }

  return summaries;
}

export async function findArchive(slug: string): Promise<(ArchiveHackathon & { id: string }) | null> {
  if (db === null) {
    return null;
  }

  const { data, error } = await db
    .from("imported_hackathons")
    .select("id, provider, source_id, slug, name, tagline, source_url")
    .eq("slug", slug)
    .maybeSingle();

  if (error !== null || data === null || !isImportProvider((data as Record<string, unknown>)["provider"])) {
    return null;
  }

  const row = data as Record<string, unknown>;
  const projects = await projectsOf(String(row["id"]));

  return {
    id: String(row["id"]),
    provider: row["provider"] as ImportProvider,
    sourceId: String(row["source_id"]),
    slug: String(row["slug"]),
    name: String(row["name"]),
    tagline: (row["tagline"] as string | null) ?? null,
    sourceUrl: String(row["source_url"]),
    projects,
  };
}

export async function findArchiveProject(
  hackathonSlug: string,
  projectSlug: string,
): Promise<{ hackathon: ArchiveHackathon & { id: string }; project: ArchiveProject & { id: string } } | null> {
  const hackathon = await findArchive(hackathonSlug);

  if (hackathon === null || db === null) {
    return null;
  }

  const { data } = await db
    .from("imported_projects")
    .select("id, source_id, slug")
    .eq("hackathon_id", hackathon.id)
    .eq("slug", projectSlug)
    .maybeSingle();

  if (data === null) {
    return null;
  }

  const project = hackathon.projects.find((one) => one.slug === projectSlug);

  if (project === undefined) {
    return null;
  }

  return {
    hackathon,
    project: { ...project, id: String((data as { id: string }).id) },
  };
}

export async function claimsForProfile(profileId: string): Promise<
  { hackathonSlug: string; hackathonName: string; projectSlug: string; title: string; provider: ImportProvider }[]
> {
  if (db === null) {
    return [];
  }

  const { data, error } = await db
    .from("imported_claims")
    .select("project_id")
    .eq("profile_id", profileId);

  if (error !== null || data === null) {
    return [];
  }

  const claimed = [];

  for (const row of data as { project_id: string }[]) {
    const { data: project } = await db
      .from("imported_projects")
      .select("slug, title, hackathon_id")
      .eq("id", row.project_id)
      .maybeSingle();

    if (project === null) {
      continue;
    }

    const record = project as { slug: string; title: string; hackathon_id: string };
    const { data: hackathon } = await db
      .from("imported_hackathons")
      .select("slug, name, provider")
      .eq("id", record.hackathon_id)
      .maybeSingle();

    if (hackathon === null || !isImportProvider((hackathon as { provider: unknown }).provider)) {
      continue;
    }

    const event = hackathon as { slug: string; name: string; provider: ImportProvider };

    claimed.push({
      hackathonSlug: event.slug,
      hackathonName: event.name,
      projectSlug: record.slug,
      title: record.title,
      provider: event.provider,
    });
  }

  return claimed;
}

async function projectsOf(hackathonId: string): Promise<ArchiveProject[]> {
  if (db === null) {
    return [];
  }

  const { data } = await db
    .from("imported_projects")
    .select(
      "id, source_id, slug, title, summary, source_url, repository_url, demo_url, live_url, tracks, listed_prizes",
    )
    .eq("hackathon_id", hackathonId)
    .order("title");

  const projects: ArchiveProject[] = [];

  for (const project of data ?? []) {
    const record = project as Record<string, unknown>;
    const { data: members } = await db
      .from("imported_members")
      .select("handle, github_username")
      .eq("project_id", record["id"]);

    projects.push({
      sourceId: String(record["source_id"]),
      slug: String(record["slug"]),
      title: String(record["title"]),
      summary: (record["summary"] as string | null) ?? null,
      sourceUrl: String(record["source_url"]),
      repositoryUrl: (record["repository_url"] as string | null) ?? null,
      demoUrl: (record["demo_url"] as string | null) ?? null,
      liveUrl: (record["live_url"] as string | null) ?? null,
      tracks: (record["tracks"] as string[]) ?? [],
      listedPrizes: (record["listed_prizes"] as string[]) ?? [],
      members: (members ?? []).map((member) => ({
        handle: String((member as { handle: string }).handle),
        github: ((member as { github_username: string | null }).github_username) ?? null,
      })),
    });
  }

  return projects;
}
