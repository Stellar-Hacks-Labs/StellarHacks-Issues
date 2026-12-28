import {
  slugFrom,
  type ArchiveHackathon,
  type ArchiveMember,
  type ArchiveProject,
  type ImportAdapter,
  type ImportInput,
} from "./archive.ts";
import { csvField, parseCsv } from "./csv.ts";
import { githubLogin } from "./github.ts";
import { parseGalleryHtml } from "./html.ts";

/**
 * Devpost gallery, export file or public page, mapped onto the archive shape.
 *
 * The source URL is taken from the caller rather than invented from a title,
 * because the record of where the data came from is part of the import: a
 * gallery that cannot name its source cannot be checked against Devpost later.
 */

export const devpostAdapter: ImportAdapter = {
  provider: "devpost",
  parse: parseDevpost,
};

export function parseDevpost(input: ImportInput): ArchiveHackathon {
  const format = input.format ?? sniff(input.body);

  if (format === "json") {
    return fromJson(input.body, input.sourceUrl);
  }

  if (format === "csv") {
    return fromCsv(input.body, input.sourceUrl);
  }

  return fromHtml(input.body, input.sourceUrl);
}

function sniff(body: string): "json" | "csv" | "html" {
  const trimmed = body.trim();

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return "json";
  }

  if (/^<!doctype html/i.test(trimmed) || /<html[\s>]/i.test(trimmed) || /gallery-item/i.test(trimmed)) {
    return "html";
  }

  if (trimmed.includes(",") && /\n/.test(trimmed)) {
    return "csv";
  }

  return "html";
}

function fromJson(body: string, sourceUrl: string): ArchiveHackathon {
  const parsed = JSON.parse(body) as unknown;
  const root = asRecord(parsed);
  const hackathon = asRecord(root["hackathon"] ?? root);
  const projects = asArray(root["projects"] ?? root["software"] ?? root["submissions"]);

  const name = text(hackathon["title"] ?? hackathon["name"]) ?? hostLabel(sourceUrl);
  const sourceId = text(hackathon["id"] ?? hackathon["slug"]) ?? slugFrom(name, "devpost-event");

  return {
    provider: "devpost",
    sourceId,
    slug: slugFrom(text(hackathon["slug"]) ?? name, sourceId),
    name,
    tagline: text(hackathon["tagline"] ?? hackathon["subtitle"]),
    sourceUrl: text(hackathon["url"] ?? root["sourceUrl"]) ?? sourceUrl,
    projects: projects.map((entry, index) => projectFromJson(asRecord(entry), sourceUrl, index)),
  };
}

function projectFromJson(entry: Record<string, unknown>, galleryUrl: string, index: number): ArchiveProject {
  const title = text(entry["title"] ?? entry["name"]) ?? `Project ${index + 1}`;
  const sourceUrl = text(entry["url"] ?? entry["submission_url"] ?? entry["submissionUrl"]) ?? galleryUrl;
  const sourceId = text(entry["id"] ?? entry["software_id"]) ?? slugFrom(title, `project-${index + 1}`);

  return {
    sourceId,
    slug: slugFrom(text(entry["slug"]) ?? title, sourceId),
    title,
    summary: text(entry["tagline"] ?? entry["summary"] ?? entry["about"]),
    sourceUrl,
    repositoryUrl: httpsOrNull(text(entry["github"] ?? entry["repository_url"] ?? nested(entry, "links", "github"))),
    demoUrl: httpsOrNull(text(entry["video"] ?? entry["demo"] ?? nested(entry, "links", "demo"))),
    liveUrl: httpsOrNull(text(entry["website"] ?? entry["live"] ?? nested(entry, "links", "live"))),
    tracks: stringList(entry["tracks"] ?? entry["categories"]),
    listedPrizes: stringList(entry["prizes"] ?? entry["listedPrizes"] ?? entry["winner"]),
    members: membersFrom(entry["team"] ?? entry["members"] ?? entry["team_members"]),
  };
}

function fromCsv(body: string, sourceUrl: string): ArchiveHackathon {
  const rows = parseCsv(body);
  const name = hostLabel(sourceUrl);
  const sourceId = slugFrom(name, "devpost-event");

  return {
    provider: "devpost",
    sourceId,
    slug: sourceId,
    name,
    tagline: null,
    sourceUrl,
    projects: rows.map((row, index) => projectFromCsv(row, sourceUrl, index)),
  };
}

function projectFromCsv(row: Record<string, string>, galleryUrl: string, index: number): ArchiveProject {
  const title = csvField(row, ["Project Title", "Title", "Software Title"]) || `Project ${index + 1}`;
  const source =
    csvField(row, ["Submission Url", "Submission URL", "Project Url", "URL"]) || galleryUrl;
  const sourceId = slugFrom(title, `project-${index + 1}`);
  const handles = splitList(csvField(row, ["Team Member Usernames", "Team Members", "Team Member Names"]));
  const githubs = splitList(csvField(row, ["Team Member GitHub", "GitHub"]));

  return {
    sourceId,
    slug: sourceId,
    title,
    summary: emptyToNull(csvField(row, ["About The Project", "Tagline", "Elevator Pitch"])),
    sourceUrl: source.startsWith("http") ? source : galleryUrl,
    repositoryUrl: httpsOrNull(firstUrl(csvField(row, ["Try it out Links", "GitHub", "Repository"]))),
    demoUrl: httpsOrNull(csvField(row, ["Video Demo Link", "Video"])),
    liveUrl: httpsOrNull(firstUrl(csvField(row, ["Try it out Links", "Website"]))),
    tracks: splitList(csvField(row, ["Tracks", "Opt-In Prizes", "Categories"])),
    listedPrizes: splitList(csvField(row, ["Winner", "Prizes", "Prize"])),
    members: handles.map((handle, memberIndex) => ({
      handle,
      github: githubLogin(githubs[memberIndex] ?? handle),
    })),
  };
}

function fromHtml(body: string, sourceUrl: string): ArchiveHackathon {
  const gallery = parseGalleryHtml(body, sourceUrl);
  const name = gallery.name ?? hostLabel(sourceUrl);
  const sourceId = slugFrom(hostLabel(sourceUrl), "devpost-event");

  return {
    provider: "devpost",
    sourceId,
    slug: slugFrom(name, sourceId),
    name,
    tagline: gallery.tagline,
    sourceUrl,
    projects: gallery.cards.map((card) => ({
      sourceId: card.sourceId,
      slug: slugFrom(card.title, card.sourceId),
      title: card.title,
      summary: card.tagline,
      sourceUrl: card.sourceUrl,
      repositoryUrl: null,
      demoUrl: null,
      liveUrl: null,
      tracks: [],
      listedPrizes: [],
      members: card.members.map((handle) => ({
        handle,
        github: githubLogin(handle),
      })),
    })),
  };
}

function membersFrom(value: unknown): ArchiveMember[] {
  if (typeof value === "string") {
    return splitList(value).map((handle) => ({ handle, github: githubLogin(handle) }));
  }

  return asArray(value).map((entry) => {
    if (typeof entry === "string") {
      return { handle: entry, github: githubLogin(entry) };
    }

    const record = asRecord(entry);
    const handle = text(record["username"] ?? record["handle"] ?? record["name"]) ?? "member";
    const github = githubLogin(text(record["github"] ?? record["github_username"] ?? handle));

    return { handle, github };
  });
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | null {
  if (typeof value === "number") {
    return String(value);
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function nested(entry: Record<string, unknown>, parent: string, key: string): unknown {
  return asRecord(entry[parent])[key];
}

function stringList(value: unknown): string[] {
  if (typeof value === "string") {
    return splitList(value);
  }

  return asArray(value)
    .map((entry) => (typeof entry === "string" ? entry.trim() : text(asRecord(entry)["name"] ?? asRecord(entry)["title"])))
    .filter((entry): entry is string => entry !== null && entry.length > 0);
}

function splitList(value: string): string[] {
  return value
    .split(/[,;|]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function firstUrl(value: string): string {
  return splitList(value)[0] ?? value;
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

function emptyToNull(value: string): string | null {
  return value.length > 0 ? value : null;
}

function hostLabel(sourceUrl: string): string {
  try {
    return new URL(sourceUrl).hostname.replace(/\.devpost\.com$/i, "").replace(/^www\./, "");
  } catch {
    return "Imported Devpost event";
  }
}
