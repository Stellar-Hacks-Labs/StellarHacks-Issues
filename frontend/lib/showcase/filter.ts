/**
 * What a reader can narrow the showcase to, and how.
 *
 * The filter lives in the address, so a narrowed view is a link somebody can
 * send, and it works with no script at all: a form submits it and the page is
 * rendered again. Anything in the address that the event does not actually have
 * (a track it never ran, a place it never paid) is dropped rather than
 * honoured, so a typo reads as "everything" and not as an empty page.
 */

export const PAGE_SIZE = 12;

export interface Prize {
  rank: number;
  /** Already formatted, with its asset, for display. */
  label: string | null;
}

export interface ShowcaseProject {
  team: number;
  track: string;
  title: string;
  teamName: string | null;
  summary: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  repositoryUrl: string | null;
  liveUrl: string | null;
  demoVideoUrl: string | null;
  /** The place the contract ranked it, when the track was ranked. */
  rank: number | null;
  /** Set only when the frozen prize table pays that place in that track. */
  prize: Prize | null;
}

export interface ShowcaseFilter {
  /** A track id, or null for every track. */
  track: string | null;
  /** "winners", a place number as text, or null for every project. */
  prize: string | null;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | null {
  const one = Array.isArray(value) ? value[0] : value;

  return one === undefined || one === "" ? null : one;
}

export function parseFilter(params: Params, tracks: string[], ranks: number[]): ShowcaseFilter {
  const track = first(params["track"]);
  const prize = first(params["prize"]);
  const page = Number(first(params["page"]) ?? 1);

  return {
    track: track !== null && tracks.includes(track) ? track : null,
    prize:
      prize === "winners" || (prize !== null && ranks.some((rank) => String(rank) === prize))
        ? prize
        : null,
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

export function applyFilter(projects: ShowcaseProject[], filter: ShowcaseFilter): ShowcaseProject[] {
  return projects.filter((project) => {
    if (filter.track !== null && project.track !== filter.track) {
      return false;
    }

    if (filter.prize === "winners") {
      return project.prize !== null;
    }

    if (filter.prize !== null) {
      return project.prize !== null && String(project.prize.rank) === filter.prize;
    }

    return true;
  });
}

/** Winners first and in place order, then everybody else in the order they entered. */
export function arranged(projects: ShowcaseProject[]): ShowcaseProject[] {
  return [...projects].sort((a, b) => {
    const left = a.prize?.rank ?? Number.POSITIVE_INFINITY;
    const right = b.prize?.rank ?? Number.POSITIVE_INFINITY;

    return left - right || a.team - b.team;
  });
}

export function pageOf(projects: ShowcaseProject[], page: number): ShowcaseProject[] {
  return projects.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
}

/** The query string for a filter, leaving out whatever is the default. */
export function queryOf(filter: ShowcaseFilter, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams(extra);

  if (filter.track !== null) query.set("track", filter.track);
  if (filter.prize !== null) query.set("prize", filter.prize);
  if (filter.page > 1) query.set("page", String(filter.page));

  const text = query.toString();

  return text === "" ? "" : `?${text}`;
}

/** The places the frozen prize table pays, each once, in order. */
export function paidRanks(projects: ShowcaseProject[]): number[] {
  return [...new Set(projects.flatMap((project) => (project.prize === null ? [] : [project.prize.rank])))].sort(
    (a, b) => a - b,
  );
}
