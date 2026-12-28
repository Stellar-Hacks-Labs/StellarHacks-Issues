import { describe, expect, it } from "vitest";

import { parseArgs } from "../src/drill/args.js";
import { assertSafeTarget, parseConnection, sameDatabase } from "../src/drill/guard.js";
import { contractFilter } from "../src/drill/db.js";

const scratch = parseConnection("postgres://u:p@127.0.0.1:55480/scratch", "target");
const prod = parseConnection("postgresql://postgres:s%40cret@db.abc.supabase.co:5432/postgres?sslmode=require", "ref");

describe("connections", () => {
  it("parses host, port, database, credentials and sslmode", () => {
    expect(prod).toEqual({
      host: "db.abc.supabase.co",
      port: "5432",
      database: "postgres",
      user: "postgres",
      password: "s@cret",
      sslmode: "require",
    });
  });

  it("rejects anything that is not a postgres URL, without echoing it", () => {
    expect(() => parseConnection("https://example.com/db", "X")).toThrow(/postgres:\/\//);
    expect(() => parseConnection("not a url with secret", "X")).toThrow(/^Error: X is not a valid|X is not a valid/);
    expect(() => parseConnection("not a url with secret", "X")).not.toThrow(/secret/);
    expect(() => parseConnection("postgres://host", "X")).toThrow(/database/);
  });

  it("treats localhost spellings as one host", () => {
    expect(sameDatabase(parseConnection("postgres://a@localhost/db", "a"), parseConnection("postgres://b@127.0.0.1/db", "b"))).toBe(true);
    expect(sameDatabase(parseConnection("postgres://a@localhost/db", "a"), parseConnection("postgres://b@127.0.0.1/other", "b"))).toBe(false);
  });
});

describe("refusing to run", () => {
  const clean = { target: scratch, reference: prod, targetCounts: { chain_events: 0, results: 0 }, targetMissing: [] };

  it("accepts an empty, complete, different database", () => {
    expect(() => assertSafeTarget(clean)).not.toThrow();
  });

  it("refuses a target that already holds rows, naming them", () => {
    expect(() => assertSafeTarget({ ...clean, targetCounts: { chain_events: 0, results: 3 } })).toThrow(/results has 3 rows/);
  });

  it("refuses the reference as the target", () => {
    expect(() => assertSafeTarget({ ...clean, target: prod })).toThrow(/is the reference database/);
  });

  it("refuses a target without the schema", () => {
    expect(() => assertSafeTarget({ ...clean, targetMissing: ["payments"] })).toThrow(/no table payments/);
  });

  it("reports every reason at once", () => {
    try {
      assertSafeTarget({ ...clean, target: prod, targetCounts: { results: 1 } });
      expect.unreachable();
    } catch (failure) {
      expect(String(failure)).toMatch(/reference database[\s\S]*not empty/);
    }
  });
});

describe("arguments", () => {
  it("needs a source", () => {
    expect(() => parseArgs([])).toThrow(/choose a source/);
  });

  it("takes a file source and options", () => {
    expect(parseArgs(["--events-file", "log.json", "--projections-only", "--limit", "3"])).toEqual({
      source: { kind: "file", path: "log.json" },
      contracts: [],
      projectionsOnly: true,
      limit: 3,
    });
  });

  it("wants a contract with --rpc", () => {
    expect(() => parseArgs(["--rpc"])).toThrow(/--contract/);
  });

  it("rejects unknown flags rather than ignoring them, and refuses URLs as flags", () => {
    expect(() => parseArgs(["--events-file", "x", "--target", "postgres://..."])).toThrow(/unknown argument/);
  });

  it("rejects a flag with no value", () => {
    expect(() => parseArgs(["--events-file"])).toThrow(/needs a value/);
  });
});

describe("contract filter", () => {
  it("only lets contract addresses into SQL", () => {
    expect(() => contractFilter(["x'; drop table chain_events; --"])).toThrow(/not a contract address/);
    expect(contractFilter([])).toBe("");
  });
});
