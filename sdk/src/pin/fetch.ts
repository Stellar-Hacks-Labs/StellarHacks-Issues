/**
 * Fetch pinned submission content through a public IPFS gateway.
 *
 * No StelHacks API. The only network the verifier needs for submission checks
 * is a gateway that can resolve `ipfs://` CIDs.
 */

import { parseIpfsUri } from "./backend.js";
import {
  isPinManifest,
  METADATA_PATH,
  PIN_MANIFEST_PATH,
  type PinManifest,
} from "./format.js";
import { parseCanonicalMetadata, sha256Hex, type CanonicalFields } from "./canonical.js";

export const DEFAULT_IPFS_GATEWAY = "https://ipfs.io/ipfs";

export interface FetchedPin {
  cid: string;
  metadata: CanonicalFields;
  metadataBytes: Uint8Array;
  contentSha256: string;
  manifest: PinManifest | null;
  gatewayUrl: string;
}

export type GatewayFetcher = (url: string) => Promise<Uint8Array>;

export function gatewayUrlFor(cid: string, path: string, gateway = DEFAULT_IPFS_GATEWAY): string {
  const base = gateway.replace(/\/$/, "");
  const cleanPath = path.replace(/^\//, "");
  return `${base}/${cid}/${cleanPath}`;
}

export function publicFetchUrl(uri: string, gateway = DEFAULT_IPFS_GATEWAY): string | null {
  const cid = parseIpfsUri(uri);
  if (cid === null) {
    return null;
  }
  return gatewayUrlFor(cid, METADATA_PATH, gateway);
}

/**
 * Load a pinned package from an `ipfs://` URI (or a bare CID).
 *
 * Prefers `pin.json` when present so asset paths are available, but only
 * `metadata.json` is required to recompute the digest.
 */
export async function fetchPinnedMetadata(
  uriOrCid: string,
  options: {
    gateway?: string;
    fetchBytes?: GatewayFetcher;
  } = {},
): Promise<FetchedPin> {
  const gateway = options.gateway ?? DEFAULT_IPFS_GATEWAY;
  const fetchBytes = options.fetchBytes ?? defaultFetchBytes;
  const cid = parseIpfsUri(uriOrCid) ?? uriOrCid.trim().replace(/^ipfs:\/\//, "").split("/")[0]!;

  if (cid.length === 0) {
    throw new Error("missing CID");
  }

  let manifest: PinManifest | null = null;

  try {
    const manifestBytes = await fetchBytes(gatewayUrlFor(cid, PIN_MANIFEST_PATH, gateway));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(manifestBytes));
    if (isPinManifest(parsed)) {
      manifest = parsed;
    }
  } catch {
    manifest = null;
  }

  const metadataPath = manifest?.metadata_path ?? METADATA_PATH;
  const metadataBytes = await fetchBytes(gatewayUrlFor(cid, metadataPath, gateway));
  const contentSha256 = sha256Hex(metadataBytes);
  const metadata = parseCanonicalMetadata(metadataBytes);

  return {
    cid,
    metadata,
    metadataBytes,
    contentSha256,
    manifest,
    gatewayUrl: gatewayUrlFor(cid, metadataPath, gateway),
  };
}

async function defaultFetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`gateway fetch failed: ${response.status} for ${url}`);
  }

  return new Uint8Array(await response.arrayBuffer());
}
