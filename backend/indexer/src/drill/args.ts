/**
 * The drill's command line.
 *
 * Database URLs are deliberately not flags. A flag lands in shell history and in
 * `ps`; an environment variable does neither, and naming them
 * `DRILL_TARGET_DB_URL` and `DRILL_REFERENCE_DB_URL` makes it hard to hand the
 * wrong one over by pasting the indexer's own `SUPABASE_*` settings.
 */
export type Source = { kind: "file"; path: string } | { kind: "rpc" };

export interface DrillOptions {
  source: Source;
  contracts: string[];
  /** Compare only the derived tables, not `chain_events` and `chain_reads`. */
  projectionsOnly: boolean;
  /** Rows listed per table in the diff report. */
  limit: number;
}

export function usage(): string {
  return [
    "usage: drill (--events-file <path> | --rpc --contract <id>) [options]",
    "",
    "  --events-file <path>   rebuild from a log file ({ events, reads }), e.g. an archived export",
    "  --rpc                  rebuild by reading the chain (bounded by RPC retention); needs --contract",
    "  --contract <id>        limit to one hackathon; repeatable. Required with --rpc",
    "  --projections-only     do not compare chain_events / chain_reads",
    "  --limit <n>            rows listed per table in the diff report (default 10)",
    "",
    "environment (never flags):",
    "  DRILL_TARGET_DB_URL     an EMPTY scratch database with the migrations applied; written to",
    "  DRILL_REFERENCE_DB_URL  the database to compare against; opened read only",
  ].join("\n");
}

export function parseArgs(argv: readonly string[]): DrillOptions {
  let source: Source | null = null;
  const contracts: string[] = [];
  let projectionsOnly = false;
  let limit = 10;

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = (): string => {
      const next = argv[index + 1];

      if (next === undefined || next.startsWith("--")) {
        throw new Error(`${flag} needs a value\n${usage()}`);
      }

      index += 1;

      return next;
    };

    switch (flag) {
      case "--events-file":
        source = { kind: "file", path: value() };
        break;
      case "--rpc":
        source = { kind: "rpc" };
        break;
      case "--contract":
        contracts.push(value());
        break;
      case "--projections-only":
        projectionsOnly = true;
        break;
      case "--limit": {
        limit = Number(value());

        if (!Number.isInteger(limit) || limit < 1) {
          throw new Error(`--limit must be a positive integer\n${usage()}`);
        }

        break;
      }
      default:
        throw new Error(`unknown argument ${flag}\n${usage()}`);
    }
  }

  if (source === null) {
    throw new Error(`choose a source\n${usage()}`);
  }

  if (source.kind === "rpc" && contracts.length === 0) {
    throw new Error(`--rpc needs at least one --contract\n${usage()}`);
  }

  return { source, contracts, projectionsOnly, limit };
}
