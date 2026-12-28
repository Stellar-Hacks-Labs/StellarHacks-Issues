import { describe, expect, it } from "vitest";

import { diffTable, formatReport, hashRow, hashRows, matches, type Row } from "../src/drill/rowdiff.js";
import { TABLES } from "../src/drill/tables.js";

const results = TABLES.find((table) => table.name === "results")!;
const payments = TABLES.find((table) => table.name === "payments")!;
const C = "CCQ7LAZ7TH3DPWK3MCL2JFOM3JLMK6UKFTOMR2TERRXVLYBZ55LEHHNB";

const result = (rank: number, score = "688000"): Row => ({
  contract_id: C,
  track: "payments",
  rank: String(rank),
  team_id: "1",
  final_score: score,
  judge_average: "860000",
  community: "0",
  decided_by: "0",
});

describe("row hashing", () => {
  it("is stable and independent of the order keys were written in", () => {
    const reordered = Object.fromEntries(Object.entries(result(1)).reverse());

    expect(hashRow(results, reordered)).toBe(hashRow(results, result(1)));
  });

  it("tells null from the text 'null'", () => {
    const a = { ...result(1), track: null } as Row;
    const b = { ...result(1), track: "null" };

    expect(hashRow(results, a)).not.toBe(hashRow(results, b));
  });

  it("ignores columns that are not compared", () => {
    expect(hashRow(results, { ...result(1), extra: "x" })).toBe(hashRow(results, result(1)));
  });

  it("keeps 39 digit amounts exact", () => {
    const big = "340282366920938463463374607431768211455";
    const row = (amount: string): Row => ({
      contract_id: C,
      track: "t",
      rank: "1",
      recipient: "G",
      amount,
      kind: "0",
      ledger: "1",
      tx_hash: "\\x",
    });

    expect(hashRow(payments, row(big))).not.toBe(hashRow(payments, row(big.replace(/5$/, "4"))));
  });

  it("refuses two rows with one primary key", () => {
    expect(() => hashRows(results, [result(1), result(1, "1")])).toThrow(/duplicate primary key/);
  });
});

describe("diffing a table", () => {
  const reference = hashRows(results, [result(1), result(2), result(3)]);

  it("matches identical tables whatever order the rows came in", () => {
    const diff = diffTable(results, reference, hashRows(results, [result(3), result(1), result(2)]));

    expect(matches(diff)).toBe(true);
    expect(diff.referenceDigest).toBe(diff.rebuiltDigest);
  });

  it("names rows that are missing, unexpected and changed, and the column that changed", () => {
    const diff = diffTable(results, reference, hashRows(results, [result(1), result(2, "1"), result(4)]));

    expect(matches(diff)).toBe(false);
    expect(diff.missing).toEqual([JSON.stringify([C, "payments", "3"])]);
    expect(diff.unexpected).toEqual([JSON.stringify([C, "payments", "4"])]);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]!.columns).toEqual([{ column: "final_score", reference: "688000", rebuilt: "1" }]);
    expect(diff.referenceDigest).not.toBe(diff.rebuiltDigest);
  });

  it("matches two empty tables", () => {
    expect(matches(diffTable(results, new Map(), new Map()))).toBe(true);
  });
});

describe("the report", () => {
  it("says every table matches when they do", () => {
    const diff = diffTable(results, hashRows(results, [result(1)]), hashRows(results, [result(1)]));

    expect(formatReport([diff])).toContain("all 1 tables match");
  });

  it("lists differences, bounded by the limit", () => {
    const diff = diffTable(
      results,
      hashRows(results, [result(1), result(2), result(3)]),
      hashRows(results, []),
    );
    const report = formatReport([diff], 2);

    expect(report).toContain("MISMATCH (3 missing, 0 unexpected, 0 changed)");
    expect(report).toContain("and 1 more missing");
    expect(report).toContain("1 of 1 tables DIFFER");
  });

  it("clips long values", () => {
    const diff = diffTable(
      results,
      hashRows(results, [result(1, "x".repeat(200))]),
      hashRows(results, [result(1)]),
    );

    expect(formatReport([diff])).toContain("(200 chars)");
  });
});
