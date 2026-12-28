import type { ArchiveHackathon, ArchiveProject, ImportProvider } from "./archive";

/**
 * How an imported record is allowed to appear.
 *
 * The product's public pages talk about phases, rankings and prizes the
 * contract computed. An imported gallery has none of those. This module is the
 * only place a page should get the words for an archive, so a later surface
 * cannot pick up a results component and reuse its labels by accident.
 */

export interface ArchiveNotice {
  kind: "imported-archive";
  onChain: false;
  provider: ImportProvider;
  eyebrow: string;
  banner: string;
  sourceUrl: string;
}

const PROVIDER_NAMES: Record<ImportProvider, string> = {
  devpost: "Devpost",
  dorahacks: "DoraHacks",
};

export function providerName(provider: ImportProvider): string {
  return PROVIDER_NAMES[provider];
}

export function presentHackathon(archive: Pick<ArchiveHackathon, "provider" | "sourceUrl">): ArchiveNotice {
  const name = providerName(archive.provider);

  return {
    kind: "imported-archive",
    onChain: false,
    provider: archive.provider,
    eyebrow: "Imported archive",
    banner: `Imported from ${name}. This page is an archive and is not an on-chain result.`,
    sourceUrl: archive.sourceUrl,
  };
}

export function presentProject(
  archive: Pick<ArchiveHackathon, "provider" | "sourceUrl">,
  project: Pick<ArchiveProject, "sourceUrl" | "listedPrizes" | "tracks">,
): ArchiveNotice & { listedOnSource: string[]; tracks: string[] } {
  return {
    ...presentHackathon(archive),
    sourceUrl: project.sourceUrl,
    listedOnSource: project.listedPrizes,
    tracks: project.tracks,
  };
}

/** Labels a results board would use. An archive page must not render these. */
export const ON_CHAIN_RESULT_LABELS = [
  "Winner",
  "First place",
  "Paid",
  "On chain",
  "Ranking",
  "Proof",
] as const;

export function looksLikeOnChainResult(text: string): boolean {
  const lower = text.toLowerCase();

  return (
    /\bon[- ]chain result\b/.test(lower) ||
    /\bwinner\b/.test(lower) ||
    /\branking\b/.test(lower) ||
    /\bprize paid\b/.test(lower)
  );
}
