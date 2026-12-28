import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { backend, remove, signUp, visitor, type TestUser } from "./roles.js";

/**
 * What each role can reach on `github_links`.
 *
 * Same shape as the wallet link tests: a client that could write here could
 * claim any login and pass every repository badge.
 */

let ada: TestUser;

beforeAll(async () => {
  ada = await signUp();
});

afterAll(async () => {
  await remove(ada);
});

describe("github links", () => {
  it("are readable by a signed out visitor", async () => {
    const { error } = await visitor().from("github_links").select("login").limit(1);

    expect(error).toBeNull();
  });

  it("cannot be claimed by a signed in client", async () => {
    const { error } = await ada.client.from("github_links").insert({
      github_id: "1",
      login: "ada",
      profile_id: ada.id,
    });

    expect(error?.code).toBe("42501");
  });

  it("can be written by the service role", async () => {
    const { error } = await backend().from("github_links").insert({
      github_id: "42",
      login: `user_${ada.id.replace(/-/g, "").slice(0, 8)}`,
      profile_id: ada.id,
    });

    expect(error).toBeNull();
  });
});
