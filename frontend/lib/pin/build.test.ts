import { describe, expect, it } from "vitest";

import { buildPinFiles, encodeCanonicalMetadata, sha256Hex } from "./build";
import { hashedFieldsFrom } from "./fields";

describe("pinned metadata package", () => {
  it("matches the browser sorted-JSON digest", () => {
    const fields = hashedFieldsFrom({
      title: "PayStream",
      summary: "streaming",
      repository: "https://github.com/example/pay",
      description: "",
    });

    const bytes = encodeCanonicalMetadata(fields);
    expect(new TextDecoder().decode(bytes)).toBe(
      JSON.stringify({
        repository: "https://github.com/example/pay",
        summary: "streaming",
        title: "PayStream",
      }),
    );

    const { files, contentSha256 } = buildPinFiles(fields);
    expect(contentSha256).toBe(sha256Hex(bytes));
    expect(files.some((file) => file.path === "metadata.json")).toBe(true);
    expect(files.some((file) => file.path === "pin.json")).toBe(true);
  });
});
