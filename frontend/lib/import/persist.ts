import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { ArchiveHackathon } from "./archive.ts";
import type { ImportStore, StoredHackathon } from "./store.ts";

/**
 * The archive tables, written only with the service role.
 *
 * Imported rows are not chain derived and not typed by a visitor, so no client
 * key may insert them. A re-run upserts on the source identifiers, which is
 * what keeps a second import from creating a second copy of the same project.
 */

export function supabaseStore(db: SupabaseClient): ImportStore {
  return {
    async get(provider, sourceId) {
      const { data: hackathon } = await db
        .from("imported_hackathons")
        .select("id, provider, source_id, slug, name, tagline, source_url, updated_at")
        .eq("provider", provider)
        .eq("source_id", sourceId)
        .maybeSingle();

      if (hackathon === null) {
        return null;
      }

      return readHackathon(db, hackathon as HackathonRow);
    },
    async put(archive) {
      const { data: hackathon, error } = await db
        .from("imported_hackathons")
        .upsert(
          {
            provider: archive.provider,
            source_id: archive.sourceId,
            slug: archive.slug,
            name: archive.name,
            tagline: archive.tagline,
            source_url: archive.sourceUrl,
          },
          { onConflict: "provider,source_id" },
        )
        .select("id, provider, source_id, slug, name, tagline, source_url, updated_at")
        .single();

      if (error !== null || hackathon === null) {
        throw new Error(error?.message ?? "could not write the imported hackathon");
      }

      const hackathonId = (hackathon as HackathonRow).id;

      for (const project of archive.projects) {
        const { data: written, error: projectError } = await db
          .from("imported_projects")
          .upsert(
            {
              hackathon_id: hackathonId,
              source_id: project.sourceId,
              slug: project.slug,
              title: project.title,
              summary: project.summary,
              source_url: project.sourceUrl,
              repository_url: project.repositoryUrl,
              demo_url: project.demoUrl,
              live_url: project.liveUrl,
              tracks: project.tracks,
              listed_prizes: project.listedPrizes,
            },
            { onConflict: "hackathon_id,source_id" },
          )
          .select("id")
          .single();

        if (projectError !== null || written === null) {
          throw new Error(projectError?.message ?? "could not write an imported project");
        }

        const projectId = (written as { id: string }).id;

        await db.from("imported_members").delete().eq("project_id", projectId);

        if (project.members.length > 0) {
          const { error: memberError } = await db.from("imported_members").insert(
            project.members.map((member) => ({
              project_id: projectId,
              handle: member.handle,
              github_username: member.github,
            })),
          );

          if (memberError !== null) {
            throw new Error(memberError.message);
          }
        }
      }

      return (await readHackathon(db, hackathon as HackathonRow))!;
    },
    async list() {
      const { data } = await db
        .from("imported_hackathons")
        .select("id, provider, source_id, slug, name, tagline, source_url, updated_at")
        .order("name");

      const rows: StoredHackathon[] = [];

      for (const row of (data ?? []) as HackathonRow[]) {
        const archive = await readHackathon(db, row);
        if (archive !== null) {
          rows.push(archive);
        }
      }

      return rows;
    },
  };
}

export function storeFromEnv(): ImportStore | null {
  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];

  if (url === undefined || key === undefined || url.length === 0 || key.length === 0) {
    return null;
  }

  return supabaseStore(createClient(url, key, { auth: { persistSession: false } }));
}

interface HackathonRow {
  id: string;
  provider: ArchiveHackathon["provider"];
  source_id: string;
  slug: string;
  name: string;
  tagline: string | null;
  source_url: string;
  updated_at: string;
}

async function readHackathon(db: SupabaseClient, row: HackathonRow): Promise<StoredHackathon | null> {
  const { data: projects } = await db
    .from("imported_projects")
    .select(
      "id, source_id, slug, title, summary, source_url, repository_url, demo_url, live_url, tracks, listed_prizes",
    )
    .eq("hackathon_id", row.id)
    .order("title");

  const mapped = [];

  for (const project of projects ?? []) {
    const record = project as Record<string, unknown>;
    const { data: members } = await db
      .from("imported_members")
      .select("handle, github_username")
      .eq("project_id", record["id"]);

    mapped.push({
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

  return {
    provider: row.provider,
    sourceId: row.source_id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    sourceUrl: row.source_url,
    projects: mapped,
    updatedAt: row.updated_at,
  };
}
