import type {
  Anchor,
  ContentLanguage,
  CriterionGuidance,
  JudgingGuidance,
  LocalizedContent,
} from "./content";

/**
 * Judging guidance: what each criterion means, and what a mark looks like.
 *
 * It is part of the authoritative text, so `lib/content.ts` hashes it into the
 * constitution's `metadata_hash`. This file is the shape of it: what may be
 * written, what is read back, and how the create form's rows become it.
 */

export const GUIDANCE_TEXT = 2_000;
export const ANCHOR_TEXT = 500;
export const MAX_ANCHORS = 5;

/** Everything together, so an event page never has to load a book. */
const WHOLE = 100_000;

const SYMBOL = /^[A-Za-z0-9_]{1,32}$/;

export type GuidancePlan =
  | { ok: true; guidance: JudgingGuidance | null }
  | { ok: false; error: string };

/** Checks guidance somebody sent, and drops the parts with nothing in them. */
export function planGuidance(value: unknown): GuidancePlan {
  if (value === null) {
    return { ok: true, guidance: null };
  }

  if (!isRecord(value)) {
    return refuse("judging guidance is an object keyed by track");
  }

  const tracks: [string, Record<string, CriterionGuidance>][] = [];

  for (const [track, criteria] of Object.entries(value)) {
    if (!SYMBOL.test(track) || !isRecord(criteria)) {
      return refuse("judging guidance names the track and criterion it belongs to");
    }

    const kept: [string, CriterionGuidance][] = [];

    for (const [criterion, said] of Object.entries(criteria)) {
      if (!SYMBOL.test(criterion) || !isRecord(said)) {
        return refuse("judging guidance names the track and criterion it belongs to");
      }

      const text = said["text"] ?? "";
      const anchors = said["anchors"] ?? [];

      if (typeof text !== "string" || text.length > GUIDANCE_TEXT) {
        return refuse(`guidance is text of at most ${GUIDANCE_TEXT} characters`);
      }

      if (!Array.isArray(anchors) || anchors.length > MAX_ANCHORS || !anchors.every(isAnchor)) {
        return refuse(
          `a criterion has at most ${MAX_ANCHORS} examples, each a whole score from 0 to 100 and at most ${ANCHOR_TEXT} characters`,
        );
      }

      const written = anchors
        .filter((anchor) => anchor.example.trim().length > 0)
        .map(({ score, example }) => ({ score, example }));

      if (text.trim().length > 0 || written.length > 0) {
        kept.push([
          criterion,
          { ...(text.trim().length > 0 ? { text } : {}), ...(written.length > 0 ? { anchors: written } : {}) },
        ]);
      }
    }

    if (kept.length > 0) {
      tracks.push([track, Object.fromEntries(kept)]);
    }
  }

  const guidance = Object.fromEntries(tracks);

  if (JSON.stringify(guidance).length > WHOLE) {
    return refuse("the judging guidance is too long as a whole");
  }

  return { ok: true, guidance: tracks.length === 0 ? null : guidance };
}

/**
 * Guidance as the database returned it, or nothing.
 *
 * An organizer may write their own row directly, so what is stored did not
 * necessarily pass the check above. Anything that would not have is not shown,
 * and the digest then says the text is not what was locked.
 */
export function readGuidance(value: unknown): JudgingGuidance | undefined {
  const planned = planGuidance(value ?? null);

  return planned.ok ? (planned.guidance ?? undefined) : undefined;
}

/**
 * The authoritative text of an event, from the row `/api/hackathon` returns.
 *
 * Whole rather than the guidance alone, because the digest is over all of it
 * and a page that shows guidance has to be able to say whether it still matches.
 */
export function writtenContentOf(row: Record<string, unknown>): LocalizedContent {
  const language: ContentLanguage = row["content_language"] === "tr" ? "tr" : "en";
  const tracks = Array.isArray(row["track_descriptions"]) ? row["track_descriptions"] : [];
  const text = (value: unknown) => (typeof value === "string" ? value : undefined);

  return {
    authoritative: language,
    versions: {
      [language]: {
        description: text(row["description"]),
        rules: text(row["rules"]),
        tracks: Object.fromEntries(
          tracks
            .filter((track) => track.language === language)
            .map((track) => [String(track.track), String(track.description)]),
        ),
        guidance: readGuidance(row["judging_guidance"]),
      },
    },
  };
}

/**
 * The create form's rows as guidance, trimmed the way its other text is.
 *
 * Rows without a name yet are left out: the form cannot be sent with one, and
 * refusing here would put an error under a criterion somebody is still typing.
 */
export function guidanceFrom(
  tracks: { id: string; criteria: { id: string; guidance?: CriterionGuidance }[] }[],
): GuidancePlan {
  const named = (row: { id: string }) => row.id.length > 0;

  return planGuidance(
    Object.fromEntries(
      tracks.filter(named).map((track) => [
        track.id,
        Object.fromEntries(
          track.criteria.filter(named).map(({ id, guidance }) => [
            id,
            {
              text: (guidance?.text ?? "").trim(),
              anchors: (guidance?.anchors ?? []).map(({ score, example }) => ({
                score,
                example: example.trim(),
              })),
            },
          ]),
        ),
      ]),
    ),
  );
}

function isAnchor(value: unknown): value is Anchor {
  return (
    isRecord(value) &&
    Number.isInteger(value["score"]) &&
    Number(value["score"]) >= 0 &&
    Number(value["score"]) <= 100 &&
    typeof value["example"] === "string" &&
    value["example"].length <= ANCHOR_TEXT
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function refuse(error: string): GuidancePlan {
  return { ok: false, error };
}
