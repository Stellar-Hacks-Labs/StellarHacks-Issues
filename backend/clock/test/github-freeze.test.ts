import { describe, expect, it } from "vitest";

import { freezeProjectBadges } from "../src/github-freeze.js";
import type { GitHubAsk } from "@stelhacks/sdk";

function askFrom(routes: Record<string, { status: number; body?: unknown }>): GitHubAsk {
  return async (path) => {
    const hit = routes[path];

    if (hit === undefined) {
      throw new Error(`unexpected GitHub path ${path}`);
    }

    return { status: hit.status, body: hit.body ?? null };
  };
}

describe("freeze-time repository badge re-check", () => {
  it("writes a verified standing when a linked login owns the repository", async () => {
    const [update] = await freezeProjectBadges(
      [
        {
          contract_id: "C…",
          team_id: 1,
          repository_url: "https://github.com/example/lumen-split",
          member_profile_ids: ["ada"],
          linked_logins: ["example"],
        },
      ],
      askFrom({
        "/repos/example/lumen-split": {
          status: 200,
          body: { owner: { login: "example" } },
        },
      }),
      () => 1_700_000_200,
    );

    expect(update?.repository_verified).toBe(true);
    expect(update?.repository_verified_login).toBe("example");
    expect(update?.verification.checkedAt).toBe(1_700_000_200);
  });

  it("clears the badge when the team no longer controls the repository", async () => {
    const [update] = await freezeProjectBadges(
      [
        {
          contract_id: "C…",
          team_id: 2,
          repository_url: "https://github.com/example/lumen-split",
          member_profile_ids: ["ada"],
          linked_logins: ["ada"],
        },
      ],
      askFrom({
        "/repos/example/lumen-split": {
          status: 200,
          body: { owner: { login: "somebody-else" } },
        },
        "/repos/example/lumen-split/collaborators/ada": { status: 404 },
      }),
    );

    expect(update?.repository_verified).toBe(false);
    expect(update?.repository_verified_login).toBeNull();
  });
});
