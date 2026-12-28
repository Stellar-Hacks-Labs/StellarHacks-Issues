/**
 * The calibration round: judges mark sample projects before judging opens.
 *
 * It exists so a panel finds out it reads a criterion two different ways while
 * nothing depends on it. Two rules follow, and everything here serves them.
 *
 * Practice marks never count. They have their own tables, they are not signed
 * scorecards, and nothing that ranks reads them.
 *
 * Nobody sees whose mark was whose, or can work it out. Nothing is shown while
 * the round is open, because an average that moves when one judge files gives
 * that judge's mark away. Afterwards it takes three judges, and both figures
 * are rounded to the nearest five, which is as fine as this question needs and
 * too coarse to solve for somebody else's number.
 */

export const MAX_SAMPLES = 5;
export const MIN_JUDGES = 3;
const STEP = 5;

/** Judging is phase four. The round has to be over before it. */
const LOCKED = 1;
const JUDGING = 4;

export interface Sample {
  /** The track whose rubric it is marked against. */
  track: string;
  title: string;
  url: string;
  note?: string;
}

export interface Round {
  samples: Sample[];
  closed: boolean;
}

/** One judge's practice marks for one sample, nought to a hundred per criterion. */
export interface MarkRow {
  sample: number;
  judge: string;
  marks: Record<string, number>;
}

export interface CriterionSpread {
  criterion: string;
  /** The average, to the nearest five out of a hundred. */
  average: number;
  /** How far a typical judge was from it, to the nearest five. */
  apart: number;
}

/** What `/api/calibration` answers with. */
export interface RoundView {
  samples: Sample[];
  open: boolean;
  /** How many judges have marked each sample. */
  marked: number[];
  /** The asking judge's own marks, by sample. */
  mine: Record<number, Record<string, number>>;
  /** Null while the round is open, and per sample when too few judges took part. */
  spreads: (CriterionSpread[] | null)[] | null;
}

/** Whether samples and practice marks may still change. An unread phase is a no. */
export function takesMarks(round: Pick<Round, "closed">, phase: number | null): boolean {
  return !round.closed && beforeJudging(phase);
}

export function beforeJudging(phase: number | null): boolean {
  return phase !== null && phase >= LOCKED && phase < JUDGING;
}

export function planSamples(
  value: unknown,
  tracks: string[],
): { ok: true; samples: Sample[] } | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_SAMPLES) {
    return { ok: false, error: `a round has between one and ${MAX_SAMPLES} samples` };
  }

  const samples: Sample[] = [];

  for (const entry of value as Record<string, unknown>[]) {
    const title = typeof entry?.["title"] === "string" ? entry["title"].trim() : "";
    const note = typeof entry?.["note"] === "string" ? entry["note"].trim() : "";
    const url = link(entry?.["url"]);
    const track = entry?.["track"];

    if (typeof track !== "string" || !tracks.includes(track)) {
      return { ok: false, error: "each sample is marked against one of the event's tracks" };
    }

    if (title.length < 1 || title.length > 120 || note.length > 500) {
      return { ok: false, error: "each sample needs a title, and a note of at most 500 characters" };
    }

    if (url === null) {
      return { ok: false, error: "each sample needs an https link" };
    }

    samples.push({ track, title, url, ...(note.length > 0 ? { note } : {}) });
  }

  return { ok: true, samples };
}

/** A full set of marks for a rubric, or null when it is not one. */
export function planMarks(value: unknown, criteria: string[]): Record<string, number> | null {
  if (typeof value !== "object" || value === null || criteria.length === 0) {
    return null;
  }

  const given = value as Record<string, unknown>;
  const marks = criteria.map((criterion) => [criterion, given[criterion]] as const);

  return Object.keys(given).length === criteria.length &&
    marks.every(([, mark]) => Number.isInteger(mark) && Number(mark) >= 0 && Number(mark) <= 100)
    ? (Object.fromEntries(marks) as Record<string, number>)
    : null;
}

/** How a panel's marks spread on one sample, or null when too few judges gave any. */
export function spreadOf(rows: MarkRow[], criteria: string[]): CriterionSpread[] | null {
  if (new Set(rows.map((row) => row.judge)).size < MIN_JUDGES) {
    return null;
  }

  return criteria.map((criterion) => {
    const marks = rows.map((row) => row.marks[criterion] ?? 0);
    const average = marks.reduce((sum, mark) => sum + mark, 0) / marks.length;
    const variance = marks.reduce((sum, mark) => sum + (mark - average) ** 2, 0) / marks.length;

    return { criterion, average: coarse(average), apart: coarse(Math.sqrt(variance)) };
  });
}

/** The whole answer for one reader, which is the only shape that leaves the server. */
export function viewOf({
  round,
  rows,
  phase,
  rubric,
  viewer,
}: {
  round: Round;
  rows: MarkRow[];
  phase: number | null;
  /** Criterion symbols by track. */
  rubric: Record<string, string[]>;
  /** The judge asking, proved to be them, and whether they may read spreads at all. */
  viewer: { judge: string | null; onPanel: boolean };
}): RoundView {
  const over = round.closed || (phase !== null && phase >= JUDGING);
  const on = (sample: number) => rows.filter((row) => row.sample === sample);

  return {
    samples: round.samples,
    open: takesMarks(round, phase),
    marked: round.samples.map((_, at) => on(at).length),
    mine: Object.fromEntries(
      rows
        .filter((row) => viewer.judge !== null && row.judge === viewer.judge)
        .map((row) => [row.sample, row.marks]),
    ),
    spreads:
      over && viewer.onPanel
        ? round.samples.map((sample, at) => spreadOf(on(at), rubric[sample.track] ?? []))
        : null,
  };
}

function coarse(value: number): number {
  return Math.round(value / STEP) * STEP;
}

function link(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1_000) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    return url.protocol === "https:" && url.username === "" && url.password === "" ? url.href : null;
  } catch {
    return null;
  }
}
