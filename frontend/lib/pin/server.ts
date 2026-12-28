/**
 * Server-side pinning of a frozen submission package.
 *
 * Prefers an explicit PINNING_BACKEND from the environment. When none is set
 * but Supabase is configured, packages land in the public `pins` bucket so the
 * proof page and the verifier share one fetch path that is not the project API.
 */

import { createPinningBackend, pinningConfigFromEnv, type PinningBackend } from "./backends";
import { buildPinFiles, type AssetInput } from "./build";
import type { HashedFields } from "./fields";
import { publicMetadataUrl, pinsGatewayBase } from "./gateway";
import { SupabaseStoragePinningBackend, type PinResult } from "./supabase-backend";

export { publicMetadataUrl, pinsGatewayBase };

export interface PinSubmissionInput {
  fields: HashedFields;
  assets?: AssetInput[];
}

export async function pinSubmission(
  input: PinSubmissionInput,
): Promise<PinResult & { contentSha256: string }> {
  const { files, contentSha256 } = buildPinFiles(input.fields, input.assets ?? []);
  const backend = resolveBackend();
  const pinned = await backend.pin(files);

  return { ...pinned, contentSha256 };
}

function resolveBackend(): PinningBackend {
  const configured = (process.env["PINNING_BACKEND"] ?? "").trim().toLowerCase();

  if (configured === "ipfs-http" || configured === "web3-storage" || configured === "memory") {
    return createPinningBackend(pinningConfigFromEnv(process.env));
  }

  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
  const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

  if (url !== undefined && serviceRole !== undefined) {
    return new SupabaseStoragePinningBackend({ url, serviceRole });
  }

  return createPinningBackend({ backend: "memory" });
}
