/**
 * Map the submit form into the sparse fields the chain digest covers.
 *
 * Kept beside the pin helpers so the API, the form and the backfill script
 * agree on names. Empty strings are dropped — the same rule the browser hash
 * uses when a field was never filled.
 */

export type HashedFields = Partial<{
  title: string;
  summary: string;
  description: string;
  contract_address: string;
  repository: string;
  live: string;
  video: string;
  deck: string;
}>;

export function hashedFieldsFrom(input: {
  title?: string;
  summary?: string;
  description?: string;
  contract_address?: string;
  repository?: string;
  live?: string;
  video?: string;
  deck?: string;
}): HashedFields {
  return Object.fromEntries(
    Object.entries({
      title: trim(input.title),
      summary: trim(input.summary),
      description: trim(input.description),
      contract_address: trim(input.contract_address),
      repository: trim(input.repository),
      live: trim(input.live),
      video: trim(input.video),
      deck: trim(input.deck),
    }).filter(([, value]) => value.length > 0),
  );
}

function trim(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}
