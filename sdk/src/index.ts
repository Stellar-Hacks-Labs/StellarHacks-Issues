/**
 * Read, verify and rebuild a StelHacks hackathon result from chain data alone.
 *
 * The package's reason for existing is that nobody should have to trust the
 * reference application to know who won. Everything here works from what the
 * contracts published: the locked rules, the sealed roots, the revealed
 * scorecards and ballots, and the ranking derived from them.
 *
 * The digests it computes are checked against the same committed fixtures the
 * contract's own tests use, so a value hashed here is the value the chain
 * stored, and neither side can drift without a suite going red.
 */

export * as merkle from "./merkle.js";
export {
  CONTENT_DOMAIN,
  CONTENT_LANGUAGES,
  canonicalContent,
  hashContent,
  isContentLanguage,
  resolveText,
  type ContentLanguage,
  type ContentVersion,
  type LocalizedContent,
  type ResolvedText,
} from "./content.js";
export {
  encode,
  hashConstitution,
  hashSubmissionMetadata,
  scorecardLeaf,
  ballotLeaf,
} from "./hashing.js";
export {
  scorecardCommitment,
  commitmentMatches,
  randomSalt,
  type Salt,
} from "./strict.js";
export {
  signScorecard,
  signedPayload,
  signBallot,
  verifySealed,
  verifyScorecard,
  verifyBallot,
  type SealedSignature,
} from "./signing.js";
export {
  decodeEvent,
  decodeEvents,
  knownEvents,
  type DecodedEvent,
  type UnknownEvent,
  type RawEvent,
} from "./events.js";
export { bordaPoints, quadraticCost, quadraticFits } from "./verify/ballots.js";
export {
  rankTrack,
  compare,
  communityScore,
  finalScore,
  average,
  DecidedBy,
  MAX_CRITERION_SCORE,
  MAX_WEIGHTED_SCORE,
  VOTE_SPLIT_TOTAL_BPS,
  WEIGHT_TOTAL_BPS,
  type Candidate,
  type ProjectData,
  type Tally,
} from "./results.js";
export { validateSubmission, type SubmissionProblem } from "./submission.js";
export {
  repositoryOf,
  verifyRepositoryControl,
  freezeRepositoryVerification,
  githubAsk,
  type RepositoryRef,
  type GitHubAsk,
  type VerificationStanding,
  type VerificationResult,
} from "./github-verification.js";
export {
  labelSurplus,
  surplusDestination,
  type SurplusRoute,
} from "./surplus.js";
export {
  checkReceipt,
  receiptFor,
  totalsFor,
  traceSponsor,
  traceSponsorship,
  type PayoutRecord,
  type PrizePlace,
  type ReceiptProblem,
  type SponsorReceipt,
  type SponsorTotals,
  type SponsorshipRecord,
  type SponsorshipTrace,
  type TraceRoute,
  type TracedLeg,
} from "./sponsorship-trace.js";
export {
  CREDENTIAL_DOMAIN,
  CREDENTIAL_VERSION,
  canonicalCredential,
  canonicalize as canonicalizeCredential,
  changedFields,
  coverageOf,
  credentialDigest,
  credentialId,
  payloadOf,
  problemsAgainstEvidence,
  problemsWithFormat,
  verifyCredential,
  verifySignature,
  type Credential,
  type CredentialClaim,
  type CredentialEvidence,
  type CredentialIssuer,
  type CredentialPayload,
  type CredentialReport,
  type CredentialRole,
  type CredentialSubject,
  type EvidenceProblem,
  type FormatProblem,
  type ObservedEvent,
  type ParticipationClaim,
  type PlacementClaim,
} from "./credentials/index.js";
export {
  admitsToRanking,
  labelFallback,
  rankedUnderFallback,
  scoresRequired,
  type MissingJudgeFallback,
} from "./fallback.js";
export { toHex, fromHex } from "./hex.js";
export { spec } from "./spec.js";
export type { Digest } from "./merkle.js";
export {
  BUNDLE_FORMAT,
  BUNDLE_VERSION,
  REQUIRED_PATHS,
  isManifest,
  readBundle,
  unzipStore,
  sha256Hex,
  checkBundle,
  checkOpened,
  runBundleCli,
  type Manifest,
  type ManifestFile,
  type BundleFiles,
  type CheckResult,
} from "./bundle/index.js";

export { Client as HackathonCore } from "hackathon-core";
export { Client as PrizeVault } from "prize-vault";
/* A value rather than a type, because a phase read off the chain arrives as a
   number and the name is what anybody reading a log or a page wants. */
export { Phase } from "hackathon-core";
export { verifyAuditLog, verifyAuditCheckpoint, type AuditEntry, type AuditCheckpoint } from "./audit.js";
export type {
  Constitution,
  DiscretionPolicy,
  ExtensionPolicy,
  HackathonState,
  JudgeAssignment,
  Placement,
  PrizeTier,
  Schedule,
  Scorecard,
  Submission,
  SubmissionMetadata,
  SubmissionRequirements,
  Track,
  VoteChoice,
  VotePolicy,
} from "hackathon-core";

export * as verify from "./verify/index.js";
export * as pin from "./pin/index.js";
export {
  PIN_FORMAT,
  PIN_VERSION,
  METADATA_PATH,
  buildPinFiles,
  hashCanonicalMetadata,
  encodeCanonicalMetadata,
  createPinningBackend,
  pinningConfigFromEnv,
  fetchPinnedMetadata,
  publicFetchUrl,
  parseIpfsUri,
  ipfsUri,
  MemoryPinningBackend,
  type CanonicalFields,
  type PinResult,
  type PinningBackend,
  type PinningConfig,
} from "./pin/index.js";
