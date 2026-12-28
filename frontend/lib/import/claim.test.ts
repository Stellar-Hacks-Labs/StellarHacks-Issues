import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { decideClaim } from "./claim";
import { parseDoraHacks } from "./dorahacks";
import { verifiedGithubLogin } from "./github";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

describe("claiming an imported DoraHacks entry", () => {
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
    const archive = parseDoraHacks({
      sourceUrl: "https://dorahacks.io/hackathon/stellar-meridian",
      body: readFileSync(join(fixtures, "hackathon.json"), "utf8"),
    });
    const members = archive.projects[0]!.members;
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
        members: [{ handle: "ada", github: "ada-lovelace" }],
      }),
    ).toEqual({ ok: false, reason: "unverified-github" });
  });

  it("refuses a claim whose GitHub login is not on the imported team", () => {
    expect(
      decideClaim({
        signedIn: true,
        verifiedGithub: "someone-else",
        members: [{ handle: "ada", github: "ada-lovelace" }],
      }),
    ).toEqual({ ok: false, reason: "no-match" });
  });
});
