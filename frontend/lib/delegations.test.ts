import { describe, expect, it } from "vitest";

import { delegationsOf } from "./delegations";

describe("delegation listing", () => {
  it("returns an empty list when the deployment has no RPC configured", async () => {
    expect(await delegationsOf("C")).toEqual([]);
  });
});
