import { describe, expect, it } from "vitest";

import {
  freezeRepositoryVerification,
  repositoryOf,
  verifyRepositoryControl,
  type GitHubAsk,
} from "../src/github-verification.js";
import { validateSubmission } from "../src/submission.js";
import { FieldRule } from "hackathon-core";
import { canonicalMetadata } from "./canonical.js";

function askFrom(routes: Record<string, { status: number; body?: unknown }>): GitHubAsk {
  return async (path) => {
    const hit = routes[path];

    if (hit === undefined) {
      throw new Error(`unexpected GitHub path ${path}`);
    }

    return { status: hit.status, body: hit.body ?? null };
  };
}

describe("parsing a repository URL", () => {
  it("reads owner and name from a github.com link", () => {
    expect(repositoryOf("https://github.com/example/lumen-split")).toEqual({
      owner: "example",
      name: "lumen-split",
    });
  });

  it("refuses anything that is not a github repository", () => {
    expect(repositoryOf("https://gitlab.com/example/lumen-split")).toBeNull();
    expect(repositoryOf("")).toBeNull();
  });
});

describe("repository ownership against linked logins", () => {
  it("verifies when the repository owner is a linked team login", async () => {
    const result = await verifyRepositoryControl(
      "https://github.com/example/lumen-split",
      ["Ada", "grace"],
      askFrom({
        "/repos/example/lumen-split": {
          status: 200,
          body: { owner: { login: "ada" } },
        },
      }),
      () => 1_700_000_000,
    );

    expect(result).toEqual({
      standing: "verified",
      matchedLogin: "ada",
      repository: { owner: "example", name: "lumen-split" },
      checkedAt: 1_700_000_000,
    });
  });

  it("verifies when a linked login is a collaborator", async () => {
    const result = await verifyRepositoryControl(
      "https://github.com/example/lumen-split",
      ["grace"],
      askFrom({
        "/repos/example/lumen-split": {
          status: 200,
          body: { owner: { login: "somebody-else" } },
        },
        "/repos/example/lumen-split/collaborators/grace": { status: 204 },
      }),
    );

    expect(result.standing).toBe("verified");
    expect(result.matchedLogin).toBe("grace");
  });

  it("stays unverified when nobody on the team matches", async () => {
    const result = await verifyRepositoryControl(
      "https://github.com/example/lumen-split",
      ["ada"],
      askFrom({
        "/repos/example/lumen-split": {
          status: 200,
          body: { owner: { login: "somebody-else" } },
        },
        "/repos/example/lumen-split/collaborators/ada": { status: 404 },
      }),
    );

    expect(result.standing).toBe("unverified");
    expect(result.matchedLogin).toBeNull();
  });

  it("reports unchecked when GitHub cannot answer", async () => {
    const result = await verifyRepositoryControl(
      "https://github.com/example/lumen-split",
      ["ada"],
      askFrom({
        "/repos/example/lumen-split": { status: 403, body: { message: "rate limit" } },
      }),
    );

    expect(result.standing).toBe("unchecked");
  });
});

describe("freeze-time re-check", () => {
  /**
   * The badge that lands in the hashed metadata has to be the freeze answer,
   * not whatever was true at the first submit. A team that linked GitHub after
   * submitting, or lost collaborator access before the deadline, must not keep
   * a stale bit under the digest the chain stores.
   */
  it("writes the freeze-time standing onto the metadata that will be hashed", async () => {
    const metadata = {
      ...canonicalMetadata(),
      repository_verified: false,
    };

    const frozen = await freezeRepositoryVerification(
      metadata,
      ["example"],
      askFrom({
        "/repos/example/lumen-split": {
          status: 200,
          body: { owner: { login: "example" } },
        },
      }),
      () => 1_700_000_100,
    );

    expect(frozen.metadata.repository_verified).toBe(true);
    expect(frozen.verification.standing).toBe("verified");
    expect(frozen.verification.checkedAt).toBe(1_700_000_100);
  });
});

describe("the constitution gate", () => {
  const requirements = {
    repository: FieldRule.Required,
    demo_video: FieldRule.Required,
    live_url: FieldRule.Optional,
    pitch_deck: FieldRule.Optional,
    deployed_contract: FieldRule.Optional,
    require_verified_repository: false,
  };

  it("accepts an unverified repository when the flag is off", () => {
    const metadata = { ...canonicalMetadata(), repository_verified: false };

    expect(validateSubmission(metadata, requirements)).toEqual([]);
  });

  it("refuses an unverified repository when the flag is frozen on", () => {
    const metadata = { ...canonicalMetadata(), repository_verified: false };

    expect(
      validateSubmission(metadata, { ...requirements, require_verified_repository: true }),
    ).toEqual(["repository_verified"]);
  });

  it("accepts a verified repository when the flag is frozen on", () => {
    const metadata = { ...canonicalMetadata(), repository_verified: true };

    expect(
      validateSubmission(metadata, { ...requirements, require_verified_repository: true }),
    ).toEqual([]);
  });
});
