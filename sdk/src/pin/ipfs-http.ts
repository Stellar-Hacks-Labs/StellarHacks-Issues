/**
 * Kubo-compatible IPFS HTTP API backend (`/api/v0/add`).
 *
 * Works against a local daemon or any host that speaks the same multipart
 * add endpoint. Files are wrapped in a directory so one CID addresses the
 * whole package.
 */

import { ipfsUri, type PinFile, type PinResult, type PinningBackend } from "./backend.js";

export interface IpfsHttpOptions {
  /** Base URL of the IPFS API, e.g. `http://127.0.0.1:5001`. */
  apiUrl: string;
  /** Optional Basic or Bearer authorization header value. */
  authorization?: string;
}

export class IpfsHttpPinningBackend implements PinningBackend {
  readonly id = "ipfs-http";

  constructor(private readonly options: IpfsHttpOptions) {}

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

    const endpoint = new URL("/api/v0/add", this.options.apiUrl);
    endpoint.searchParams.set("wrap-with-directory", "true");
    endpoint.searchParams.set("pin", "true");
    endpoint.searchParams.set("cid-version", "1");

    const headers: Record<string, string> = {};
    if (this.options.authorization !== undefined) {
      headers["Authorization"] = this.options.authorization;
    }

    const response = await fetch(endpoint, { method: "POST", headers, body });

    if (!response.ok) {
      throw new Error(`ipfs-http add failed: ${response.status} ${await response.text()}`);
    }

    const text = await response.text();
    const lines = text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    let cid: string | undefined;

    for (const line of lines) {
      const row = JSON.parse(line) as { Hash?: string; Name?: string };
      if (row.Name === "" || row.Name === undefined) {
        cid = row.Hash;
      }
    }

    if (cid === undefined) {
      const last = lines[lines.length - 1];
      if (last !== undefined) {
        cid = (JSON.parse(last) as { Hash?: string }).Hash;
      }
    }

    if (cid === undefined || cid.length === 0) {
      throw new Error("ipfs-http add returned no root CID");
    }

    return { cid, uri: ipfsUri(cid), backend: this.id };
  }
}
