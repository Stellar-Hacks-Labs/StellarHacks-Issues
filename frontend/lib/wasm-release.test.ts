import { describe, expect, it } from "vitest";

import { WASM_RELEASE, coreWasmHash, releaseTagLabel } from "./wasm-release";

describe("wasm release record", () => {
  it("exposes a 64-character hex digest for the core contract", () => {
    expect(coreWasmHash()).toMatch(/^[0-9a-f]{64}$/);
    expect(coreWasmHash()).toBe(WASM_RELEASE.contracts["hackathon-core"].wasm_hash);
  });

  it("treats a null tag as not yet released", () => {
    expect(releaseTagLabel({ ...WASM_RELEASE, release_tag: null })).toBeNull();
    expect(releaseTagLabel({ ...WASM_RELEASE, release_tag: "v0.1.0" })).toBe("v0.1.0");
  });

  it("keeps both contracts under the same release record", () => {
    expect(WASM_RELEASE.contracts["prize-vault"].wasm_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
