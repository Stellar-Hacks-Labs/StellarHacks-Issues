/**
 * A judge's public track record, derived only from recorded chain facts.
 *
 * Nothing sealed enters here. Revealed scores, locked judge assignments,
 * rankings that cleared quorum, and the public acts projected into
 * `judge_actions` are the whole input. Private marks before reveal never
 * appear, which is why a profile can ship this panel on an open hackathon
 * without leaking a card.
 *
 * Every count carries the source rows it was built from, so a number on the
 * page is never an assertion somebody has to take on trust.
 */

export interface NamedHackathon {
  contractId: string;
  slug: string | null;
  name: string | null;
}

export interface ScoreFact extends NamedHackathon {
  teamId: number;
  revealedAtLedger: number;
}

export interface JudgeActionFact extends NamedHackathon {
  ledger: number;
  eventIndex: number;
  eventName: "JudgeRecused" | "DisqualificationApproved" | "DisqualificationResolved";
  judge: string | null;
  teamId: number;
  upheld: boolean | null;
}

export interface JudgeRecordRows {
  /** Contracts whose locked constitution named this address as a judge. */
  assignments: NamedHackathon[];
  /** Revealed scorecards for this address. Inclusion in the sealed root is the on-time proof. */
  scores: ScoreFact[];
  /** Teams that appear in a published ranking for the same contract. */
  rankedTeams: { contractId: string; teamId: number }[];
  /** Public judge acts: recusals and disqualification votes or resolutions. */
  actions: JudgeActionFact[];
}

/** One contributing record, with a link a reader can open. */
export interface SourceRecord {
  contractId: string;
  slug: string | null;
  name: string | null;
  label: string;
  /** In-app proof page when the event has a slug; otherwise the contract itself. */
  href: string;
}

export interface CountedMetric {
  count: number;
  sources: SourceRecord[];
}

export interface JudgeTrackRecord {
  hackathonsJudged: CountedMetric;
  scorecardsOnTime: CountedMetric;
  quorumParticipation: CountedMetric;
  conflictDeclarations: CountedMetric;
  appealsUpheldAgainst: CountedMetric;
}

/**
 * Aggregate a judge's public history from already-decoded rows.
 *
 * Pure on purpose: the same rows in, the same counts out, so the suite can pin
 * every acceptance number without a database.
 */
export function aggregateJudgeTrackRecord(rows: JudgeRecordRows): JudgeTrackRecord {
  const ranked = new Set(rows.rankedTeams.map((row) => `${row.contractId}:${row.teamId}`));

  const hackathonsJudged = uniqueBy(
    rows.assignments.map((row) =>
      source(row, row.name ?? row.slug ?? row.contractId, proofHref(row, "assignment")),
    ),
    (row) => row.contractId,
  );

  const scorecardsOnTime = rows.scores.map((row) =>
    source(
      row,
      `Team ${row.teamId} · ledger ${row.revealedAtLedger}`,
      proofHref(row, `score-${row.teamId}-${row.revealedAtLedger}`),
    ),
  );

  const quorumParticipation = rows.scores
    .filter((row) => ranked.has(`${row.contractId}:${row.teamId}`))
    .map((row) =>
      source(
        row,
        `Team ${row.teamId} ranked · ledger ${row.revealedAtLedger}`,
        proofHref(row, `quorum-${row.teamId}-${row.revealedAtLedger}`),
      ),
    );

  const conflictDeclarations = rows.actions
    .filter((row) => row.eventName === "JudgeRecused")
    .map((row) =>
      source(
        row,
        `Recusal · team ${row.teamId} · ledger ${row.ledger}`,
        proofHref(row, `recusal-${row.ledger}-${row.eventIndex}`),
      ),
    );

  const approvals = rows.actions.filter((row) => row.eventName === "DisqualificationApproved");
  const overturned = new Set(
    rows.actions
      .filter((row) => row.eventName === "DisqualificationResolved" && row.upheld === false)
      .map((row) => `${row.contractId}:${row.teamId}`),
  );

  const appealsUpheldAgainst = approvals
    .filter((row) => overturned.has(`${row.contractId}:${row.teamId}`))
    .map((row) =>
      source(
        row,
        `DQ vote overturned · team ${row.teamId} · ledger ${row.ledger}`,
        proofHref(row, `appeal-${row.ledger}-${row.eventIndex}`),
      ),
    );

  return {
    hackathonsJudged: metric(hackathonsJudged),
    scorecardsOnTime: metric(scorecardsOnTime),
    quorumParticipation: metric(quorumParticipation),
    conflictDeclarations: metric(conflictDeclarations),
    appealsUpheldAgainst: metric(appealsUpheldAgainst),
  };
}

/** Whether the record has anything a profile should bother showing. */
export function hasJudgeTrackRecord(record: JudgeTrackRecord): boolean {
  return (
    record.hackathonsJudged.count > 0 ||
    record.scorecardsOnTime.count > 0 ||
    record.quorumParticipation.count > 0 ||
    record.conflictDeclarations.count > 0 ||
    record.appealsUpheldAgainst.count > 0
  );
}

function metric(sources: SourceRecord[]): CountedMetric {
  return { count: sources.length, sources };
}

function source(row: NamedHackathon, label: string, href: string): SourceRecord {
  return {
    contractId: row.contractId,
    slug: row.slug,
    name: row.name,
    label,
    href,
  };
}

function proofHref(row: NamedHackathon, anchor: string): string {
  if (row.slug !== null && row.slug.length > 0) {
    return `/hackathons/${row.slug}/proof#${anchor}`;
  }

  return `/hackathons?contract=${encodeURIComponent(row.contractId)}#${anchor}`;
}

function uniqueBy<T>(rows: T[], keyOf: (row: T) => string): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];

  for (const row of rows) {
    const key = keyOf(row);

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    kept.push(row);
  }

  return kept;
}
