/**
 * In-memory pinning backend for tests and offline dry runs.
 *
 * Stores directory contents under a deterministic fake CID derived from the
 * content digest so the suite never needs a live IPFS node. The CID is not a
 * real CIDv1; verifiers that fetch through this backend go via the same map.
 */

import { createHash } from "node:crypto";

import { ipfsUri, type PinFile, type PinResult, type PinningBackend } from "./backend.js";

export class MemoryPinningBackend implements PinningBackend {
  readonly id = "memory";

  /** Root CID → path → bytes. */
  readonly store = new Map<string, Map<string, Uint8Array>>();

  async pin(files: readonly PinFile[]): Promise<PinResult> {
    if (files.length === 0) {
      throw new Error("nothing to pin");
    }

    const hash = createHash("sha256");
    const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));

    for (const file of sorted) {
      hash.update(file.path);
      hash.update(file.bytes);
    }

    const cid = `bafymemory${hash.digest("hex").slice(0, 46)}`;
    const directory = new Map<string, Uint8Array>();

    for (const file of files) {
      directory.set(file.path, file.bytes);
    }

    this.store.set(cid, directory);

    return { cid, uri: ipfsUri(cid), backend: this.id };
  }

  get(cid: string, path: string): Uint8Array | undefined {
    return this.store.get(cid)?.get(path);
  }
}
