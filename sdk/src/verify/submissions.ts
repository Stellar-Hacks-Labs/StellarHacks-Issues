/**
 * Prove on-chain submission digests match independently pinned metadata.
 *
 * Fetches `metadata.json` from an IPFS gateway using the CID recorded in the
 * contract URI. No StelHacks API call is involved.
 */

import { parseIpfsUri } from "../pin/backend.js";
import { fetchPinnedMetadata, type GatewayFetcher } from "../pin/fetch.js";
import { compareCheck, type Check } from "./compare.js";

function normalizeHex(value: string): string {
  return value.trim().toLowerCase().replace(/^0x/, "");
}

export interface PublishedSubmission {
  team: number;
  track: string;
  uri: string;
  /** Hex digest published on chain. */
  metadataHash: string;
}

export interface SubmissionCheckOptions {
  gateway?: string;
  fetchBytes?: GatewayFetcher;
  /**
   * When true (default), submissions whose URI is not `ipfs://` are skipped
   * rather than failed — so hackathons pinned before this work still verify.
   */
  skipNonIpfs?: boolean;
}

export async function checkSubmissionHashes(
  submissions: readonly PublishedSubmission[],
  options: SubmissionCheckOptions = {},
): Promise<Check[]> {
  const skipNonIpfs = options.skipNonIpfs !== false;
  const checks: Check[] = [];

  for (const submission of submissions) {
    const name = `submission.hash.${submission.team}`;
    const cid = parseIpfsUri(submission.uri);

    if (cid === null) {
      if (!skipNonIpfs) {
        checks.push({
          name,
          ok: false,
          expected: submission.metadataHash,
          actual: submission.uri,
          detail: "submission URI is not ipfs:// so the digest cannot be checked independently",
        });
      }
      continue;
    }

    try {
      const pinned = await fetchPinnedMetadata(submission.uri, {
        gateway: options.gateway,
        fetchBytes: options.fetchBytes,
      });

      checks.push(
        compareCheck(name, pinned.contentSha256, normalizeHex(submission.metadataHash)),
      );
    } catch (error) {
      checks.push({
        name,
        ok: false,
        expected: normalizeHex(submission.metadataHash),
        actual: null,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return checks;
}
