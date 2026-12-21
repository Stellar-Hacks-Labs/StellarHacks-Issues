import { findHackathon, type HackathonDetail } from "../chain";
import { codeOf, units } from "../money";
import { cardsOf } from "../project";
import { resultsOf, tracksOf } from "../results";
import { entriesOf } from "../submissions";
import { titleOf } from "../words";
import type { ShowcaseProject } from "./filter";
import { standingOf } from "./state";
import { httpsOnly } from "./url";

/**
 * Everything a showcase draws, read once and shared by the page, the widget and
 * the share card so the three can never disagree about what a project is.
 *
 * Only what the gallery already shows every visitor is read: the chain's entry,
 * the card the team wrote, the contract's ranking and the frozen prize table.
 * Team members, scores, wallets and digests are not read at all, so nothing
 * here has to be removed before it is public.
 */

export interface Showcase {
  hackathon: HackathonDetail;
  tracks: string[];
  projects: ShowcaseProject[];
}

/** Null when there is no showcase to show, whatever the reason. The reasons are not told. */
export async function showcaseOf(slug: string): Promise<Showcase | null> {
  const hackathon = await findHackathon(slug);

  if (hackathon === null) {
    return null;
  }

  const visibility = hackathon.visibility ?? hackathon.rules?.visibility ?? null;

  if (standingOf(hackathon.phase, visibility) !== "showcase") {
    return null;
  }

  const contract = hackathon.contract_id;
  const tracks = await tracksOf(contract);

  const [entries, cards, results] = await Promise.all([
    entriesOf(contract, false),
    cardsOf(contract),
    resultsOf(contract, tracks),
  ]);

  const tiers = new Map((hackathon.rules?.tiers ?? []).map((tier) => [`${tier.track}:${tier.rank}`, tier]));
  const placed = new Map<string, number>();

  for (const result of results) {
    for (const place of result.places) {
      placed.set(`${result.track}:${place.team}`, place.rank);
    }
  }

  const code = codeOf(hackathon.rules?.prizeAsset ?? hackathon.prize_asset);

  const projects = entries
    /* A struck out entry is a record for the proof page. A showcase is for
       presenting work, and presenting a disqualified project would be the
       opposite of what the strike was for. */
    .filter((entry) => !entry.invalid)
    .map((entry): ShowcaseProject => {
      const card = cards[entry.team];
      const rank = placed.get(`${entry.track}:${entry.team}`) ?? null;
      const tier = rank === null ? undefined : tiers.get(`${entry.track}:${rank}`);

      return {
        team: entry.team,
        track: entry.track,
        title: card?.title ?? `Team ${entry.team}`,
        teamName: card?.teamName ?? null,
        summary: card?.summary ?? null,
        logoUrl: httpsOnly(card?.logoUrl ?? null),
        bannerUrl: httpsOnly(card?.bannerUrl ?? null),
        repositoryUrl: httpsOnly(card?.repositoryUrl ?? null),
        liveUrl: httpsOnly(card?.liveUrl ?? null),
        demoVideoUrl: httpsOnly(card?.demoVideoUrl ?? null),
        rank,
        prize:
          tier === undefined || rank === null
            ? null
            : { rank, label: tier.amount > BigInt(0) ? `${units(tier.amount)} ${code}` : null },
      };
    });

  return { hackathon, tracks: tracks.length > 0 ? tracks : [...new Set(projects.map((p) => p.track))], projects };
}

export function trackName(track: string): string {
  return titleOf(track);
}
