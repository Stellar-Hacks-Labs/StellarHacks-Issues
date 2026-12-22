import {
  slugFrom,
  type ArchiveHackathon,
  type ArchiveMember,
  type ArchiveProject,
  type ImportAdapter,
  type ImportInput,
} from "./archive";
import { githubLogin } from "./github";

/**
 * A DoraHacks hackathon export, mapped onto the archive shape.
 *
 * DoraHacks stores projects as BUIDLs, groups them under hackathon tracks, and
 * hangs sponsor bounties off the event and the entry. None of those names
 * survive into the archive: a BUIDL becomes a project, a bounty becomes a
 * listed prize, and the source URL is kept so a reader can still open the
 * original. The caller supplies that URL rather than inventing one from a
 * title, because a gallery that cannot name its source cannot be checked
 * against DoraHacks later.
 */

export const doraHacksAdapter: ImportAdapter = {
  provider: "dorahacks",
  parse: parseDoraHacks,
};

export function parseDoraHacks(input: ImportInput): ArchiveHackathon {
  const parsed = JSON.parse(input.body) as unknown;
  const root = unwrap(asRecord(parsed));
  const hackathon = asRecord(root["hackathon"] ?? root);
  const buidls = buidlsOf(root, hackathon);

  const name = text(hackathon["title"] ?? hackathon["name"]) ?? hostLabel(input.sourceUrl);
  const sourceId =
    text(hackathon["uname"] ?? hackathon["slug"] ?? hackathon["id"] ?? hackathon["hackathon_id"]) ??
    slugFrom(name, "dorahacks-event");

  const sourceUrl =
    httpsOrNull(text(hackathon["url"] ?? hackathon["hackathon_url"] ?? root["sourceUrl"] ?? root["source_url"])) ??
    input.sourceUrl;

  return {
    provider: "dorahacks",
    sourceId,
    slug: slugFrom(text(hackathon["uname"] ?? hackathon["slug"]) ?? name, sourceId),
    name,
    tagline: text(hackathon["description"] ?? hackathon["summary"] ?? hackathon["tagline"]),
    sourceUrl,
    projects: uniqueProjects(buidls.map((entry, index) => projectFromBuidl(asRecord(entry), sourceUrl, index))),
  };
}

function unwrap(root: Record<string, unknown>): Record<string, unknown> {
  const nested = asRecord(root["data"]);

  if (Object.keys(nested).length === 0) {
    return root;
  }

  if (nested["hackathon"] !== undefined || nested["buidls"] !== undefined || nested["title"] !== undefined) {
    return nested;
  }

  return root;
}

function buidlsOf(root: Record<string, unknown>, hackathon: Record<string, unknown>): unknown[] {
  const nested = asArray(hackathon["buidls"]);

  if (nested.length > 0) {
    return nested;
  }

  const fromRoot = asArray(root["buidls"]);

  if (fromRoot.length > 0) {
    return fromRoot;
  }

  return asArray(root["projects"] ?? hackathon["projects"]);
}

function projectFromBuidl(buidl: Record<string, unknown>, hackathonUrl: string, index: number): ArchiveProject {
  const title = text(buidl["name"] ?? buidl["title"]) ?? `Project ${index + 1}`;
  const sourceId = text(buidl["id"] ?? buidl["buidl_id"]) ?? slugFrom(title, `buidl-${index + 1}`);
  const sourceUrl =
    httpsOrNull(text(buidl["url"] ?? buidl["buidl_url"])) ??
    httpsOrNull(`https://dorahacks.io/buidl/${sourceId}`) ??
    hackathonUrl;

  return {
    sourceId,
    slug: slugFrom(title, sourceId),
    title,
    summary: text(buidl["vision"] ?? buidl["tagline"] ?? buidl["description"]),
    sourceUrl,
    repositoryUrl: httpsOrNull(
      text(buidl["github_page"] ?? buidl["github_url"] ?? buidl["github"] ?? buidl["repo_url"]),
    ),
    demoUrl: httpsOrNull(text(buidl["video_link"] ?? buidl["video_url"] ?? buidl["demo_video"])),
    liveUrl: httpsOrNull(text(buidl["demo_link"] ?? buidl["demo_url"] ?? buidl["website"] ?? buidl["live_url"])),
    tracks: namedList(buidl["tracks"] ?? buidl["track"]),
    listedPrizes: unique([...namedList(buidl["bounties"]), ...namedList(buidl["prizes"]), ...namedList(buidl["awards"])]),
    members: membersFrom(buidl),
  };
}

function membersFrom(buidl: Record<string, unknown>): ArchiveMember[] {
  const rows: unknown[] = [
    ...asArray(buidl["hackers"]),
    ...asArray(buidl["members"]),
    ...asArray(buidl["team"]),
    ...asArray(asRecord(buidl["team"])["members"]),
  ];

  const owner = buidl["owner"] ?? buidl["hacker"];

  if (owner !== undefined) {
    rows.unshift(owner);
  }

  const members: ArchiveMember[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const member = memberFrom(row);

    if (member === null || seen.has(member.handle.toLowerCase())) {
      continue;
    }

    seen.add(member.handle.toLowerCase());
    members.push(member);
  }

  return members;
}

function memberFrom(value: unknown): ArchiveMember | null {
  if (typeof value === "string") {
    const handle = text(value);

    return handle === null ? null : { handle, github: githubLogin(handle) };
  }

  const row = asRecord(value);

  if (Object.keys(row).length === 0) {
    return null;
  }

  const nested = firstRecord(row["hacker"], row["user"], row);
  const handle = text(
    nested["username"] ?? nested["handle"] ?? nested["nick_name"] ?? nested["name"] ?? row["username"] ?? row["handle"],
  );

  if (handle === null) {
    return null;
  }

  return {
    handle,
    github: githubLogin(
      text(
        nested["github"] ??
          nested["github_id"] ??
          nested["github_url"] ??
          nested["github_username"] ??
          nested["github_page"] ??
          row["github"],
      ),
    ),
  };
}

function uniqueProjects(projects: ArchiveProject[]): ArchiveProject[] {
  const seen = new Set<string>();
  const out: ArchiveProject[] = [];

  for (const project of projects) {
    if (seen.has(project.sourceId)) {
      continue;
    }

    seen.add(project.sourceId);
    out.push(project);
  }

  return out;
}

function namedList(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number") {
    const name = text(value);

    return name === null ? [] : [name];
  }

  return unique(
    asArray(value)
      .map((entry) => {
        if (typeof entry === "string" || typeof entry === "number") {
          return text(entry);
        }

        const row = asRecord(entry);
        return text(row["name"] ?? row["title"] ?? row["bounty"] ?? row["track"]);
      })
      .filter((entry): entry is string => entry !== null),
  );
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const value of values) {
    if (!seen.has(value)) {
      seen.add(value);
      out.push(value);
    }
  }

  return out;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function firstRecord(...values: unknown[]): Record<string, unknown> {
  for (const value of values) {
    const row = asRecord(value);

    if (Object.keys(row).length > 0) {
      return row;
    }
  }

  return {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function httpsOrNull(value: string | null): string | null {
  if (value === null || value.length === 0) {
    return null;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function hostLabel(sourceUrl: string): string {
  try {
    const parts = new URL(sourceUrl).pathname.split("/").filter((part) => part.length > 0);
    return parts[parts.length - 1] ?? "Imported DoraHacks event";
  } catch {
    return "Imported DoraHacks event";
  }
}
