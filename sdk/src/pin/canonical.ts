/**
 * Canonical submission metadata for pinning and hashing.
 *
 * Matches the browser path in the web app: sparse string fields, sorted keys,
 * JSON.stringify, then SHA-256. That is what `submit_project` stores on chain,
 * so a stranger recomputing from a pinned `metadata.json` must use the same
 * bytes — not the XDR `SubmissionMetadata` path the contract fixtures use.
 */

import { createHash } from "node:crypto";

import { ASSETS_PREFIX, METADATA_PATH, PIN_FORMAT, PIN_MANIFEST_PATH, PIN_VERSION } from "./format.js";
import type { PinFile } from "./backend.js";

/** Field names the product hashes today. Empty strings are omitted. */
export const HASHED_FIELD_KEYS = [
  "title",
  "summary",
  "description",
  "contract_address",
  "repository",
  "live",
  "video",
  "deck",
] as const;

export type HashedFieldKey = (typeof HASHED_FIELD_KEYS)[number];

export type CanonicalFields = Partial<Record<HashedFieldKey, string>>;

export interface AssetInput {
  /** Role such as logo, banner, deck. */
  role: string;
  bytes: Uint8Array;
  /** File extension without a dot, used in the pinned path. */
  extension: string;
  contentType?: string;
}

/**
 * Build the exact UTF-8 bytes that become the on-chain digest.
 *
 * Sorted keys, sparse object, no whitespace between tokens — the same shape
 * `JSON.stringify` produces for an object built from sorted entries.
 */
export function encodeCanonicalMetadata(fields: CanonicalFields): Uint8Array {
  const sparse = Object.fromEntries(
    Object.entries(fields)
      .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );

  return new TextEncoder().encode(JSON.stringify(sparse));
}

/** SHA-256 of canonical metadata bytes, as hex with no prefix. */
export function hashCanonicalMetadata(fields: CanonicalFields): string {
  return sha256Hex(encodeCanonicalMetadata(fields));
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Assemble the files that form one pinned directory.
 *
 * `metadata.json` is the hash input. `pin.json` names the assets and repeats
 * the digest so a reader can check the package without recomputing first.
 */
export function buildPinFiles(
  fields: CanonicalFields,
  assets: readonly AssetInput[] = [],
): { files: PinFile[]; contentSha256: string } {
  const metadata = encodeCanonicalMetadata(fields);
  const contentSha256 = sha256Hex(metadata);
  const assetPaths: Record<string, string> = {};
  const files: PinFile[] = [
    {
      path: METADATA_PATH,
      bytes: metadata,
      contentType: "application/json",
    },
  ];

  for (const asset of assets) {
    const path = `${ASSETS_PREFIX}${asset.role}.${asset.extension}`;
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

/** Parse sparse fields back out of a metadata.json body. */
export function parseCanonicalMetadata(bytes: Uint8Array): CanonicalFields {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("metadata.json must be a JSON object");
  }

  const fields: CanonicalFields = {};
  const body = parsed as Record<string, unknown>;

  for (const key of HASHED_FIELD_KEYS) {
    const value = body[key];
    if (typeof value === "string" && value.length > 0) {
      fields[key] = value;
    }
  }

  return fields;
}
