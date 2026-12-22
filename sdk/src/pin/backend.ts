/**
 * Pluggable pinning backends.
 *
 * The product pins to whatever implementation the operator configures. Tests
 * use the in-memory backend; production can use a Kubo HTTP API or a
 * web3.storage / Storacha token. The rest of the stack only sees a CID.
 */

export interface PinFile {
  /** Path inside the pinned directory, using forward slashes. */
  path: string;
  bytes: Uint8Array;
  contentType?: string;
}

export interface PinResult {
  /** Root CID of the pinned directory (no ipfs:// prefix). */
  cid: string;
  /** `ipfs://<cid>` for writing into the contract URI field. */
  uri: string;
  /** Backend id that produced the pin. */
  backend: string;
}

export interface PinningBackend {
  readonly id: string;
  pin(files: readonly PinFile[]): Promise<PinResult>;
}

export function ipfsUri(cid: string): string {
  const trimmed = cid.trim().replace(/^ipfs:\/\//, "").replace(/\/$/, "");
  if (trimmed.length === 0) {
    throw new Error("CID is empty");
  }
  return `ipfs://${trimmed}`;
}

export function parseIpfsUri(uri: string): string | null {
  const trimmed = uri.trim();
  if (!trimmed.startsWith("ipfs://")) {
    return null;
  }

  const rest = trimmed.slice("ipfs://".length).replace(/^ipfs\//, "");
  const cid = rest.split("/")[0] ?? "";
  return cid.length > 0 ? cid : null;
}
