import { db } from "./chain";
import { readGuidance } from "./guidance";

/**
 * The words of a hackathon in more than one language, and the one that counts.
 *
 * This mirrors `sdk/src/content.ts`, which is where the recipe is explained;
 * it is written out here because nothing in the interface imports the SDK. The
 * two cannot drift unnoticed: both suites hash `fixtures/content-metadata.json`
 * and must reach `fixtures/content-metadata.sha256`.
 *
 * Only the authoritative language is hashed, into the constitution's
 * `metadata_hash`. A translation is never read by the hash, so adding or fixing
 * one after the lock cannot look like a change to what was promised.
 */
export const CONTENT_DOMAIN = "stelhacks.v1.content";

export const CONTENT_LANGUAGES = ["en", "tr"] as const;

export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];

/** What each language is called in its own words, which is how a reader finds theirs. */
export const LANGUAGE_NAMES: Record<ContentLanguage, string> = {
  en: "English",
  tr: "Türkçe",
};

export interface ContentVersion {
  description?: string;
  rules?: string;
  /** Keyed by the track's symbol, as it is on chain. */
  tracks?: Record<string, string>;
  guidance?: JudgingGuidance;
}

/** An example of what one mark looks like, on the contract's nought to a hundred scale. */
export interface Anchor {
  score: number;
  example: string;
}

/** What the organizer says about scoring one criterion. */
export interface CriterionGuidance {
  text?: string;
  anchors?: Anchor[];
}

/** Guidance by track symbol, then by criterion symbol. */
export type JudgingGuidance = Record<string, Record<string, CriterionGuidance>>;

export interface LocalizedContent {
  authoritative: ContentLanguage;
  versions: Partial<Record<ContentLanguage, ContentVersion>>;
}

export function isContentLanguage(value: unknown): value is ContentLanguage {
  return (CONTENT_LANGUAGES as readonly unknown[]).includes(value);
}

/** The language a `?lang=` value asks for, or nothing when it is absent or unknown. */
export function languageFrom(value: string | string[] | undefined): ContentLanguage | null {
  const asked = Array.isArray(value) ? value[0] : value;

  return isContentLanguage(asked) ? asked : null;
}

function normal(value: string | undefined): string {
  return (value ?? "").normalize("NFC").replace(/\r\n?/g, "\n");
}

export function canonicalContent(language: ContentLanguage, version: ContentVersion): Uint8Array {
  const tracks = Object.entries(version.tracks ?? {})
    .map(([id, description]) => [id, normal(description)] as const)
    .filter(([, description]) => description.length > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, description]) => ({ id, description }));

  /* Present only when there is some, so events locked before guidance existed
     keep the digest they were locked with. */
  const guidance = canonicalGuidance(version.guidance);

  return new TextEncoder().encode(
    `${CONTENT_DOMAIN}${JSON.stringify({
      language,
      description: normal(version.description),
      rules: normal(version.rules),
      tracks,
      ...(guidance.length > 0 ? { guidance } : {}),
    })}`,
  );
}

/** Guidance in one order, whatever order it was typed or stored in. */
function canonicalGuidance(guidance: JudgingGuidance | undefined) {
  return Object.entries(guidance ?? {})
    .map(([track, criteria]) => ({
      track,
      criteria: Object.entries(criteria)
        .map(([criterion, said]) => ({
          criterion,
          text: normal(said.text),
          anchors: (said.anchors ?? [])
            .map(({ score, example }) => ({ score, example: normal(example) }))
            .filter(({ example }) => example.length > 0)
            .sort((a, b) => a.score - b.score || order(a.example, b.example)),
        }))
        .filter(({ text, anchors }) => text.length > 0 || anchors.length > 0)
        .sort((a, b) => order(a.criterion, b.criterion)),
    }))
    .filter(({ criteria }) => criteria.length > 0)
    .sort((a, b) => order(a.track, b.track));
}

function order(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The 32 bytes the constitution stores as `metadata_hash`, over the authoritative text alone. */
export async function hashContent(content: LocalizedContent): Promise<Uint8Array> {
  const version = content.versions[content.authoritative] ?? {};
  const payload = canonicalContent(content.authoritative, version);

  return new Uint8Array(await crypto.subtle.digest("SHA-256", payload as BufferSource));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface ResolvedText {
  text: string;
  language: ContentLanguage;
  /** Whether this is the organizer's authoritative text rather than a translation. */
  authoritative: boolean;
  /** Whether the reader asked for another language and this stood in for it. */
  fellBack: boolean;
}

/**
 * What to show a reader who asked for a language, one field at a time.
 *
 * The fallback rules, which the page prints too:
 *  1. A translation with something in it is used when the reader asks for that
 *     language.
 *  2. Otherwise the authoritative text stands in, and is marked as having done
 *     so. This is decided per field, so a half translated event is half
 *     translated rather than falling back as a whole.
 *  3. Asking for the authoritative language, or for one that is not supported,
 *     shows the authoritative text unmarked.
 *  4. A field with no text in any language is absent.
 */
export function resolveText(
  content: LocalizedContent,
  requested: unknown,
  read: (version: ContentVersion) => string | undefined,
): ResolvedText | null {
  const wanted = isContentLanguage(requested) ? requested : content.authoritative;
  const original = normal(read(content.versions[content.authoritative] ?? {})).trim();

  if (wanted !== content.authoritative) {
    const translated = normal(read(content.versions[wanted] ?? {})).trim();

    if (translated.length > 0) {
      return { text: translated, language: wanted, authoritative: false, fellBack: false };
    }

    if (original.length > 0) {
      return { text: original, language: content.authoritative, authoritative: true, fellBack: true };
    }

    return null;
  }

  return original.length > 0
    ? { text: original, language: wanted, authoritative: true, fellBack: false }
    : null;
}

/** Whether anything at all has been written in a language. */
export function isWritten(content: LocalizedContent, language: ContentLanguage): boolean {
  const version = content.versions[language];

  return (
    version !== undefined &&
    [version.description, version.rules, ...Object.values(version.tracks ?? {})].some(
      (part) => (part ?? "").trim().length > 0,
    )
  );
}

/** One track's description for a reader, with the same fallback as everything else. */
export function resolveTrack(
  content: LocalizedContent,
  requested: unknown,
  track: string,
): ResolvedText | null {
  return resolveText(content, requested, (version) => version.tracks?.[track]);
}

/**
 * Whether the text on the page is the text the lock committed to.
 *
 *  - `none`: the rules carry no content digest. Events locked before this
 *    existed sent zeroes, and nothing can be said either way.
 *  - `matches`: the authoritative text hashes to the stored digest.
 *  - `differs`: it does not, meaning the authoritative text was edited after the
 *    lock, and the page says so rather than hiding it.
 */
export type Commitment = "none" | "matches" | "differs";

export async function commitmentOf(
  content: LocalizedContent,
  stored: string | null,
): Promise<Commitment> {
  if (stored === null || /^0*$/.test(stored)) {
    return "none";
  }

  return toHex(await hashContent(content)) === stored.toLowerCase() ? "matches" : "differs";
}

/** A link to the same page in another content language, keeping the tab. */
export function hrefFor(tab: string | null, language: ContentLanguage | null): string {
  const query = new URLSearchParams();

  if (tab !== null && tab !== "details") {
    query.set("tab", tab);
  }

  if (language !== null) {
    query.set("lang", language);
  }

  const text = query.toString();

  return text.length === 0 ? "?" : `?${text}`;
}

/**
 * Everything written about one event, in every language, from the database.
 *
 * Tolerant of a database one migration behind: a missing table or column reads
 * as an event with only its authoritative English text, because a hackathon
 * page that fails to render over missing translations is worse than one that
 * shows the original.
 */
export async function loadContent(
  contractId: string,
  fallbackDescription: string | null,
): Promise<LocalizedContent> {
  const empty: LocalizedContent = {
    authoritative: "en",
    versions: { en: { description: fallbackDescription ?? undefined } },
  };

  if (db === null) {
    return empty;
  }

  const [event, translations, tracks, guidance] = await Promise.all([
    db
      .from("hackathons")
      .select("content_language, description, rules")
      .eq("contract_id", contractId)
      .maybeSingle(),
    db.from("hackathon_translations").select("language, description, rules").eq("contract_id", contractId),
    db.from("track_descriptions").select("track, language, description").eq("contract_id", contractId),
    /* Asked for by itself, so a database without this column loses the guidance
       and not the description and rules beside it. */
    db.from("hackathons").select("judging_guidance").eq("contract_id", contractId).maybeSingle(),
  ]);

  if (event.error !== null || event.data === null) {
    return empty;
  }

  const authoritative = isContentLanguage(event.data.content_language)
    ? event.data.content_language
    : "en";

  const versions: Partial<Record<ContentLanguage, ContentVersion>> = {
    [authoritative]: {
      description: event.data.description ?? undefined,
      rules: event.data.rules ?? undefined,
      guidance: readGuidance(guidance.data?.judging_guidance),
    },
  };

  /* The authoritative language has exactly one home, the event row. A
     translation row in that language is a stale leftover and is not read, which
     keeps the hashed text and the shown text the same text. */
  for (const row of translations.data ?? []) {
    if (isContentLanguage(row.language) && row.language !== authoritative) {
      versions[row.language] = {
        description: row.description ?? undefined,
        rules: row.rules ?? undefined,
      };
    }
  }

  for (const row of tracks.data ?? []) {
    if (!isContentLanguage(row.language)) {
      continue;
    }

    const version = (versions[row.language] ??= {});
    version.tracks = { ...version.tracks, [row.track as string]: row.description as string };
  }

  return { authoritative, versions };
}
