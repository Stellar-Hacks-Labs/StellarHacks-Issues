import { describe, expect, it } from "vitest";

import {
  buildPinFiles,
  encodeCanonicalMetadata,
  hashCanonicalMetadata,
  parseCanonicalMetadata,
} from "../../src/pin/canonical.js";
import { METADATA_PATH, PIN_MANIFEST_PATH, isPinManifest } from "../../src/pin/format.js";
import { MemoryPinningBackend } from "../../src/pin/memory.js";
import { fetchPinnedMetadata } from "../../src/pin/fetch.js";
import { checkSubmissionHashes } from "../../src/verify/submissions.js";

describe("canonical pinned metadata", () => {
  it("hashes the same way as sorted JSON.stringify of sparse fields", () => {
    const fields = {
      title: "PayStream",
      repository: "https://github.com/example/pay",
      summary: "streaming payments",
    };

    const expected = encodeCanonicalMetadata(fields);
    expect(new TextDecoder().decode(expected)).toBe(
      JSON.stringify({
        repository: "https://github.com/example/pay",
        summary: "streaming payments",
        title: "PayStream",
      }),
    );

    expect(hashCanonicalMetadata(fields)).toHaveLength(64);
  });

  it("omits empty fields so optional additions do not move the digest", () => {
    const withEmpty = hashCanonicalMetadata({
      title: "A",
      summary: "",
      repository: "https://github.com/x/y",
    });
    const without = hashCanonicalMetadata({
      title: "A",
      repository: "https://github.com/x/y",
    });

    expect(withEmpty).toBe(without);
  });

  it("pins a directory and lets the verifier recompute the digest from it", async () => {
    const fields = {
      title: "PayStream",
      description: "A streaming payments demo on Stellar.",
      repository: "https://github.com/example/pay",
    };
    const digest = hashCanonicalMetadata(fields);
    const { files, contentSha256 } = buildPinFiles(fields, [
      {
        role: "logo",
        extension: "png",
        bytes: new Uint8Array([137, 80, 78, 71]),
        contentType: "image/png",
      },
    ]);

    expect(contentSha256).toBe(digest);

    const backend = new MemoryPinningBackend();
    const pinned = await backend.pin(files);

    const manifestBytes = backend.get(pinned.cid, PIN_MANIFEST_PATH)!;
    const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
    expect(isPinManifest(manifest)).toBe(true);
    expect(manifest.content_sha256).toBe(digest);
    expect(manifest.assets.logo).toBe("assets/logo.png");

    const fetched = await fetchPinnedMetadata(pinned.uri, {
      fetchBytes: async (url) => {
        const path = url.split(`/ipfs/${pinned.cid}/`)[1];
        const bytes = backend.get(pinned.cid, path!);
        if (bytes === undefined) {
          throw new Error(`missing ${path}`);
        }
        return bytes;
      },
    });

    expect(fetched.contentSha256).toBe(digest);
    expect(parseCanonicalMetadata(fetched.metadataBytes)).toEqual(fields);
    expect(backend.get(pinned.cid, METADATA_PATH)).toEqual(fetched.metadataBytes);

    const checks = await checkSubmissionHashes(
      [
        {
          team: 1,
          track: "payments",
          uri: pinned.uri,
          metadataHash: digest,
        },
      ],
      {
        fetchBytes: async (url) => {
          const path = url.split(`/ipfs/${pinned.cid}/`)[1];
          return backend.get(pinned.cid, path!)!;
        },
      },
    );

    expect(checks).toEqual([
      expect.objectContaining({ name: "submission.hash.1", ok: true }),
    ]);
  });

  it("fails the check when the pinned bytes disagree with the published digest", async () => {
    const backend = new MemoryPinningBackend();
    const { files } = buildPinFiles({ title: "Honest" });
    const pinned = await backend.pin(files);

    const checks = await checkSubmissionHashes(
      [
        {
          team: 2,
          track: "payments",
          uri: pinned.uri,
          metadataHash: "00".repeat(32),
        },
      ],
      {
        fetchBytes: async (url) => {
          const path = url.split(`/ipfs/${pinned.cid}/`)[1];
          return backend.get(pinned.cid, path!)!;
        },
      },
    );

    expect(checks[0]?.ok).toBe(false);
    expect(checks[0]?.name).toBe("submission.hash.2");
  });
});
