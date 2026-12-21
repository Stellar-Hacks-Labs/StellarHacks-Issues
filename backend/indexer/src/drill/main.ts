import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";

import { parseArgs, usage, type DrillOptions } from "./args.js";
import { countRows, insertRows, missingSchema, readLog, readTable, type LogRows, type Session } from "./db.js";
import { assertSafeTarget, parseConnection } from "./guard.js";
import { diffTable, formatReport, hashRows, matches, type TableDiff } from "./rowdiff.js";
import { TABLES, projectionTables } from "./tables.js";
import { decode } from "../decode.js";
import { project } from "../project.js";

/**
 * Rebuild the projections into an empty database and compare them with a
 * reference, table by table.
 *
 *   DRILL_TARGET_DB_URL=... DRILL_REFERENCE_DB_URL=... \
 *     npx tsx src/drill/main.ts --events-file log.json
 *
 * Exit status: 0 everything matches, 1 at least one table differs, 2 the drill
 * refused to run or failed. Read only against the reference; refuses a target
 * that is not empty or that is the reference.
 */
type Timings = [phase: string, ms: number][];

async function timed<T>(timings: Timings, phase: string, work: () => Promise<T> | T): Promise<T> {
  const started = performance.now();

  try {
    return await work();
  } finally {
    timings.push([phase, performance.now() - started]);
  }
}

function loadFile(path: string, contracts: readonly string[]): LogRows {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<LogRows>;

  if (!Array.isArray(parsed.events) || !Array.isArray(parsed.reads)) {
    throw new Error(`${path} must be a JSON object with "events" and "reads" arrays`);
  }

  const wanted = (row: { contract_id: string }): boolean => contracts.length === 0 || contracts.includes(row.contract_id);

  return { events: parsed.events.filter(wanted), reads: parsed.reads.filter(wanted) };
}

/**
 * Reads the chain from the first ledger RPC still holds.
 *
 * Imported lazily because the ingest module insists on the indexer's own
 * environment at load time, and the file source must run without it. The
 * settings are never used to write: only `read` is called, which talks to RPC.
 */
async function loadChain(contracts: readonly string[]): Promise<LogRows> {
  process.env["SUPABASE_URL"] ??= "http://127.0.0.1:1";
  process.env["SUPABASE_SERVICE_ROLE_KEY"] ??= "unused";

  const { read } = await import("../ingest.js");
  const { rpc } = await import("@stellar/stellar-sdk");
  const { settings } = await import("../config.js");
  const latest = (await new rpc.Server(settings.rpcUrl).getLatestLedger()).sequence;
  const log: LogRows = { events: [], reads: [] };

  for (const contract of contracts) {
    let after = 0;

    for (;;) {
      const pass = await read(contract, after);

      log.events.push(...pass.events);
      log.reads.push(...pass.reads);

      if (pass.through <= after || pass.through >= latest) {
        break;
      }

      after = pass.through;
    }
  }

  return log;
}

function requireUrl(name: string): string {
  const value = process.env[name];

  if (value === undefined || value === "") {
    throw new Error(`${name} is not set; see --help`);
  }

  return value;
}

async function run(options: DrillOptions): Promise<number> {
  const timings: Timings = [];
  const target: Session = { connection: parseConnection(requireUrl("DRILL_TARGET_DB_URL"), "DRILL_TARGET_DB_URL"), readOnly: false };
  const reference: Session = {
    connection: parseConnection(requireUrl("DRILL_REFERENCE_DB_URL"), "DRILL_REFERENCE_DB_URL"),
    readOnly: true,
  };

  // Before any connection is opened: the one refusal that must not depend on
  // the database answering.
  assertSafeTarget({ target: target.connection, reference: reference.connection, targetCounts: {}, targetMissing: [] });

  await timed(timings, "preflight", async () => {
    const counts: Record<string, number> = {};
    const targetMissing = await missingSchema(target);

    if (targetMissing.length === 0) {
      for (const table of TABLES) {
        counts[table.name] = await countRows(target, table.name);
      }
    }

    assertSafeTarget({ target: target.connection, reference: reference.connection, targetCounts: counts, targetMissing });

    const referenceMissing = await missingSchema(reference);

    if (referenceMissing.length > 0) {
      throw new Error(`refusing to run:\n  - the reference is missing ${referenceMissing.join(", ")}`);
    }
  });

  const log =
    options.source.kind === "file"
      ? await timed(timings, "load log (file)", () => loadFile((options.source as { path: string }).path, options.contracts))
      : await timed(timings, "load log (chain via RPC)", () => loadChain(options.contracts));

  console.log(`source: ${log.events.length} events, ${log.reads.length} reads`);

  await timed(timings, "write log into target", async () => {
    await insertRows(target, TABLES[0]!, log.events);
    await insertRows(target, TABLES[1]!, log.reads);
  });

  // The projection is built from the log as Postgres hands it back, not from
  // the in-memory copy, so a value that does not survive storage shows up here
  // the same way it would in a real rebuild.
  const stored = await timed(timings, "read log back", () => readLog(target, options.contracts));
  const projection = await timed(timings, "project", () => project(decode(stored.events), stored.reads));

  await timed(timings, "write projections", async () => {
    for (const spec of projectionTables) {
      await insertRows(target, spec, projection[spec.name as keyof typeof projection]);
    }
  });

  const diffs: TableDiff[] = [];

  await timed(timings, "hash and compare", async () => {
    for (const spec of options.projectionsOnly ? projectionTables : TABLES) {
      const [theirs, ours] = await Promise.all([
        readTable(reference, spec, options.contracts),
        readTable(target, spec, options.contracts),
      ]);

      diffs.push(diffTable(spec, hashRows(spec, theirs), hashRows(spec, ours)));
    }
  });

  console.log(formatReport(diffs, options.limit));
  console.log("\ntimings (this run, this machine):");

  for (const [phase, ms] of timings) {
    console.log(`  ${phase.padEnd(28)} ${(ms / 1000).toFixed(2)} s`);
  }

  console.log(`  ${"total".padEnd(28)} ${(timings.reduce((sum, [, ms]) => sum + ms, 0) / 1000).toFixed(2)} s`);

  return diffs.every(matches) ? 0 : 1;
}

const argv = process.argv.slice(2);

if (argv.includes("--help") || argv.includes("-h")) {
  console.log(usage());
  process.exit(0);
}

try {
  process.exit(await run(parseArgs(argv)));
} catch (failure) {
  console.error(failure instanceof Error ? failure.message : String(failure));
  process.exit(2);
}
