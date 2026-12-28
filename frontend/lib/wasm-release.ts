/**
 * The Wasm digests and release tag the proof page is willing to show.
 *
 * Kept next to the frontend so the page can import it without reaching outside
 * the Next app root. The canonical copy that CI publishes lives in
 * `docs/releases/current.json`; after a tag cut, both files must carry the same
 * hashes and the same tag, or the page would advertise a build nobody can
 * rebuild from the release assets.
 */

export interface WasmContractRelease {
  wasm_file: string;
  wasm_hash: string;
}

export interface WasmRelease {
  /** Git tag the digests belong to, or null before the first release cut. */
  release_tag: string | null;
  network: string;
  built_at: string | null;
  contracts: {
    "hackathon-core": WasmContractRelease;
    "prize-vault": WasmContractRelease;
  };
}

/**
 * Testnet digests from `docs/deployments.md`, until a tagged release replaces
 * them. The proof page treats a null tag as "not yet released" rather than as
 * a missing fact.
 */
export const WASM_RELEASE: WasmRelease = {
  release_tag: null,
  network: "testnet",
  built_at: null,
  contracts: {
    "hackathon-core": {
      wasm_file: "hackathon_core.wasm",
      wasm_hash: "4bf32e95b0758cc6af291bf4e91f86dba1bad8c7e81926479f6404af73c7ec1c",
    },
    "prize-vault": {
      wasm_file: "prize_vault.wasm",
      wasm_hash: "afc98888d9321be76160951ce072b52f08c7f3a6a0e29ee1ac9e3c0aa4783ffb",
    },
  },
};

/** The core Wasm hash the proof page prints, always present once recorded. */
export function coreWasmHash(release: WasmRelease = WASM_RELEASE): string {
  return release.contracts["hackathon-core"].wasm_hash;
}

/** A label for the tag, or null when no release has been cut yet. */
export function releaseTagLabel(release: WasmRelease = WASM_RELEASE): string | null {
  return release.release_tag;
}
