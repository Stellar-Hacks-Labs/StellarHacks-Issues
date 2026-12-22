/**
 * Build a pinning backend from a small config object or environment variables.
 */

import type { PinningBackend } from "./backend.js";
import { IpfsHttpPinningBackend } from "./ipfs-http.js";
import { MemoryPinningBackend } from "./memory.js";
import { Web3StoragePinningBackend } from "./web3-storage.js";

export type PinningBackendId = "memory" | "ipfs-http" | "web3-storage";

export interface PinningConfig {
  backend: PinningBackendId;
  ipfsApiUrl?: string;
  ipfsAuthorization?: string;
  web3StorageToken?: string;
  web3StorageUploadUrl?: string;
}

export function createPinningBackend(config: PinningConfig): PinningBackend {
  switch (config.backend) {
    case "memory":
      return new MemoryPinningBackend();
    case "ipfs-http": {
      const apiUrl = config.ipfsApiUrl ?? "http://127.0.0.1:5001";
      return new IpfsHttpPinningBackend({
        apiUrl,
        authorization: config.ipfsAuthorization,
      });
    }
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

/**
 * Read pinning config from process environment.
 *
 * `PINNING_BACKEND` selects the implementation. Absent means memory, so local
 * tests and dry runs never call a paid API by accident.
 */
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
