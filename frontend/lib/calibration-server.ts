import "server-only";

import { appealStore as serviceStore } from "./appeals-server";
import type { MarkRow, Round, Sample } from "./calibration";

/**
 * The two calibration tables, which only the service role can reach.
 *
 * The only file that names them. Whatever ranks, seals, indexes or pays must
 * not, and `tests/calibration-isolation.test.ts` reads the source to check.
 */

export async function roundOf(contract: string): Promise<Round | null> {
  const { data, error } = await store()
    .from("calibration_rounds")
    .select("samples, closed_at")
    .eq("contract_id", contract)
    .maybeSingle();

  if (error !== null) {
    throw new Error("could not read the calibration round");
  }

  return data === null
    ? null
    : { samples: data.samples as Sample[], closed: data.closed_at !== null };
}

export async function marksOf(contract: string): Promise<MarkRow[]> {
  const { data, error } = await store()
    .from("calibration_marks")
    .select("sample, judge, marks")
    .eq("contract_id", contract);

  if (error !== null) {
    throw new Error("could not read the practice marks");
  }

  return data as MarkRow[];
}

/** False when the event already has a round. */
export async function openRound(contract: string, samples: Sample[]): Promise<boolean> {
  const { error } = await store()
    .from("calibration_rounds")
    .insert({ contract_id: contract, samples });

  if (error !== null && error.code !== "23505") {
    throw new Error("could not open the calibration round");
  }

  return error === null;
}

/** Filing again replaces the marks: this is practice, and there is nothing to protect. */
export async function fileMarks(contract: string, row: MarkRow): Promise<void> {
  const { error } = await store()
    .from("calibration_marks")
    .upsert({ contract_id: contract, ...row, marked_at: new Date().toISOString() });

  if (error !== null) {
    throw new Error("could not keep the practice marks");
  }
}

export async function closeRound(contract: string): Promise<void> {
  const { error } = await store()
    .from("calibration_rounds")
    .update({ closed_at: new Date().toISOString() })
    .eq("contract_id", contract)
    .is("closed_at", null);

  if (error !== null) {
    throw new Error("could not close the calibration round");
  }
}

/** Removes the round, and with it every practice mark. */
export async function discardRound(contract: string): Promise<void> {
  const { error } = await store().from("calibration_rounds").delete().eq("contract_id", contract);

  if (error !== null) {
    throw new Error("could not discard the calibration round");
  }
}

function store() {
  const client = serviceStore();

  if (client === null) {
    throw new Error("this deployment cannot keep a calibration round");
  }

  return client;
}
