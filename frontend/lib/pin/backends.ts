/**
 * Frontend copies of the pluggable pinning backends.
 *
 * Kept here rather than imported from the SDK package so the Next route does
 * not need a workspace link to `@stelhacks/sdk` at runtime. Behaviour matches
 * `sdk/src/pin/`.
 */

import { createHash } from "node:crypto";

import type { PinFile } from "./build";
import type { PinResult } from "./supabase-backend";

export interface PinningBackend {
  readonly id: string;
  pin(files: readonly PinFile[]): Promise<PinResult>;
}

export type PinningBackendId = "memory" | "ipfs-http" | "web3-storage";

export interface PinningConfig {
  backend: PinningBackendId;
  ipfsApiUrl?: string;
  ipfsAuthorization?: string;
  web3StorageToken?: string;
  web3StorageUploadUrl?: string;
}

export function pinningConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): PinningConfig {
  const raw = (env["PINNING_BACKEND"] ?? "memory").trim().toLowerCase();
  const backend: PinningBackendId =
    raw === "ipfs-http" || raw === "web3-storage" || raw === "memory" ? raw : "memory";

  return {
    backend,
    ipfsApiUrl: env["IPFS_API_URL"],
    ipfsAuthorization: env["IPFS_API_AUTHORIZATION"],
    web3StorageToken: env["WEB3_STORAGE_TOKEN"] ?? env["STORACHA_TOKEN"],
    web3StorageUploadUrl: env["WEB3_STORAGE_UPLOAD_URL"],
  };
}

export function createPinningBackend(config: PinningConfig): PinningBackend {
  switch (config.backend) {
    case "memory":
      return new MemoryPinningBackend();
    case "ipfs-http":
      return new IpfsHttpPinningBackend({
        apiUrl: config.ipfsApiUrl ?? "http://127.0.0.1:5001",
        authorization: config.ipfsAuthorization,
      });
    case "web3-storage": {
      const token = config.web3StorageToken;
      if (token === undefined || token.length === 0) {
        throw new Error("web3-storage backend needs a token");
      }
      return new Web3StoragePinningBackend({
        token,
        uploadUrl: config.web3StorageUploadUrl,
      });
    }
    default: {
      const exhaustive: never = config.backend;
      throw new Error(`unknown pinning backend ${String(exhaustive)}`);
    }
  }
}

class MemoryPinningBackend implements PinningBackend {
  readonly id = "memory";

  async pin(files: readonly PinFile[]): Promise<PinResult> {
    const hash = createHash("sha256");
    for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
      hash.update(file.path);
      hash.update(file.bytes);
    }
    const cid = `bafymemory${hash.digest("hex").slice(0, 46)}`;
    return { cid, uri: `ipfs://${cid}`, backend: this.id };
  }
}

class IpfsHttpPinningBackend implements PinningBackend {
  readonly id = "ipfs-http";

  constructor(private readonly options: { apiUrl: string; authorization?: string }) {}

  async pin(files: readonly PinFile[]): Promise<PinResult> {
    const body = new FormData();
    for (const file of files) {
      body.append(
        "file",
        new Blob([file.bytes.slice()], {
          type: file.contentType ?? "application/octet-stream",
        }),
        file.path,
      );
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
      throw new Error(`ipfs-http add failed: ${response.status}`);
    }

    const lines = (await response.text())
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
    if (cid === undefined && lines.length > 0) {
      cid = (JSON.parse(lines[lines.length - 1]!) as { Hash?: string }).Hash;
    }
    if (cid === undefined || cid.length === 0) {
      throw new Error("ipfs-http add returned no root CID");
    }

    return { cid, uri: `ipfs://${cid}`, backend: this.id };
  }
}

class Web3StoragePinningBackend implements PinningBackend {
  readonly id = "web3-storage";

  constructor(private readonly options: { token: string; uploadUrl?: string }) {}

  async pin(files: readonly PinFile[]): Promise<PinResult> {
    const body = new FormData();
    for (const file of files) {
      body.append(
        "file",
        new Blob([file.bytes.slice()], {
          type: file.contentType ?? "application/octet-stream",
        }),
        file.path,
      );
    }

    const response = await fetch(this.options.uploadUrl ?? "https://api.web3.storage/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.options.token}` },
      body,
    });

    if (!response.ok) {
      throw new Error(`web3-storage upload failed: ${response.status}`);
    }

    const payload = (await response.json()) as { cid?: string; Hash?: string };
    const cid = payload.cid ?? payload.Hash;
    if (cid === undefined || cid.length === 0) {
      throw new Error("web3-storage upload returned no CID");
    }

    return { cid, uri: `ipfs://${cid}`, backend: this.id };
  }
}
