/**
 * On-disk layout of a pinned submission package.
 *
 * The package is an IPFS directory. `metadata.json` holds exactly the bytes
 * that were SHA-256'd for the on-chain digest. Assets sit beside it so a
 * stranger can fetch the write-up and the pictures from the same CID without
 * talking to StelHacks.
 */

export const PIN_FORMAT = "stelhacks-pinned-metadata" as const;

export const PIN_VERSION = 1 as const;

export const METADATA_PATH = "metadata.json" as const;

export const PIN_MANIFEST_PATH = "pin.json" as const;

export const ASSETS_PREFIX = "assets/" as const;

export interface PinManifest {
  format: typeof PIN_FORMAT;
  version: typeof PIN_VERSION;
  /** Path inside the directory whose bytes were hashed for the chain digest. */
  metadata_path: typeof METADATA_PATH;
  /** SHA-256 hex of metadata.json, same digest the contract stores. */
  content_sha256: string;
  /** Relative paths of pinned assets, keyed by role. */
  assets: Record<string, string>;
}

export function isPinManifest(value: unknown): value is PinManifest {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const row = value as Record<string, unknown>;

  return (
    row.format === PIN_FORMAT &&
    row.version === PIN_VERSION &&
    row.metadata_path === METADATA_PATH &&
    typeof row.content_sha256 === "string" &&
    row.assets !== null &&
    typeof row.assets === "object"
  );
}
