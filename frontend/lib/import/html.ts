/**
 * A public Devpost gallery page, reduced to the fields a listing actually
 * publishes.
 *
 * The live markup changes without notice, so the parser looks for the stable
 * hooks a gallery has kept: a software link, a title, a tagline, member
 * handles and a software id. Anything else on the page is ignored rather than
 * guessed at.
 */

export interface GalleryCard {
  sourceId: string;
  title: string;
  tagline: string | null;
  sourceUrl: string;
  members: string[];
}

export function parseGalleryHtml(html: string, pageUrl: string): {
  name: string | null;
  tagline: string | null;
  cards: GalleryCard[];
} {
  const name =
    textOf(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i) ??
    textOf(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
    textOf(html, /<title[^>]*>([\s\S]*?)<\/title>/i);

  const tagline =
    textOf(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
    textOf(html, /<p[^>]*class=["'][^"']*tagline[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);

  const cards: GalleryCard[] = [];
  const openings = [...html.matchAll(/<(?:div|article|li)([^>]*(?:gallery-item|software-entry|submission)[^>]*)>/gi)];

  for (let i = 0; i < openings.length; i += 1) {
    const opening = openings[i]!;
    const start = (opening.index ?? 0) + opening[0].length;
    const end = openings[i + 1]?.index ?? html.length;
    const block = `${opening[0]}${html.slice(start, end)}`;
    const href =
      attrOf(block, /<a[^>]+href=["']([^"']*devpost\.com\/software\/[^"']+)["'][^>]*>/i) ??
      attrOf(block, /<a[^>]+class=["'][^"']*link-to-software[^"']*["'][^>]+href=["']([^"']+)["']/i);

    if (href === null) {
      continue;
    }

    const sourceUrl = absolutize(href, pageUrl);
    const sourceId =
      attrOf(opening[0], /data-software-id=["']([^"']+)["']/i) ??
      attrOf(block, /data-software-id=["']([^"']+)["']/i) ??
      idFromSoftwareUrl(sourceUrl);
    const title =
      textOf(block, /<h[2-5][^>]*>([\s\S]*?)<\/h[2-5]>/i) ??
      textOf(block, /<a[^>]*>([\s\S]*?)<\/a>/i);

    if (title === null || sourceId === null) {
      continue;
    }

    const members = membersOf(block);

    cards.push({
      sourceId,
      title,
      tagline: textOf(block, /<(?:p|span)[^>]*class=["'][^"']*tagline[^"']*["'][^>]*>([\s\S]*?)<\/(?:p|span)>/i),
      sourceUrl,
      members,
    });
  }

  return { name, tagline, cards };
}

export function parseProjectHtml(html: string, pageUrl: string): {
  title: string | null;
  summary: string | null;
  repositoryUrl: string | null;
  demoUrl: string | null;
  liveUrl: string | null;
  tracks: string[];
  listedPrizes: string[];
  members: { handle: string; github: string | null }[];
} {
  const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]!);

  return {
    title: textOf(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i),
    summary:
      textOf(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
      textOf(html, /<p[^>]*id=["']app-details-left["'][^>]*>([\s\S]*?)<\/p>/i),
    repositoryUrl: links.find((href) => /github\.com\//i.test(href)) ?? null,
    demoUrl: links.find((href) => /youtube\.com|youtu\.be|vimeo\.com/i.test(href)) ?? null,
    liveUrl:
      links.find(
        (href) =>
          /^https:\/\//i.test(href) &&
          !/devpost\.com|github\.com|youtube\.com|youtu\.be|vimeo\.com/i.test(href),
      ) ?? null,
    tracks: labelledList(html, /track/i),
    listedPrizes: labelledList(html, /prize|winner|submitted to/i),
    members: membersFromProject(html),
  };
}

function membersOf(block: string): string[] {
  const labelled = textOf(block, /<(?:span|p|div)[^>]*class=["'][^"']*members[^"']*["'][^>]*>([\s\S]*?)<\/(?:span|p|div)>/i);

  if (labelled === null) {
    return [];
  }

  return labelled
    .split(/,| and /i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function membersFromProject(html: string): { handle: string; github: string | null }[] {
  const members: { handle: string; github: string | null }[] = [];
  const section = html.match(/<(?:ul|div)[^>]*(?:software-team|members)[^>]*>([\s\S]*?)<\/(?:ul|div)>/i)?.[1] ?? html;

  for (const match of section.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = match[1]!;
    const handle = stripTags(match[2] ?? "").trim();

    if (handle.length === 0) {
      continue;
    }

    const github = /github\.com\/([A-Za-z0-9-]+)/i.exec(href)?.[1] ?? null;
    const profile = /devpost\.com\/([A-Za-z0-9_-]+)/i.exec(href)?.[1] ?? null;

    if (github === null && profile === null && !/team|member/i.test(section)) {
      continue;
    }

    members.push({ handle: profile ?? handle, github });
  }

  return uniqueMembers(members);
}

function uniqueMembers(members: { handle: string; github: string | null }[]) {
  const seen = new Set<string>();
  const unique: { handle: string; github: string | null }[] = [];

  for (const member of members) {
    const key = member.handle.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(member);
  }

  return unique;
}

function labelledList(html: string, label: RegExp): string[] {
  const found: string[] = [];

  const heading = new RegExp(
    `<(?:h[2-4]|p|dt)[^>]*>[^<]*${label.source}[^<]*</(?:h[2-4]|p|dt)>([\\s\\S]{0,800})`,
    "i",
  );
  const block = heading.exec(html)?.[1] ?? "";

  for (const match of block.matchAll(/<(?:li|span|a)[^>]*>([\s\S]*?)<\/(?:li|span|a)>/gi)) {
    const text = stripTags(match[1] ?? "").trim();
    if (text.length > 0 && text.length < 80) {
      found.push(text);
    }
  }

  return [...new Set(found)];
}

function idFromSoftwareUrl(url: string): string | null {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "");
    const slug = path.split("/").pop();
    return slug !== undefined && slug.length > 0 ? slug : null;
  } catch {
    return null;
  }
}

function absolutize(href: string, pageUrl: string): string {
  try {
    return new URL(href, pageUrl).toString();
  } catch {
    return href;
  }
}

function textOf(html: string, pattern: RegExp): string | null {
  const match = pattern.exec(html);
  if (match?.[1] === undefined) {
    return null;
  }

  const text = decode(stripTags(match[1])).trim();
  return text.length > 0 ? text : null;
}

function attrOf(html: string, pattern: RegExp): string | null {
  return pattern.exec(html)?.[1] ?? null;
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

function decode(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
