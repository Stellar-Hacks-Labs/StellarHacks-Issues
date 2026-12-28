/**
 * Backfill pinned metadata packages for existing testnet hackathons.
 *
 * Reads `projects` rows that still lack a `content_cid`, builds the canonical
 * metadata JSON from the stored write-up, pins through the configured backend,
 * and writes the CID back. Does not revise on-chain URIs — that needs a wallet
 * per team. After backfill, the proof page can still show the fetch URL from
 * the projects row, and the verifier can check digests when the URI is later
 * updated to `ipfs://`.
 *
 * Usage:
 *   node --experimental-strip-types scripts/backfill-pins.mts [--contract C...] [--dry-run]
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (and a
 * pinning backend — defaults to the public `pins` bucket).
 */

import { hashedFieldsFrom } from "../lib/pin/fields.ts";
import { pinSubmission, publicMetadataUrl } from "../lib/pin/server.ts";

const url = process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
const serviceRole = process.env["SUPABASE_SERVICE_ROLE_KEY"];

if (url === undefined || serviceRole === undefined) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const contractFlag = args.indexOf("--contract");
const onlyContract = contractFlag >= 0 ? args[contractFlag + 1] : undefined;

const headers = {
  apikey: serviceRole,
  Authorization: `Bearer ${serviceRole}`,
  "Content-Type": "application/json",
};

let query = `${url}/rest/v1/projects?select=contract_id,team_id,title,summary,description,contract_address,repository_url,live_url,demo_video_url,pitch_deck_url,logo_url,banner_url,content_cid&content_cid=is.null`;
if (onlyContract !== undefined) {
  query += `&contract_id=eq.${encodeURIComponent(onlyContract)}`;
}

const listed = await fetch(query, { headers });
if (!listed.ok) {
  throw new Error(`list projects failed: ${listed.status} ${await listed.text()}`);
}

const rows = (await listed.json()) as Record<string, unknown>[];
console.log(`candidates: ${rows.length}${dryRun ? " (dry-run)" : ""}`);

let pinned = 0;
let failed = 0;

for (const row of rows) {
  const contractId = String(row["contract_id"] ?? "");
  const teamId = Number(row["team_id"]);
  const fields = hashedFieldsFrom({
    title: String(row["title"] ?? ""),
    summary: text(row["summary"]),
    description: text(row["description"]),
    contract_address: text(row["contract_address"]),
    repository: text(row["repository_url"]),
    live: text(row["live_url"]),
    video: text(row["demo_video_url"]),
    deck: text(row["pitch_deck_url"]),
  });

  if (fields.title === undefined) {
    console.log(`skip ${contractId} team ${teamId}: no title`);
    continue;
  }

  const assets = await loadAssets({
    logo: text(row["logo_url"]),
    banner: text(row["banner_url"]),
    deck: text(row["pitch_deck_url"]),
  });

  if (dryRun) {
    console.log(`would pin ${contractId} team ${teamId} (${Object.keys(fields).join(",")})`);
    pinned += 1;
    continue;
  }

  try {
    const result = await pinSubmission({ fields, assets });
    const updated = await fetch(
      `${url}/rest/v1/projects?contract_id=eq.${encodeURIComponent(contractId)}&team_id=eq.${teamId}`,
      {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({ content_cid: result.cid }),
      },
    );

    if (!updated.ok) {
      throw new Error(`update failed: ${updated.status} ${await updated.text()}`);
    }

    console.log(
      `pinned ${contractId} team ${teamId} → ${result.cid} (${result.backend}) ${publicMetadataUrl(result.cid) ?? ""}`,
    );
    pinned += 1;
  } catch (error) {
    failed += 1;
    console.error(
      `failed ${contractId} team ${teamId}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

console.log(`done: pinned=${pinned} failed=${failed}`);

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

async function loadAssets(urls: {
  logo?: string;
  banner?: string;
  deck?: string;
}): Promise<{ role: string; bytes: Uint8Array; extension: string; contentType?: string }[]> {
  const assets: { role: string; bytes: Uint8Array; extension: string; contentType?: string }[] = [];

  for (const [role, href] of Object.entries(urls)) {
    if (href === undefined || !href.startsWith("http")) {
      continue;
    }
    try {
      const response = await fetch(href);
      if (!response.ok) {
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const contentType = response.headers.get("content-type") ?? undefined;
      assets.push({
        role,
        bytes,
        extension: contentType?.includes("pdf")
          ? "pdf"
          : contentType?.includes("png")
            ? "png"
            : contentType?.includes("webp")
              ? "webp"
              : contentType?.includes("jpeg") || contentType?.includes("jpg")
                ? "jpg"
                : "bin",
        contentType,
      });
    } catch {
      // best-effort
    }
  }

  return assets;
}
