import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";

import type { Connection } from "./guard.js";
import type { Row } from "./rowdiff.js";
import type { TableSpec } from "./tables.js";
import { TABLES } from "./tables.js";

/**
 * Talking to Postgres through `psql`.
 *
 * The indexer's own client speaks HTTP to PostgREST, which a scratch database
 * does not have and a restore drill should not need. `psql` is already on the
 * operator's machine for `pg_dump`, so shelling out adds no dependency.
 *
 * The password travels in the environment, not in argv, where `ps` would show
 * it. The reference connection is opened read only at the session level, so
 * even a bug in this file cannot write to it.
 */
export interface Session {
  connection: Connection;
  readOnly: boolean;
}

const CONTRACT = /^C[A-Z2-7]{55}$/;

function environment(session: Session): NodeJS.ProcessEnv {
  const { connection } = session;
  const options = ["-c timezone=UTC"];

  if (session.readOnly) {
    options.push("-c default_transaction_read_only=on");
  }

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PGHOST: connection.host,
    PGPORT: connection.port,
    PGDATABASE: connection.database,
    PGUSER: connection.user,
    PGPASSWORD: connection.password,
    PGOPTIONS: options.join(" "),
    PGCONNECT_TIMEOUT: "15",
  };

  if (connection.sslmode !== null) {
    env["PGSSLMODE"] = connection.sslmode;
  }

  return env;
}

export function psql(session: Session, sql: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-f", "-"], {
      env: environment(session),
      stdio: ["pipe", "pipe", "pipe"],
    });

    const out: Buffer[] = [];
    const err: Buffer[] = [];

    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    child.on("error", (cause) => reject(new Error(`could not run psql: ${cause.message}`)));
    child.on("close", (code) => {
      if (code === 0) {
        resolve(Buffer.concat(out).toString("utf8"));
      } else {
        reject(new Error(`psql exited ${code}: ${Buffer.concat(err).toString("utf8").trim()}`));
      }
    });

    child.stdin.end(sql);
  });
}

const ident = (name: string): string => `"${name.replaceAll('"', '""')}"`;

export function contractFilter(contracts: readonly string[]): string {
  for (const contract of contracts) {
    if (!CONTRACT.test(contract)) {
      throw new Error(`not a contract address: ${contract}`);
    }
  }

  return contracts.length === 0 ? "" : ` where contract_id in (${contracts.map((one) => `'${one}'`).join(", ")})`;
}

/** Every compared column as text, so nothing is rounded or reordered on the way out. */
export async function readTable(
  session: Session,
  spec: TableSpec,
  contracts: readonly string[],
): Promise<Row[]> {
  const pairs = spec.columns.map((column) => `'${column}', ${ident(column)}::text`).join(", ");
  const order = spec.key.map((column) => `${ident(column)}::text`).join(", ");
  const sql = `select jsonb_build_object(${pairs})::text from public.${ident(spec.name)}${contractFilter(contracts)} order by ${order};`;
  const stdout = await psql(session, sql);

  return stdout
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Row);
}

export async function countRows(session: Session, table: string): Promise<number> {
  return Number((await psql(session, `select count(*) from public.${ident(table)};`)).trim());
}

/** Tables and columns the drill needs that this database does not have. */
export async function missingSchema(session: Session): Promise<string[]> {
  const stdout = await psql(
    session,
    "select table_name || '.' || column_name from information_schema.columns where table_schema = 'public';",
  );
  const present = new Set(stdout.split("\n").filter((line) => line !== ""));
  const tables = new Set([...present].map((entry) => entry.split(".")[0]));
  const missing: string[] = [];

  for (const spec of TABLES) {
    if (!tables.has(spec.name)) {
      missing.push(spec.name);
      continue;
    }

    for (const column of spec.columns) {
      if (!present.has(`${spec.name}.${column}`)) {
        missing.push(`${spec.name}.${column}`);
      }
    }
  }

  return missing;
}

/**
 * Inserts rows through `jsonb_populate_recordset`, so Postgres itself turns the
 * text forms (`\x..` bytea, arrays, jsonb) into the column types, the same way
 * PostgREST does for the live indexer.
 */
export async function insertRows(
  session: Session,
  spec: TableSpec,
  rows: readonly object[],
  chunk = 500,
): Promise<void> {
  const columns = spec.columns.map(ident).join(", ");

  for (let start = 0; start < rows.length; start += chunk) {
    const body = JSON.stringify(rows.slice(start, start + chunk));
    const tag = `$j${randomBytes(6).toString("hex")}$`;

    if (body.includes(tag)) {
      throw new Error("dollar quote collision");
    }

    await psql(
      session,
      `insert into public.${ident(spec.name)} (${columns}) select ${columns} from jsonb_populate_recordset(null::public.${ident(spec.name)}, ${tag}${body}${tag}::jsonb);`,
    );
  }
}

export interface LogRows {
  events: {
    contract_id: string;
    ledger: number;
    event_index: number;
    name: string;
    payload: Record<string, unknown>;
    occurred_at: string;
  }[];
  reads: {
    contract_id: string;
    ledger: number;
    kind: "constitution" | "submission" | "ranking";
    key: string;
    data: Record<string, unknown>;
  }[];
}

/** The log read back out of a database in replay order, the way `replayable` does for the live one. */
export async function readLog(session: Session, contracts: readonly string[]): Promise<LogRows> {
  const filter = contractFilter(contracts);
  const events = await psql(
    session,
    `select jsonb_build_object('contract_id', contract_id::text, 'ledger', ledger, 'event_index', event_index, 'name', name, 'payload', payload, 'occurred_at', to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))::text from public.chain_events${filter} order by ledger, event_index;`,
  );
  const reads = await psql(
    session,
    `select jsonb_build_object('contract_id', contract_id::text, 'ledger', ledger, 'kind', kind, 'key', key, 'data', data)::text from public.chain_reads${filter} order by ledger;`,
  );
  const lines = (text: string): string[] => text.split("\n").filter((line) => line !== "");

  return {
    events: lines(events).map((line) => JSON.parse(line) as LogRows["events"][number]),
    reads: lines(reads).map((line) => JSON.parse(line) as LogRows["reads"][number]),
  };
}
