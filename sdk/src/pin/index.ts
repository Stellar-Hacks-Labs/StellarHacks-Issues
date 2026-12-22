/**
 * Pin submission metadata to IPFS-compatible storage and re-read it later.
 */

export {
  PIN_FORMAT,
  PIN_VERSION,
  METADATA_PATH,
  PIN_MANIFEST_PATH,
  ASSETS_PREFIX,
  isPinManifest,
  type PinManifest,
} from "./format.js";

export {
  HASHED_FIELD_KEYS,
  encodeCanonicalMetadata,
  hashCanonicalMetadata,
  buildPinFiles,
  parseCanonicalMetadata,
  sha256Hex,
  type HashedFieldKey,
  type CanonicalFields,
  type AssetInput,
} from "./canonical.js";

export {
  ipfsUri,
  parseIpfsUri,
  type PinFile,
  type PinResult,
  type PinningBackend,
} from "./backend.js";

export { MemoryPinningBackend } from "./memory.js";
export { IpfsHttpPinningBackend, type IpfsHttpOptions } from "./ipfs-http.js";
export { Web3StoragePinningBackend, type Web3StorageOptions } from "./web3-storage.js";

export {
  createPinningBackend,
  pinningConfigFromEnv,
  type PinningBackendId,
  type PinningConfig,
} from "./create.js";

export {
  DEFAULT_IPFS_GATEWAY,
  fetchPinnedMetadata,
  gatewayUrlFor,
  publicFetchUrl,
  type FetchedPin,
  type GatewayFetcher,
} from "./fetch.js";
