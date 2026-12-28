import {
  CONTENT_LANGUAGES,
  isContentLanguage,
  type ContentLanguage,
  type JudgingGuidance,
} from "./content";
import { planGuidance } from "./guidance";

/**
 * What a request may change about an event's words, checked before anything is
 * written.
 *
 * Kept out of the route handler so the rules are testable without a database.
 * The two that matter are the same two the schema enforces and the hash
 * depends on: a language the interface does not speak is refused, and a
 * translation is never filed under the authoritative language, because that
 * language has one home and a second copy of it could be mistaken for the
 * hashed text.
 */

const LONG = 20_000;
const TRACK = 2_000;

export interface ContentBody {
  content_language?: unknown;
  rules?: unknown;
  translations?: unknown;
  track_descriptions?: unknown;
  judging_guidance?: unknown;
}

export interface TranslationWrite {
  language: ContentLanguage;
  description: string | null;
  rules: string | null;
}

export interface TrackWrite {
  track: string;
  language: ContentLanguage;
  /** Null removes the description in that language. */
  description: string | null;
}

interface ContentPatch {
  content_language?: ContentLanguage;
  rules?: string | null;
  /** The whole of the guidance, replacing what was there. Null when none is left. */
  judging_guidance?: JudgingGuidance | null;
}

export type ContentPlan =
  | {
      ok: true;
      /** Columns of the event row itself. */
      patch: ContentPatch;
      translations: TranslationWrite[];
      tracks: TrackWrite[];
    }
  | { ok: false; error: string };

/**
 * @param current the language the event is authoritative in today, which the
 *   request may be changing in the same call.
 */
export function planContent(body: ContentBody, current: ContentLanguage): ContentPlan {
  const patch: ContentPatch = {};
  let authoritative = current;

  if (body.content_language !== undefined) {
    if (!isContentLanguage(body.content_language)) {
      return refuse(`the language has to be one of ${CONTENT_LANGUAGES.join(", ")}`);
    }

    patch.content_language = body.content_language;
    authoritative = body.content_language;
  }

  if (body.rules !== undefined) {
    if (typeof body.rules !== "string" || body.rules.length > LONG) {
      return refuse("the rules have to be text of at most 20000 characters");
    }

    patch.rules = body.rules.trim().length === 0 ? null : body.rules;
  }

  if (body.judging_guidance !== undefined) {
    const planned = planGuidance(body.judging_guidance);

    if (!planned.ok) {
      return refuse(planned.error);
    }

    patch.judging_guidance = planned.guidance;
  }

  const translations: TranslationWrite[] = [];

  if (body.translations !== undefined) {
    if (typeof body.translations !== "object" || body.translations === null) {
      return refuse("translations are an object keyed by language");
    }

    for (const [language, value] of Object.entries(body.translations)) {
      if (!isContentLanguage(language)) {
        return refuse(`${language} is not a language the interface speaks`);
      }

      if (language === authoritative) {
        return refuse(`${language} is the authoritative language and is written as the event itself`);
      }

      const part = (value ?? {}) as { description?: unknown; rules?: unknown };
      const description = optional(part.description, LONG);
      const rules = optional(part.rules, LONG);

      if (description === false || rules === false) {
        return refuse("a translation is text of at most 20000 characters");
      }

      translations.push({ language, description, rules });
    }
  }

  const tracks: TrackWrite[] = [];

  if (body.track_descriptions !== undefined) {
    if (!Array.isArray(body.track_descriptions)) {
      return refuse("track descriptions are a list");
    }

    for (const entry of body.track_descriptions as Record<string, unknown>[]) {
      const track = entry?.["track"];
      const language = entry?.["language"];
      const description = optional(entry?.["description"], TRACK);

      if (typeof track !== "string" || track.length < 1 || track.length > 32) {
        return refuse("a track description names the track it belongs to");
      }

      if (!isContentLanguage(language)) {
        return refuse(`${String(language)} is not a language the interface speaks`);
      }

      if (description === false) {
        return refuse("a track description is text of at most 2000 characters");
      }

      tracks.push({ track, language, description });
    }
  }

  return { ok: true, patch, translations, tracks };
}

function refuse(error: string): ContentPlan {
  return { ok: false, error };
}

/** Text, or null for blank, or false for something that is not acceptable text. */
function optional(value: unknown, limit: number): string | null | false {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string" || value.length > limit) {
    return false;
  }

  return value.trim().length === 0 ? null : value;
}
