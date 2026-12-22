/**
 * Import a public Devpost gallery into the archive tables.
 *
 *   node --experimental-strip-types scripts/import-devpost.mts --file lib/import/fixtures/gallery.json --source https://stellar-ledger.devpost.com/ --dry-run
 *   node --experimental-strip-types scripts/import-devpost.mts --url https://stellar-ledger.devpost.com/ --checkpoint /tmp/devpost.json
 *
 * Dry-run prints the report and writes nothing. A checkpoint lets a stopped
 * job resume rather than insert the projects it already stored.
 */

import { readFileSync, writeFileSync } from "node:fs";

import { parseDevpost } from "../lib/import/devpost.ts";
import { runImport } from "../lib/import/job.ts";
import { storeFromEnv } from "../lib/import/persist.ts";
import { memoryStore, type Checkpoint } from "../lib/import/store.ts";

const args = process.argv.slice(2);

function flag(name: string): string | null {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] ?? null) : null;
}

const dryRun = args.includes("--dry-run");
const file = flag("--file");
const remote = flag("--url");
const source = flag("--source") ?? remote;
const checkpointPath = flag("--checkpoint");
const intervalMs = Number(flag("--interval-ms") ?? "1000") || 1000;

if ((file === null && remote === null) || source === null) {
  process.stderr.write(
    "usage: import-devpost.mts (--file <path> --source <url> | --url <url>) [--dry-run] [--checkpoint <path>] [--interval-ms 1000]\n",
  );
  process.exit(2);
}

let body: string;

if (file !== null) {
  body = readFileSync(file, "utf8");
} else {
  const answer = await fetch(remote!, {
    headers: { "User-Agent": "stelhacks-devpost-import", Accept: "text/html,application/json" },
  });

  if (!answer.ok) {
    process.stderr.write(`could not fetch ${remote}: ${answer.status}\n`);
    process.exit(1);
  }

  body = await answer.text();
}

const store = dryRun ? memoryStore() : (storeFromEnv() ?? memoryStore());

if (!dryRun && storeFromEnv() === null) {
  process.stderr.write("SUPABASE_SERVICE_ROLE_KEY is not set; writing to an in-memory store only.\n");
}

let checkpoint: Checkpoint | null = null;

if (checkpointPath !== null) {
  try {
    checkpoint = JSON.parse(readFileSync(checkpointPath, "utf8")) as Checkpoint;
  } catch {
    checkpoint = null;
  }
}

const report = await runImport({
  adapter: { provider: "devpost", parse: parseDevpost },
  sourceUrl: source,
  body,
  store,
  dryRun,
  intervalMs: file === null ? intervalMs : 0,
  checkpoint,
  onProgress: async (next) => {
    if (checkpointPath !== null) {
      writeFileSync(checkpointPath, `${JSON.stringify(next, null, 2)}\n`);
    }
  },
});

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(report.problems.length === 0 ? 0 : 1);
