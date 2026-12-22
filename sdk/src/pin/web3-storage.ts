/**
 * web3.storage / Storacha HTTP upload backend.
 *
 * Uploads a CAR-free multipart payload to the classic upload endpoint. Newer
 * Storacha w3up flows can be swapped in behind the same `PinningBackend`
 * interface without touching callers.
 */

import { ipfsUri, type PinFile, type PinResult, type PinningBackend } from "./backend.js";

export interface Web3StorageOptions {
  token: string;
  /** Defaults to the public web3.storage upload API. */
  uploadUrl?: string;
}

export class Web3StoragePinningBackend implements PinningBackend {
  readonly id = "web3-storage";

  constructor(private readonly options: Web3StorageOptions) {}

  async pin(files: readonly PinFile[]): Promise<PinResult> {
    if (files.length === 0) {
      throw new Error("nothing to pin");
    }

    const body = new FormData();

    for (const file of files) {
      const blob = new Blob([file.bytes.slice()], {
        type: file.contentType ?? "application/octet-stream",
      });
      body.append("file", blob, file.path);
    }

    const uploadUrl = this.options.uploadUrl ?? "https://api.web3.storage/upload";
    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.options.token}`,
      },
      body,
    });

    if (!response.ok) {
      throw new Error(`web3-storage upload failed: ${response.status} ${await response.text()}`);
    }

    const payload = (await response.json()) as { cid?: string; Hash?: string };
    const cid = payload.cid ?? payload.Hash;

    if (cid === undefined || cid.length === 0) {
      throw new Error("web3-storage upload returned no CID");
    }

    return { cid, uri: ipfsUri(cid), backend: this.id };
  }
}
