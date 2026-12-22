import { db } from "./chain";
import {
  aggregateJudgeTrackRecord,
  type JudgeActionFact,
  type JudgeRecordRows,
  type JudgeTrackRecord,
  type NamedHackathon,
  type ScoreFact,
} from "./judge-record";

/**
 * Load one address's public judge history and aggregate it.
 *
 * Anonymous reads only. Sealed scorecards are never selected: the `scores`
 * table holds revealed cards, and `judge_actions` holds recusals and
 * disqualification votes the chain already published.
 */
export async function judgeTrackRecordOf(address: string): Promise<JudgeTrackRecord> {
  const rows = await loadJudgeRecordRows(address);

  return aggregateJudgeTrackRecord(rows);
}

/**
 * Every linked wallet on a profile, aggregated as one track record.
 *
 * The chain keys history by address. A profile that proved several wallets
 * owns the union of those records, not a second invented one.
 */
export async function judgeTrackRecordForProfile(profileId: string): Promise<{
  addresses: string[];
  record: JudgeTrackRecord;
}> {
  if (db === null) {
    return { addresses: [], record: emptyRecord() };
  }

  const { data: links } = await db
    .from("wallet_links")
    .select("address")
    .eq("profile_id", profileId);

  const addresses = [...new Set((links ?? []).map((row) => String(row.address)))];

  if (addresses.length === 0) {
    return { addresses, record: emptyRecord() };
  }

  const parts = await Promise.all(addresses.map((address) => loadJudgeRecordRows(address)));
  const merged = mergeRows(parts);

  return { addresses, record: aggregateJudgeTrackRecord(merged) };
}

async function loadJudgeRecordRows(address: string): Promise<JudgeRecordRows> {
  if (db === null) {
    return emptyRows();
  }

  const [{ data: assigned }, { data: scoreRows }, ownActionsResult] = await Promise.all([
    db.from("hackathon_state").select("contract_id").contains("judges", [address]),
    db.from("scores").select("contract_id, team_id, revealed_at_ledger").eq("judge", address),
    db
      .from("judge_actions")
      .select("contract_id, ledger, event_index, name, judge, team_id, upheld")
      .eq("judge", address),
  ]);

  type ActionRow = {
    contract_id: string;
    ledger: number;
    event_index: number;
    name: string;
    judge: string | null;
    team_id: number;
    upheld: boolean | null;
  };

  const ownActions: ActionRow[] =
    ownActionsResult.error !== null ? [] : ((ownActionsResult.data ?? []) as ActionRow[]);

  const approvedTeams = ownActions
    .filter((row) => row.name === "DisqualificationApproved")
    .map((row) => ({ contractId: String(row.contract_id), teamId: Number(row.team_id) }));

  let resolutions: ActionRow[] = [];

  if (approvedTeams.length > 0 && ownActionsResult.error === null) {
    const contracts = [...new Set(approvedTeams.map((row) => row.contractId))];
    const { data: resolved } = await db
      .from("judge_actions")
      .select("contract_id, ledger, event_index, name, judge, team_id, upheld")
      .eq("name", "DisqualificationResolved")
      .in("contract_id", contracts);

    const wanted = new Set(approvedTeams.map((row) => `${row.contractId}:${row.teamId}`));

    resolutions = ((resolved ?? []) as ActionRow[]).filter((row) =>
      wanted.has(`${row.contract_id}:${row.team_id}`),
    );
  }

  const actions = [...ownActions, ...resolutions];

  const contractIds = [
    ...new Set([
      ...(assigned ?? []).map((row) => String(row.contract_id)),
      ...(scoreRows ?? []).map((row) => String(row.contract_id)),
      ...actions.map((row) => String(row.contract_id)),
    ]),
  ];

  if (contractIds.length === 0) {
    return emptyRows();
  }

  const [{ data: hackathons }, { data: results }] = await Promise.all([
    db.from("hackathons").select("contract_id, slug, name").in("contract_id", contractIds),
    db.from("results").select("contract_id, team_id").in("contract_id", contractIds),
  ]);

  const named = new Map(
    (hackathons ?? []).map((row) => [
      String(row.contract_id),
      {
        contractId: String(row.contract_id),
        slug: typeof row.slug === "string" ? row.slug : null,
        name: typeof row.name === "string" ? row.name : null,
      } satisfies NamedHackathon,
    ]),
  );

  const label = (contractId: string): NamedHackathon =>
    named.get(contractId) ?? { contractId, slug: null, name: null };

  const assignments: NamedHackathon[] = (assigned ?? []).map((row) => label(String(row.contract_id)));

  const scores: ScoreFact[] = (scoreRows ?? []).map((row) => ({
    ...label(String(row.contract_id)),
    teamId: Number(row.team_id),
    revealedAtLedger: Number(row.revealed_at_ledger),
  }));

  const rankedTeams = [...new Set((results ?? []).map((row) => `${row.contract_id}:${row.team_id}`))].map(
    (key) => {
      const [contractId, teamId] = key.split(":");

      return { contractId: contractId!, teamId: Number(teamId) };
    },
  );

  const actionFacts: JudgeActionFact[] = actions.flatMap((row) => {
    if (
      row.name !== "JudgeRecused" &&
      row.name !== "DisqualificationApproved" &&
      row.name !== "DisqualificationResolved"
    ) {
      return [];
    }

    return [
      {
        ...label(String(row.contract_id)),
        ledger: Number(row.ledger),
        eventIndex: Number(row.event_index),
        eventName: row.name,
        judge: typeof row.judge === "string" ? row.judge : null,
        teamId: Number(row.team_id),
        upheld: typeof row.upheld === "boolean" ? row.upheld : null,
      },
    ];
  });

  return {
    assignments,
    scores,
    rankedTeams,
    actions: actionFacts,
  };
}

function mergeRows(parts: JudgeRecordRows[]): JudgeRecordRows {
  return {
    assignments: parts.flatMap((part) => part.assignments),
    scores: parts.flatMap((part) => part.scores),
    rankedTeams: parts.flatMap((part) => part.rankedTeams),
    actions: parts.flatMap((part) => part.actions),
  };
}

function emptyRows(): JudgeRecordRows {
  return { assignments: [], scores: [], rankedTeams: [], actions: [] };
}

function emptyRecord(): JudgeTrackRecord {
  return aggregateJudgeTrackRecord(emptyRows());
}
