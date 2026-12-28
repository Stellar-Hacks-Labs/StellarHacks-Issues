import { hash } from "@stellar/stellar-sdk";

import type { Digest } from "./merkle.js";

/**
 * The words of a hackathon, in more than one language, and the one of them
 * that counts.
 *
 * The interface has two languages and an event's own text has so far had one.
 * Adding the second raises a question that matters more here than on any other
 * site: if the Turkish description and the English one disagree, which of them
 * did the organizer promise? The answer has to be fixed before registration
 * opens and it has to be checkable, so it is written into the document the
 * constitution already commits to.
 *
 * Nothing about the constitution's own layout changes. The constitution has
 * always carried `metadata_hash`, "the hash of the off chain metadata", and the
 * create form sent thirty two zeroes for it because there was nothing to
 * commit to. This is that thing. One language is declared authoritative, only
 * its text is hashed, and the language code is part of what is hashed, so
 * relabelling the same words as the other language is a different digest too.
 * A translation never reaches the hash, which is what lets one be corrected, or
 * added a month after the lock, without looking like tampering.
 */
export const CONTENT_DOMAIN = "stelhacks.v1.content";

/** The languages the interface speaks, and so the ones content may be written in. */
export const CONTENT_LANGUAGES = ["en", "tr"] as const;

export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];

/** What is written about an event in one language. Every part is optional. */
export interface ContentVersion {
  /** The long description, the introduction on the event page. */
  description?: string;
  /** The rules in prose, which the structured constitution cannot say. */
  rules?: string;
  /** A sentence or more about each track, keyed by the track's symbol. */
  tracks?: Record<string, string>;
  /** How judges are asked to read the rubric. */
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

/** Every language an event has been written in, and which one is authoritative. */
export interface LocalizedContent {
  authoritative: ContentLanguage;
  versions: Partial<Record<ContentLanguage, ContentVersion>>;
}

export function isContentLanguage(value: unknown): value is ContentLanguage {
  return (CONTENT_LANGUAGES as readonly unknown[]).includes(value);
}

/**
 * The bytes that are hashed: the domain, then a fixed shape of JSON.
 *
 * Fixed in every way that could otherwise let one text hash two ways. Keys are
 * written in one order, tracks are sorted by symbol and the ones with nothing
 * to say are left out, text is normalised to NFC and to `\n` line endings
 * (a browser textarea submits `\r\n`, a file read on Linux has `\n`), and a
 * missing part and an empty one are the same thing. The text is not trimmed:
 * the words are the organizer's, and trailing space is theirs to keep.
 *
 * Judging guidance is a last key that is present only when somebody wrote some.
 * Events locked before guidance existed hashed a document without it, and an
 * always present empty list would have changed every one of those digests.
 */
export function canonicalContent(language: ContentLanguage, version: ContentVersion): Uint8Array {
  const tracks = Object.entries(version.tracks ?? {})
    .map(([id, description]) => [id, normal(description)] as const)
    .filter(([, description]) => description.length > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([id, description]) => ({ id, description }));

  const guidance = canonicalGuidance(version.guidance);

  const body = JSON.stringify({
    language,
    description: normal(version.description),
    rules: normal(version.rules),
    tracks,
    ...(guidance.length > 0 ? { guidance } : {}),
  });

  return new TextEncoder().encode(`${CONTENT_DOMAIN}${body}`);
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

/**
 * The digest the constitution stores as `metadata_hash`.
 *
 * Only the authoritative language is read. The other versions are not looked at
 * at all, which is the property the tests pin: no change to a translation can
 * move this value.
 */
export function hashContent(content: LocalizedContent): Digest {
  const version = content.versions[content.authoritative] ?? {};

  return new Uint8Array(hash(Buffer.from(canonicalContent(content.authoritative, version))));
}

/** One field as a reader sees it, and whether it is the organizer's own word. */
export interface ResolvedText {
  text: string;
  /** The language the text is actually in. */
  language: ContentLanguage;
  /** Whether this is the authoritative text rather than a translation of it. */
  authoritative: boolean;
  /** Whether the reader asked for another language and this is what stood in. */
  fellBack: boolean;
}

/**
 * What to show a reader who asked for a language, field by field.
 *
 * The rule, which the event page prints too. A translation is used where there
 * is one with something in it. Where there is none, the authoritative text
 * stands in and is marked as having done so. It is decided per field rather
 * than per event: an event with a Turkish description and no Turkish rules
 * shows the Turkish description and the English rules, not English twice.
 * Asking for the authoritative language, or for one that is not supported,
 * shows the authoritative text and no mark.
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

function normal(value: string | undefined): string {
  return (value ?? "").normalize("NFC").replace(/\r\n?/g, "\n");
}
