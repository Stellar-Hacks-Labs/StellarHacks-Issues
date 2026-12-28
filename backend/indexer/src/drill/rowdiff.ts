import { createHash } from "node:crypto";

import type { TableSpec } from "./tables.js";

/**
 * Comparing two copies of one table, row by row, without trusting either.
 *
 * Every row arrives as text per column (`null` kept distinct from the string
 * "null"), is hashed in the table's declared column order, and is keyed by its
 * primary key. Hashing text rather than parsed JSON is what keeps a 39 digit
 * `numeric` amount from losing digits on the way through a JavaScript number.
 *
 * Pure on purpose: no database, no clock, so the comparison itself can be
 * tested against rows written by hand.
 */
export type Row = Record<string, string | null>;

export interface HashedRow {
  key: string;
  hash: string;
  row: Row;
}

export function keyOf(spec: TableSpec, row: Row): string {
  return JSON.stringify(spec.key.map((column) => row[column] ?? null));
}

export function hashRow(spec: TableSpec, row: Row): string {
  const ordered = spec.columns.map((column) => [column, row[column] ?? null]);

  return createHash("sha256").update(JSON.stringify(ordered)).digest("hex");
}

export function hashRows(spec: TableSpec, rows: readonly Row[]): Map<string, HashedRow> {
  const hashed = new Map<string, HashedRow>();

  for (const row of rows) {
    const key = keyOf(spec, row);

    if (hashed.has(key)) {
      throw new Error(`${spec.name}: duplicate primary key ${key}`);
    }

    hashed.set(key, { key, hash: hashRow(spec, row), row });
  }

  return hashed;
}

export interface ColumnChange {
  column: string;
  reference: string | null;
  rebuilt: string | null;
}

export interface TableDiff {
  table: string;
  referenceRows: number;
  rebuiltRows: number;
  /** Rows the reference has and the rebuild did not produce. */
  missing: string[];
  /** Rows the rebuild produced and the reference does not have. */
  unexpected: string[];
  changed: { key: string; columns: ColumnChange[] }[];
  /** One digest over every row hash in key order, so two matching tables print the same line. */
  referenceDigest: string;
  rebuiltDigest: string;
}

export const matches = (diff: TableDiff): boolean =>
  diff.missing.length === 0 && diff.unexpected.length === 0 && diff.changed.length === 0;

function digest(rows: Map<string, HashedRow>): string {
  const sha = createHash("sha256");

  for (const key of [...rows.keys()].sort()) {
    sha.update(rows.get(key)!.hash);
  }

  return sha.digest("hex");
}

export function diffTable(
  spec: TableSpec,
  reference: Map<string, HashedRow>,
  rebuilt: Map<string, HashedRow>,
): TableDiff {
  const missing: string[] = [];
  const unexpected: string[] = [];
  const changed: TableDiff["changed"] = [];

  for (const key of [...reference.keys()].sort()) {
    const theirs = reference.get(key)!;
    const ours = rebuilt.get(key);

    if (ours === undefined) {
      missing.push(key);
    } else if (ours.hash !== theirs.hash) {
      changed.push({
        key,
        columns: spec.columns
          .filter((column) => (theirs.row[column] ?? null) !== (ours.row[column] ?? null))
          .map((column) => ({
            column,
            reference: theirs.row[column] ?? null,
            rebuilt: ours.row[column] ?? null,
          })),
      });
    }
  }

  for (const key of [...rebuilt.keys()].sort()) {
    if (!reference.has(key)) {
      unexpected.push(key);
    }
  }

  return {
    table: spec.name,
    referenceRows: reference.size,
    rebuiltRows: rebuilt.size,
    missing,
    unexpected,
    changed,
    referenceDigest: digest(reference),
    rebuiltDigest: digest(rebuilt),
  };
}

const clip = (value: string | null, width = 60): string =>
  value === null ? "NULL" : value.length > width ? `${value.slice(0, width)}...(${value.length} chars)` : value;

/** The human report. `limit` bounds how many rows of each kind are listed per table. */
export function formatReport(diffs: readonly TableDiff[], limit = 10): string {
  const lines: string[] = [];

  lines.push("table             reference  rebuilt  result");

  for (const diff of diffs) {
    const verdict = matches(diff)
      ? "match"
      : `MISMATCH (${diff.missing.length} missing, ${diff.unexpected.length} unexpected, ${diff.changed.length} changed)`;

    lines.push(
      `${diff.table.padEnd(17)} ${String(diff.referenceRows).padStart(9)}  ${String(diff.rebuiltRows).padStart(7)}  ${verdict}`,
    );
  }

  for (const diff of diffs.filter((one) => !matches(one))) {
    lines.push("", `${diff.table}:`);

    const list = (label: string, keys: string[]): void => {
      for (const key of keys.slice(0, limit)) {
        lines.push(`  ${label} ${key}`);
      }

      if (keys.length > limit) {
        lines.push(`  ... and ${keys.length - limit} more ${label} rows`);
      }
    };

    list("missing   ", diff.missing);
    list("unexpected", diff.unexpected);

    for (const change of diff.changed.slice(0, limit)) {
      lines.push(`  changed    ${change.key}`);

      for (const column of change.columns) {
        lines.push(`    ${column.column}: reference ${clip(column.reference)} != rebuilt ${clip(column.rebuilt)}`);
      }
    }

    if (diff.changed.length > limit) {
      lines.push(`  ... and ${diff.changed.length - limit} more changed rows`);
    }
  }

  const bad = diffs.filter((one) => !matches(one)).length;

  lines.push("", bad === 0 ? `all ${diffs.length} tables match` : `${bad} of ${diffs.length} tables DIFFER`);

  return lines.join("\n");
}
