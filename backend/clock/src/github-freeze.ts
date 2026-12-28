/**
 * Re-check repository ownership badges when submissions freeze.
 *
 * At the deadline the standing that was true at first submit may no longer be
 * true: a collaborator may have been removed, or a team may have linked GitHub
 * late. This module asks GitHub again for every open project, writes the
 * standing onto the projects row, and returns the metadata-shaped boolean that
 * belongs inside the hashed submission so a freeze job can revise digests.
 */

import {
  freezeRepositoryVerification,
  githubAsk,
  type GitHubAsk,
  type VerificationResult,
} from "@stelhacks/sdk";

export interface ProjectRow {
  contract_id: string;
  team_id: number;
  repository_url: string | null;
  /** Profile ids of the team members whose linked logins should count. */
  member_profile_ids: string[];
  /** Linked GitHub logins already resolved for those members. */
  linked_logins: string[];
}

export interface FreezeUpdate {
  contract_id: string;
  team_id: number;
  repository_verified: boolean;
  repository_verified_login: string | null;
  repository_verified_at: string;
  verification: VerificationResult;
}

export async function freezeProjectBadges(
  projects: readonly ProjectRow[],
  ask: GitHubAsk = githubAsk(process.env["GITHUB_TOKEN"] ?? process.env["GITHUB_API_TOKEN"]),
  now = (): number => Math.floor(Date.now() / 1000),
): Promise<FreezeUpdate[]> {
  const updates: FreezeUpdate[] = [];

  for (const project of projects) {
    const url = project.repository_url?.trim() ?? "";

    if (url.length === 0) {
      updates.push({
        contract_id: project.contract_id,
        team_id: project.team_id,
        repository_verified: false,
        repository_verified_login: null,
        repository_verified_at: new Date(now() * 1000).toISOString(),
        verification: {
          standing: "unverified",
          matchedLogin: null,
          repository: null,
          checkedAt: now(),
        },
      });
      continue;
    }

    const { verification } = await freezeRepositoryVerification(
      { repository_url: url, repository_verified: false },
      project.linked_logins,
      ask,
      now,
    );

    updates.push({
      contract_id: project.contract_id,
      team_id: project.team_id,
      repository_verified: verification.standing === "verified",
      repository_verified_login: verification.matchedLogin,
      repository_verified_at: new Date(verification.checkedAt * 1000).toISOString(),
      verification,
    });
  }

  return updates;
}
