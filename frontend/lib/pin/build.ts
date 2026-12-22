/**
 * Build the pinned submission directory the verifier understands.
 *
 * Constants and layout must stay aligned with `sdk/src/pin/format.ts` and
 * `sdk/src/pin/canonical.ts`. The browser hash in `participate.ts` is the same
 * sorted JSON bytes that land in `metadata.json`.
 */

import { createHash } from "node:crypto";

import type { HashedFields } from "./fields";

export const PIN_FORMAT = "stelhacks-pinned-metadata" as const;
export const PIN_VERSION = 1 as const;
export const METADATA_PATH = "metadata.json" as const;
export const PIN_MANIFEST_PATH = "pin.json" as const;

export interface PinFile {
  path: string;
  bytes: Uint8Array;
  contentType?: string;
}

export interface AssetInput {
  role: string;
  bytes: Uint8Array;
  extension: string;
  contentType?: string;
}

export function encodeCanonicalMetadata(fields: HashedFields): Uint8Array {
  const sparse = Object.fromEntries(
    Object.entries(fields)
      .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );

  return new TextEncoder().encode(JSON.stringify(sparse));
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function buildPinFiles(
  fields: HashedFields,
  assets: readonly AssetInput[] = [],
): { files: PinFile[]; contentSha256: string } {
  const metadata = encodeCanonicalMetadata(fields);
  const contentSha256 = sha256Hex(metadata);
  const assetPaths: Record<string, string> = {};
  const files: PinFile[] = [
    { path: METADATA_PATH, bytes: metadata, contentType: "application/json" },
  ];

  for (const asset of assets) {
    const path = `assets/${asset.role}.${asset.extension}`;
    assetPaths[asset.role] = path;
    files.push({
      path,
      bytes: asset.bytes,
      contentType: asset.contentType,
    });
  }

  const manifest = {
    format: PIN_FORMAT,
    version: PIN_VERSION,
    metadata_path: METADATA_PATH,
    content_sha256: contentSha256,
    assets: assetPaths,
  };

  files.push({
    path: PIN_MANIFEST_PATH,
    bytes: new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`),
    contentType: "application/json",
  });

  return { files, contentSha256 };
}
