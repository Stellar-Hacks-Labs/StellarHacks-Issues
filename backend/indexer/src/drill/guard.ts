/**
 * The checks that run before the drill writes a single row.
 *
 * The drill is destructive by nature, since it inserts into a database, so the
 * safety is in refusing rather than in being careful afterwards. It never has a
 * default target: both databases are named by the operator, the target must be
 * a different database from the reference, and it must be empty.
 */
export interface Connection {
  host: string;
  port: string;
  database: string;
  user: string;
  password: string;
  sslmode: string | null;
}

export function parseConnection(url: string, what: string): Connection {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${what} is not a valid postgres connection URL`);
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`${what} must be a postgres:// URL, got ${parsed.protocol}`);
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));

  if (parsed.hostname === "" || database === "") {
    throw new Error(`${what} needs a host and a database name`);
  }

  return {
    host: parsed.hostname,
    port: parsed.port === "" ? "5432" : parsed.port,
    database,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    sslmode: parsed.searchParams.get("sslmode"),
  };
}

/** Whether two connections can reach the same database. Conservative: a match on host, port and name. */
export function sameDatabase(a: Connection, b: Connection): boolean {
  const norm = (host: string): string => (host === "localhost" || host === "::1" ? "127.0.0.1" : host.toLowerCase());

  return norm(a.host) === norm(b.host) && a.port === b.port && a.database === b.database;
}

export interface GuardInput {
  target: Connection;
  reference: Connection;
  /** Row counts per table in the target, before anything is written. */
  targetCounts: Readonly<Record<string, number>>;
  /** Tables the target is missing, from the schema check. */
  targetMissing: readonly string[];
}

/** Throws with every reason at once, so an operator fixes the lot in one go. */
export function assertSafeTarget(input: GuardInput): void {
  const reasons: string[] = [];

  if (sameDatabase(input.target, input.reference)) {
    reasons.push(
      `the target is the reference database (${input.reference.host}:${input.reference.port}/${input.reference.database}); the drill never writes to what it compares against`,
    );
  }

  if (input.targetMissing.length > 0) {
    reasons.push(
      `the target has no table ${input.targetMissing.join(", ")}; apply the migrations first (supabase db push against the scratch project)`,
    );
  }

  const filled = Object.entries(input.targetCounts).filter(([, count]) => count > 0);

  if (filled.length > 0) {
    reasons.push(
      `the target is not empty: ${filled.map(([table, count]) => `${table} has ${count} rows`).join(", ")}; the drill only rebuilds into an empty database`,
    );
  }

  if (reasons.length > 0) {
    throw new Error(`refusing to run:\n  - ${reasons.join("\n  - ")}`);
  }
}
