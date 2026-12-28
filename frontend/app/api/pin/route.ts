import { NextResponse } from "next/server";

import { hashedFieldsFrom } from "../../../lib/pin/fields";
import { pinSubmission, publicMetadataUrl } from "../../../lib/pin/server";
import { currentUser } from "../../../lib/supabase/server";
import { signedByOrganizer } from "../../../lib/organizer";

/**
 * Pin canonical submission metadata (and optional assets) at freeze time.
 *
 * Called from the submit form before `submit_project` so the on-chain URI can
 * be an `ipfs://` CID. The digest is recomputed here and returned so the
 * browser can confirm it matches what it is about to send to the contract.
 */

interface Body {
  contract: string;
  teamId: number;
  title: string;
  summary?: string;
  description?: string;
  contract_address?: string;
  repository?: string;
  live?: string;
  video?: string;
  deck?: string;
  logo_url?: string;
  banner_url?: string;
  pitch_deck_url?: string;
  signature: string;
  issuedAt: number;
}

export async function POST(request: Request) {
  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  let body: Body;

  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "unreadable" }, { status: 400 });
  }

  const members = await membersOf(body.contract, Number(body.teamId));

  if (members === null) {
    return NextResponse.json({ error: "no such team" }, { status: 404 });
  }

  const proved = await Promise.all(
    members.map((member) =>
      signedByOrganizer({
        organizer: member,
        contract: body.contract,
        account: user.id,
        issuedAt: Number(body.issuedAt),
        signature: String(body.signature ?? ""),
        purpose: "team",
      }),
    ),
  );

  if (!proved.some(Boolean)) {
    return NextResponse.json({ error: "not on this team" }, { status: 403 });
  }

  const fields = hashedFieldsFrom({
    title: body.title,
    summary: body.summary,
    description: body.description,
    contract_address: body.contract_address,
    repository: body.repository,
    live: body.live,
    video: body.video,
    deck: body.deck,
  });

  if (fields.title === undefined) {
    return NextResponse.json({ error: "a title is required" }, { status: 400 });
  }

  const assets = await loadAssets({
    logo: body.logo_url,
    banner: body.banner_url,
    deck: body.pitch_deck_url ?? body.deck,
  });

  try {
    const pinned = await pinSubmission({ fields, assets });

    return NextResponse.json({
      cid: pinned.cid,
      uri: pinned.uri,
      backend: pinned.backend,
      contentSha256: pinned.contentSha256,
      fetchUrl: publicMetadataUrl(pinned.cid),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message.slice(0, 200) }, { status: 502 });
  }
}

async function loadAssets(urls: {
  logo?: string;
  banner?: string;
  deck?: string;
}): Promise<{ role: string; bytes: Uint8Array; extension: string; contentType?: string }[]> {
  const assets: { role: string; bytes: Uint8Array; extension: string; contentType?: string }[] = [];

  for (const [role, url] of Object.entries(urls)) {
    if (typeof url !== "string" || url.trim().length === 0 || !url.startsWith("http")) {
      continue;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const contentType = response.headers.get("content-type") ?? undefined;
      assets.push({
        role,
        bytes,
        extension: extensionFor(contentType, url),
        contentType,
      });
    } catch {
      // Asset fetch is best-effort; the text metadata is what the digest covers.
    }
  }

  return assets;
}

function extensionFor(contentType: string | undefined, url: string): string {
  if (contentType?.includes("png")) {
    return "png";
  }
  if (contentType?.includes("jpeg") || contentType?.includes("jpg")) {
    return "jpg";
  }
  if (contentType?.includes("webp")) {
    return "webp";
  }
  if (contentType?.includes("pdf")) {
    return "pdf";
  }

  const path = url.split("?")[0] ?? url;
  const dot = path.lastIndexOf(".");
  if (dot > 0 && path.length - dot <= 5) {
    return path.slice(dot + 1).toLowerCase();
  }

  return "bin";
}

async function membersOf(contractId: string, teamId: number): Promise<string[] | null> {
  const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
  const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

  if (rpcUrl === undefined || passphrase === undefined) {
    return null;
  }

  try {
    const [{ Account, Contract, TransactionBuilder, BASE_FEE, nativeToScVal, scValToNative }, rpc] =
      await Promise.all([
        import("@stellar/stellar-sdk/base"),
        import("@stellar/stellar-sdk/rpc"),
      ]);

    const server = new rpc.Server(rpcUrl);
    const contract = new Contract(contractId);
    const nobody = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
    const tx = new TransactionBuilder(nobody, { fee: BASE_FEE, networkPassphrase: passphrase })
      .addOperation(contract.call("team_by_id", nativeToScVal(teamId, { type: "u32" })))
      .setTimeout(30)
      .build();

    const simulated = await server.simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
      return null;
    }

    const team = scValToNative(simulated.result.retval) as { members?: unknown };
    if (!Array.isArray(team.members)) {
      return null;
    }

    return team.members.map(String);
  } catch {
    return null;
  }
}
