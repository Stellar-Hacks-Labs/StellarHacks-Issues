/**
 * The tables the rebuild drill compares, and exactly which columns of them.
 *
 * Two halves, matching the authority rule in `backend/README.md`. The log
 * (`chain_events`, `chain_reads`) is what a rebuild starts from; the
 * projections are what it must reproduce. Columns are listed explicitly rather
 * than read from the catalogue, because a projection table also carries columns
 * the indexer does not own (a default, a trigger stamp added later) and a
 * comparison that included them would report noise as divergence.
 *
 * Volatile columns: none. Every column listed here is a pure function of the
 * log. `submitted_at` and `updated_at` come from the event's ledger close time,
 * `observed_at_ledger` from the ledger number, and `chain_events.occurred_at`
 * from the chain. Wall clock stamps such as `indexer_cursor.updated_at` and
 * `chain_events`-adjacent bookkeeping (`indexer_gaps`, `indexer_consistency_checks`)
 * are not listed at all, which is how they are ignored: they describe the
 * indexer's own work, not what the chain said.
 */
export interface TableSpec {
  name: string;
  kind: "log" | "projection";
  /** The primary key, in order. Also the order rows are hashed and reported in. */
  key: readonly string[];
  /** Every compared column, key included. */
  columns: readonly string[];
}

export const TABLES: readonly TableSpec[] = [
  {
    name: "chain_events",
    kind: "log",
    key: ["contract_id", "ledger", "event_index"],
    columns: ["contract_id", "ledger", "event_index", "name", "payload", "occurred_at"],
  },
  {
    name: "chain_reads",
    kind: "log",
    key: ["contract_id", "ledger", "kind", "key"],
    columns: ["contract_id", "ledger", "kind", "key", "data"],
  },
  {
    name: "hackathon_state",
    kind: "projection",
    key: ["contract_id"],
    columns: [
      "contract_id",
      "organizer",
      "judges",
      "constitution_hash",
      "phase",
      "visibility",
      "prize_asset",
      "vault_id",
      "observed_at_ledger",
    ],
  },
  {
    name: "participants",
    kind: "projection",
    key: ["contract_id", "address"],
    columns: ["contract_id", "address", "approved_at_ledger"],
  },
  {
    name: "team_members",
    kind: "projection",
    key: ["contract_id", "team_id", "address"],
    columns: ["contract_id", "team_id", "address", "joined_at_ledger"],
  },
  {
    name: "submissions",
    kind: "projection",
    key: ["contract_id", "team_id"],
    columns: [
      "contract_id",
      "team_id",
      "track",
      "metadata_hash",
      "uri",
      "submitted_at",
      "updated_at",
      "status",
      "reason_hash",
    ],
  },
  {
    name: "scores",
    kind: "projection",
    key: ["contract_id", "team_id", "judge"],
    columns: ["contract_id", "team_id", "judge", "weighted", "revealed_at_ledger"],
  },
  {
    name: "results",
    kind: "projection",
    key: ["contract_id", "track", "rank"],
    columns: [
      "contract_id",
      "track",
      "rank",
      "team_id",
      "final_score",
      "judge_average",
      "community",
      "decided_by",
    ],
  },
  {
    name: "payments",
    kind: "projection",
    key: ["contract_id", "track", "rank", "recipient"],
    columns: ["contract_id", "track", "rank", "recipient", "amount", "kind", "ledger", "tx_hash"],
  },
];

/** Tables are written parents first only by convention; none has a foreign key between them. */
export const projectionTables = TABLES.filter((table) => table.kind === "projection");
