import type { Rules } from "./rules";
import { titleOf } from "./words";

export function templateOf(rules: Rules) {
  return {
    tracks: rules.tracks.map((track) => ({
      id: titleOf(track.id),
      noAwardAllowed: track.noAwardAllowed,
      criteria: track.criteria.map((criterion) => ({
        id: titleOf(criterion.id), weightBps: criterion.weightBps,
      })),
      prizes: [{ rank: 1, amount: "" }],
    })),
    quorum: rules.judgeQuorum,
    fallback: { ...rules.missingJudgeFallback },
    maxTeamSize: rules.maxTeamSize,
    multiTeamAllowed: rules.multiTeamAllowed,
    extensions: { ...rules.extensions },
    settlementDelay: rules.settlementDelay,
    requires: { ...rules.requires },
    visibility: rules.visibility,
    openRegistration: rules.openRegistration,
    communityBps: rules.communityBps,
    sponsorship: !rules.sponsorship.topUps ? "closed" as const
      : rules.sponsorship.maxNewTracks > 0 ? "categories" as const : "money" as const,
  };
}

export function reviewed(current: string, accepted: string | null, owner: string, wallet?: string) {
  return current === accepted && owner === wallet;
}
