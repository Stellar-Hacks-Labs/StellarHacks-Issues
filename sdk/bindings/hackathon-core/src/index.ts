import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





/**
 * The people running a hackathon from the organizing side.
 */
export interface OrganizingTeam {
  /**
 * Helpers who may review registration applications.
 */
collaborators: Array<string>;
  /**
 * The address that created the hackathon and holds every organizer power.
 */
organizer: string;
}

/**
 * What one field of a submission is worth to the organizer.
 */
export enum FieldRule {
  Unasked = 0,
  Optional = 1,
  Required = 2,
}


/**
 * A team's entry, as the contract records it.
 */
export interface Submission {
  /**
 * Digest of the metadata, computed over the fields of
 * [`SubmissionMetadata`].
 */
metadata_hash: Buffer;
  /**
 * Digest of the written reason when a submission is ruled out; all zeroes
 * otherwise.
 */
reason: Buffer;
  status: SubmissionStatus;
  /**
 * When the entry first arrived.
 */
submitted_at: u64;
  /**
 * The team this entry belongs to.
 */
team: u32;
  /**
 * The track it competes in.
 */
track: string;
  /**
 * When it was last edited.
 */
updated_at: u64;
  /**
 * Where that metadata can be fetched.
 */
uri: string;
}

/**
 * Whether a submission still counts.
 */
export enum SubmissionStatus {
  Valid = 0,
  Invalidated = 1,
  Disqualified = 2,
}


/**
 * Everything a team writes about their project.
 */
export interface SubmissionMetadata {
  /**
 * Demo video, normally a YouTube or Loom URL.
 */
demo_video_url: string;
  /**
 * The contract this project deployed, as a `C…` id.
 */
deployed_contract: string;
  /**
 * The full write up.
 */
description: string;
  /**
 * A deployed instance a judge can open and click through.
 */
live_url: string;
  /**
 * Where the logo image is stored.
 */
logo_uri: string;
  /**
 * The project name shown in the gallery.
 */
name: string;
  /**
 * Where the slide deck is stored.
 */
pitch_deck_url: string;
  /**
 * Source repository, normally a GitHub URL.
 */
repository_url: string;
  /**
 * Whether, at the moment this digest was computed, a team member's linked
 * GitHub account owned the repository or was a collaborator on it.
 */
repository_verified: boolean;
  /**
 * One line describing what it does.
 */
summary: string;
  /**
 * The track this project competes in.
 */
track: string;
}


/**
 * A case for removing an entry after the screening round has closed.
 */
export interface DisqualificationCase {
  /**
 * Digest of the team's written answer; all zeroes until they file one.
 */
appeal: Buffer;
  /**
 * When they filed it, zero until then.
 */
appealed_at: u64;
  /**
 * How many judges have signed.
 */
approvals: u32;
  /**
 * When it was opened, which is where the appeal window counts from.
 */
opened_at: u64;
  /**
 * Digest of the written reason.
 */
reason: Buffer;
  /**
 * Whether it has been settled one way or the other.
 */
resolved: boolean;
  /**
 * The entry the case is against.
 */
team: u32;
}


/**
 * What a team has to supply before their project counts as submitted.
 */
export interface SubmissionRequirements {
  /**
 * A demo video link.
 */
demo_video: FieldRule;
  /**
 * The contract the project deployed, as an id.
 */
deployed_contract: FieldRule;
  /**
 * A link to a deployed instance a judge can open.
 */
live_url: FieldRule;
  /**
 * A slide deck.
 */
pitch_deck: FieldRule;
  /**
 * A source repository link.
 */
repository: FieldRule;
  /**
 * Whether the repository must be owned or collaborator-controlled by a
 * team member whose GitHub account is linked on their profile.
 */
require_verified_repository: boolean;
}

/**
 * How a contribution aimed at a whole track is divided between its positions.
 */
export enum Split {
  Evenly = 0,
  ByWorth = 1,
}


/**
 * One contribution to the prize pool, and the position it was aimed at.
 */
export interface Sponsorship {
  /**
 * What reaches the winner, in the smallest unit of the prize asset.
 */
amount: i128;
  /**
 * When it landed.
 */
at: u64;
  /**
 * What the platform takes on top, paid by the sponsor in the same call.
 */
fee: i128;
  /**
 * Digest of who the sponsor is and whatever they wanted said beside their
 * name, which lives off chain for the same reason the hackathon's own
 * description does: a logo and a sentence are not rules.
 */
note: Buffer;
  /**
 * The rank within that track, or zero for a contribution spread over
 * every position in it.
 */
rank: u32;
  /**
 * Who paid.
 */
sponsor: string;
  /**
 * The track whose position this was aimed at.
 */
track: string;
}

/**
 * Where a sponsor's request for a track of their own has got to.
 */
export enum TrackStatus {
  Proposed = 0,
  Accepted = 1,
  Declined = 2,
}


/**
 * A competition track a sponsor paid to open.
 */
export interface SponsorTrack {
  /**
 * When it was proposed.
 */
at: u64;
  /**
 * What the platform takes on this track, paid by the sponsor on top.
 */
fee: i128;
  /**
 * The track's identifier, unique across the frozen tracks and the
 * sponsored ones alike.
 */
id: string;
  /**
 * Digest of the sponsor's name, logo and whatever they wanted said.
 */
note: Buffer;
  /**
 * Who asked for it and funded it.
 */
sponsor: string;
  status: TrackStatus;
  /**
 * The positions it pays.
 */
tiers: Array<PrizeTier>;
}

/**
 * Where money goes when it is not awarded to a winner.
 */
export enum RefundRoute {
  Organizer = 0,
  Depositors = 1,
  RemainingTracks = 2,
}

/**
 * When the vault is allowed to pay.
 */
export type SettlementMode = {tag: "Immediate", values: void} | {tag: "SafetyWindow", values: readonly [u64]};


/**
 * Every power the organizer holds after the rules are locked.
 */
export interface DiscretionPolicy {
  /**
 * Seconds a team has to answer a disqualification before it can be
 * resolved.
 */
appeal_window: u64;
  /**
 * Where the prize pool goes when the hackathon is cancelled.
 */
cancellation_refund: RefundRoute;
  /**
 * Judges who must sign before a cancellation takes effect once submission
 * has opened.
 */
cancellation_threshold: u32;
  /**
 * Judges who must sign before a disqualification takes effect.
 */
disqualification_threshold: u32;
  /**
 * Where a track's prize goes when the track declares no award.
 */
no_award_refund: RefundRoute;
  /**
 * Seconds a winner has to claim a prize before the refund route applies.
 */
prize_claim_period: u64;
  /**
 * When the vault may pay.
 */
settlement: SettlementMode;
  /**
 * Where an unclaimed prize goes once the claim period runs out.
 */
unclaimed_refund: RefundRoute;
}

/**
 * Who may read the submitted projects while the hackathon is running.
 */
export enum ProjectVisibility {
  Public = 0,
  Participants = 1,
  Restricted = 2,
}

/**
 * Where undirected deposits beyond the prize table go at closure.
 */
export type SurplusRoute = {tag: "ProRata", values: void} | {tag: "ReturnTo", values: readonly [string]} | {tag: "RollForward", values: readonly [string]};


/**
 * Whether outside money may join the prize pool after the lock, and how far.
 */
export interface SponsorshipPolicy {
  /**
 * The track a sponsor track takes its rubric **and its bench** from.
 */
borrows_from: string;
  /**
 * How many tracks sponsors may open between them.
 */
max_new_tracks: u32;
  /**
 * The least a single contribution may carry.
 */
min_bounty: i128;
  /**
 * Where undirected leftover goes once the prize table has been paid.
 */
surplus: SurplusRoute;
  /**
 * Whether anyone may add to a position that is already in the prize table.
 */
top_ups_allowed: boolean;
}

/**
 * Who gets into the hackathon, and whether anybody has to say so.
 */
export enum RegistrationPolicy {
  Reviewed = 0,
  Open = 1,
}


/**
 * What the platform takes for carrying the event, frozen with everything else.
 */
export interface PlatformFee {
  /**
 * Basis points of the prize table.
 */
bps: u32;
  /**
 * Where it goes.
 */
collector: string;
}


/**
 * How teams may be formed.
 */
export interface TeamPolicy {
  /**
 * The most people one team may hold, counting the captain.
 */
max_size: u32;
  /**
 * Whether one person may belong to more than one team.
 */
multi_team_allowed: boolean;
}

/**
 * How a community ballot is cast and counted.
 */
export enum VoteMethod {
  Points = 0,
  Ranked = 1,
  Quadratic = 2,
}


/**
 * How the final score is split between the judges and the crowd, and what one
 * wallet gets to do with its share.
 */
export interface VotePolicy {
  /**
 * The community's share of the final score, in basis points.
 */
community_bps: u32;
  /**
 * The judges' share of the final score, in basis points.
 */
judge_bps: u32;
  /**
 * The most projects one ballot may be spread across.
 */
max_choices: u32;
  /**
 * How ballots are cast.
 */
method: VoteMethod;
  /**
 * How many points one wallet has to place, all of which it must spend.
 */
power: u32;
}

/**
 * How judges seal their scorecards until the reveal.
 */
export type JudgingMode = {tag: "Easy", values: readonly [string]} | {tag: "Strict", values: void};

/**
 * What happens when a project finishes judging short of the announced quorum.
 */
export type MissingJudgeFallback = {tag: "Exclude", values: void} | {tag: "RankAvailable", values: readonly [u32]} | {tag: "Reassign", values: readonly [u32]};

/**
 * One step in the chain that separates two projects on the same score.
 */
export type TieBreakRule = {tag: "JudgeScore", values: void} | {tag: "Criterion", values: readonly [string]} | {tag: "CommunityScore", values: void} | {tag: "SubmissionOrder", values: void};


/**
 * A competition track with its own rubric and prize line.
 */
export interface Track {
  /**
 * The rubric, whose weights add up to [`WEIGHT_TOTAL_BPS`].
 */
criteria: Array<Criterion>;
  /**
 * Stable identifier, for example `payments`.
 */
id: string;
  /**
 * Whether the organizer declared, before the lock, that this track may end
 * without awarding its prize.
 */
no_award_allowed: boolean;
}


/**
 * One line of the rubric a judge fills in.
 */
export interface Criterion {
  /**
 * Stable identifier, for example `technical` or `stellar_use`.
 */
id: string;
  /**
 * Share of the track score, in basis points.
 */
weight_bps: u32;
}


/**
 * One payable position, for example second place in the payments track.
 */
export interface PrizeTier {
  /**
 * Amount in the smallest unit of the prize asset.
 */
amount: i128;
  /**
 * One based rank within the track.
 */
rank: u32;
  /**
 * The track this position belongs to.
 */
track: string;
}


/**
 * Everything that decides the outcome of a hackathon.
 */

/**
 * One later payment held back from a prize position.
 */
export interface MilestoneSpec {
  amount: i128;
  deadline: u64;
  description_hash: Buffer;
  judge_approvals: u32;
}

/**
 * Splits one prize position into an immediate payment and later milestones.
 */
export interface FollowOnPlan {
  immediate: i128;
  milestones: Array<MilestoneSpec>;
  rank: u32;
  track: string;
}

export interface Constitution {
  /**
 * Every power the organizer keeps after the lock.
 */
discretion: DiscretionPolicy;
  /**
 * How far those deadlines may later move.
 */
extensions: ExtensionPolicy;
  /**
 * Valid scorecards a project needs before the result can be finalized.
 */
judge_quorum: u32;
  /**
 * Authorized judges and their track assignments.
 */
judges: Array<JudgeAssignment>;
  /**
 * How scorecards are sealed until the reveal.
 */
judging_mode: JudgingMode;
  /**
 * Hash of the deterministically serialized off chain metadata.
 */
metadata_hash: Buffer;
  /**
 * What happens when a project finishes short of that quorum.
 */
missing_judge_fallback: MissingJudgeFallback;
  /**
 * What the platform takes, charged on top of the table above.
 */
platform_fee: PlatformFee;
  /**
 * The token the prize is denominated and paid in.
 */
prize_asset: string;
  /**
 * Payable positions per track.
 */
prize_tiers: Array<PrizeTier>;
  /**
 * Whether applications are reviewed or everybody is admitted on arrival.
 */
registration: RegistrationPolicy;
  /**
 * The announced deadlines.
 */
schedule: Schedule;
  /**
 * Whether outside money may join the pool after the lock, and how far.
 */
sponsorship: SponsorshipPolicy;
  /**
 * Which links a team has to supply with their project.
 */
submission_requirements: SubmissionRequirements;
  /**
 * How teams may be formed.
 */
teams: TeamPolicy;
  /**
 * The chain that separates two projects on the same score.
 */
tie_break: Array<TieBreakRule>;
  /**
 * Competition tracks, each with its own rubric.
 */
tracks: Array<Track>;
  /**
 * Prize positions split into an immediate payment and later milestones.
 */
follow_on: Array<FollowOnPlan>;
  /**
 * Format version, see [`CONSTITUTION_VERSION`].
 */
version: u32;
  /**
 * Who may read the submitted projects while the event runs.
 */
visibility: ProjectVisibility;
  /**
 * How the final score is split between judges and the crowd.
 */
vote: VotePolicy;
}


/**
 * A judge and the tracks they are responsible for.
 */
export interface JudgeAssignment {
  judge: string;
  /**
 * Identifiers of the tracks this judge scores.
 */
tracks: Array<string>;
}

/**
 * The deadlines an organizer is allowed to move.
 */
export enum Deadline {
  Registration = 0,
  Submission = 1,
  Screening = 2,
  Judging = 3,
  CommunityVote = 4,
  CommunityVoteOpens = 5,
}


/**
 * The deadlines of a hackathon, as UTC ledger timestamps in seconds.
 */
export interface Schedule {
  /**
 * The community vote closes.
 */
community_vote_closes_at: u64;
  /**
 * The community vote opens, typically right after the presentations while
 * the judges are scoring.
 */
community_vote_opens_at: u64;
  /**
 * Scorecards and ballots are due, and the reveal becomes possible.
 */
judging_closes_at: u64;
  /**
 * Sign up closes.
 */
registration_closes_at: u64;
  /**
 * Sign up opens for participants.
 */
registration_opens_at: u64;
  /**
 * The organizer has finished the screening round.
 */
screening_closes_at: u64;
  /**
 * Projects are pinned and no further submission is accepted.
 */
submission_closes_at: u64;
  /**
 * Teams may start filing their project.
 */
submission_opens_at: u64;
}


/**
 * How much room the organizer announced for moving deadlines.
 */
export interface ExtensionPolicy {
  /**
 * How many times a single deadline may be moved.
 */
max_extensions_per_deadline: u32;
  /**
 * The total number of seconds a single deadline may gain across all of
 * its extensions.
 */
max_total_seconds_per_deadline: u64;
}

/**
 * The stages a hackathon walks through, in order.
 */
export enum Phase {
  Draft = 0,
  Funding = 1,
  Open = 2,
  Screening = 3,
  Judging = 4,
  Reveal = 5,
  Finalization = 6,
  Settlement = 7,
  Completed = 8,
  Cancelled = 9,
}


/**
 * How much of its extension allowance one deadline has spent.
 */
export interface ExtensionUsage {
  /**
 * Total seconds gained across those moves.
 */
seconds_added: u64;
  /**
 * How many times this deadline has been moved.
 */
times: u32;
}


/**
 * Everything about a hackathon that changes while it runs.
 */
export interface HackathonState {
  /**
 * When the ranking closed, which is where the safety window counts from.
 */
finalized_at: u64;
  /**
 * Where the hackathon is in its lifecycle.
 */
phase: Phase;
  /**
 * The deadlines actually in force: the announced ones plus every recorded
 * extension.
 */
schedule: Schedule;
  /**
 * When the money actually became payable, which is where the claim period
 * counts from.
 */
settlement_opened_at: u64;
  /**
 * Whether settlement is being held by the pre declared authority.
 */
settlement_paused: boolean;
}


/**
 * A move to end the hackathon early, and how far along it is.
 */
export interface CancellationCase {
  /**
 * How many judges have signed.
 */
approvals: u32;
  /**
 * When the organizer opened it.
 */
opened_at: u64;
  /**
 * Digest of the written reason.
 */
reason: Buffer;
}


/**
 * One project a voter backed, and how much of their ballot went to it.
 */
export interface VoteChoice {
  team: u32;
  /**
 * Whole points, never zero: a choice worth nothing is not a choice, and
 * allowing it would let a ballot name a project without backing it.
 */
weight: u32;
}

/**
 * Every rejection the core contract can produce.
 */
export const Errors = {
  1: {message:"NotInitialized"},
  2: {message:"AlreadyInitialized"},
  /**
   * The caller is not the organizer, and not a collaborator where one would
   * have done.
   */
  3: {message:"NotAuthorized"},
  4: {message:"NotJudge"},
  5: {message:"NotTeamMember"},
  /**
   * A collaborator change that cannot stand: already on the list, not on it,
   * or the organizer trying to also be their own helper.
   */
  6: {message:"CollaboratorInvalid"},
  7: {message:"VaultNotBound"},
  8: {message:"VaultAlreadyBound"},
  /**
   * The vault named serves a different hackathon, or holds a different asset
   * from the one the rules name.
   */
  9: {message:"VaultRejected"},
  /**
   * The constitution does not hold together.
   */
  20: {message:"ConstitutionInvalid"},
  /**
   * The hackathon is not in a phase where this call means anything.
   */
  30: {message:"WrongPhase"},
  31: {message:"RulesAlreadyLocked"},
  32: {message:"DeadlineNotReached"},
  33: {message:"DeadlinePassed"},
  /**
   * The schedule that would result does not run in order, which includes a
   * deadline being asked to move backwards.
   */
  34: {message:"ScheduleInvalid"},
  35: {message:"ExtensionLimitReached"},
  /**
   * The record named does not exist: no such application, team, submission,
   * track, scorecard or prize position.
   */
  40: {message:"NotFound"},
  /**
   * The application is not in the state the call needs: already filed, or
   * already decided.
   */
  41: {message:"ApplicationNotPending"},
  42: {message:"NotApproved"},
  /**
   * This person cannot join this team: it is full, they are already on it,
   * or they are already on another and the rules forbid a second.
   */
  43: {message:"TeamJoinRejected"},
  /**
   * The entry is out of the running, whether it was screened out or
   * disqualified.
   */
  44: {message:"SubmissionNotEligible"},
  /**
   * The scorecard does not fit the rubric: a missing criterion, an unknown
   * one, or a score outside the allowed range.
   */
  50: {message:"ScorecardInvalid"},
  51: {message:"ScorecardAlreadyRecorded"},
  /**
   * This judge stepped away from this project, or is being asked to step
   * away from it twice.
   */
  52: {message:"JudgeRecused"},
  53: {message:"WrongJudgingMode"},
  /**
   * The sealing digest is already published and cannot be replaced.
   */
  54: {message:"RootAlreadyPublished"},
  55: {message:"RootMissing"},
  56: {message:"ProofDoesNotMatchRoot"},
  /**
   * A strict-mode disclosure does not open the commitment the judge posted.
   */
  57: {message:"CommitmentMismatch"},
  60: {message:"VoterNotEligible"},
  62: {message:"CommunityVoteDisabled"},
  63: {message:"BallotAlreadyCounted"},
  /**
   * The ballot is not the shape the locked rules describe: too many choices,
   * none at all, a project named twice or out of order, a choice worth
   * nothing, or a total that is not the power the rules hand out.
   */
  64: {message:"BallotMalformed"},
  /**
   * A case of this kind is already running against this subject.
   */
  70: {message:"CaseAlreadyOpen"},
  /**
   * No case is running, or the one that was has already been settled.
   */
  71: {message:"CaseNotOpen"},
  72: {message:"AlreadySigned"},
  73: {message:"JudgeApprovalThresholdNotMet"},
  74: {message:"AppealWindowOpen"},
  75: {message:"AppealWindowClosed"},
  /**
   * The ranking cannot close while a case is still undecided.
   */
  76: {message:"DisqualificationUnresolved"},
  77: {message:"NoAwardNotDeclarable"},
  80: {message:"ResultsNotFinalized"},
  81: {message:"SafetyWindowOpen"},
  82: {message:"SettlementPaused"},
  83: {message:"SettlementNotPaused"},
  84: {message:"SettlementIncomplete"},
  85: {message:"PrizeAlreadyPaid"},
  86: {message:"ClaimPeriodOpen"},
  87: {message:"VaultUnderfunded"},
  /**
   * The contribution was turned down.
   */
  88: {message:"SponsorshipRefused"}
}


















































/**
 * A team, as the contract sees it.
 */
export interface Team {
  /**
 * Whoever founded the team and can admit people to it.
 */
captain: string;
  id: u32;
  /**
 * Everyone on the team, the captain included and always first.
 */
members: Array<string>;
}


/**
 * One person's request to take part, and what came of it.
 */
export interface Registration {
  /**
 * When the request arrived.
 */
applied_at: u64;
  /**
 * When it was decided; zero while it is still pending.
 */
decided_at: u64;
  /**
 * Digest of the written reason for a refusal; all zeroes otherwise.
 */
reason: Buffer;
  status: ApplicationStatus;
}

/**
 * Where a request to take part stands.
 */
export enum ApplicationStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2,
}


/**
 * A split the whole team signed.
 */
export interface TeamSplit {
  agreed_at: u64;
  /**
 * Which proposal this came from.
 */
proposal: u32;
  /**
 * One entry per member, in roster order.
 */
shares: Array<MemberShare>;
}


/**
 * One member's part of whatever the team wins.
 */
export interface MemberShare {
  bps: u32;
  member: string;
}


/**
 * A split waiting for the rest of the team.
 */
export interface SplitProposal {
  /**
 * Who has signed so far, the proposer first.
 */
approvals: Array<string>;
  expires_at: u64;
  /**
 * Counts up per team and is never reused.
 */
id: u32;
  proposer: string;
  shares: Array<MemberShare>;
}

/**
 * Which step of the tie break chain decided a placing.
 */
export enum DecidedBy {
  Score = 0,
  JudgeScore = 1,
  Criterion = 2,
  CommunityScore = 3,
  SubmissionOrder = 4,
}


/**
 * One project's place in its track, and why it sits there.
 */
export interface Placement {
  community: u32;
  /**
 * How this project was separated from the one placed directly above it.
 */
decided_by: DecidedBy;
  final_score: u32;
  judge_average: u32;
  /**
 * One based, counting down from the winner.
 */
rank: u32;
  team: u32;
  /**
 * True when this project was ranked under the missing-judge fallback
 * rather than by meeting the announced quorum.
 */
under_fallback: boolean;
}


/**
 * A track's move to award nothing, and how far along it is.
 */
export interface NoAwardCase {
  /**
 * How many judges have signed.
 */
approvals: u32;
  /**
 * When the organizer opened it, which is where the appeal window counts
 * from.
 */
opened_at: u64;
  /**
 * Digest of the written reason.
 */
reason: Buffer;
  /**
 * Whether it has been settled one way or the other.
 */
resolved: boolean;
}


/**
 * One deadline and where it is going.
 */
export interface DeadlineMove {
  deadline: Deadline;
  moved_to: u64;
}


/**
 * One judge's verdict on one project.
 */
export interface Scorecard {
  judge: string;
  /**
 * One entry per criterion in the track's rubric.
 */
scores: Array<CriterionScore>;
  /**
 * The team whose project this scores.
 */
team: u32;
}


/**
 * A project's revealed scorecards, kept as a running count and sum.
 */
export interface ScoreTally {
  count: u32;
  total: u64;
}


/**
 * What one judge gave one criterion.
 */
export interface CriterionScore {
  criterion: string;
  /**
 * Zero to a hundred, inclusive.
 */
score: u32;
}


/**
 * One criterion's revealed scores for one project, as a count and a sum.
 */
export interface CriterionTally {
  count: u32;
  /**
 * Sum of the raw zero to a hundred scores.
 */
total: u64;
}

export interface Client {
  /**
   * Construct and simulate a team transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The organizer and their collaborators.
   */
  team: (options?: MethodOptions) => Promise<AssembledTransaction<Result<OrganizingTeam>>>

  /**
   * Construct and simulate a apply transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Asks to take part.
   */
  apply: ({applicant}: {applicant: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a phase transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The current phase, which is the one value most readers want.
   */
  phase: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Phase>>>

  /**
   * Construct and simulate a score transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One judge's weighted total for one project, once revealed.
   */
  score: ({team_id, judge}: {team_id: u32, judge: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a state transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Where the hackathon is in its lifecycle, and the deadlines in force.
   */
  state: (options?: MethodOptions) => Promise<AssembledTransaction<Result<HackathonState>>>

  /**
   * Construct and simulate a vault transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The vault holding this hackathon's prize.
   */
  vault: (options?: MethodOptions) => Promise<AssembledTransaction<Result<string>>>

  /**
   * Construct and simulate a cancel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Calls the whole hackathon off before anybody has entered it.
   */
  cancel: ({reason}: {reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a create transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Creates a hackathon in draft, with its first version of the rules.
   */
  create: ({organizer, constitution}: {organizer: string, constitution: Constitution}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a recuse transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Steps a judge away from one project.
   */
  recuse: ({judge, team_id}: {judge: string, team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a set_up transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens the hackathon, all of it, in one call.
   */
  set_up: ({vault_wasm, salt}: {vault_wasm: Buffer, salt: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<string>>>

  /**
   * Construct and simulate a funding transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What the vault actually holds.
   */
  funding: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a is_paid transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether a prize position has already been paid.
   */
  is_paid: ({track, rank}: {track: string, rank: u32}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a payable transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What a prize position is worth now.
   */
  payable: ({track, rank}: {track: string, rank: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a publish transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens the hackathon for registration and submissions.
   */
  publish: (options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a ranking transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One track's finished ranking, in order.
   */
  ranking: ({track}: {track: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Array<Placement>>>>

  /**
   * Construct and simulate a surplus transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How much of the vault sits above what the prize table and the fee still
   * owe, or zero when nothing is left over.
   */
  surplus: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a complete transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Closes the hackathon for good.
   */
  complete: (options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a may_vote transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether this person may cast a community ballot.
   */
  may_vote: ({who}: {who: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a no_award transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A track's move to award nothing, if one was opened.
   */
  no_award: ({track}: {track: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<NoAwardCase>>>

  /**
   * Construct and simulate a configure transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Replaces the draft rules.
   */
  configure: ({constitution}: {constitution: Constitution}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a has_voted transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether this wallet's ballot has already been counted.
   */
  has_voted: ({voter}: {voter: string}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a add_member transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds someone to a team.
   */
  add_member: ({team_id, member}: {team_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a bind_vault transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Points the hackathon at the vault holding its prize.
   */
  bind_vault: ({vault}: {vault: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a commitment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One judge's strict-mode commitment for one project.
   */
  commitment: ({team_id, judge}: {team_id: u32, judge: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Buffer>>>

  /**
   * Construct and simulate a is_recused transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether this judge stepped away from this project.
   */
  is_recused: ({judge, team_id}: {judge: string, team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a leave_team transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Takes the caller off a team.
   */
  leave_team: ({team_id, member}: {team_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a lock_rules transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Freezes the rules and returns their digest.
   */
  lock_rules: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Buffer>>>

  /**
   * Construct and simulate a membership transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The teams one person belongs to.
   */
  membership: ({who}: {who: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<u32>>>

  /**
   * Construct and simulate a score_root transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The digest sealing the scorecards.
   */
  score_root: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Buffer>>>

  /**
   * Construct and simulate a submission transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One team's entry.
   */
  submission: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Submission>>>

  /**
   * Construct and simulate a team_by_id transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One team.
   */
  team_by_id: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Team>>>

  /**
   * Construct and simulate a team_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many teams have been founded.
   */
  team_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a team_split transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The split a team agreed on, or nothing while they share equally.
   */
  team_split: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Option<TeamSplit>>>

  /**
   * Construct and simulate a ballot_root transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The digest sealing the ballots.
   */
  ballot_root: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Buffer>>>

  /**
   * Construct and simulate a create_team transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Starts a team, with the caller as its captain.
   */
  create_team: ({captain}: {captain: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a prize_total transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What the prize table on its own adds up to.
   */
  prize_total: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a score_tally transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A project's revealed scorecards, as a count and a sum.
   */
  score_tally: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<ScoreTally>>

  /**
   * Construct and simulate a sponsorship transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One contribution, by the order it arrived.
   */
  sponsorship: ({index}: {index: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Sponsorship>>>

  /**
   * Construct and simulate a sweep_share transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns one member's share, once they have had the window they were
   * promised and not used it.
   */
  sweep_share: ({track, rank, member}: {track: string, rank: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a vote_weight transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many points a project has been given, across every ballot counted.
   */
  vote_weight: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a accept_track transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens a proposed track, and with it the prize behind it.
   */
  accept_track: ({id}: {id: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a cancellation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The move to end the hackathon early, if one was opened.
   */
  cancellation: (options?: MethodOptions) => Promise<AssembledTransaction<Result<CancellationCase>>>

  /**
   * Construct and simulate a constitution transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The rules, draft or locked.
   */
  constitution: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Constitution>>>

  /**
   * Construct and simulate a meets_quorum transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether a project gathered the scorecards its track's quorum asks for.
   */
  meets_quorum: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a platform_fee transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What the platform is owed for this event, at the rate frozen at the lock.
   */
  platform_fee: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a registration transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One person's registration.
   */
  registration: ({applicant}: {applicant: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Registration>>>

  /**
   * Construct and simulate a reveal_score transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens one sealed scorecard.
   */
  reveal_score: ({scorecard, proof}: {scorecard: Scorecard, proof: Array<Buffer>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a settle_prize transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pays one team member their share of one prize position.
   */
  settle_prize: ({track, rank, member}: {track: string, rank: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a sponsor_tier transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds outside money to a prize position that is already in the table.
   */
  sponsor_tier: ({sponsor, track, rank, amount, note}: {sponsor: string, track: string, rank: u32, amount: i128, note: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a advance_phase transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Moves the hackathon into its next stage once the clock allows it.
   */
  advance_phase: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Phase>>>

  /**
   * Construct and simulate a approve_split transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Signs the split the team is looking at, and puts it in force if this was
   * the last signature missing.
   */
  approve_split: ({team_id, member, proposal_id}: {team_id: u32, member: string, proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a decline_track transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Turns a proposed track down and sends the money back.
   */
  decline_track: ({id}: {id: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a open_no_award transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens a track's move to award nothing.
   */
  open_no_award: ({track, reason}: {track: string, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a propose_split transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Puts a new prize split to the team, signed by whoever proposes it.
   */
  propose_split: ({team_id, proposer, shares}: {team_id: u32, proposer: string, shares: Array<MemberShare>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a propose_track transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Asks the organizer for a track of this sponsor's own, and pays for it.
   */
  propose_track: ({sponsor, id, tiers, note}: {sponsor: string, id: string, tiers: Array<PrizeTier>, note: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a reveal_ballot transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens one sealed ballot and counts it.
   */
  reveal_ballot: ({voter, choices, proof}: {voter: string, choices: Array<VoteChoice>, proof: Array<Buffer>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a sponsor_track transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One sponsored track, whatever has become of it.
   */
  sponsor_track: ({id}: {id: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<SponsorTrack>>>

  /**
   * Construct and simulate a sponsored_fee transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What the platform is owed on those contributions, on top of what the
   * frozen table owes it.
   */
  sponsored_fee: (options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a submit_appeal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Files the team's answer, inside the window they were given.
   */
  submit_appeal: ({member, team_id, appeal}: {member: string, team_id: u32, appeal: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a settle_surplus transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Routes undirected leftover out of the vault along the declared path.
   */
  settle_surplus: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a split_proposal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The split a team is still signing.
   */
  split_proposal: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Option<SplitProposal>>>

  /**
   * Construct and simulate a sponsor_places transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds to every position in a track at once, in one signature.
   */
  sponsor_places: ({sponsor, track, amount, split, note}: {sponsor: string, track: string, amount: i128, split: Split, note: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a submit_project transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Enters a project, or revises one already entered.
   */
  submit_project: ({member, team_id, track, metadata_hash, uri}: {member: string, team_id: u32, track: string, metadata_hash: Buffer, uri: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a criterion_tally transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One criterion's revealed scores for one project.
   */
  criterion_tally: ({team_id, criterion}: {team_id: u32, criterion: string}, options?: MethodOptions) => Promise<AssembledTransaction<CriterionTally>>

  /**
   * Construct and simulate a extend_deadline transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Gives one deadline more time, inside the allowance the rules announced.
   */
  extend_deadline: ({deadline, moved_to, reason}: {deadline: Deadline, moved_to: u64, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a extend_schedule transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Gives several deadlines more time at once, under one signature.
   */
  extend_schedule: ({moves, reason}: {moves: Array<DeadlineMove>, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a extension_usage transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What one deadline has spent of its announced allowance.
   */
  extension_usage: ({deadline}: {deadline: Deadline}, options?: MethodOptions) => Promise<AssembledTransaction<ExtensionUsage>>

  /**
   * Construct and simulate a is_fully_funded transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether the prize is covered in full.
   */
  is_fully_funded: (options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a open_settlement transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens settlement once the safety window has run out.
   */
  open_settlement: (options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a surplus_settled transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether the declared surplus route has already run.
   */
  surplus_settled: (options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a sweep_unclaimed transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Returns a position that never had a winner.
   */
  sweep_unclaimed: ({track, rank}: {track: string, rank: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a top_vote_weight transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The largest total any project holds.
   */
  top_vote_weight: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a add_collaborator transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds a helper who can work through the application queue.
   */
  add_collaborator: ({collaborator}: {collaborator: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a approve_no_award transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds a judge's signature to that move.
   */
  approve_no_award: ({judge, track}: {judge: string, track: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a available_judges transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many judges are left to score a project, after recusals.
   */
  available_judges: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a commit_scorecard transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Posts one strict-mode commitment during the judging window.
   */
  commit_scorecard: ({judge, team, commitment}: {judge: string, team: u32, commitment: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a disqualification transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The case against one team's entry, if one was opened.
   */
  disqualification: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<DisqualificationCase>>>

  /**
   * Construct and simulate a finalize_results transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Computes the ranking and closes the result.
   */
  finalize_results: (options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a pause_settlement transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Holds the money where it is, with a reason.
   */
  pause_settlement: ({reason}: {reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a required_funding transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What has to be in the vault before the hackathon may open: the prize
   * table plus the platform's cut.
   */
  required_funding: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a resolve_no_award transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Settles the move, one way or the other.
   */
  resolve_no_award: ({track}: {track: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a constitution_hash transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The digest of the locked rules, once they are locked.
   */
  constitution_hash: (options?: MethodOptions) => Promise<AssembledTransaction<Result<Buffer>>>

  /**
   * Construct and simulate a open_cancellation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens a move to stop a hackathon people are already building in.
   */
  open_cancellation: ({reason}: {reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a resume_settlement transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Lets the money move again.
   */
  resume_settlement: ({reason}: {reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a sponsor_track_ids transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Every sponsored track's name, in the order they were asked for.
   */
  sponsor_track_ids: (options?: MethodOptions) => Promise<AssembledTransaction<Array<string>>>

  /**
   * Construct and simulate a sponsorship_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many contributions this hackathon has taken.
   */
  sponsorship_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a disclose_scorecard transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens one strict-mode commitment after the judging window.
   */
  disclose_scorecard: ({scorecard, salt}: {scorecard: Scorecard, salt: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a publish_score_root transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Seals every scorecard behind one digest.
   */
  publish_score_root: ({root}: {root: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a reject_application transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Keeps someone out, on the record.
   */
  reject_application: ({reviewer, applicant, reason}: {reviewer: string, applicant: string, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a approve_application transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Lets someone in.
   */
  approve_application: ({reviewer, applicant}: {reviewer: string, applicant: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a publish_ballot_root transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Seals every community ballot behind one digest.
   */
  publish_ballot_root: ({root}: {root: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a reject_applications transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Turns a whole queue away, against one written reason.
   */
  reject_applications: ({reviewer, applicants, reason}: {reviewer: string, applicants: Array<string>, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a remove_collaborator transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Removes a helper.
   */
  remove_collaborator: ({collaborator}: {collaborator: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a settle_platform_fee transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Sends the platform its cut, once.
   */
  settle_platform_fee: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a approve_applications transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Lets a whole queue in, on one signature.
   */
  approve_applications: ({reviewer, applicants}: {reviewer: string, applicants: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a approve_cancellation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds a judge's signature to that move.
   */
  approve_cancellation: ({judge}: {judge: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a resolve_cancellation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Stops the hackathon and sends the pool back along the declared route.
   */
  resolve_cancellation: (options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a invalidate_submission transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Rules an entry out of the running, on the record.
   */
  invalidate_submission: ({team_id, reason}: {team_id: u32, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a open_disqualification transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Opens a case for removing an entry, on the record.
   */
  open_disqualification: ({team_id, reason}: {team_id: u32, reason: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a is_platform_fee_settled transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Whether that cut has left the vault.
   */
  is_platform_fee_settled: (options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a approve_disqualification transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Adds a judge's signature to the case.
   */
  approve_disqualification: ({judge, team_id}: {judge: string, team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a resolve_disqualification transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Settles the case, one way or the other.
   */
  resolve_disqualification: ({team_id}: {team_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAADhUaGUgcGVvcGxlIHJ1bm5pbmcgYSBoYWNrYXRob24gZnJvbSB0aGUgb3JnYW5pemluZyBzaWRlLgAAAAAAAAAOT3JnYW5pemluZ1RlYW0AAAAAAAIAAAAxSGVscGVycyB3aG8gbWF5IHJldmlldyByZWdpc3RyYXRpb24gYXBwbGljYXRpb25zLgAAAAAAAA1jb2xsYWJvcmF0b3JzAAAAAAAD6gAAABMAAABHVGhlIGFkZHJlc3MgdGhhdCBjcmVhdGVkIHRoZSBoYWNrYXRob24gYW5kIGhvbGRzIGV2ZXJ5IG9yZ2FuaXplciBwb3dlci4AAAAACW9yZ2FuaXplcgAAAAAAABM=",
        "AAAAAwAAADlXaGF0IG9uZSBmaWVsZCBvZiBhIHN1Ym1pc3Npb24gaXMgd29ydGggdG8gdGhlIG9yZ2FuaXplci4AAAAAAAAAAAAACUZpZWxkUnVsZQAAAAAAAAMAAAAQTmV2ZXIgYXNrZWQgZm9yLgAAAAdVbmFza2VkAAAAAAAAAAAuT2ZmZXJlZCwgYW5kIGFuIGVudHJ5IHdpdGhvdXQgaXQgc3RpbGwgY291bnRzLgAAAAAACE9wdGlvbmFsAAAAAQAAACJBbiBlbnRyeSB3aXRob3V0IGl0IGlzIGluY29tcGxldGUuAAAAAAAIUmVxdWlyZWQAAAAC",
        "AAAAAQAAACtBIHRlYW0ncyBlbnRyeSwgYXMgdGhlIGNvbnRyYWN0IHJlY29yZHMgaXQuAAAAAAAAAAAKU3VibWlzc2lvbgAAAAAACAAAAEtEaWdlc3Qgb2YgdGhlIG1ldGFkYXRhLCBjb21wdXRlZCBvdmVyIHRoZSBmaWVsZHMgb2YKW2BTdWJtaXNzaW9uTWV0YWRhdGFgXS4AAAAADW1ldGFkYXRhX2hhc2gAAAAAAAPuAAAAIAAAAFJEaWdlc3Qgb2YgdGhlIHdyaXR0ZW4gcmVhc29uIHdoZW4gYSBzdWJtaXNzaW9uIGlzIHJ1bGVkIG91dDsgYWxsIHplcm9lcwpvdGhlcndpc2UuAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAAAAAAGc3RhdHVzAAAAAAfQAAAAEFN1Ym1pc3Npb25TdGF0dXMAAAAdV2hlbiB0aGUgZW50cnkgZmlyc3QgYXJyaXZlZC4AAAAAAAAMc3VibWl0dGVkX2F0AAAABgAAAB9UaGUgdGVhbSB0aGlzIGVudHJ5IGJlbG9uZ3MgdG8uAAAAAAR0ZWFtAAAABAAAABlUaGUgdHJhY2sgaXQgY29tcGV0ZXMgaW4uAAAAAAAABXRyYWNrAAAAAAAAEQAAABhXaGVuIGl0IHdhcyBsYXN0IGVkaXRlZC4AAAAKdXBkYXRlZF9hdAAAAAAABgAAACNXaGVyZSB0aGF0IG1ldGFkYXRhIGNhbiBiZSBmZXRjaGVkLgAAAAADdXJpAAAAABA=",
        "AAAAAwAAACJXaGV0aGVyIGEgc3VibWlzc2lvbiBzdGlsbCBjb3VudHMuAAAAAAAAAAAAEFN1Ym1pc3Npb25TdGF0dXMAAAADAAAAD0luIHRoZSBydW5uaW5nLgAAAAAFVmFsaWQAAAAAAAAAAAAAJVJ1bGVkIG91dCBkdXJpbmcgdGhlIHNjcmVlbmluZyByb3VuZC4AAAAAAAALSW52YWxpZGF0ZWQAAAAAAQAAAEhSZW1vdmVkIGFmdGVyIHRoZSBzY3JlZW5pbmcgcm91bmQsIHRocm91Z2ggdGhlIGRpc3F1YWxpZmljYXRpb24gcHJvY2Vzcy4AAAAMRGlzcXVhbGlmaWVkAAAAAg==",
        "AAAAAQAAAC1FdmVyeXRoaW5nIGEgdGVhbSB3cml0ZXMgYWJvdXQgdGhlaXIgcHJvamVjdC4AAAAAAAAAAAAAElN1Ym1pc3Npb25NZXRhZGF0YQAAAAAACwAAACtEZW1vIHZpZGVvLCBub3JtYWxseSBhIFlvdVR1YmUgb3IgTG9vbSBVUkwuAAAAAA5kZW1vX3ZpZGVvX3VybAAAAAAAEAAAADNUaGUgY29udHJhY3QgdGhpcyBwcm9qZWN0IGRlcGxveWVkLCBhcyBhIGBD4oCmYCBpZC4AAAAAEWRlcGxveWVkX2NvbnRyYWN0AAAAAAAAEAAAABJUaGUgZnVsbCB3cml0ZSB1cC4AAAAAAAtkZXNjcmlwdGlvbgAAAAAQAAAAN0EgZGVwbG95ZWQgaW5zdGFuY2UgYSBqdWRnZSBjYW4gb3BlbiBhbmQgY2xpY2sgdGhyb3VnaC4AAAAACGxpdmVfdXJsAAAAEAAAAB9XaGVyZSB0aGUgbG9nbyBpbWFnZSBpcyBzdG9yZWQuAAAAAAhsb2dvX3VyaQAAABAAAAAmVGhlIHByb2plY3QgbmFtZSBzaG93biBpbiB0aGUgZ2FsbGVyeS4AAAAAAARuYW1lAAAAEAAAAB9XaGVyZSB0aGUgc2xpZGUgZGVjayBpcyBzdG9yZWQuAAAAAA5waXRjaF9kZWNrX3VybAAAAAAAEAAAAClTb3VyY2UgcmVwb3NpdG9yeSwgbm9ybWFsbHkgYSBHaXRIdWIgVVJMLgAAAAAAAA5yZXBvc2l0b3J5X3VybAAAAAAAEAAAAIhXaGV0aGVyLCBhdCB0aGUgbW9tZW50IHRoaXMgZGlnZXN0IHdhcyBjb21wdXRlZCwgYSB0ZWFtIG1lbWJlcidzIGxpbmtlZApHaXRIdWIgYWNjb3VudCBvd25lZCB0aGUgcmVwb3NpdG9yeSBvciB3YXMgYSBjb2xsYWJvcmF0b3Igb24gaXQuAAAAE3JlcG9zaXRvcnlfdmVyaWZpZWQAAAAAAQAAACFPbmUgbGluZSBkZXNjcmliaW5nIHdoYXQgaXQgZG9lcy4AAAAAAAAHc3VtbWFyeQAAAAAQAAAAI1RoZSB0cmFjayB0aGlzIHByb2plY3QgY29tcGV0ZXMgaW4uAAAAAAV0cmFjawAAAAAAABE=",
        "AAAAAQAAAEJBIGNhc2UgZm9yIHJlbW92aW5nIGFuIGVudHJ5IGFmdGVyIHRoZSBzY3JlZW5pbmcgcm91bmQgaGFzIGNsb3NlZC4AAAAAAAAAAAAURGlzcXVhbGlmaWNhdGlvbkNhc2UAAAAHAAAARERpZ2VzdCBvZiB0aGUgdGVhbSdzIHdyaXR0ZW4gYW5zd2VyOyBhbGwgemVyb2VzIHVudGlsIHRoZXkgZmlsZSBvbmUuAAAABmFwcGVhbAAAAAAD7gAAACAAAAAkV2hlbiB0aGV5IGZpbGVkIGl0LCB6ZXJvIHVudGlsIHRoZW4uAAAAC2FwcGVhbGVkX2F0AAAAAAYAAAAcSG93IG1hbnkganVkZ2VzIGhhdmUgc2lnbmVkLgAAAAlhcHByb3ZhbHMAAAAAAAAEAAAAQVdoZW4gaXQgd2FzIG9wZW5lZCwgd2hpY2ggaXMgd2hlcmUgdGhlIGFwcGVhbCB3aW5kb3cgY291bnRzIGZyb20uAAAAAAAACW9wZW5lZF9hdAAAAAAAAAYAAAAdRGlnZXN0IG9mIHRoZSB3cml0dGVuIHJlYXNvbi4AAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAADFXaGV0aGVyIGl0IGhhcyBiZWVuIHNldHRsZWQgb25lIHdheSBvciB0aGUgb3RoZXIuAAAAAAAACHJlc29sdmVkAAAAAQAAAB5UaGUgZW50cnkgdGhlIGNhc2UgaXMgYWdhaW5zdC4AAAAAAAR0ZWFtAAAABA==",
        "AAAAAQAAAENXaGF0IGEgdGVhbSBoYXMgdG8gc3VwcGx5IGJlZm9yZSB0aGVpciBwcm9qZWN0IGNvdW50cyBhcyBzdWJtaXR0ZWQuAAAAAAAAAAAWU3VibWlzc2lvblJlcXVpcmVtZW50cwAAAAAABgAAABJBIGRlbW8gdmlkZW8gbGluay4AAAAAAApkZW1vX3ZpZGVvAAAAAAfQAAAACUZpZWxkUnVsZQAAAAAAACxUaGUgY29udHJhY3QgdGhlIHByb2plY3QgZGVwbG95ZWQsIGFzIGFuIGlkLgAAABFkZXBsb3llZF9jb250cmFjdAAAAAAAB9AAAAAJRmllbGRSdWxlAAAAAAAAL0EgbGluayB0byBhIGRlcGxveWVkIGluc3RhbmNlIGEganVkZ2UgY2FuIG9wZW4uAAAAAAhsaXZlX3VybAAAB9AAAAAJRmllbGRSdWxlAAAAAAAADUEgc2xpZGUgZGVjay4AAAAAAAAKcGl0Y2hfZGVjawAAAAAH0AAAAAlGaWVsZFJ1bGUAAAAAAAAZQSBzb3VyY2UgcmVwb3NpdG9yeSBsaW5rLgAAAAAAAApyZXBvc2l0b3J5AAAAAAfQAAAACUZpZWxkUnVsZQAAAAAAAIFXaGV0aGVyIHRoZSByZXBvc2l0b3J5IG11c3QgYmUgb3duZWQgb3IgY29sbGFib3JhdG9yLWNvbnRyb2xsZWQgYnkgYQp0ZWFtIG1lbWJlciB3aG9zZSBHaXRIdWIgYWNjb3VudCBpcyBsaW5rZWQgb24gdGhlaXIgcHJvZmlsZS4AAAAAAAAbcmVxdWlyZV92ZXJpZmllZF9yZXBvc2l0b3J5AAAAAAE=",
        "AAAAAwAAAEtIb3cgYSBjb250cmlidXRpb24gYWltZWQgYXQgYSB3aG9sZSB0cmFjayBpcyBkaXZpZGVkIGJldHdlZW4gaXRzIHBvc2l0aW9ucy4AAAAAAAAAAAVTcGxpdAAAAAAAAAIAAAAiVGhlIHNhbWUgYW1vdW50IHRvIGV2ZXJ5IHBvc2l0aW9uLgAAAAAABkV2ZW5seQAAAAAAAAAAADVJbiBwcm9wb3J0aW9uIHRvIHdoYXQgZWFjaCBwb3NpdGlvbiBpcyBhbHJlYWR5IHdvcnRoLgAAAAAAAAdCeVdvcnRoAAAAAAE=",
        "AAAAAQAAAEVPbmUgY29udHJpYnV0aW9uIHRvIHRoZSBwcml6ZSBwb29sLCBhbmQgdGhlIHBvc2l0aW9uIGl0IHdhcyBhaW1lZCBhdC4AAAAAAAAAAAAAC1Nwb25zb3JzaGlwAAAAAAcAAABBV2hhdCByZWFjaGVzIHRoZSB3aW5uZXIsIGluIHRoZSBzbWFsbGVzdCB1bml0IG9mIHRoZSBwcml6ZSBhc3NldC4AAAAAAAAGYW1vdW50AAAAAAALAAAAD1doZW4gaXQgbGFuZGVkLgAAAAACYXQAAAAAAAYAAABFV2hhdCB0aGUgcGxhdGZvcm0gdGFrZXMgb24gdG9wLCBwYWlkIGJ5IHRoZSBzcG9uc29yIGluIHRoZSBzYW1lIGNhbGwuAAAAAAAAA2ZlZQAAAAALAAAAwkRpZ2VzdCBvZiB3aG8gdGhlIHNwb25zb3IgaXMgYW5kIHdoYXRldmVyIHRoZXkgd2FudGVkIHNhaWQgYmVzaWRlIHRoZWlyCm5hbWUsIHdoaWNoIGxpdmVzIG9mZiBjaGFpbiBmb3IgdGhlIHNhbWUgcmVhc29uIHRoZSBoYWNrYXRob24ncyBvd24KZGVzY3JpcHRpb24gZG9lczogYSBsb2dvIGFuZCBhIHNlbnRlbmNlIGFyZSBub3QgcnVsZXMuAAAAAAAEbm90ZQAAA+4AAAAgAAAAWFRoZSByYW5rIHdpdGhpbiB0aGF0IHRyYWNrLCBvciB6ZXJvIGZvciBhIGNvbnRyaWJ1dGlvbiBzcHJlYWQgb3ZlcgpldmVyeSBwb3NpdGlvbiBpbiBpdC4AAAAEcmFuawAAAAQAAAAJV2hvIHBhaWQuAAAAAAAAB3Nwb25zb3IAAAAAEwAAACtUaGUgdHJhY2sgd2hvc2UgcG9zaXRpb24gdGhpcyB3YXMgYWltZWQgYXQuAAAAAAV0cmFjawAAAAAAABE=",
        "AAAAAwAAAD5XaGVyZSBhIHNwb25zb3IncyByZXF1ZXN0IGZvciBhIHRyYWNrIG9mIHRoZWlyIG93biBoYXMgZ290IHRvLgAAAAAAAAAAAAtUcmFja1N0YXR1cwAAAAADAAAAJEZ1bmRlZCBhbmQgd2FpdGluZyBvbiB0aGUgb3JnYW5pemVyLgAAAAhQcm9wb3NlZAAAAAAAAAAIUnVubmluZy4AAAAIQWNjZXB0ZWQAAAABAAAAOVR1cm5lZCBkb3duLCBhbmQgdGhlIG1vbmV5IGFscmVhZHkgYmFjayB3aXRoIHRoZSBzcG9uc29yLgAAAAAAAAhEZWNsaW5lZAAAAAI=",
        "AAAAAQAAACtBIGNvbXBldGl0aW9uIHRyYWNrIGEgc3BvbnNvciBwYWlkIHRvIG9wZW4uAAAAAAAAAAAMU3BvbnNvclRyYWNrAAAABwAAABVXaGVuIGl0IHdhcyBwcm9wb3NlZC4AAAAAAAACYXQAAAAAAAYAAABCV2hhdCB0aGUgcGxhdGZvcm0gdGFrZXMgb24gdGhpcyB0cmFjaywgcGFpZCBieSB0aGUgc3BvbnNvciBvbiB0b3AuAAAAAAADZmVlAAAAAAsAAABVVGhlIHRyYWNrJ3MgaWRlbnRpZmllciwgdW5pcXVlIGFjcm9zcyB0aGUgZnJvemVuIHRyYWNrcyBhbmQgdGhlCnNwb25zb3JlZCBvbmVzIGFsaWtlLgAAAAAAAAJpZAAAAAAAEQAAAEFEaWdlc3Qgb2YgdGhlIHNwb25zb3IncyBuYW1lLCBsb2dvIGFuZCB3aGF0ZXZlciB0aGV5IHdhbnRlZCBzYWlkLgAAAAAAAARub3RlAAAD7gAAACAAAAAfV2hvIGFza2VkIGZvciBpdCBhbmQgZnVuZGVkIGl0LgAAAAAHc3BvbnNvcgAAAAATAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAALVHJhY2tTdGF0dXMAAAAAFlRoZSBwb3NpdGlvbnMgaXQgcGF5cy4AAAAAAAV0aWVycwAAAAAAA+oAAAfQAAAACVByaXplVGllcgAAAA==",
        "AAAAAwAAADRXaGVyZSBtb25leSBnb2VzIHdoZW4gaXQgaXMgbm90IGF3YXJkZWQgdG8gYSB3aW5uZXIuAAAAAAAAAAtSZWZ1bmRSb3V0ZQAAAAADAAAAIEJhY2sgdG8gdGhlIG9yZ2FuaXplcidzIGFkZHJlc3MuAAAACU9yZ2FuaXplcgAAAAAAAAAAAABAQmFjayB0byB3aG9ldmVyIGRlcG9zaXRlZCBpdCwgaW4gcHJvcG9ydGlvbiB0byB3aGF0IHRoZXkgcHV0IGluLgAAAApEZXBvc2l0b3JzAAAAAAABAAAANFNwcmVhZCBhY3Jvc3MgdGhlIHRyYWNrcyB0aGF0IGRpZCBhd2FyZCB0aGVpciBwcml6ZS4AAAAPUmVtYWluaW5nVHJhY2tzAAAAAAI=",
        "AAAAAgAAACFXaGVuIHRoZSB2YXVsdCBpcyBhbGxvd2VkIHRvIHBheS4AAAAAAAAAAAAADlNldHRsZW1lbnRNb2RlAAAAAAACAAAAAAAAACxQYXltZW50IHJ1bnMgdGhlIG1vbWVudCB0aGUgcmVzdWx0IGlzIGZpbmFsLgAAAAlJbW1lZGlhdGUAAAAAAAABAAAAZlBheW1lbnQgd2FpdHMgZm9yIHRoaXMgbWFueSBzZWNvbmRzLCBkdXJpbmcgd2hpY2ggYSBwcmUgZGVjbGFyZWQKYXV0aG9yaXR5IGNhbiBwYXVzZSBpdCB3aXRoIGEgcmVhc29uLgAAAAAADFNhZmV0eVdpbmRvdwAAAAEAAAAG",
        "AAAAAQAAADtFdmVyeSBwb3dlciB0aGUgb3JnYW5pemVyIGhvbGRzIGFmdGVyIHRoZSBydWxlcyBhcmUgbG9ja2VkLgAAAAAAAAAAEERpc2NyZXRpb25Qb2xpY3kAAAAIAAAASlNlY29uZHMgYSB0ZWFtIGhhcyB0byBhbnN3ZXIgYSBkaXNxdWFsaWZpY2F0aW9uIGJlZm9yZSBpdCBjYW4gYmUKcmVzb2x2ZWQuAAAAAAANYXBwZWFsX3dpbmRvdwAAAAAAAAYAAAA6V2hlcmUgdGhlIHByaXplIHBvb2wgZ29lcyB3aGVuIHRoZSBoYWNrYXRob24gaXMgY2FuY2VsbGVkLgAAAAAAE2NhbmNlbGxhdGlvbl9yZWZ1bmQAAAAH0AAAAAtSZWZ1bmRSb3V0ZQAAAABTSnVkZ2VzIHdobyBtdXN0IHNpZ24gYmVmb3JlIGEgY2FuY2VsbGF0aW9uIHRha2VzIGVmZmVjdCBvbmNlIHN1Ym1pc3Npb24KaGFzIG9wZW5lZC4AAAAAFmNhbmNlbGxhdGlvbl90aHJlc2hvbGQAAAAAAAQAAAA8SnVkZ2VzIHdobyBtdXN0IHNpZ24gYmVmb3JlIGEgZGlzcXVhbGlmaWNhdGlvbiB0YWtlcyBlZmZlY3QuAAAAGmRpc3F1YWxpZmljYXRpb25fdGhyZXNob2xkAAAAAAAEAAAAPFdoZXJlIGEgdHJhY2sncyBwcml6ZSBnb2VzIHdoZW4gdGhlIHRyYWNrIGRlY2xhcmVzIG5vIGF3YXJkLgAAAA9ub19hd2FyZF9yZWZ1bmQAAAAH0AAAAAtSZWZ1bmRSb3V0ZQAAAABGU2Vjb25kcyBhIHdpbm5lciBoYXMgdG8gY2xhaW0gYSBwcml6ZSBiZWZvcmUgdGhlIHJlZnVuZCByb3V0ZSBhcHBsaWVzLgAAAAAAEnByaXplX2NsYWltX3BlcmlvZAAAAAAABgAAABdXaGVuIHRoZSB2YXVsdCBtYXkgcGF5LgAAAAAKc2V0dGxlbWVudAAAAAAH0AAAAA5TZXR0bGVtZW50TW9kZQAAAAAAPVdoZXJlIGFuIHVuY2xhaW1lZCBwcml6ZSBnb2VzIG9uY2UgdGhlIGNsYWltIHBlcmlvZCBydW5zIG91dC4AAAAAAAAQdW5jbGFpbWVkX3JlZnVuZAAAB9AAAAALUmVmdW5kUm91dGUA",
        "AAAAAwAAAENXaG8gbWF5IHJlYWQgdGhlIHN1Ym1pdHRlZCBwcm9qZWN0cyB3aGlsZSB0aGUgaGFja2F0aG9uIGlzIHJ1bm5pbmcuAAAAAAAAAAARUHJvamVjdFZpc2liaWxpdHkAAAAAAAADAAAAMEFueW9uZSBjYW4gYnJvd3NlIHRoZSBnYWxsZXJ5LCBzaWduZWQgaW4gb3Igbm90LgAAAAZQdWJsaWMAAAAAAAAAAABCT25seSBhcHByb3ZlZCBwYXJ0aWNpcGFudHMgb2YgdGhpcyBoYWNrYXRob24gY2FuIHNlZSB0aGUgcHJvamVjdHMuAAAAAAAMUGFydGljaXBhbnRzAAAAAQAAAD1Pbmx5IHRoZSBvcmdhbml6aW5nIHRlYW0gYW5kIHRoZSBqdWRnZXMgY2FuIHNlZSB0aGUgcHJvamVjdHMuAAAAAAAAClJlc3RyaWN0ZWQAAAAAAAI=",
        "AAAAAgAAAD9XaGVyZSB1bmRpcmVjdGVkIGRlcG9zaXRzIGJleW9uZCB0aGUgcHJpemUgdGFibGUgZ28gYXQgY2xvc3VyZS4AAAAAAAAAAAxTdXJwbHVzUm91dGUAAAADAAAAAAAAAFlTcHJlYWQgdGhlIGxlZnRvdmVyIGFjcm9zcyBldmVyeSBwcml6ZSBwb3NpdGlvbiwgaW4gcHJvcG9ydGlvbiB0byB3aGF0CmVhY2ggYWxyZWFkeSBwYXlzLgAAAAAAAAdQcm9SYXRhAAAAAAEAAABdU2VuZCB0aGUgbGVmdG92ZXIgdG8gdGhpcyBhZGRyZXNzIG9uY2UgZXZlcnkgcG9zaXRpb24gYW5kIHRoZSBwbGF0Zm9ybQpmZWUgaGF2ZSBiZWVuIHNldHRsZWQuAAAAAAAACFJldHVyblRvAAAAAQAAABMAAAABAAAARFNlbmQgdGhlIGxlZnRvdmVyIGludG8gdGhlIHZhdWx0IG9mIGEgbmFtZWQgbmV4dCBoYWNrYXRob24gaW5zdGFuY2UuAAAAC1JvbGxGb3J3YXJkAAAAAAEAAAAT",
        "AAAAAQAAAEpXaGV0aGVyIG91dHNpZGUgbW9uZXkgbWF5IGpvaW4gdGhlIHByaXplIHBvb2wgYWZ0ZXIgdGhlIGxvY2ssIGFuZCBob3cgZmFyLgAAAAAAAAAAABFTcG9uc29yc2hpcFBvbGljeQAAAAAAAAUAAABCVGhlIHRyYWNrIGEgc3BvbnNvciB0cmFjayB0YWtlcyBpdHMgcnVicmljICoqYW5kIGl0cyBiZW5jaCoqIGZyb20uAAAAAAAMYm9ycm93c19mcm9tAAAAEQAAAC9Ib3cgbWFueSB0cmFja3Mgc3BvbnNvcnMgbWF5IG9wZW4gYmV0d2VlbiB0aGVtLgAAAAAObWF4X25ld190cmFja3MAAAAAAAQAAAAqVGhlIGxlYXN0IGEgc2luZ2xlIGNvbnRyaWJ1dGlvbiBtYXkgY2FycnkuAAAAAAAKbWluX2JvdW50eQAAAAAACwAAAEJXaGVyZSB1bmRpcmVjdGVkIGxlZnRvdmVyIGdvZXMgb25jZSB0aGUgcHJpemUgdGFibGUgaGFzIGJlZW4gcGFpZC4AAAAAAAdzdXJwbHVzAAAAB9AAAAAMU3VycGx1c1JvdXRlAAAASFdoZXRoZXIgYW55b25lIG1heSBhZGQgdG8gYSBwb3NpdGlvbiB0aGF0IGlzIGFscmVhZHkgaW4gdGhlIHByaXplIHRhYmxlLgAAAA90b3BfdXBzX2FsbG93ZWQAAAAAAQ==",
        "AAAAAwAAAD9XaG8gZ2V0cyBpbnRvIHRoZSBoYWNrYXRob24sIGFuZCB3aGV0aGVyIGFueWJvZHkgaGFzIHRvIHNheSBzby4AAAAAAAAAABJSZWdpc3RyYXRpb25Qb2xpY3kAAAAAAAIAAAA8RXZlcnkgYXBwbGljYXRpb24gd2FpdHMgZm9yIHRoZSBvcmdhbml6ZXIgb3IgYSBjb2xsYWJvcmF0b3IuAAAACFJldmlld2VkAAAAAAAAADVBbnlib2R5IHdobyBhcHBsaWVzIGlzIGluIGZyb20gdGhlIG1vbWVudCB0aGV5IGFwcGx5LgAAAAAAAARPcGVuAAAAAQ==",
        "AAAAAQAAAExXaGF0IHRoZSBwbGF0Zm9ybSB0YWtlcyBmb3IgY2FycnlpbmcgdGhlIGV2ZW50LCBmcm96ZW4gd2l0aCBldmVyeXRoaW5nIGVsc2UuAAAAAAAAAAtQbGF0Zm9ybUZlZQAAAAACAAAAIEJhc2lzIHBvaW50cyBvZiB0aGUgcHJpemUgdGFibGUuAAAAA2JwcwAAAAAEAAAADldoZXJlIGl0IGdvZXMuAAAAAAAJY29sbGVjdG9yAAAAAAAAEw==",
        "AAAAAQAAABhIb3cgdGVhbXMgbWF5IGJlIGZvcm1lZC4AAAAAAAAAClRlYW1Qb2xpY3kAAAAAAAIAAAA4VGhlIG1vc3QgcGVvcGxlIG9uZSB0ZWFtIG1heSBob2xkLCBjb3VudGluZyB0aGUgY2FwdGFpbi4AAAAIbWF4X3NpemUAAAAEAAAANFdoZXRoZXIgb25lIHBlcnNvbiBtYXkgYmVsb25nIHRvIG1vcmUgdGhhbiBvbmUgdGVhbS4AAAASbXVsdGlfdGVhbV9hbGxvd2VkAAAAAAAB",
        "AAAAAwAAACtIb3cgYSBjb21tdW5pdHkgYmFsbG90IGlzIGNhc3QgYW5kIGNvdW50ZWQuAAAAAAAAAAAKVm90ZU1ldGhvZAAAAAAAAwAAAEhFYWNoIHdhbGxldCBwbGFjZXMgYHBvd2VyYCBwb2ludHMgYWNyb3NzIGF0IG1vc3QgYG1heF9jaG9pY2VzYCBwcm9qZWN0cy4AAAAGUG9pbnRzAAAAAAAAAAAAL0VhY2ggd2FsbGV0IHJhbmtzIHVwIHRvIGBtYXhfY2hvaWNlc2AgcHJvamVjdHMuAAAAAAZSYW5rZWQAAAAAAAEAAAAtRWFjaCB3YWxsZXQgaG9sZHMgYSBjcmVkaXQgYnVkZ2V0IG9mIGBwb3dlcmAuAAAAAAAACVF1YWRyYXRpYwAAAAAAAAI=",
        "AAAAAQAAAG1Ib3cgdGhlIGZpbmFsIHNjb3JlIGlzIHNwbGl0IGJldHdlZW4gdGhlIGp1ZGdlcyBhbmQgdGhlIGNyb3dkLCBhbmQgd2hhdCBvbmUKd2FsbGV0IGdldHMgdG8gZG8gd2l0aCBpdHMgc2hhcmUuAAAAAAAAAAAAAApWb3RlUG9saWN5AAAAAAAFAAAAOlRoZSBjb21tdW5pdHkncyBzaGFyZSBvZiB0aGUgZmluYWwgc2NvcmUsIGluIGJhc2lzIHBvaW50cy4AAAAAAA1jb21tdW5pdHlfYnBzAAAAAAAABAAAADZUaGUganVkZ2VzJyBzaGFyZSBvZiB0aGUgZmluYWwgc2NvcmUsIGluIGJhc2lzIHBvaW50cy4AAAAAAAlqdWRnZV9icHMAAAAAAAAEAAAAMlRoZSBtb3N0IHByb2plY3RzIG9uZSBiYWxsb3QgbWF5IGJlIHNwcmVhZCBhY3Jvc3MuAAAAAAALbWF4X2Nob2ljZXMAAAAABAAAABVIb3cgYmFsbG90cyBhcmUgY2FzdC4AAAAAAAAGbWV0aG9kAAAAAAfQAAAAClZvdGVNZXRob2QAAAAAAERIb3cgbWFueSBwb2ludHMgb25lIHdhbGxldCBoYXMgdG8gcGxhY2UsIGFsbCBvZiB3aGljaCBpdCBtdXN0IHNwZW5kLgAAAAVwb3dlcgAAAAAAAAQ=",
        "AAAAAgAAADJIb3cganVkZ2VzIHNlYWwgdGhlaXIgc2NvcmVjYXJkcyB1bnRpbCB0aGUgcmV2ZWFsLgAAAAAAAAAAAAtKdWRnaW5nTW9kZQAAAAACAAAAAQAAAGZUaGUganVkZ2Ugc2lnbnMgYSBzY29yZWNhcmQgb2ZmIGNoYWluIGluIGEgc2luZ2xlIGFjdGlvbiwgcGF5aW5nIG5vIGZlZQphbmQgbmV2ZXIgaGF2aW5nIHRvIGNvbWUgYmFjay4AAAAAAARFYXN5AAAAAQAAABMAAAAAAAAASlRoZSBqdWRnZSB3cml0ZXMgYSBjb21taXRtZW50IG9uIGNoYWluIHRoZW1zZWx2ZXMgYW5kIG9wZW5zIGl0CnRoZW1zZWx2ZXMuAAAAAAAGU3RyaWN0AAA=",
        "AAAAAgAAAEtXaGF0IGhhcHBlbnMgd2hlbiBhIHByb2plY3QgZmluaXNoZXMganVkZ2luZyBzaG9ydCBvZiB0aGUgYW5ub3VuY2VkIHF1b3J1bS4AAAAAAAAAABRNaXNzaW5nSnVkZ2VGYWxsYmFjawAAAAMAAAAAAAAAOVByb2plY3RzIHNob3J0IG9mIHRoZSBxdW9ydW0gYXJlIGxlZnQgb3V0IG9mIHRoZSByYW5raW5nLgAAAAAAAAdFeGNsdWRlAAAAAAEAAABFUmFuayBvbiB0aGUgc2NvcmVjYXJkcyB0aGF0IGFycml2ZWQsIHByb3ZpZGVkIGF0IGxlYXN0IHRoaXMgbWFueSBkaWQuAAAAAAAADVJhbmtBdmFpbGFibGUAAAAAAAABAAAABAAAAAEAAAA0UmFuayB3aGVuIHRoZSBzaG9ydGZhbGwgaXMgYXQgbW9zdCB0aGlzIG1hbnkganVkZ2VzLgAAAAhSZWFzc2lnbgAAAAEAAAAE",
        "AAAAAgAAAERPbmUgc3RlcCBpbiB0aGUgY2hhaW4gdGhhdCBzZXBhcmF0ZXMgdHdvIHByb2plY3RzIG9uIHRoZSBzYW1lIHNjb3JlLgAAAAAAAAAMVGllQnJlYWtSdWxlAAAABAAAAAAAAAAcVGhlIGhpZ2hlciBqdWRnZSBzY29yZSB3aW5zLgAAAApKdWRnZVNjb3JlAAAAAAABAAAATFRoZSBoaWdoZXIgc2NvcmUgb24gb25lIG5hbWVkIGNyaXRlcmlvbiB3aW5zLCBmb3IgZXhhbXBsZSB0aGUgdGVjaG5pY2FsCm9uZS4AAAAJQ3JpdGVyaW9uAAAAAAAAAQAAABEAAAAAAAAAIFRoZSBoaWdoZXIgY29tbXVuaXR5IHNjb3JlIHdpbnMuAAAADkNvbW11bml0eVNjb3JlAAAAAAAAAAAAIVRoZSBwcm9qZWN0IHN1Ym1pdHRlZCBmaXJzdCB3aW5zLgAAAAAAAA9TdWJtaXNzaW9uT3JkZXIA",
        "AAAAAQAAADdBIGNvbXBldGl0aW9uIHRyYWNrIHdpdGggaXRzIG93biBydWJyaWMgYW5kIHByaXplIGxpbmUuAAAAAAAAAAAFVHJhY2sAAAAAAAADAAAAOVRoZSBydWJyaWMsIHdob3NlIHdlaWdodHMgYWRkIHVwIHRvIFtgV0VJR0hUX1RPVEFMX0JQU2BdLgAAAAAAAAhjcml0ZXJpYQAAA+oAAAfQAAAACUNyaXRlcmlvbgAAAAAAACpTdGFibGUgaWRlbnRpZmllciwgZm9yIGV4YW1wbGUgYHBheW1lbnRzYC4AAAAAAAJpZAAAAAAAEQAAAGRXaGV0aGVyIHRoZSBvcmdhbml6ZXIgZGVjbGFyZWQsIGJlZm9yZSB0aGUgbG9jaywgdGhhdCB0aGlzIHRyYWNrIG1heSBlbmQKd2l0aG91dCBhd2FyZGluZyBpdHMgcHJpemUuAAAAEG5vX2F3YXJkX2FsbG93ZWQAAAAB",
        "AAAAAQAAAChPbmUgbGluZSBvZiB0aGUgcnVicmljIGEganVkZ2UgZmlsbHMgaW4uAAAAAAAAAAlDcml0ZXJpb24AAAAAAAACAAAAPFN0YWJsZSBpZGVudGlmaWVyLCBmb3IgZXhhbXBsZSBgdGVjaG5pY2FsYCBvciBgc3RlbGxhcl91c2VgLgAAAAJpZAAAAAAAEQAAACpTaGFyZSBvZiB0aGUgdHJhY2sgc2NvcmUsIGluIGJhc2lzIHBvaW50cy4AAAAAAAp3ZWlnaHRfYnBzAAAAAAAE",
        "AAAAAQAAAEVPbmUgcGF5YWJsZSBwb3NpdGlvbiwgZm9yIGV4YW1wbGUgc2Vjb25kIHBsYWNlIGluIHRoZSBwYXltZW50cyB0cmFjay4AAAAAAAAAAAAACVByaXplVGllcgAAAAAAAAMAAAAvQW1vdW50IGluIHRoZSBzbWFsbGVzdCB1bml0IG9mIHRoZSBwcml6ZSBhc3NldC4AAAAABmFtb3VudAAAAAAACwAAACBPbmUgYmFzZWQgcmFuayB3aXRoaW4gdGhlIHRyYWNrLgAAAARyYW5rAAAABAAAACNUaGUgdHJhY2sgdGhpcyBwb3NpdGlvbiBiZWxvbmdzIHRvLgAAAAAFdHJhY2sAAAAAAAAR",
        "AAAAAQAAADNFdmVyeXRoaW5nIHRoYXQgZGVjaWRlcyB0aGUgb3V0Y29tZSBvZiBhIGhhY2thdGhvbi4AAAAAAAAAAAxDb25zdGl0dXRpb24AAAAVAAAAL0V2ZXJ5IHBvd2VyIHRoZSBvcmdhbml6ZXIga2VlcHMgYWZ0ZXIgdGhlIGxvY2suAAAAAApkaXNjcmV0aW9uAAAAAAfQAAAAEERpc2NyZXRpb25Qb2xpY3kAAAAnSG93IGZhciB0aG9zZSBkZWFkbGluZXMgbWF5IGxhdGVyIG1vdmUuAAAAAApleHRlbnNpb25zAAAAAAfQAAAAD0V4dGVuc2lvblBvbGljeQAAAAC/UHJpemUgcG9zaXRpb25zIHNwbGl0IGludG8gYW4gaW1tZWRpYXRlIHBheW1lbnQgYW5kIGxhdGVyIG1pbGVzdG9uZXMuCkVtcHR5IG1lYW5zIGV2ZXJ5IHBvc2l0aW9uIGlzIHBhaWQgaW4gZnVsbCBhdCBzZXR0bGVtZW50LCB3aGljaCBpcyB3aGF0CmV2ZXJ5IGhhY2thdGhvbiBsb2NrZWQgYmVmb3JlIHZlcnNpb24gZWxldmVuIGRpZC4AAAAACWZvbGxvd19vbgAAAAAAA+oAAAfQAAAADEZvbGxvd09uUGxhbgAAAERWYWxpZCBzY29yZWNhcmRzIGEgcHJvamVjdCBuZWVkcyBiZWZvcmUgdGhlIHJlc3VsdCBjYW4gYmUgZmluYWxpemVkLgAAAAxqdWRnZV9xdW9ydW0AAAAEAAAALkF1dGhvcml6ZWQganVkZ2VzIGFuZCB0aGVpciB0cmFjayBhc3NpZ25tZW50cy4AAAAAAAZqdWRnZXMAAAAAA+oAAAfQAAAAD0p1ZGdlQXNzaWdubWVudAAAAAArSG93IHNjb3JlY2FyZHMgYXJlIHNlYWxlZCB1bnRpbCB0aGUgcmV2ZWFsLgAAAAAManVkZ2luZ19tb2RlAAAH0AAAAAtKdWRnaW5nTW9kZQAAAAA8SGFzaCBvZiB0aGUgZGV0ZXJtaW5pc3RpY2FsbHkgc2VyaWFsaXplZCBvZmYgY2hhaW4gbWV0YWRhdGEuAAAADW1ldGFkYXRhX2hhc2gAAAAAAAPuAAAAIAAAADpXaGF0IGhhcHBlbnMgd2hlbiBhIHByb2plY3QgZmluaXNoZXMgc2hvcnQgb2YgdGhhdCBxdW9ydW0uAAAAAAAWbWlzc2luZ19qdWRnZV9mYWxsYmFjawAAAAAH0AAAABRNaXNzaW5nSnVkZ2VGYWxsYmFjawAAADtXaGF0IHRoZSBwbGF0Zm9ybSB0YWtlcywgY2hhcmdlZCBvbiB0b3Agb2YgdGhlIHRhYmxlIGFib3ZlLgAAAAAMcGxhdGZvcm1fZmVlAAAH0AAAAAtQbGF0Zm9ybUZlZQAAAAAvVGhlIHRva2VuIHRoZSBwcml6ZSBpcyBkZW5vbWluYXRlZCBhbmQgcGFpZCBpbi4AAAAAC3ByaXplX2Fzc2V0AAAAABMAAAAcUGF5YWJsZSBwb3NpdGlvbnMgcGVyIHRyYWNrLgAAAAtwcml6ZV90aWVycwAAAAPqAAAH0AAAAAlQcml6ZVRpZXIAAAAAAABGV2hldGhlciBhcHBsaWNhdGlvbnMgYXJlIHJldmlld2VkIG9yIGV2ZXJ5Ym9keSBpcyBhZG1pdHRlZCBvbiBhcnJpdmFsLgAAAAAADHJlZ2lzdHJhdGlvbgAAB9AAAAASUmVnaXN0cmF0aW9uUG9saWN5AAAAAAAYVGhlIGFubm91bmNlZCBkZWFkbGluZXMuAAAACHNjaGVkdWxlAAAH0AAAAAhTY2hlZHVsZQAAAERXaGV0aGVyIG91dHNpZGUgbW9uZXkgbWF5IGpvaW4gdGhlIHBvb2wgYWZ0ZXIgdGhlIGxvY2ssIGFuZCBob3cgZmFyLgAAAAtzcG9uc29yc2hpcAAAAAfQAAAAEVNwb25zb3JzaGlwUG9saWN5AAAAAAAANFdoaWNoIGxpbmtzIGEgdGVhbSBoYXMgdG8gc3VwcGx5IHdpdGggdGhlaXIgcHJvamVjdC4AAAAXc3VibWlzc2lvbl9yZXF1aXJlbWVudHMAAAAH0AAAABZTdWJtaXNzaW9uUmVxdWlyZW1lbnRzAAAAAAAYSG93IHRlYW1zIG1heSBiZSBmb3JtZWQuAAAABXRlYW1zAAAAAAAH0AAAAApUZWFtUG9saWN5AAAAAAA4VGhlIGNoYWluIHRoYXQgc2VwYXJhdGVzIHR3byBwcm9qZWN0cyBvbiB0aGUgc2FtZSBzY29yZS4AAAAJdGllX2JyZWFrAAAAAAAD6gAAB9AAAAAMVGllQnJlYWtSdWxlAAAALUNvbXBldGl0aW9uIHRyYWNrcywgZWFjaCB3aXRoIGl0cyBvd24gcnVicmljLgAAAAAAAAZ0cmFja3MAAAAAA+oAAAfQAAAABVRyYWNrAAAAAAAALUZvcm1hdCB2ZXJzaW9uLCBzZWUgW2BDT05TVElUVVRJT05fVkVSU0lPTmBdLgAAAAAAAAd2ZXJzaW9uAAAAAAQAAAA5V2hvIG1heSByZWFkIHRoZSBzdWJtaXR0ZWQgcHJvamVjdHMgd2hpbGUgdGhlIGV2ZW50IHJ1bnMuAAAAAAAACnZpc2liaWxpdHkAAAAAB9AAAAARUHJvamVjdFZpc2liaWxpdHkAAAAAAAA6SG93IHRoZSBmaW5hbCBzY29yZSBpcyBzcGxpdCBiZXR3ZWVuIGp1ZGdlcyBhbmQgdGhlIGNyb3dkLgAAAAAABHZvdGUAAAfQAAAAClZvdGVQb2xpY3kAAA==",
        "AAAAAQAAADBBIGp1ZGdlIGFuZCB0aGUgdHJhY2tzIHRoZXkgYXJlIHJlc3BvbnNpYmxlIGZvci4AAAAAAAAAD0p1ZGdlQXNzaWdubWVudAAAAAACAAAAAAAAAAVqdWRnZQAAAAAAABMAAAAsSWRlbnRpZmllcnMgb2YgdGhlIHRyYWNrcyB0aGlzIGp1ZGdlIHNjb3Jlcy4AAAAGdHJhY2tzAAAAAAPqAAAAEQ==",
        "AAAAAwAAAC5UaGUgZGVhZGxpbmVzIGFuIG9yZ2FuaXplciBpcyBhbGxvd2VkIHRvIG1vdmUuAAAAAAAAAAAACERlYWRsaW5lAAAABgAAAAAAAAAMUmVnaXN0cmF0aW9uAAAAAAAAAAAAAAAKU3VibWlzc2lvbgAAAAAAAQAAAAAAAAAJU2NyZWVuaW5nAAAAAAAAAgAAAAAAAAAHSnVkZ2luZwAAAAADAAAAAAAAAA1Db21tdW5pdHlWb3RlAAAAAAAABAAAAAAAAAASQ29tbXVuaXR5Vm90ZU9wZW5zAAAAAAAF",
        "AAAAAQAAAEJUaGUgZGVhZGxpbmVzIG9mIGEgaGFja2F0aG9uLCBhcyBVVEMgbGVkZ2VyIHRpbWVzdGFtcHMgaW4gc2Vjb25kcy4AAAAAAAAAAAAIU2NoZWR1bGUAAAAIAAAAGlRoZSBjb21tdW5pdHkgdm90ZSBjbG9zZXMuAAAAAAAYY29tbXVuaXR5X3ZvdGVfY2xvc2VzX2F0AAAABgAAAF9UaGUgY29tbXVuaXR5IHZvdGUgb3BlbnMsIHR5cGljYWxseSByaWdodCBhZnRlciB0aGUgcHJlc2VudGF0aW9ucyB3aGlsZQp0aGUganVkZ2VzIGFyZSBzY29yaW5nLgAAAAAXY29tbXVuaXR5X3ZvdGVfb3BlbnNfYXQAAAAABgAAAEBTY29yZWNhcmRzIGFuZCBiYWxsb3RzIGFyZSBkdWUsIGFuZCB0aGUgcmV2ZWFsIGJlY29tZXMgcG9zc2libGUuAAAAEWp1ZGdpbmdfY2xvc2VzX2F0AAAAAAAABgAAAA9TaWduIHVwIGNsb3Nlcy4AAAAAFnJlZ2lzdHJhdGlvbl9jbG9zZXNfYXQAAAAAAAYAAAAfU2lnbiB1cCBvcGVucyBmb3IgcGFydGljaXBhbnRzLgAAAAAVcmVnaXN0cmF0aW9uX29wZW5zX2F0AAAAAAAABgAAAC9UaGUgb3JnYW5pemVyIGhhcyBmaW5pc2hlZCB0aGUgc2NyZWVuaW5nIHJvdW5kLgAAAAATc2NyZWVuaW5nX2Nsb3Nlc19hdAAAAAAGAAAAOlByb2plY3RzIGFyZSBwaW5uZWQgYW5kIG5vIGZ1cnRoZXIgc3VibWlzc2lvbiBpcyBhY2NlcHRlZC4AAAAAABRzdWJtaXNzaW9uX2Nsb3Nlc19hdAAAAAYAAAAlVGVhbXMgbWF5IHN0YXJ0IGZpbGluZyB0aGVpciBwcm9qZWN0LgAAAAAAABNzdWJtaXNzaW9uX29wZW5zX2F0AAAAAAY=",
        "AAAAAQAAADtIb3cgbXVjaCByb29tIHRoZSBvcmdhbml6ZXIgYW5ub3VuY2VkIGZvciBtb3ZpbmcgZGVhZGxpbmVzLgAAAAAAAAAAD0V4dGVuc2lvblBvbGljeQAAAAACAAAALkhvdyBtYW55IHRpbWVzIGEgc2luZ2xlIGRlYWRsaW5lIG1heSBiZSBtb3ZlZC4AAAAAABttYXhfZXh0ZW5zaW9uc19wZXJfZGVhZGxpbmUAAAAABAAAAFRUaGUgdG90YWwgbnVtYmVyIG9mIHNlY29uZHMgYSBzaW5nbGUgZGVhZGxpbmUgbWF5IGdhaW4gYWNyb3NzIGFsbCBvZgppdHMgZXh0ZW5zaW9ucy4AAAAebWF4X3RvdGFsX3NlY29uZHNfcGVyX2RlYWRsaW5lAAAAAAAG",
        "AAAAAwAAAC9UaGUgc3RhZ2VzIGEgaGFja2F0aG9uIHdhbGtzIHRocm91Z2gsIGluIG9yZGVyLgAAAAAAAAAABVBoYXNlAAAAAAAACgAAAD9Db25maWd1cmF0aW9uIGlzIHN0aWxsIGJlaW5nIGVkaXRlZCBhbmQgbm90aGluZyBpcyBiaW5kaW5nIHlldC4AAAAABURyYWZ0AAAAAAAAAAAAAEBUaGUgcHJpemUgaXMgYmVpbmcgZGVwb3NpdGVkIGFuZCBmdWxsIGZ1bmRpbmcgaXMgYmVpbmcgdmVyaWZpZWQuAAAAB0Z1bmRpbmcAAAAAAQAAAEZUaGUgZXZlbnQgaXMgcnVubmluZzogcGFydGljaXBhbnRzIGFwcGx5LCB0ZWFtcyBmb3JtLCBwcm9qZWN0cyBhcnJpdmUuAAAAAAAET3BlbgAAAAIAAAB/VGhlIG9yZ2FuaXplciB3b3JrcyB0aHJvdWdoIHRoZSBzY3JlZW5pbmcgcm91bmQgZm9yIHNwYW0gYW5kIHJ1bGUKYnJlYWNoZXMsIGJlZm9yZSBhbnkgc2NvcmVjYXJkIGV4aXN0cyB0byBiZSBpbmZsdWVuY2VkIGJ5IGl0LgAAAAAJU2NyZWVuaW5nAAAAAAAAAwAAAGRKdWRnZXMgc2NvcmUgdGhlaXIgYXNzaWduZWQgcHJvamVjdHMgYW5kIGVsaWdpYmxlIHdhbGxldHMgY2FzdCB0aGVpcgpjb21tdW5pdHkgYmFsbG90cywgYm90aCBzZWFsZWQuAAAAB0p1ZGdpbmcAAAAABAAAADZFdmVyeSBzY29yZWNhcmQgYW5kIGV2ZXJ5IGJhbGxvdCBpcyBwdWJsaXNoZWQgYXQgb25jZS4AAAAAAAZSZXZlYWwAAAAAAAUAAAA6VGhlIGNvbnRyYWN0IGNvbXB1dGVzIHRoZSByYW5raW5nIGZyb20gdGhlIGxvY2tlZCBmb3JtdWxhLgAAAAAADEZpbmFsaXphdGlvbgAAAAYAAAAbVGhlIHZhdWx0IHBheXMgdGhlIHdpbm5lcnMuAAAAAApTZXR0bGVtZW50AAAAAAAHAAAAM1RoZSBwcm9vZiBwYWdlIGlzIHBlcm1hbmVudCBhbmQgbm90aGluZyBjYW4gY2hhbmdlLgAAAAAJQ29tcGxldGVkAAAAAAAACAAAAENFbmRlZCBlYXJseSB1bmRlciB0aGUgY2FuY2VsbGF0aW9uIHBvbGljeSBkZWNsYXJlZCBiZWZvcmUgdGhlIGxvY2suAAAAAAlDYW5jZWxsZWQAAAAAAAAJ",
        "AAAAAQAAADtIb3cgbXVjaCBvZiBpdHMgZXh0ZW5zaW9uIGFsbG93YW5jZSBvbmUgZGVhZGxpbmUgaGFzIHNwZW50LgAAAAAAAAAADkV4dGVuc2lvblVzYWdlAAAAAAACAAAAKFRvdGFsIHNlY29uZHMgZ2FpbmVkIGFjcm9zcyB0aG9zZSBtb3Zlcy4AAAANc2Vjb25kc19hZGRlZAAAAAAAAAYAAAAsSG93IG1hbnkgdGltZXMgdGhpcyBkZWFkbGluZSBoYXMgYmVlbiBtb3ZlZC4AAAAFdGltZXMAAAAAAAAE",
        "AAAAAQAAADhFdmVyeXRoaW5nIGFib3V0IGEgaGFja2F0aG9uIHRoYXQgY2hhbmdlcyB3aGlsZSBpdCBydW5zLgAAAAAAAAAOSGFja2F0aG9uU3RhdGUAAAAAAAUAAABGV2hlbiB0aGUgcmFua2luZyBjbG9zZWQsIHdoaWNoIGlzIHdoZXJlIHRoZSBzYWZldHkgd2luZG93IGNvdW50cyBmcm9tLgAAAAAADGZpbmFsaXplZF9hdAAAAAYAAAAoV2hlcmUgdGhlIGhhY2thdGhvbiBpcyBpbiBpdHMgbGlmZWN5Y2xlLgAAAAVwaGFzZQAAAAAAB9AAAAAFUGhhc2UAAAAAAABSVGhlIGRlYWRsaW5lcyBhY3R1YWxseSBpbiBmb3JjZTogdGhlIGFubm91bmNlZCBvbmVzIHBsdXMgZXZlcnkgcmVjb3JkZWQKZXh0ZW5zaW9uLgAAAAAACHNjaGVkdWxlAAAH0AAAAAhTY2hlZHVsZQAAAFRXaGVuIHRoZSBtb25leSBhY3R1YWxseSBiZWNhbWUgcGF5YWJsZSwgd2hpY2ggaXMgd2hlcmUgdGhlIGNsYWltIHBlcmlvZApjb3VudHMgZnJvbS4AAAAUc2V0dGxlbWVudF9vcGVuZWRfYXQAAAAGAAAAP1doZXRoZXIgc2V0dGxlbWVudCBpcyBiZWluZyBoZWxkIGJ5IHRoZSBwcmUgZGVjbGFyZWQgYXV0aG9yaXR5LgAAAAARc2V0dGxlbWVudF9wYXVzZWQAAAAAAAAB",
        "AAAAAQAAADtBIG1vdmUgdG8gZW5kIHRoZSBoYWNrYXRob24gZWFybHksIGFuZCBob3cgZmFyIGFsb25nIGl0IGlzLgAAAAAAAAAAEENhbmNlbGxhdGlvbkNhc2UAAAADAAAAHEhvdyBtYW55IGp1ZGdlcyBoYXZlIHNpZ25lZC4AAAAJYXBwcm92YWxzAAAAAAAABAAAAB1XaGVuIHRoZSBvcmdhbml6ZXIgb3BlbmVkIGl0LgAAAAAAAAlvcGVuZWRfYXQAAAAAAAAGAAAAHURpZ2VzdCBvZiB0aGUgd3JpdHRlbiByZWFzb24uAAAAAAAABnJlYXNvbgAAAAAD7gAAACA=",
        "AAAAAQAAAERPbmUgcHJvamVjdCBhIHZvdGVyIGJhY2tlZCwgYW5kIGhvdyBtdWNoIG9mIHRoZWlyIGJhbGxvdCB3ZW50IHRvIGl0LgAAAAAAAAAKVm90ZUNob2ljZQAAAAAAAgAAAAAAAAAEdGVhbQAAAAQAAACHV2hvbGUgcG9pbnRzLCBuZXZlciB6ZXJvOiBhIGNob2ljZSB3b3J0aCBub3RoaW5nIGlzIG5vdCBhIGNob2ljZSwgYW5kCmFsbG93aW5nIGl0IHdvdWxkIGxldCBhIGJhbGxvdCBuYW1lIGEgcHJvamVjdCB3aXRob3V0IGJhY2tpbmcgaXQuAAAAAAZ3ZWlnaHQAAAAAAAQ=",
        "AAAABAAAAC5FdmVyeSByZWplY3Rpb24gdGhlIGNvcmUgY29udHJhY3QgY2FuIHByb2R1Y2UuAAAAAAAAAAAABUVycm9yAAAAAAAAMgAAAAAAAAAOTm90SW5pdGlhbGl6ZWQAAAAAAAEAAAAAAAAAEkFscmVhZHlJbml0aWFsaXplZAAAAAAAAgAAAFJUaGUgY2FsbGVyIGlzIG5vdCB0aGUgb3JnYW5pemVyLCBhbmQgbm90IGEgY29sbGFib3JhdG9yIHdoZXJlIG9uZSB3b3VsZApoYXZlIGRvbmUuAAAAAAANTm90QXV0aG9yaXplZAAAAAAAAAMAAAAAAAAACE5vdEp1ZGdlAAAABAAAAAAAAAANTm90VGVhbU1lbWJlcgAAAAAAAAUAAAB9QSBjb2xsYWJvcmF0b3IgY2hhbmdlIHRoYXQgY2Fubm90IHN0YW5kOiBhbHJlYWR5IG9uIHRoZSBsaXN0LCBub3Qgb24gaXQsCm9yIHRoZSBvcmdhbml6ZXIgdHJ5aW5nIHRvIGFsc28gYmUgdGhlaXIgb3duIGhlbHBlci4AAAAAAAATQ29sbGFib3JhdG9ySW52YWxpZAAAAAAGAAAAAAAAAA1WYXVsdE5vdEJvdW5kAAAAAAAABwAAAAAAAAARVmF1bHRBbHJlYWR5Qm91bmQAAAAAAAAIAAAAZVRoZSB2YXVsdCBuYW1lZCBzZXJ2ZXMgYSBkaWZmZXJlbnQgaGFja2F0aG9uLCBvciBob2xkcyBhIGRpZmZlcmVudCBhc3NldApmcm9tIHRoZSBvbmUgdGhlIHJ1bGVzIG5hbWUuAAAAAAAADVZhdWx0UmVqZWN0ZWQAAAAAAAAJAAAAKFRoZSBjb25zdGl0dXRpb24gZG9lcyBub3QgaG9sZCB0b2dldGhlci4AAAATQ29uc3RpdHV0aW9uSW52YWxpZAAAAAAUAAAAP1RoZSBoYWNrYXRob24gaXMgbm90IGluIGEgcGhhc2Ugd2hlcmUgdGhpcyBjYWxsIG1lYW5zIGFueXRoaW5nLgAAAAAKV3JvbmdQaGFzZQAAAAAAHgAAAAAAAAASUnVsZXNBbHJlYWR5TG9ja2VkAAAAAAAfAAAAAAAAABJEZWFkbGluZU5vdFJlYWNoZWQAAAAAACAAAAAAAAAADkRlYWRsaW5lUGFzc2VkAAAAAAAhAAAAblRoZSBzY2hlZHVsZSB0aGF0IHdvdWxkIHJlc3VsdCBkb2VzIG5vdCBydW4gaW4gb3JkZXIsIHdoaWNoIGluY2x1ZGVzIGEKZGVhZGxpbmUgYmVpbmcgYXNrZWQgdG8gbW92ZSBiYWNrd2FyZHMuAAAAAAAPU2NoZWR1bGVJbnZhbGlkAAAAACIAAAAAAAAAFUV4dGVuc2lvbkxpbWl0UmVhY2hlZAAAAAAAACMAAABrVGhlIHJlY29yZCBuYW1lZCBkb2VzIG5vdCBleGlzdDogbm8gc3VjaCBhcHBsaWNhdGlvbiwgdGVhbSwgc3VibWlzc2lvbiwKdHJhY2ssIHNjb3JlY2FyZCBvciBwcml6ZSBwb3NpdGlvbi4AAAAACE5vdEZvdW5kAAAAKAAAAFZUaGUgYXBwbGljYXRpb24gaXMgbm90IGluIHRoZSBzdGF0ZSB0aGUgY2FsbCBuZWVkczogYWxyZWFkeSBmaWxlZCwgb3IKYWxyZWFkeSBkZWNpZGVkLgAAAAAAFUFwcGxpY2F0aW9uTm90UGVuZGluZwAAAAAAACkAAAAAAAAAC05vdEFwcHJvdmVkAAAAACoAAACEVGhpcyBwZXJzb24gY2Fubm90IGpvaW4gdGhpcyB0ZWFtOiBpdCBpcyBmdWxsLCB0aGV5IGFyZSBhbHJlYWR5IG9uIGl0LApvciB0aGV5IGFyZSBhbHJlYWR5IG9uIGFub3RoZXIgYW5kIHRoZSBydWxlcyBmb3JiaWQgYSBzZWNvbmQuAAAAEFRlYW1Kb2luUmVqZWN0ZWQAAAArAAAATVRoZSBlbnRyeSBpcyBvdXQgb2YgdGhlIHJ1bm5pbmcsIHdoZXRoZXIgaXQgd2FzIHNjcmVlbmVkIG91dCBvcgpkaXNxdWFsaWZpZWQuAAAAAAAAFVN1Ym1pc3Npb25Ob3RFbGlnaWJsZQAAAAAAACwAAABxVGhlIHNjb3JlY2FyZCBkb2VzIG5vdCBmaXQgdGhlIHJ1YnJpYzogYSBtaXNzaW5nIGNyaXRlcmlvbiwgYW4gdW5rbm93bgpvbmUsIG9yIGEgc2NvcmUgb3V0c2lkZSB0aGUgYWxsb3dlZCByYW5nZS4AAAAAAAAQU2NvcmVjYXJkSW52YWxpZAAAADIAAAAAAAAAGFNjb3JlY2FyZEFscmVhZHlSZWNvcmRlZAAAADMAAABYVGhpcyBqdWRnZSBzdGVwcGVkIGF3YXkgZnJvbSB0aGlzIHByb2plY3QsIG9yIGlzIGJlaW5nIGFza2VkIHRvIHN0ZXAKYXdheSBmcm9tIGl0IHR3aWNlLgAAAAxKdWRnZVJlY3VzZWQAAAA0AAAAAAAAABBXcm9uZ0p1ZGdpbmdNb2RlAAAANQAAAD9UaGUgc2VhbGluZyBkaWdlc3QgaXMgYWxyZWFkeSBwdWJsaXNoZWQgYW5kIGNhbm5vdCBiZSByZXBsYWNlZC4AAAAAFFJvb3RBbHJlYWR5UHVibGlzaGVkAAAANgAAAAAAAAALUm9vdE1pc3NpbmcAAAAANwAAAAAAAAAVUHJvb2ZEb2VzTm90TWF0Y2hSb290AAAAAAAAOAAAAEdBIHN0cmljdC1tb2RlIGRpc2Nsb3N1cmUgZG9lcyBub3Qgb3BlbiB0aGUgY29tbWl0bWVudCB0aGUganVkZ2UgcG9zdGVkLgAAAAASQ29tbWl0bWVudE1pc21hdGNoAAAAAAA5AAAAAAAAABBWb3Rlck5vdEVsaWdpYmxlAAAAPAAAAAAAAAAVQ29tbXVuaXR5Vm90ZURpc2FibGVkAAAAAAAAPgAAAAAAAAAUQmFsbG90QWxyZWFkeUNvdW50ZWQAAAA/AAAAyVRoZSBiYWxsb3QgaXMgbm90IHRoZSBzaGFwZSB0aGUgbG9ja2VkIHJ1bGVzIGRlc2NyaWJlOiB0b28gbWFueSBjaG9pY2VzLApub25lIGF0IGFsbCwgYSBwcm9qZWN0IG5hbWVkIHR3aWNlIG9yIG91dCBvZiBvcmRlciwgYSBjaG9pY2Ugd29ydGgKbm90aGluZywgb3IgYSB0b3RhbCB0aGF0IGlzIG5vdCB0aGUgcG93ZXIgdGhlIHJ1bGVzIGhhbmQgb3V0LgAAAAAAAA9CYWxsb3RNYWxmb3JtZWQAAAAAQAAAADxBIGNhc2Ugb2YgdGhpcyBraW5kIGlzIGFscmVhZHkgcnVubmluZyBhZ2FpbnN0IHRoaXMgc3ViamVjdC4AAAAPQ2FzZUFscmVhZHlPcGVuAAAAAEYAAABBTm8gY2FzZSBpcyBydW5uaW5nLCBvciB0aGUgb25lIHRoYXQgd2FzIGhhcyBhbHJlYWR5IGJlZW4gc2V0dGxlZC4AAAAAAAALQ2FzZU5vdE9wZW4AAAAARwAAAAAAAAANQWxyZWFkeVNpZ25lZAAAAAAAAEgAAAAAAAAAHEp1ZGdlQXBwcm92YWxUaHJlc2hvbGROb3RNZXQAAABJAAAAAAAAABBBcHBlYWxXaW5kb3dPcGVuAAAASgAAAAAAAAASQXBwZWFsV2luZG93Q2xvc2VkAAAAAABLAAAAOVRoZSByYW5raW5nIGNhbm5vdCBjbG9zZSB3aGlsZSBhIGNhc2UgaXMgc3RpbGwgdW5kZWNpZGVkLgAAAAAAABpEaXNxdWFsaWZpY2F0aW9uVW5yZXNvbHZlZAAAAAAATAAAAAAAAAAUTm9Bd2FyZE5vdERlY2xhcmFibGUAAABNAAAAAAAAABNSZXN1bHRzTm90RmluYWxpemVkAAAAAFAAAAAAAAAAEFNhZmV0eVdpbmRvd09wZW4AAABRAAAAAAAAABBTZXR0bGVtZW50UGF1c2VkAAAAUgAAAAAAAAATU2V0dGxlbWVudE5vdFBhdXNlZAAAAABTAAAAAAAAABRTZXR0bGVtZW50SW5jb21wbGV0ZQAAAFQAAAAAAAAAEFByaXplQWxyZWFkeVBhaWQAAABVAAAAAAAAAA9DbGFpbVBlcmlvZE9wZW4AAAAAVgAAAAAAAAAQVmF1bHRVbmRlcmZ1bmRlZAAAAFcAAAAhVGhlIGNvbnRyaWJ1dGlvbiB3YXMgdHVybmVkIGRvd24uAAAAAAAAElNwb25zb3JzaGlwUmVmdXNlZAAAAAAAWA==",
        "AAAABQAAABtTb21lb25lIGFza2VkIHRvIHRha2UgcGFydC4AAAAAAAAAAAdBcHBsaWVkAAAAAAEAAAAHYXBwbGllZAAAAAABAAAAAAAAAAlhcHBsaWNhbnQAAAAAAAATAAAAAQAAAAI=",
        "AAAABQAAADFBIGhhY2thdGhvbiBleGlzdHMgYW5kIGlzIG9wZW4gZm9yIGNvbmZpZ3VyYXRpb24uAAAAAAAAAAAAAAdDcmVhdGVkAAAAAAEAAAAHY3JlYXRlZAAAAAABAAAAAAAAAAlvcmdhbml6ZXIAAAAAAAATAAAAAQAAAAI=",
        "AAAABQAAABlBIHByaXplIHJlYWNoZWQgYSB3aW5uZXIuAAAAAAAAAAAAAAlQcml6ZVBhaWQAAAAAAAABAAAACnByaXplX3BhaWQAAAAAAAUAAAAAAAAAAnRvAAAAAAATAAAAAQAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAAAAAAAAAAAEcmFuawAAAAQAAAAAAAAAAAAAAAR0ZWFtAAAABAAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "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",
        "AAAABQAAAAAAAAAAAAAAD05vQXdhcmRBcHByb3ZlZAAAAAABAAAAEW5vX2F3YXJkX2FwcHJvdmVkAAAAAAAAAwAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAQAAAAAAAAAFanVkZ2UAAAAAAAATAAAAAAAAAAAAAAAJYXBwcm92YWxzAAAAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAD05vQXdhcmRSZXNvbHZlZAAAAAABAAAAEW5vX2F3YXJkX3Jlc29sdmVkAAAAAAAAAwAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAQAAAAAAAAAIZGVjbGFyZWQAAAABAAAAAAAAAAAAAAAIcmV0dXJuZWQAAAALAAAAAAAAAAI=",
        "AAAABQAAAD1PbmUgZGVhZGxpbmUgbW92ZWQsIGluc2lkZSB0aGUgYWxsb3dhbmNlIHRoZSBydWxlcyBhbm5vdW5jZWQuAAAAAAAAAAAAABBEZWFkbGluZUV4dGVuZGVkAAAAAQAAABFkZWFkbGluZV9leHRlbmRlZAAAAAAAAAQAAAAAAAAACGRlYWRsaW5lAAAH0AAAAAhEZWFkbGluZQAAAAEAAAAAAAAACG1vdmVkX3RvAAAABgAAAAAAAAA8V2hhdCB0aGlzIG1vdmUgY29zdCBhZ2FpbnN0IHRoZSBkZWFkbGluZSdzIGFubm91bmNlZCBidWRnZXQuAAAADXNlY29uZHNfYWRkZWQAAAAAAAAGAAAAAAAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAAEJBIHByb2plY3QgZW50ZXJlZCB0aGUgaGFja2F0aG9uLCBvciBhbiBleGlzdGluZyBlbnRyeSB3YXMgcmV2aXNlZC4AAAAAAAAAAAAQUHJvamVjdFN1Ym1pdHRlZAAAAAEAAAARcHJvamVjdF9zdWJtaXR0ZWQAAAAAAAAEAAAAAAAAAAR0ZWFtAAAABAAAAAEAAAAAAAAABXRyYWNrAAAAAAAAEQAAAAAAAAAAAAAADW1ldGFkYXRhX2hhc2gAAAAAAAPuAAAAIAAAAAAAAAAAAAAAB3JldmlzZWQAAAAAAQAAAAAAAAAC",
        "AAAABQAAACxUaGUgcmVzdWx0IGlzIGNsb3NlZCBhbmQgdGhlIG1vbmV5IGNhbiBtb3ZlLgAAAAAAAAAQUmVzdWx0c0ZpbmFsaXplZAAAAAEAAAARcmVzdWx0c19maW5hbGl6ZWQAAAAAAAABAAAARldoZW4gdGhlIHJhbmtpbmcgY2xvc2VkLCB3aGljaCBpcyB3aGVyZSBhbnkgc2FmZXR5IHdpbmRvdyBjb3VudHMgZnJvbS4AAAAAAAJhdAAAAAAABgAAAAAAAAAC",
        "AAAABQAAABZBIHJlcXVlc3Qgd2FzIGRlY2lkZWQuAAAAAAAAAAAAEkFwcGxpY2F0aW9uRGVjaWRlZAAAAAAAAQAAABNhcHBsaWNhdGlvbl9kZWNpZGVkAAAAAAMAAAAAAAAACWFwcGxpY2FudAAAAAAAABMAAAABAAAAAAAAAAhhcHByb3ZlZAAAAAEAAAAAAAAAAAAAAAZyZWFzb24AAAAAA+4AAAAgAAAAAAAAAAI=",
        "AAAABQAAAC1BIG1vdmUgdG8gZW5kIHRoZSBoYWNrYXRob24gZWFybHkgd2FzIG9wZW5lZC4AAAAAAAAAAAAAEkNhbmNlbGxhdGlvbk9wZW5lZAAAAAAAAQAAABNjYW5jZWxsYXRpb25fb3BlbmVkAAAAAAEAAAAAAAAABnJlYXNvbgAAAAAD7gAAACAAAAAAAAAAAg==",
        "AAAABQAAAEdUaGUgaGFja2F0aG9uIHN0b3BwZWQsIGFuZCB0aGUgcG9vbCB3ZW50IGJhY2sgYWxvbmcgdGhlIGRlY2xhcmVkIHJvdXRlLgAAAAAAAAAAEkhhY2thdGhvbkNhbmNlbGxlZAAAAAAAAQAAABNoYWNrYXRob25fY2FuY2VsbGVkAAAAAAMAAAAAAAAABnJlYXNvbgAAAAAD7gAAACAAAAAAAAAAF0hvdyBtYW55IGp1ZGdlcyBzaWduZWQuAAAAAAlhcHByb3ZhbHMAAAAAAAAEAAAAAAAAAAAAAAAIcmV0dXJuZWQAAAALAAAAAAAAAAI=",
        "AAAABQAAABpUaGUgcGxhdGZvcm0gdG9vayBpdHMgY3V0LgAAAAAAAAAAABJQbGF0Zm9ybUZlZVNldHRsZWQAAAAAAAEAAAAUcGxhdGZvcm1fZmVlX3NldHRsZWQAAAADAAAAAAAAAAljb2xsZWN0b3IAAAAAAAATAAAAAQAAADBXaGF0IGxlZnQgdGhlIHZhdWx0LCBhdCB0aGUgcHJpemUgYXNzZXQncyBzY2FsZS4AAAAGYW1vdW50AAAAAAALAAAAAAAAAEZUaGUgcmF0ZSBpdCB3YXMgdGFrZW4gYXQsIHdoaWNoIHdhcyBmcm96ZW4gd2l0aCB0aGUgcmVzdCBvZiB0aGUgcnVsZXMuAAAAAAADYnBzAAAAAAQAAAAAAAAAAg==",
        "AAAABQAAAEJBIGp1ZGdlIHBvc3RlZCBhIHN0cmljdC1tb2RlIGNvbW1pdG1lbnQgZHVyaW5nIHRoZSBqdWRnaW5nIHdpbmRvdy4AAAAAAAAAAAASU2NvcmVjYXJkQ29tbWl0dGVkAAAAAAABAAAAE3Njb3JlY2FyZF9jb21taXR0ZWQAAAAAAwAAAAAAAAAFanVkZ2UAAAAAAAATAAAAAQAAAAAAAAAEdGVhbQAAAAQAAAAAAAAAAAAAAApjb21taXRtZW50AAAAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAADBFdmVyeSBzY29yZWNhcmQgaXMgbm93IHNlYWxlZCBiZWhpbmQgb25lIGRpZ2VzdC4AAAAAAAAAElNjb3JlUm9vdFB1Ymxpc2hlZAAAAAAAAQAAABRzY29yZV9yb290X3B1Ymxpc2hlZAAAAAEAAAAAAAAABHJvb3QAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAADdFdmVyeSBjb21tdW5pdHkgYmFsbG90IGlzIG5vdyBzZWFsZWQgYmVoaW5kIG9uZSBkaWdlc3QuAAAAAAAAAAATQmFsbG90Um9vdFB1Ymxpc2hlZAAAAAABAAAAFWJhbGxvdF9yb290X3B1Ymxpc2hlZAAAAAAAAAEAAAAAAAAABHJvb3QAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAADhTb21lb25lIGdhaW5lZCBvciBsb3N0IHRoZSByaWdodCB0byByZXZpZXcgYXBwbGljYXRpb25zLgAAAAAAAAATQ29sbGFib3JhdG9yQ2hhbmdlZAAAAAABAAAAFGNvbGxhYm9yYXRvcl9jaGFuZ2VkAAAAAgAAAAAAAAAMY29sbGFib3JhdG9yAAAAEwAAAAEAAAAAAAAABWFkZGVkAAAAAAAAAQAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAFENhbmNlbGxhdGlvbkFwcHJvdmVkAAAAAQAAABVjYW5jZWxsYXRpb25fYXBwcm92ZWQAAAAAAAACAAAAAAAAAAVqdWRnZQAAAAAAABMAAAABAAAAAAAAAAlhcHByb3ZhbHMAAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAChBbiBlbnRyeSB3YXMgcnVsZWQgb3V0IGR1cmluZyBzY3JlZW5pbmcuAAAAAAAAABVTdWJtaXNzaW9uSW52YWxpZGF0ZWQAAAAAAAABAAAAFnN1Ym1pc3Npb25faW52YWxpZGF0ZWQAAAAAAAIAAAAAAAAABHRlYW0AAAAEAAAAAQAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAADNBIHZvdGVyIHRvb2sgdGhlaXIgYmFsbG90IGJhY2sgYmVmb3JlIHRoZSBzbmFwc2hvdC4AAAAAAAAAABVWb3RlRGVsZWdhdGlvblJldm9rZWQAAAAAAAABAAAAF3ZvdGVfZGVsZWdhdGlvbl9yZXZva2VkAAAAAAIAAAAAAAAABXZvdGVyAAAAAAAAEwAAAAEAAAAAAAAACGRlbGVnYXRlAAAAEwAAAAAAAAAC",
        "AAAABQAAAEBBIGNhc2Ugd2FzIG9wZW5lZCB0byByZW1vdmUgYW4gZW50cnkgYWZ0ZXIgc2NyZWVuaW5nIGhhZCBjbG9zZWQuAAAAAAAAABZEaXNxdWFsaWZpY2F0aW9uT3BlbmVkAAAAAAABAAAAF2Rpc3F1YWxpZmljYXRpb25fb3BlbmVkAAAAAAIAAAAAAAAABHRlYW0AAAAEAAAAAQAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAGERpc3F1YWxpZmljYXRpb25BcHByb3ZlZAAAAAEAAAAZZGlzcXVhbGlmaWNhdGlvbl9hcHByb3ZlZAAAAAAAAAMAAAAAAAAABHRlYW0AAAAEAAAAAQAAAAAAAAAFanVkZ2UAAAAAAAATAAAAAAAAAAAAAAAJYXBwcm92YWxzAAAAAAAABAAAAAAAAAAC",
        "AAAABQAAACxUaGUgY2FzZSB3YXMgc2V0dGxlZCwgd2hpY2hldmVyIHdheSBpdCB3ZW50LgAAAAAAAAAYRGlzcXVhbGlmaWNhdGlvblJlc29sdmVkAAAAAQAAABlkaXNxdWFsaWZpY2F0aW9uX3Jlc29sdmVkAAAAAAAAAwAAAAAAAAAEdGVhbQAAAAQAAAABAAAAAAAAAAZ1cGhlbGQAAAAAAAEAAAAAAAAAAAAAAAlhcHByb3ZhbHMAAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAGJBIHByb2plY3Qgd2FzIHJhbmtlZCB1bmRlciB0aGUgbWlzc2luZy1qdWRnZSBmYWxsYmFjayByYXRoZXIgdGhhbiBieQptZWV0aW5nIHRoZSBhbm5vdW5jZWQgcXVvcnVtLgAAAAAAAAAAABpQcm9qZWN0UmFua2VkVW5kZXJGYWxsYmFjawAAAAAAAQAAAB1wcm9qZWN0X3JhbmtlZF91bmRlcl9mYWxsYmFjawAAAAAAAAQAAAAAAAAABXRyYWNrAAAAAAAAEQAAAAEAAAAAAAAABHRlYW0AAAAEAAAAAQAAADJIb3cgbWFueSBzY29yZWNhcmRzIHRoZSBwcm9qZWN0IGFjdHVhbGx5IGdhdGhlcmVkLgAAAAAAC3Njb3JlX2NvdW50AAAAAAQAAAAAAAAAQVRoZSBxdW9ydW0gdGhlIHJ1bGVzIGFubm91bmNlZCwgd2hpY2ggdGhpcyBwcm9qZWN0IGZlbGwgc2hvcnQgb2YuAAAAAAAABnF1b3J1bQAAAAAABAAAAAAAAAAC",
        "AAAAAQAAACBBIHRlYW0sIGFzIHRoZSBjb250cmFjdCBzZWVzIGl0LgAAAAAAAAAEVGVhbQAAAAMAAAA0V2hvZXZlciBmb3VuZGVkIHRoZSB0ZWFtIGFuZCBjYW4gYWRtaXQgcGVvcGxlIHRvIGl0LgAAAAdjYXB0YWluAAAAABMAAAAAAAAAAmlkAAAAAAAEAAAAPEV2ZXJ5b25lIG9uIHRoZSB0ZWFtLCB0aGUgY2FwdGFpbiBpbmNsdWRlZCBhbmQgYWx3YXlzIGZpcnN0LgAAAAdtZW1iZXJzAAAAA+oAAAAT",
        "AAAAAQAAADdPbmUgcGVyc29uJ3MgcmVxdWVzdCB0byB0YWtlIHBhcnQsIGFuZCB3aGF0IGNhbWUgb2YgaXQuAAAAAAAAAAAMUmVnaXN0cmF0aW9uAAAABAAAABlXaGVuIHRoZSByZXF1ZXN0IGFycml2ZWQuAAAAAAAACmFwcGxpZWRfYXQAAAAAAAYAAAA0V2hlbiBpdCB3YXMgZGVjaWRlZDsgemVybyB3aGlsZSBpdCBpcyBzdGlsbCBwZW5kaW5nLgAAAApkZWNpZGVkX2F0AAAAAAAGAAAAQURpZ2VzdCBvZiB0aGUgd3JpdHRlbiByZWFzb24gZm9yIGEgcmVmdXNhbDsgYWxsIHplcm9lcyBvdGhlcndpc2UuAAAAAAAABnJlYXNvbgAAAAAD7gAAACAAAAAAAAAABnN0YXR1cwAAAAAH0AAAABFBcHBsaWNhdGlvblN0YXR1cwAAAA==",
        "AAAAAwAAACRXaGVyZSBhIHJlcXVlc3QgdG8gdGFrZSBwYXJ0IHN0YW5kcy4AAAAAAAAAEUFwcGxpY2F0aW9uU3RhdHVzAAAAAAAAAwAAAAAAAAAHUGVuZGluZwAAAAAAAAAAAAAAAAhBcHByb3ZlZAAAAAEAAAAAAAAACFJlamVjdGVkAAAAAg==",
        "AAAAAQAAAB5BIHNwbGl0IHRoZSB3aG9sZSB0ZWFtIHNpZ25lZC4AAAAAAAAAAAAJVGVhbVNwbGl0AAAAAAAAAwAAAAAAAAAJYWdyZWVkX2F0AAAAAAAABgAAAB5XaGljaCBwcm9wb3NhbCB0aGlzIGNhbWUgZnJvbS4AAAAAAAhwcm9wb3NhbAAAAAQAAAAmT25lIGVudHJ5IHBlciBtZW1iZXIsIGluIHJvc3RlciBvcmRlci4AAAAAAAZzaGFyZXMAAAAAA+oAAAfQAAAAC01lbWJlclNoYXJlAA==",
        "AAAAAQAAACxPbmUgbWVtYmVyJ3MgcGFydCBvZiB3aGF0ZXZlciB0aGUgdGVhbSB3aW5zLgAAAAAAAAALTWVtYmVyU2hhcmUAAAAAAgAAAAAAAAADYnBzAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEw==",
        "AAAAAQAAAClBIHNwbGl0IHdhaXRpbmcgZm9yIHRoZSByZXN0IG9mIHRoZSB0ZWFtLgAAAAAAAAAAAAANU3BsaXRQcm9wb3NhbAAAAAAAAAUAAAAqV2hvIGhhcyBzaWduZWQgc28gZmFyLCB0aGUgcHJvcG9zZXIgZmlyc3QuAAAAAAAJYXBwcm92YWxzAAAAAAAD6gAAABMAAAAAAAAACmV4cGlyZXNfYXQAAAAAAAYAAAAnQ291bnRzIHVwIHBlciB0ZWFtIGFuZCBpcyBuZXZlciByZXVzZWQuAAAAAAJpZAAAAAAABAAAAAAAAAAIcHJvcG9zZXIAAAATAAAAAAAAAAZzaGFyZXMAAAAAA+oAAAfQAAAAC01lbWJlclNoYXJlAA==",
        "AAAAAwAAADRXaGljaCBzdGVwIG9mIHRoZSB0aWUgYnJlYWsgY2hhaW4gZGVjaWRlZCBhIHBsYWNpbmcuAAAAAAAAAAlEZWNpZGVkQnkAAAAAAAAFAAAAM1RoZSBmaW5hbCBzY29yZXMgZGlmZmVyZWQ7IG5vIHRpZSBicmVhayB3YXMgbmVlZGVkLgAAAAAFU2NvcmUAAAAAAAAAAAAAIVNlcGFyYXRlZCBvbiB0aGUganVkZ2VzJyBhdmVyYWdlLgAAAAAAAApKdWRnZVNjb3JlAAAAAAABAAAAIVNlcGFyYXRlZCBvbiBvbmUgbmFtZWQgY3JpdGVyaW9uLgAAAAAAAAlDcml0ZXJpb24AAAAAAAACAAAAIFNlcGFyYXRlZCBvbiB0aGUgY29tbXVuaXR5IHZvdGUuAAAADkNvbW11bml0eVNjb3JlAAAAAAADAAAALVNlcGFyYXRlZCBieSB3aGljaCBwcm9qZWN0IHdhcyBlbnRlcmVkIGZpcnN0LgAAAAAAAA9TdWJtaXNzaW9uT3JkZXIAAAAABA==",
        "AAAAAQAAADhPbmUgcHJvamVjdCdzIHBsYWNlIGluIGl0cyB0cmFjaywgYW5kIHdoeSBpdCBzaXRzIHRoZXJlLgAAAAAAAAAJUGxhY2VtZW50AAAAAAAABwAAAAAAAAAJY29tbXVuaXR5AAAAAAAABAAAAEVIb3cgdGhpcyBwcm9qZWN0IHdhcyBzZXBhcmF0ZWQgZnJvbSB0aGUgb25lIHBsYWNlZCBkaXJlY3RseSBhYm92ZSBpdC4AAAAAAAAKZGVjaWRlZF9ieQAAAAAH0AAAAAlEZWNpZGVkQnkAAAAAAAAAAAAAC2ZpbmFsX3Njb3JlAAAAAAQAAAAAAAAADWp1ZGdlX2F2ZXJhZ2UAAAAAAAAEAAAAKU9uZSBiYXNlZCwgY291bnRpbmcgZG93biBmcm9tIHRoZSB3aW5uZXIuAAAAAAAABHJhbmsAAAAEAAAAAAAAAAR0ZWFtAAAABAAAAG9UcnVlIHdoZW4gdGhpcyBwcm9qZWN0IHdhcyByYW5rZWQgdW5kZXIgdGhlIG1pc3NpbmctanVkZ2UgZmFsbGJhY2sKcmF0aGVyIHRoYW4gYnkgbWVldGluZyB0aGUgYW5ub3VuY2VkIHF1b3J1bS4AAAAADnVuZGVyX2ZhbGxiYWNrAAAAAAAB",
        "AAAAAQAAADlBIHRyYWNrJ3MgbW92ZSB0byBhd2FyZCBub3RoaW5nLCBhbmQgaG93IGZhciBhbG9uZyBpdCBpcy4AAAAAAAAAAAAAC05vQXdhcmRDYXNlAAAAAAQAAAAcSG93IG1hbnkganVkZ2VzIGhhdmUgc2lnbmVkLgAAAAlhcHByb3ZhbHMAAAAAAAAEAAAAS1doZW4gdGhlIG9yZ2FuaXplciBvcGVuZWQgaXQsIHdoaWNoIGlzIHdoZXJlIHRoZSBhcHBlYWwgd2luZG93IGNvdW50cwpmcm9tLgAAAAAJb3BlbmVkX2F0AAAAAAAABgAAAB1EaWdlc3Qgb2YgdGhlIHdyaXR0ZW4gcmVhc29uLgAAAAAAAAZyZWFzb24AAAAAA+4AAAAgAAAAMVdoZXRoZXIgaXQgaGFzIGJlZW4gc2V0dGxlZCBvbmUgd2F5IG9yIHRoZSBvdGhlci4AAAAAAAAIcmVzb2x2ZWQAAAAB",
        "AAAAAAAAACZUaGUgb3JnYW5pemVyIGFuZCB0aGVpciBjb2xsYWJvcmF0b3JzLgAAAAAABHRlYW0AAAAAAAAAAQAAA+kAAAfQAAAADk9yZ2FuaXppbmdUZWFtAAAAAAAD",
        "AAAAAAAAABJBc2tzIHRvIHRha2UgcGFydC4AAAAAAAVhcHBseQAAAAAAAAEAAAAAAAAACWFwcGxpY2FudAAAAAAAABMAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAADxUaGUgY3VycmVudCBwaGFzZSwgd2hpY2ggaXMgdGhlIG9uZSB2YWx1ZSBtb3N0IHJlYWRlcnMgd2FudC4AAAAFcGhhc2UAAAAAAAAAAAAAAQAAA+kAAAfQAAAABVBoYXNlAAAAAAAAAw==",
        "AAAAAAAAADpPbmUganVkZ2UncyB3ZWlnaHRlZCB0b3RhbCBmb3Igb25lIHByb2plY3QsIG9uY2UgcmV2ZWFsZWQuAAAAAAAFc2NvcmUAAAAAAAACAAAAAAAAAAd0ZWFtX2lkAAAAAAQAAAAAAAAABWp1ZGdlAAAAAAAAEwAAAAEAAAPpAAAABAAAAAM=",
        "AAAAAAAAAERXaGVyZSB0aGUgaGFja2F0aG9uIGlzIGluIGl0cyBsaWZlY3ljbGUsIGFuZCB0aGUgZGVhZGxpbmVzIGluIGZvcmNlLgAAAAVzdGF0ZQAAAAAAAAAAAAABAAAD6QAAB9AAAAAOSGFja2F0aG9uU3RhdGUAAAAAAAM=",
        "AAAAAAAAAClUaGUgdmF1bHQgaG9sZGluZyB0aGlzIGhhY2thdGhvbidzIHByaXplLgAAAAAAAAV2YXVsdAAAAAAAAAAAAAABAAAD6QAAABMAAAAD",
        "AAAAAQAAACNPbmUgZGVhZGxpbmUgYW5kIHdoZXJlIGl0IGlzIGdvaW5nLgAAAAAAAAAADERlYWRsaW5lTW92ZQAAAAIAAAAAAAAACGRlYWRsaW5lAAAH0AAAAAhEZWFkbGluZQAAAAAAAAAIbW92ZWRfdG8AAAAG",
        "AAAAAAAAADxDYWxscyB0aGUgd2hvbGUgaGFja2F0aG9uIG9mZiBiZWZvcmUgYW55Ym9keSBoYXMgZW50ZXJlZCBpdC4AAAAGY2FuY2VsAAAAAAABAAAAAAAAAAZyZWFzb24AAAAAA+4AAAAgAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAAEJDcmVhdGVzIGEgaGFja2F0aG9uIGluIGRyYWZ0LCB3aXRoIGl0cyBmaXJzdCB2ZXJzaW9uIG9mIHRoZSBydWxlcy4AAAAAAAZjcmVhdGUAAAAAAAIAAAAAAAAACW9yZ2FuaXplcgAAAAAAABMAAAAAAAAADGNvbnN0aXR1dGlvbgAAB9AAAAAMQ29uc3RpdHV0aW9uAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAACRTdGVwcyBhIGp1ZGdlIGF3YXkgZnJvbSBvbmUgcHJvamVjdC4AAAAGcmVjdXNlAAAAAAACAAAAAAAAAAVqdWRnZQAAAAAAABMAAAAAAAAAB3RlYW1faWQAAAAABAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAACxPcGVucyB0aGUgaGFja2F0aG9uLCBhbGwgb2YgaXQsIGluIG9uZSBjYWxsLgAAAAZzZXRfdXAAAAAAAAIAAAAAAAAACnZhdWx0X3dhc20AAAAAA+4AAAAgAAAAAAAAAARzYWx0AAAD7gAAACAAAAABAAAD6QAAABMAAAAD",
        "AAAAAAAAAB5XaGF0IHRoZSB2YXVsdCBhY3R1YWxseSBob2xkcy4AAAAAAAdmdW5kaW5nAAAAAAAAAAABAAAD6QAAAAsAAAAD",
        "AAAAAAAAAC9XaGV0aGVyIGEgcHJpemUgcG9zaXRpb24gaGFzIGFscmVhZHkgYmVlbiBwYWlkLgAAAAAHaXNfcGFpZAAAAAACAAAAAAAAAAV0cmFjawAAAAAAABEAAAAAAAAABHJhbmsAAAAEAAAAAQAAAAE=",
        "AAAAAAAAACNXaGF0IGEgcHJpemUgcG9zaXRpb24gaXMgd29ydGggbm93LgAAAAAHcGF5YWJsZQAAAAACAAAAAAAAAAV0cmFjawAAAAAAABEAAAAAAAAABHJhbmsAAAAEAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAADVPcGVucyB0aGUgaGFja2F0aG9uIGZvciByZWdpc3RyYXRpb24gYW5kIHN1Ym1pc3Npb25zLgAAAAAAAAdwdWJsaXNoAAAAAAAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAACdPbmUgdHJhY2sncyBmaW5pc2hlZCByYW5raW5nLCBpbiBvcmRlci4AAAAAB3JhbmtpbmcAAAAAAQAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAQAAA+kAAAPqAAAH0AAAAAlQbGFjZW1lbnQAAAAAAAAD",
        "AAAAAAAAAG9Ib3cgbXVjaCBvZiB0aGUgdmF1bHQgc2l0cyBhYm92ZSB3aGF0IHRoZSBwcml6ZSB0YWJsZSBhbmQgdGhlIGZlZSBzdGlsbApvd2UsIG9yIHplcm8gd2hlbiBub3RoaW5nIGlzIGxlZnQgb3Zlci4AAAAAB3N1cnBsdXMAAAAAAAAAAAEAAAPpAAAACwAAAAM=",
        "AAAAAAAAAB5DbG9zZXMgdGhlIGhhY2thdGhvbiBmb3IgZ29vZC4AAAAAAAhjb21wbGV0ZQAAAAAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAADBXaGV0aGVyIHRoaXMgcGVyc29uIG1heSBjYXN0IGEgY29tbXVuaXR5IGJhbGxvdC4AAAAIbWF5X3ZvdGUAAAABAAAAAAAAAAN3aG8AAAAAEwAAAAEAAAPpAAAAAQAAAAM=",
        "AAAAAAAAADNBIHRyYWNrJ3MgbW92ZSB0byBhd2FyZCBub3RoaW5nLCBpZiBvbmUgd2FzIG9wZW5lZC4AAAAACG5vX2F3YXJkAAAAAQAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAQAAA+kAAAfQAAAAC05vQXdhcmRDYXNlAAAAAAM=",
        "AAAAAAAAABlSZXBsYWNlcyB0aGUgZHJhZnQgcnVsZXMuAAAAAAAACWNvbmZpZ3VyZQAAAAAAAAEAAAAAAAAADGNvbnN0aXR1dGlvbgAAB9AAAAAMQ29uc3RpdHV0aW9uAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAADZXaGV0aGVyIHRoaXMgd2FsbGV0J3MgYmFsbG90IGhhcyBhbHJlYWR5IGJlZW4gY291bnRlZC4AAAAAAAloYXNfdm90ZWQAAAAAAAABAAAAAAAAAAV2b3RlcgAAAAAAABMAAAABAAAAAQ==",
        "AAAAAAAAABdBZGRzIHNvbWVvbmUgdG8gYSB0ZWFtLgAAAAAKYWRkX21lbWJlcgAAAAAAAgAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAADRQb2ludHMgdGhlIGhhY2thdGhvbiBhdCB0aGUgdmF1bHQgaG9sZGluZyBpdHMgcHJpemUuAAAACmJpbmRfdmF1bHQAAAAAAAEAAAAAAAAABXZhdWx0AAAAAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADNPbmUganVkZ2UncyBzdHJpY3QtbW9kZSBjb21taXRtZW50IGZvciBvbmUgcHJvamVjdC4AAAAACmNvbW1pdG1lbnQAAAAAAAIAAAAAAAAAB3RlYW1faWQAAAAABAAAAAAAAAAFanVkZ2UAAAAAAAATAAAAAQAAA+kAAAPuAAAAIAAAAAM=",
        "AAAAAAAAACZXaG8gdGhpcyB2b3RlciBjdXJyZW50bHkgZGVsZWdhdGVzIHRvLgAAAAAACmRlbGVnYXRpb24AAAAAAAEAAAAAAAAABXZvdGVyAAAAAAAAEwAAAAEAAAPoAAAAEw==",
        "AAAAAAAAADJXaGV0aGVyIHRoaXMganVkZ2Ugc3RlcHBlZCBhd2F5IGZyb20gdGhpcyBwcm9qZWN0LgAAAAAACmlzX3JlY3VzZWQAAAAAAAIAAAAAAAAABWp1ZGdlAAAAAAAAEwAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAQAAAAE=",
        "AAAAAAAAABxUYWtlcyB0aGUgY2FsbGVyIG9mZiBhIHRlYW0uAAAACmxlYXZlX3RlYW0AAAAAAAIAAAAAAAAAB3RlYW1faWQAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAACtGcmVlemVzIHRoZSBydWxlcyBhbmQgcmV0dXJucyB0aGVpciBkaWdlc3QuAAAAAApsb2NrX3J1bGVzAAAAAAAAAAAAAQAAA+kAAAPuAAAAIAAAAAM=",
        "AAAAAAAAACBUaGUgdGVhbXMgb25lIHBlcnNvbiBiZWxvbmdzIHRvLgAAAAptZW1iZXJzaGlwAAAAAAABAAAAAAAAAAN3aG8AAAAAEwAAAAEAAAPqAAAABA==",
        "AAAAAAAAACJUaGUgZGlnZXN0IHNlYWxpbmcgdGhlIHNjb3JlY2FyZHMuAAAAAAAKc2NvcmVfcm9vdAAAAAAAAAAAAAEAAAPpAAAD7gAAACAAAAAD",
        "AAAAAAAAABFPbmUgdGVhbSdzIGVudHJ5LgAAAAAAAApzdWJtaXNzaW9uAAAAAAABAAAAAAAAAAd0ZWFtX2lkAAAAAAQAAAABAAAD6QAAB9AAAAAKU3VibWlzc2lvbgAAAAAAAw==",
        "AAAAAAAAAAlPbmUgdGVhbS4AAAAAAAAKdGVhbV9ieV9pZAAAAAAAAQAAAAAAAAACaWQAAAAAAAQAAAABAAAD6QAAB9AAAAAEVGVhbQAAAAM=",
        "AAAAAAAAACFIb3cgbWFueSB0ZWFtcyBoYXZlIGJlZW4gZm91bmRlZC4AAAAAAAAKdGVhbV9jb3VudAAAAAAAAAAAAAEAAAAE",
        "AAAAAAAAAEBUaGUgc3BsaXQgYSB0ZWFtIGFncmVlZCBvbiwgb3Igbm90aGluZyB3aGlsZSB0aGV5IHNoYXJlIGVxdWFsbHkuAAAACnRlYW1fc3BsaXQAAAAAAAEAAAAAAAAAB3RlYW1faWQAAAAABAAAAAEAAAPoAAAH0AAAAAlUZWFtU3BsaXQAAAA=",
        "AAAAAAAAAB9UaGUgZGlnZXN0IHNlYWxpbmcgdGhlIGJhbGxvdHMuAAAAAAtiYWxsb3Rfcm9vdAAAAAAAAAAAAQAAA+kAAAPuAAAAIAAAAAM=",
        "AAAAAAAAAC5TdGFydHMgYSB0ZWFtLCB3aXRoIHRoZSBjYWxsZXIgYXMgaXRzIGNhcHRhaW4uAAAAAAALY3JlYXRlX3RlYW0AAAAAAQAAAAAAAAAHY2FwdGFpbgAAAAATAAAAAQAAA+kAAAAEAAAAAw==",
        "AAAAAAAAADdFdmVyeSBkZWxlZ2F0aW9uIHN0aWxsIGluIGZvcmNlLCBhcyB2b3RlciBhbmQgZGVsZWdhdGUuAAAAAAtkZWxlZ2F0aW9ucwAAAAAAAAAAAQAAA+oAAAPtAAAAAgAAABMAAAAT",
        "AAAAAAAAACtXaGF0IHRoZSBwcml6ZSB0YWJsZSBvbiBpdHMgb3duIGFkZHMgdXAgdG8uAAAAAAtwcml6ZV90b3RhbAAAAAAAAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAADZBIHByb2plY3QncyByZXZlYWxlZCBzY29yZWNhcmRzLCBhcyBhIGNvdW50IGFuZCBhIHN1bS4AAAAAAAtzY29yZV90YWxseQAAAAABAAAAAAAAAAd0ZWFtX2lkAAAAAAQAAAABAAAH0AAAAApTY29yZVRhbGx5AAA=",
        "AAAAAAAAACpPbmUgY29udHJpYnV0aW9uLCBieSB0aGUgb3JkZXIgaXQgYXJyaXZlZC4AAAAAAAtzcG9uc29yc2hpcAAAAAABAAAAAAAAAAVpbmRleAAAAAAAAAQAAAABAAAD6QAAB9AAAAALU3BvbnNvcnNoaXAAAAAAAw==",
        "AAAAAAAAAF1SZXR1cm5zIG9uZSBtZW1iZXIncyBzaGFyZSwgb25jZSB0aGV5IGhhdmUgaGFkIHRoZSB3aW5kb3cgdGhleSB3ZXJlCnByb21pc2VkIGFuZCBub3QgdXNlZCBpdC4AAAAAAAALc3dlZXBfc2hhcmUAAAAAAwAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAAAAAARyYW5rAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAAEZIb3cgbWFueSBwb2ludHMgYSBwcm9qZWN0IGhhcyBiZWVuIGdpdmVuLCBhY3Jvc3MgZXZlcnkgYmFsbG90IGNvdW50ZWQuAAAAAAALdm90ZV93ZWlnaHQAAAAAAQAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAQAAAAQ=",
        "AAAAAAAAADhPcGVucyBhIHByb3Bvc2VkIHRyYWNrLCBhbmQgd2l0aCBpdCB0aGUgcHJpemUgYmVoaW5kIGl0LgAAAAxhY2NlcHRfdHJhY2sAAAABAAAAAAAAAAJpZAAAAAAAEQAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADdUaGUgbW92ZSB0byBlbmQgdGhlIGhhY2thdGhvbiBlYXJseSwgaWYgb25lIHdhcyBvcGVuZWQuAAAAAAxjYW5jZWxsYXRpb24AAAAAAAAAAQAAA+kAAAfQAAAAEENhbmNlbGxhdGlvbkNhc2UAAAAD",
        "AAAAAAAAABtUaGUgcnVsZXMsIGRyYWZ0IG9yIGxvY2tlZC4AAAAADGNvbnN0aXR1dGlvbgAAAAAAAAABAAAD6QAAB9AAAAAMQ29uc3RpdHV0aW9uAAAAAw==",
        "AAAAAAAAAEZXaGV0aGVyIGEgcHJvamVjdCBnYXRoZXJlZCB0aGUgc2NvcmVjYXJkcyBpdHMgdHJhY2sncyBxdW9ydW0gYXNrcyBmb3IuAAAAAAAMbWVldHNfcXVvcnVtAAAAAQAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAQAAA+kAAAABAAAAAw==",
        "AAAAAAAAAElXaGF0IHRoZSBwbGF0Zm9ybSBpcyBvd2VkIGZvciB0aGlzIGV2ZW50LCBhdCB0aGUgcmF0ZSBmcm96ZW4gYXQgdGhlIGxvY2suAAAAAAAADHBsYXRmb3JtX2ZlZQAAAAAAAAABAAAD6QAAAAsAAAAD",
        "AAAAAAAAABpPbmUgcGVyc29uJ3MgcmVnaXN0cmF0aW9uLgAAAAAADHJlZ2lzdHJhdGlvbgAAAAEAAAAAAAAACWFwcGxpY2FudAAAAAAAABMAAAABAAAD6QAAB9AAAAAMUmVnaXN0cmF0aW9uAAAAAw==",
        "AAAAAAAAABtPcGVucyBvbmUgc2VhbGVkIHNjb3JlY2FyZC4AAAAADHJldmVhbF9zY29yZQAAAAIAAAAAAAAACXNjb3JlY2FyZAAAAAAAB9AAAAAJU2NvcmVjYXJkAAAAAAAAAAAAAAVwcm9vZgAAAAAAA+oAAAPuAAAAIAAAAAEAAAPpAAAABAAAAAM=",
        "AAAAAAAAADdQYXlzIG9uZSB0ZWFtIG1lbWJlciB0aGVpciBzaGFyZSBvZiBvbmUgcHJpemUgcG9zaXRpb24uAAAAAAxzZXR0bGVfcHJpemUAAAADAAAAAAAAAAV0cmFjawAAAAAAABEAAAAAAAAABHJhbmsAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAsAAAAD",
        "AAAAAAAAAERBZGRzIG91dHNpZGUgbW9uZXkgdG8gYSBwcml6ZSBwb3NpdGlvbiB0aGF0IGlzIGFscmVhZHkgaW4gdGhlIHRhYmxlLgAAAAxzcG9uc29yX3RpZXIAAAAFAAAAAAAAAAdzcG9uc29yAAAAABMAAAAAAAAABXRyYWNrAAAAAAAAEQAAAAAAAAAEcmFuawAAAAQAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAEbm90ZQAAA+4AAAAgAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAAEFNb3ZlcyB0aGUgaGFja2F0aG9uIGludG8gaXRzIG5leHQgc3RhZ2Ugb25jZSB0aGUgY2xvY2sgYWxsb3dzIGl0LgAAAAAAAA1hZHZhbmNlX3BoYXNlAAAAAAAAAAAAAAEAAAPpAAAH0AAAAAVQaGFzZQAAAAAAAAM=",
        "AAAAAAAAAGRTaWducyB0aGUgc3BsaXQgdGhlIHRlYW0gaXMgbG9va2luZyBhdCwgYW5kIHB1dHMgaXQgaW4gZm9yY2UgaWYgdGhpcyB3YXMKdGhlIGxhc3Qgc2lnbmF0dXJlIG1pc3NpbmcuAAAADWFwcHJvdmVfc3BsaXQAAAAAAAADAAAAAAAAAAd0ZWFtX2lkAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAALcHJvcG9zYWxfaWQAAAAABAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADVUdXJucyBhIHByb3Bvc2VkIHRyYWNrIGRvd24gYW5kIHNlbmRzIHRoZSBtb25leSBiYWNrLgAAAAAAAA1kZWNsaW5lX3RyYWNrAAAAAAAAAQAAAAAAAAACaWQAAAAAABEAAAABAAAD6QAAAAsAAAAD",
        "AAAAAAAAADRIYW5kcyB0aGlzIHZvdGVyJ3MgYmFsbG90IHRvIGFub3RoZXIgZWxpZ2libGUgdm90ZXIuAAAADWRlbGVnYXRlX3ZvdGUAAAAAAAACAAAAAAAAAAV2b3RlcgAAAAAAABMAAAAAAAAACGRlbGVnYXRlAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAACZPcGVucyBhIHRyYWNrJ3MgbW92ZSB0byBhd2FyZCBub3RoaW5nLgAAAAAADW9wZW5fbm9fYXdhcmQAAAAAAAACAAAAAAAAAAV0cmFjawAAAAAAABEAAAAAAAAABnJlYXNvbgAAAAAD7gAAACAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAAEJQdXRzIGEgbmV3IHByaXplIHNwbGl0IHRvIHRoZSB0ZWFtLCBzaWduZWQgYnkgd2hvZXZlciBwcm9wb3NlcyBpdC4AAAAAAA1wcm9wb3NlX3NwbGl0AAAAAAAAAwAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAABnNoYXJlcwAAAAAD6gAAB9AAAAALTWVtYmVyU2hhcmUAAAAAAQAAA+kAAAAEAAAAAw==",
        "AAAAAAAAAEZBc2tzIHRoZSBvcmdhbml6ZXIgZm9yIGEgdHJhY2sgb2YgdGhpcyBzcG9uc29yJ3Mgb3duLCBhbmQgcGF5cyBmb3IgaXQuAAAAAAANcHJvcG9zZV90cmFjawAAAAAAAAQAAAAAAAAAB3Nwb25zb3IAAAAAEwAAAAAAAAACaWQAAAAAABEAAAAAAAAABXRpZXJzAAAAAAAD6gAAB9AAAAAJUHJpemVUaWVyAAAAAAAAAAAAAARub3RlAAAD7gAAACAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAACZPcGVucyBvbmUgc2VhbGVkIGJhbGxvdCBhbmQgY291bnRzIGl0LgAAAAAADXJldmVhbF9iYWxsb3QAAAAAAAADAAAAAAAAAAV2b3RlcgAAAAAAABMAAAAAAAAAB2Nob2ljZXMAAAAD6gAAB9AAAAAKVm90ZUNob2ljZQAAAAAAAAAAAAVwcm9vZgAAAAAAA+oAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAC9PbmUgc3BvbnNvcmVkIHRyYWNrLCB3aGF0ZXZlciBoYXMgYmVjb21lIG9mIGl0LgAAAAANc3BvbnNvcl90cmFjawAAAAAAAAEAAAAAAAAAAmlkAAAAAAARAAAAAQAAA+kAAAfQAAAADFNwb25zb3JUcmFjawAAAAM=",
        "AAAAAAAAAFpXaGF0IHRoZSBwbGF0Zm9ybSBpcyBvd2VkIG9uIHRob3NlIGNvbnRyaWJ1dGlvbnMsIG9uIHRvcCBvZiB3aGF0IHRoZQpmcm96ZW4gdGFibGUgb3dlcyBpdC4AAAAAAA1zcG9uc29yZWRfZmVlAAAAAAAAAAAAAAEAAAAL",
        "AAAAAAAAADtGaWxlcyB0aGUgdGVhbSdzIGFuc3dlciwgaW5zaWRlIHRoZSB3aW5kb3cgdGhleSB3ZXJlIGdpdmVuLgAAAAANc3VibWl0X2FwcGVhbAAAAAAAAAMAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAAAAAAZhcHBlYWwAAAAAA+4AAAAgAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAAERSb3V0ZXMgdW5kaXJlY3RlZCBsZWZ0b3ZlciBvdXQgb2YgdGhlIHZhdWx0IGFsb25nIHRoZSBkZWNsYXJlZCBwYXRoLgAAAA5zZXR0bGVfc3VycGx1cwAAAAAAAAAAAAEAAAPpAAAACwAAAAM=",
        "AAAAAAAAACJUaGUgc3BsaXQgYSB0ZWFtIGlzIHN0aWxsIHNpZ25pbmcuAAAAAAAOc3BsaXRfcHJvcG9zYWwAAAAAAAEAAAAAAAAAB3RlYW1faWQAAAAABAAAAAEAAAPoAAAH0AAAAA1TcGxpdFByb3Bvc2FsAAAA",
        "AAAAAAAAADxBZGRzIHRvIGV2ZXJ5IHBvc2l0aW9uIGluIGEgdHJhY2sgYXQgb25jZSwgaW4gb25lIHNpZ25hdHVyZS4AAAAOc3BvbnNvcl9wbGFjZXMAAAAAAAUAAAAAAAAAB3Nwb25zb3IAAAAAEwAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAABXNwbGl0AAAAAAAH0AAAAAVTcGxpdAAAAAAAAAAAAAAEbm90ZQAAA+4AAAAgAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAADFFbnRlcnMgYSBwcm9qZWN0LCBvciByZXZpc2VzIG9uZSBhbHJlYWR5IGVudGVyZWQuAAAAAAAADnN1Ym1pdF9wcm9qZWN0AAAAAAAFAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAB3RlYW1faWQAAAAABAAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAAAAAA1tZXRhZGF0YV9oYXNoAAAAAAAD7gAAACAAAAAAAAAAA3VyaQAAAAAQAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAADBPbmUgY3JpdGVyaW9uJ3MgcmV2ZWFsZWQgc2NvcmVzIGZvciBvbmUgcHJvamVjdC4AAAAPY3JpdGVyaW9uX3RhbGx5AAAAAAIAAAAAAAAAB3RlYW1faWQAAAAABAAAAAAAAAAJY3JpdGVyaW9uAAAAAAAAEQAAAAEAAAfQAAAADkNyaXRlcmlvblRhbGx5AAA=",
        "AAAAAAAAAEdHaXZlcyBvbmUgZGVhZGxpbmUgbW9yZSB0aW1lLCBpbnNpZGUgdGhlIGFsbG93YW5jZSB0aGUgcnVsZXMgYW5ub3VuY2VkLgAAAAAPZXh0ZW5kX2RlYWRsaW5lAAAAAAMAAAAAAAAACGRlYWRsaW5lAAAH0AAAAAhEZWFkbGluZQAAAAAAAAAIbW92ZWRfdG8AAAAGAAAAAAAAAAZyZWFzb24AAAAAA+4AAAAgAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAAD9HaXZlcyBzZXZlcmFsIGRlYWRsaW5lcyBtb3JlIHRpbWUgYXQgb25jZSwgdW5kZXIgb25lIHNpZ25hdHVyZS4AAAAAD2V4dGVuZF9zY2hlZHVsZQAAAAACAAAAAAAAAAVtb3ZlcwAAAAAAA+oAAAfQAAAADERlYWRsaW5lTW92ZQAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADdXaGF0IG9uZSBkZWFkbGluZSBoYXMgc3BlbnQgb2YgaXRzIGFubm91bmNlZCBhbGxvd2FuY2UuAAAAAA9leHRlbnNpb25fdXNhZ2UAAAAAAQAAAAAAAAAIZGVhZGxpbmUAAAfQAAAACERlYWRsaW5lAAAAAQAAB9AAAAAORXh0ZW5zaW9uVXNhZ2UAAA==",
        "AAAAAAAAACVXaGV0aGVyIHRoZSBwcml6ZSBpcyBjb3ZlcmVkIGluIGZ1bGwuAAAAAAAAD2lzX2Z1bGx5X2Z1bmRlZAAAAAAAAAAAAQAAA+kAAAABAAAAAw==",
        "AAAAAAAAADRPcGVucyBzZXR0bGVtZW50IG9uY2UgdGhlIHNhZmV0eSB3aW5kb3cgaGFzIHJ1biBvdXQuAAAAD29wZW5fc2V0dGxlbWVudAAAAAAAAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAADNXaGV0aGVyIHRoZSBkZWNsYXJlZCBzdXJwbHVzIHJvdXRlIGhhcyBhbHJlYWR5IHJ1bi4AAAAAD3N1cnBsdXNfc2V0dGxlZAAAAAAAAAAAAQAAAAE=",
        "AAAAAAAAACtSZXR1cm5zIGEgcG9zaXRpb24gdGhhdCBuZXZlciBoYWQgYSB3aW5uZXIuAAAAAA9zd2VlcF91bmNsYWltZWQAAAAAAgAAAAAAAAAFdHJhY2sAAAAAAAARAAAAAAAAAARyYW5rAAAABAAAAAEAAAPpAAAACwAAAAM=",
        "AAAAAAAAACRUaGUgbGFyZ2VzdCB0b3RhbCBhbnkgcHJvamVjdCBob2xkcy4AAAAPdG9wX3ZvdGVfd2VpZ2h0AAAAAAAAAAABAAAABA==",
        "AAAAAAAAADlBZGRzIGEgaGVscGVyIHdobyBjYW4gd29yayB0aHJvdWdoIHRoZSBhcHBsaWNhdGlvbiBxdWV1ZS4AAAAAAAAQYWRkX2NvbGxhYm9yYXRvcgAAAAEAAAAAAAAADGNvbGxhYm9yYXRvcgAAABMAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAACZBZGRzIGEganVkZ2UncyBzaWduYXR1cmUgdG8gdGhhdCBtb3ZlLgAAAAAAEGFwcHJvdmVfbm9fYXdhcmQAAAACAAAAAAAAAAVqdWRnZQAAAAAAABMAAAAAAAAABXRyYWNrAAAAAAAAEQAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADxIb3cgbWFueSBqdWRnZXMgYXJlIGxlZnQgdG8gc2NvcmUgYSBwcm9qZWN0LCBhZnRlciByZWN1c2Fscy4AAAAQYXZhaWxhYmxlX2p1ZGdlcwAAAAEAAAAAAAAAB3RlYW1faWQAAAAABAAAAAEAAAPpAAAABAAAAAM=",
        "AAAAAAAAADtQb3N0cyBvbmUgc3RyaWN0LW1vZGUgY29tbWl0bWVudCBkdXJpbmcgdGhlIGp1ZGdpbmcgd2luZG93LgAAAAAQY29tbWl0X3Njb3JlY2FyZAAAAAMAAAAAAAAABWp1ZGdlAAAAAAAAEwAAAAAAAAAEdGVhbQAAAAQAAAAAAAAACmNvbW1pdG1lbnQAAAAAA+4AAAAgAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAADNIb3cgbWFueSB2b3RlcnMgY3VycmVudGx5IGRlbGVnYXRlIHRvIHRoaXMgYWRkcmVzcy4AAAAAEGRlbGVnYXRlZF93ZWlnaHQAAAABAAAAAAAAAAhkZWxlZ2F0ZQAAABMAAAABAAAABA==",
        "AAAAAAAAADVUaGUgY2FzZSBhZ2FpbnN0IG9uZSB0ZWFtJ3MgZW50cnksIGlmIG9uZSB3YXMgb3BlbmVkLgAAAAAAABBkaXNxdWFsaWZpY2F0aW9uAAAAAQAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAQAAA+kAAAfQAAAAFERpc3F1YWxpZmljYXRpb25DYXNlAAAAAw==",
        "AAAAAAAAACtDb21wdXRlcyB0aGUgcmFua2luZyBhbmQgY2xvc2VzIHRoZSByZXN1bHQuAAAAABBmaW5hbGl6ZV9yZXN1bHRzAAAAAAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAACtIb2xkcyB0aGUgbW9uZXkgd2hlcmUgaXQgaXMsIHdpdGggYSByZWFzb24uAAAAABBwYXVzZV9zZXR0bGVtZW50AAAAAQAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAGNXaGF0IGhhcyB0byBiZSBpbiB0aGUgdmF1bHQgYmVmb3JlIHRoZSBoYWNrYXRob24gbWF5IG9wZW46IHRoZSBwcml6ZQp0YWJsZSBwbHVzIHRoZSBwbGF0Zm9ybSdzIGN1dC4AAAAAEHJlcXVpcmVkX2Z1bmRpbmcAAAAAAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAACdTZXR0bGVzIHRoZSBtb3ZlLCBvbmUgd2F5IG9yIHRoZSBvdGhlci4AAAAAEHJlc29sdmVfbm9fYXdhcmQAAAABAAAAAAAAAAV0cmFjawAAAAAAABEAAAABAAAD6QAAAAEAAAAD",
        "AAAAAAAAADVUaGUgZGlnZXN0IG9mIHRoZSBsb2NrZWQgcnVsZXMsIG9uY2UgdGhleSBhcmUgbG9ja2VkLgAAAAAAABFjb25zdGl0dXRpb25faGFzaAAAAAAAAAAAAAABAAAD6QAAA+4AAAAgAAAAAw==",
        "AAAAAAAAAEBPcGVucyBhIG1vdmUgdG8gc3RvcCBhIGhhY2thdGhvbiBwZW9wbGUgYXJlIGFscmVhZHkgYnVpbGRpbmcgaW4uAAAAEW9wZW5fY2FuY2VsbGF0aW9uAAAAAAAAAQAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAABpMZXRzIHRoZSBtb25leSBtb3ZlIGFnYWluLgAAAAAAEXJlc3VtZV9zZXR0bGVtZW50AAAAAAAAAQAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADZUYWtlcyBhIGRlbGVnYXRpb24gYmFjaywgYnV0IG9ubHkgYmVmb3JlIHRoZSBzbmFwc2hvdC4AAAAAABFyZXZva2VfZGVsZWdhdGlvbgAAAAAAAAEAAAAAAAAABXZvdGVyAAAAAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAD9FdmVyeSBzcG9uc29yZWQgdHJhY2sncyBuYW1lLCBpbiB0aGUgb3JkZXIgdGhleSB3ZXJlIGFza2VkIGZvci4AAAAAEXNwb25zb3JfdHJhY2tfaWRzAAAAAAAAAAAAAAEAAAPqAAAAEQ==",
        "AAAAAAAAADBIb3cgbWFueSBjb250cmlidXRpb25zIHRoaXMgaGFja2F0aG9uIGhhcyB0YWtlbi4AAAARc3BvbnNvcnNoaXBfY291bnQAAAAAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAADpPcGVucyBvbmUgc3RyaWN0LW1vZGUgY29tbWl0bWVudCBhZnRlciB0aGUganVkZ2luZyB3aW5kb3cuAAAAAAASZGlzY2xvc2Vfc2NvcmVjYXJkAAAAAAACAAAAAAAAAAlzY29yZWNhcmQAAAAAAAfQAAAACVNjb3JlY2FyZAAAAAAAAAAAAAAEc2FsdAAAA+4AAAAQAAAAAQAAA+kAAAAEAAAAAw==",
        "AAAAAAAAAChTZWFscyBldmVyeSBzY29yZWNhcmQgYmVoaW5kIG9uZSBkaWdlc3QuAAAAEnB1Ymxpc2hfc2NvcmVfcm9vdAAAAAAAAQAAAAAAAAAEcm9vdAAAA+4AAAAgAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAACFLZWVwcyBzb21lb25lIG91dCwgb24gdGhlIHJlY29yZC4AAAAAAAAScmVqZWN0X2FwcGxpY2F0aW9uAAAAAAADAAAAAAAAAAhyZXZpZXdlcgAAABMAAAAAAAAACWFwcGxpY2FudAAAAAAAABMAAAAAAAAABnJlYXNvbgAAAAAD7gAAACAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAABBMZXRzIHNvbWVvbmUgaW4uAAAAE2FwcHJvdmVfYXBwbGljYXRpb24AAAAAAgAAAAAAAAAIcmV2aWV3ZXIAAAATAAAAAAAAAAlhcHBsaWNhbnQAAAAAAAATAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAAC9TZWFscyBldmVyeSBjb21tdW5pdHkgYmFsbG90IGJlaGluZCBvbmUgZGlnZXN0LgAAAAATcHVibGlzaF9iYWxsb3Rfcm9vdAAAAAABAAAAAAAAAARyb290AAAD7gAAACAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAADVUdXJucyBhIHdob2xlIHF1ZXVlIGF3YXksIGFnYWluc3Qgb25lIHdyaXR0ZW4gcmVhc29uLgAAAAAAABNyZWplY3RfYXBwbGljYXRpb25zAAAAAAMAAAAAAAAACHJldmlld2VyAAAAEwAAAAAAAAAKYXBwbGljYW50cwAAAAAD6gAAABMAAAAAAAAABnJlYXNvbgAAAAAD7gAAACAAAAABAAAD6QAAAAQAAAAD",
        "AAAAAAAAABFSZW1vdmVzIGEgaGVscGVyLgAAAAAAABNyZW1vdmVfY29sbGFib3JhdG9yAAAAAAEAAAAAAAAADGNvbGxhYm9yYXRvcgAAABMAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAACFTZW5kcyB0aGUgcGxhdGZvcm0gaXRzIGN1dCwgb25jZS4AAAAAAAATc2V0dGxlX3BsYXRmb3JtX2ZlZQAAAAAAAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAAChMZXRzIGEgd2hvbGUgcXVldWUgaW4sIG9uIG9uZSBzaWduYXR1cmUuAAAAFGFwcHJvdmVfYXBwbGljYXRpb25zAAAAAgAAAAAAAAAIcmV2aWV3ZXIAAAATAAAAAAAAAAphcHBsaWNhbnRzAAAAAAPqAAAAEwAAAAEAAAPpAAAABAAAAAM=",
        "AAAAAAAAACZBZGRzIGEganVkZ2UncyBzaWduYXR1cmUgdG8gdGhhdCBtb3ZlLgAAAAAAFGFwcHJvdmVfY2FuY2VsbGF0aW9uAAAAAQAAAAAAAAAFanVkZ2UAAAAAAAATAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAAEVTdG9wcyB0aGUgaGFja2F0aG9uIGFuZCBzZW5kcyB0aGUgcG9vbCBiYWNrIGFsb25nIHRoZSBkZWNsYXJlZCByb3V0ZS4AAAAAAAAUcmVzb2x2ZV9jYW5jZWxsYXRpb24AAAAAAAAAAQAAA+kAAAALAAAAAw==",
        "AAAAAAAAADFSdWxlcyBhbiBlbnRyeSBvdXQgb2YgdGhlIHJ1bm5pbmcsIG9uIHRoZSByZWNvcmQuAAAAAAAAFWludmFsaWRhdGVfc3VibWlzc2lvbgAAAAAAAAIAAAAAAAAAB3RlYW1faWQAAAAABAAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAADJPcGVucyBhIGNhc2UgZm9yIHJlbW92aW5nIGFuIGVudHJ5LCBvbiB0aGUgcmVjb3JkLgAAAAAAFW9wZW5fZGlzcXVhbGlmaWNhdGlvbgAAAAAAAAIAAAAAAAAAB3RlYW1faWQAAAAABAAAAAAAAAAGcmVhc29uAAAAAAPuAAAAIAAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAACRXaGV0aGVyIHRoYXQgY3V0IGhhcyBsZWZ0IHRoZSB2YXVsdC4AAAAXaXNfcGxhdGZvcm1fZmVlX3NldHRsZWQAAAAAAAAAAAEAAAAB",
        "AAAAAAAAACVBZGRzIGEganVkZ2UncyBzaWduYXR1cmUgdG8gdGhlIGNhc2UuAAAAAAAAGGFwcHJvdmVfZGlzcXVhbGlmaWNhdGlvbgAAAAIAAAAAAAAABWp1ZGdlAAAAAAAAEwAAAAAAAAAHdGVhbV9pZAAAAAAEAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAACdTZXR0bGVzIHRoZSBjYXNlLCBvbmUgd2F5IG9yIHRoZSBvdGhlci4AAAAAGHJlc29sdmVfZGlzcXVhbGlmaWNhdGlvbgAAAAEAAAAAAAAAB3RlYW1faWQAAAAABAAAAAEAAAPpAAAAAQAAAAM=",
        "AAAAAQAAACNPbmUganVkZ2UncyB2ZXJkaWN0IG9uIG9uZSBwcm9qZWN0LgAAAAAAAAAACVNjb3JlY2FyZAAAAAAAAAMAAAAAAAAABWp1ZGdlAAAAAAAAEwAAAC5PbmUgZW50cnkgcGVyIGNyaXRlcmlvbiBpbiB0aGUgdHJhY2sncyBydWJyaWMuAAAAAAAGc2NvcmVzAAAAAAPqAAAH0AAAAA5Dcml0ZXJpb25TY29yZQAAAAAAI1RoZSB0ZWFtIHdob3NlIHByb2plY3QgdGhpcyBzY29yZXMuAAAAAAR0ZWFtAAAABA==",
        "AAAAAQAAAEFBIHByb2plY3QncyByZXZlYWxlZCBzY29yZWNhcmRzLCBrZXB0IGFzIGEgcnVubmluZyBjb3VudCBhbmQgc3VtLgAAAAAAAAAAAAAKU2NvcmVUYWxseQAAAAAAAgAAAAAAAAAFY291bnQAAAAAAAAEAAAAAAAAAAV0b3RhbAAAAAAAAAY=",
        "AAAAAQAAACJXaGF0IG9uZSBqdWRnZSBnYXZlIG9uZSBjcml0ZXJpb24uAAAAAAAAAAAADkNyaXRlcmlvblNjb3JlAAAAAAACAAAAAAAAAAljcml0ZXJpb24AAAAAAAARAAAAHVplcm8gdG8gYSBodW5kcmVkLCBpbmNsdXNpdmUuAAAAAAAABXNjb3JlAAAAAAAABA==",
        "AAAAAQAAAEZPbmUgY3JpdGVyaW9uJ3MgcmV2ZWFsZWQgc2NvcmVzIGZvciBvbmUgcHJvamVjdCwgYXMgYSBjb3VudCBhbmQgYSBzdW0uAAAAAAAAAAAADkNyaXRlcmlvblRhbGx5AAAAAAACAAAAAAAAAAVjb3VudAAAAAAAAAQAAAAoU3VtIG9mIHRoZSByYXcgemVybyB0byBhIGh1bmRyZWQgc2NvcmVzLgAAAAV0b3RhbAAAAAAAAAY=",
        "AAAAAQAAAElTcGxpdHMgb25lIHByaXplIHBvc2l0aW9uIGludG8gYW4gaW1tZWRpYXRlIHBheW1lbnQgYW5kIGxhdGVyIG1pbGVzdG9uZXMuAAAAAAAAAAAAAAxGb2xsb3dPblBsYW4AAAAEAAAAKFBhaWQgd2l0aCB0aGUgb3JkaW5hcnkgcHJpemUgc2V0dGxlbWVudC4AAAAJaW1tZWRpYXRlAAAAAAAACwAAAAAAAAAKbWlsZXN0b25lcwAAAAAD6gAAB9AAAAANTWlsZXN0b25lU3BlYwAAAAAAAAAAAAAEcmFuawAAAAQAAAAAAAAABXRyYWNrAAAAAAAAEQ==",
        "AAAAAQAAADJPbmUgbGF0ZXIgcGF5bWVudCBoZWxkIGJhY2sgZnJvbSBhIHByaXplIHBvc2l0aW9uLgAAAAAAAAAAAA1NaWxlc3RvbmVTcGVjAAAAAAAABAAAAENBbW91bnQgZnJvemVuIGF0IHRoZSBsb2NrLCBpbiB0aGUgc21hbGxlc3QgdW5pdCBvZiB0aGUgcHJpemUgYXNzZXQuAAAAAAZhbW91bnQAAAAAAAsAAABGVW5peCBzZWNvbmRzIGFmdGVyIHdoaWNoIGFuIHVucGFpZCBtaWxlc3RvbmUgZm9sbG93cyB0aGUgcmVmdW5kIHJvdXRlLgAAAAAACGRlYWRsaW5lAAAABgAAAD9EaWdlc3Qgb2YgdGhlIHdyaXR0ZW4gZGVzY3JpcHRpb24gb2Ygd2hhdCB0aGUgd2lubmVyIG11c3Qgc2hpcC4AAAAAEGRlc2NyaXB0aW9uX2hhc2gAAAPuAAAAIAAAADZIb3cgbWFueSBqdWRnZXMgbXVzdCBhcHByb3ZlLCBvbiB0b3Agb2YgdGhlIG9yZ2FuaXplci4AAAAAAA9qdWRnZV9hcHByb3ZhbHMAAAAABA==",
        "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" ]),
      options
    )
  }
  public readonly fromJSON = {
    team: this.txFromJSON<Result<OrganizingTeam>>,
        apply: this.txFromJSON<Result<void>>,
        phase: this.txFromJSON<Result<Phase>>,
        score: this.txFromJSON<Result<u32>>,
        state: this.txFromJSON<Result<HackathonState>>,
        vault: this.txFromJSON<Result<string>>,
        cancel: this.txFromJSON<Result<i128>>,
        create: this.txFromJSON<Result<void>>,
        recuse: this.txFromJSON<Result<void>>,
        set_up: this.txFromJSON<Result<string>>,
        funding: this.txFromJSON<Result<i128>>,
        is_paid: this.txFromJSON<boolean>,
        payable: this.txFromJSON<Result<i128>>,
        publish: this.txFromJSON<Result<void>>,
        ranking: this.txFromJSON<Result<Array<Placement>>>,
        surplus: this.txFromJSON<Result<i128>>,
        complete: this.txFromJSON<Result<void>>,
        may_vote: this.txFromJSON<Result<boolean>>,
        no_award: this.txFromJSON<Result<NoAwardCase>>,
        configure: this.txFromJSON<Result<void>>,
        has_voted: this.txFromJSON<boolean>,
        add_member: this.txFromJSON<Result<void>>,
        bind_vault: this.txFromJSON<Result<void>>,
        commitment: this.txFromJSON<Result<Buffer>>,
        is_recused: this.txFromJSON<boolean>,
        leave_team: this.txFromJSON<Result<void>>,
        lock_rules: this.txFromJSON<Result<Buffer>>,
        membership: this.txFromJSON<Array<u32>>,
        score_root: this.txFromJSON<Result<Buffer>>,
        submission: this.txFromJSON<Result<Submission>>,
        team_by_id: this.txFromJSON<Result<Team>>,
        team_count: this.txFromJSON<u32>,
        team_split: this.txFromJSON<Option<TeamSplit>>,
        ballot_root: this.txFromJSON<Result<Buffer>>,
        create_team: this.txFromJSON<Result<u32>>,
        prize_total: this.txFromJSON<Result<i128>>,
        score_tally: this.txFromJSON<ScoreTally>,
        sponsorship: this.txFromJSON<Result<Sponsorship>>,
        sweep_share: this.txFromJSON<Result<i128>>,
        vote_weight: this.txFromJSON<u32>,
        accept_track: this.txFromJSON<Result<void>>,
        cancellation: this.txFromJSON<Result<CancellationCase>>,
        constitution: this.txFromJSON<Result<Constitution>>,
        meets_quorum: this.txFromJSON<Result<boolean>>,
        platform_fee: this.txFromJSON<Result<i128>>,
        registration: this.txFromJSON<Result<Registration>>,
        reveal_score: this.txFromJSON<Result<u32>>,
        settle_prize: this.txFromJSON<Result<i128>>,
        sponsor_tier: this.txFromJSON<Result<i128>>,
        advance_phase: this.txFromJSON<Result<Phase>>,
        approve_split: this.txFromJSON<Result<void>>,
        decline_track: this.txFromJSON<Result<i128>>,
        open_no_award: this.txFromJSON<Result<void>>,
        propose_split: this.txFromJSON<Result<u32>>,
        propose_track: this.txFromJSON<Result<void>>,
        reveal_ballot: this.txFromJSON<Result<void>>,
        sponsor_track: this.txFromJSON<Result<SponsorTrack>>,
        sponsored_fee: this.txFromJSON<i128>,
        submit_appeal: this.txFromJSON<Result<void>>,
        settle_surplus: this.txFromJSON<Result<i128>>,
        split_proposal: this.txFromJSON<Option<SplitProposal>>,
        sponsor_places: this.txFromJSON<Result<i128>>,
        submit_project: this.txFromJSON<Result<void>>,
        criterion_tally: this.txFromJSON<CriterionTally>,
        extend_deadline: this.txFromJSON<Result<void>>,
        extend_schedule: this.txFromJSON<Result<void>>,
        extension_usage: this.txFromJSON<ExtensionUsage>,
        is_fully_funded: this.txFromJSON<Result<boolean>>,
        open_settlement: this.txFromJSON<Result<void>>,
        surplus_settled: this.txFromJSON<boolean>,
        sweep_unclaimed: this.txFromJSON<Result<i128>>,
        top_vote_weight: this.txFromJSON<u32>,
        add_collaborator: this.txFromJSON<Result<void>>,
        approve_no_award: this.txFromJSON<Result<void>>,
        available_judges: this.txFromJSON<Result<u32>>,
        commit_scorecard: this.txFromJSON<Result<void>>,
        disqualification: this.txFromJSON<Result<DisqualificationCase>>,
        finalize_results: this.txFromJSON<Result<void>>,
        pause_settlement: this.txFromJSON<Result<void>>,
        required_funding: this.txFromJSON<Result<i128>>,
        resolve_no_award: this.txFromJSON<Result<boolean>>,
        constitution_hash: this.txFromJSON<Result<Buffer>>,
        open_cancellation: this.txFromJSON<Result<void>>,
        resume_settlement: this.txFromJSON<Result<void>>,
        sponsor_track_ids: this.txFromJSON<Array<string>>,
        sponsorship_count: this.txFromJSON<u32>,
        disclose_scorecard: this.txFromJSON<Result<u32>>,
        publish_score_root: this.txFromJSON<Result<void>>,
        reject_application: this.txFromJSON<Result<void>>,
        approve_application: this.txFromJSON<Result<void>>,
        publish_ballot_root: this.txFromJSON<Result<void>>,
        reject_applications: this.txFromJSON<Result<u32>>,
        remove_collaborator: this.txFromJSON<Result<void>>,
        settle_platform_fee: this.txFromJSON<Result<i128>>,
        approve_applications: this.txFromJSON<Result<u32>>,
        approve_cancellation: this.txFromJSON<Result<void>>,
        resolve_cancellation: this.txFromJSON<Result<i128>>,
        invalidate_submission: this.txFromJSON<Result<void>>,
        open_disqualification: this.txFromJSON<Result<void>>,
        is_platform_fee_settled: this.txFromJSON<boolean>,
        approve_disqualification: this.txFromJSON<Result<void>>,
        resolve_disqualification: this.txFromJSON<Result<boolean>>
  }
}