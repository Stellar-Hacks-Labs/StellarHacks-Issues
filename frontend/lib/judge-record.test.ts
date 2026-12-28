import { describe, expect, it } from "vitest";

import {
  aggregateJudgeTrackRecord,
  hasJudgeTrackRecord,
  type JudgeRecordRows,
} from "./judge-record";

const JUDGE = "GCZYAVTGEEWBFJNBFNPWOYNFPBA4C5O7YFYVZXUHWLKXZCV4LCAJH2QC";
const OTHER = "GA3A3NY4VLTTUPJCJSTJ457KAOXKPZ3PQER4M2F5TQRFG5TTNEOBQZ3K";

const rows: JudgeRecordRows = {
  assignments: [
    { contractId: "alpha", slug: "alpha", name: "Alpha" },
    { contractId: "beta", slug: "beta", name: "Beta" },
    { contractId: "alpha", slug: "alpha", name: "Alpha" },
  ],
  scores: [
    {
      contractId: "alpha",
      slug: "alpha",
      name: "Alpha",
      teamId: 1,
      revealedAtLedger: 200,
    },
    {
      contractId: "alpha",
      slug: "alpha",
      name: "Alpha",
      teamId: 2,
      revealedAtLedger: 201,
    },
    {
      contractId: "beta",
      slug: "beta",
      name: "Beta",
      teamId: 1,
      revealedAtLedger: 300,
    },
  ],
  rankedTeams: [
    { contractId: "alpha", teamId: 1 },
    { contractId: "beta", teamId: 1 },
  ],
  actions: [
    {
      contractId: "alpha",
      slug: "alpha",
      name: "Alpha",
      ledger: 150,
      eventIndex: 0,
      eventName: "JudgeRecused",
      judge: JUDGE,
      teamId: 3,
      upheld: null,
    },
    {
      contractId: "alpha",
      slug: "alpha",
      name: "Alpha",
      ledger: 160,
      eventIndex: 0,
      eventName: "DisqualificationApproved",
      judge: JUDGE,
      teamId: 4,
      upheld: null,
    },
    {
      contractId: "alpha",
      slug: "alpha",
      name: "Alpha",
      ledger: 161,
      eventIndex: 0,
      eventName: "DisqualificationResolved",
      judge: null,
      teamId: 4,
      upheld: false,
    },
    {
      contractId: "beta",
      slug: "beta",
      name: "Beta",
      ledger: 260,
      eventIndex: 0,
      eventName: "DisqualificationApproved",
      judge: JUDGE,
      teamId: 2,
      upheld: null,
    },
    {
      contractId: "beta",
      slug: "beta",
      name: "Beta",
      ledger: 261,
      eventIndex: 0,
      eventName: "DisqualificationResolved",
      judge: null,
      teamId: 2,
      upheld: true,
    },
    {
      contractId: "beta",
      slug: "beta",
      name: "Beta",
      ledger: 262,
      eventIndex: 0,
      eventName: "DisqualificationApproved",
      judge: OTHER,
      teamId: 9,
      upheld: null,
    },
  ],
};

describe("judge track record aggregation", () => {
  it("counts distinct hackathons and links each assignment to its proof page", () => {
    const record = aggregateJudgeTrackRecord(rows);

    expect(record.hackathonsJudged.count).toBe(2);
    expect(record.hackathonsJudged.sources.map((source) => source.href)).toEqual([
      "/hackathons/alpha/proof#assignment",
      "/hackathons/beta/proof#assignment",
    ]);
  });

  it("treats every revealed scorecard as an on-time filing with a source link", () => {
    const record = aggregateJudgeTrackRecord(rows);

    expect(record.scorecardsOnTime.count).toBe(3);
    expect(record.scorecardsOnTime.sources.every((source) => source.href.includes("/proof#score-"))).toBe(
      true,
    );
  });

  it("counts quorum participation only when the scored team was ranked", () => {
    const record = aggregateJudgeTrackRecord(rows);

    // Team 2 on alpha was scored but never ranked, so it is not quorum work.
    expect(record.quorumParticipation.count).toBe(2);
    expect(record.quorumParticipation.sources.map((source) => source.label)).toEqual([
      "Team 1 ranked · ledger 200",
      "Team 1 ranked · ledger 300",
    ]);
  });

  it("lists conflict declarations from public recusal events", () => {
    const record = aggregateJudgeTrackRecord(rows);

    expect(record.conflictDeclarations.count).toBe(1);
    expect(record.conflictDeclarations.sources[0]?.href).toBe(
      "/hackathons/alpha/proof#recusal-150-0",
    );
  });

  it("counts appeals upheld only where this judge approved a case that was not upheld", () => {
    const record = aggregateJudgeTrackRecord(rows);

    // Alpha team 4: this judge approved, then upheld=false. Beta team 2 stayed upheld.
    expect(record.appealsUpheldAgainst.count).toBe(1);
    expect(record.appealsUpheldAgainst.sources[0]?.label).toContain("team 4");
    expect(record.appealsUpheldAgainst.sources[0]?.href).toContain("appeal-160-0");
  });

  it("does not invent a record from empty rows", () => {
    const empty = aggregateJudgeTrackRecord({
      assignments: [],
      scores: [],
      rankedTeams: [],
      actions: [],
    });

    expect(hasJudgeTrackRecord(empty)).toBe(false);
    expect(empty.hackathonsJudged.count).toBe(0);
  });

  it("keeps a source href even when the hackathon has no slug yet", () => {
    const record = aggregateJudgeTrackRecord({
      ...rows,
      assignments: [{ contractId: "ghost", slug: null, name: null }],
      scores: [],
      rankedTeams: [],
      actions: [],
    });

    expect(record.hackathonsJudged.sources[0]?.href).toContain("contract=ghost");
  });
});
