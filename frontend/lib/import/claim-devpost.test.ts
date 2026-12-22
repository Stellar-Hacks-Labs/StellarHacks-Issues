import { describe, expect, it } from "vitest";

import { decideClaim } from "./claim.ts";
import { verifiedGithubLogin } from "./github.ts";

const members = [
  { handle: "ada", github: "ada-lovelace" },
  { handle: "lin", github: "lin-archive" },
];

describe("claiming an imported entry", () => {
  it("reads the GitHub login from the session identity, not from a typed profile field", () => {
    expect(
      verifiedGithubLogin({
        identities: [{ provider: "github", identity_data: { user_name: "ada-lovelace" } }],
      }),
    ).toBe("ada-lovelace");

    expect(
      verifiedGithubLogin({
        identities: [{ provider: "google", identity_data: { email: "ada@example.org" } }],
      }),
    ).toBeNull();
  });

  it("lets a builder claim after the linked GitHub account matches a published handle", () => {
    const decision = decideClaim({
      signedIn: true,
      verifiedGithub: "Ada-Lovelace",
      members,
    });

    expect(decision).toEqual({
      ok: true,
      github: "Ada-Lovelace",
      member: members[0],
    });
  });

  it("refuses a claim when GitHub was never verified on the account", () => {
    expect(
      decideClaim({
        signedIn: true,
        verifiedGithub: null,
        members,
      }),
    ).toEqual({ ok: false, reason: "unverified-github" });
  });

  it("refuses a claim whose GitHub login is not on the imported team", () => {
    expect(
      decideClaim({
        signedIn: true,
        verifiedGithub: "someone-else",
        members,
      }),
    ).toEqual({ ok: false, reason: "no-match" });
  });
});
