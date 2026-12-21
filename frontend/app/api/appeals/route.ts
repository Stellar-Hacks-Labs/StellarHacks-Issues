import { Keypair, StrKey } from "@stellar/stellar-sdk/base";
import { canonicalManifest, evidenceLinks, isAppealOpen, MAX_APPEAL_BYTES, MAX_APPEAL_FILES, responseChallenge, sha256, type AppealManifest } from "../../../lib/appeal-material";
import { appealStore, caseRoles, casesOf, linkedAppealWallets } from "../../../lib/appeals-server";
import { rulesFor } from "../../../lib/rules";

export async function POST(request: Request) {
  if (request.headers.get("Origin") !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const wallets = await linkedAppealWallets();
  if (wallets.length === 0) return new Response(null, { status: 401 });
  const store = appealStore();
  if (!store) return new Response(null, { status: 503 });
  if (Number(request.headers.get("Content-Length")) > MAX_APPEAL_BYTES + 32_768) {
    return Response.json({ error: "Evidence files must total at most 2 MiB." }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  if (!form) return new Response(null, { status: 400 });
  const contract = String(form.get("contract"));
  const team = Number(form.get("team"));
  const kind = form.get("kind");
  const actor = String(form.get("actor"));
  const text = String(form.get("text") ?? "").trim();
  if (!StrKey.isValidContract(contract) || !Number.isInteger(team) || team < 1 || team > 2_147_483_647 ||
      !wallets.includes(actor) || !StrKey.isValidEd25519PublicKey(actor) ||
      (kind !== "appeal" && kind !== "response") || text.length < 1 || text.length > 5_000) {
    return Response.json({ error: "Provide a valid case, linked wallet and explanation." }, { status: 400 });
  }
  const [cases, rules] = await Promise.all([casesOf(contract), rulesFor(contract)]);
  const item = cases.find(entry => entry.team === team);
  if (!item || item.decision || (kind === "appeal" && (item.evidence || !isAppealOpen(item.openedAt, rules?.appealWindow ?? 0, Date.now())))) {
    return Response.json({ error: "The appeal or case is closed." }, { status: 409 });
  }
  const role = await caseRoles(contract, team, wallets, rules);
  if (!(kind === "appeal" ? role.members : role.judges).includes(actor)) return new Response(null, { status: 403 });
  if (kind === "response" && item.votes.some(vote => vote.judge === actor)) {
    return Response.json({ error: "Your vote has already been recorded." }, { status: 409 });
  }

  try {
    const manifest: AppealManifest = {
      version: 1, contract, team, actor, kind, text,
      links: evidenceLinks(String(form.get("links") ?? "")),
      files: [],
    };
    const files = form.getAll("files").filter((file): file is File => file instanceof File && file.size > 0);
    if (kind === "response" && (manifest.links.length || files.length)) throw new Error("A judge response contains text only.");
    if (files.length > MAX_APPEAL_FILES || files.reduce((size, file) => size + file.size, 0) > MAX_APPEAL_BYTES) {
      throw new Error("Include up to three files totaling at most 2 MiB.");
    }
    const contents: string[] = [];
    for (const file of files) {
      const bytes = await file.arrayBuffer();
      const name = file.name.replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 160);
      manifest.files.push({ name, bytes: bytes.byteLength, sha256: await sha256(bytes) });
      contents.push(Buffer.from(bytes).toString("base64"));
    }
    const signature = form.get("signature");
    if (kind === "response" && (typeof signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(signature) ||
      !Keypair.fromPublicKey(actor).verifyMessage(responseChallenge(manifest), Buffer.from(signature, "base64")))) {
      return Response.json({ error: "The judge response signature did not verify." }, { status: 403 });
    }
    const digest = await sha256(Uint8Array.from(new TextEncoder().encode(canonicalManifest(manifest))).buffer);
    const identity = { contract_id: contract, team_id: team, actor, kind };
    const { error } = await store.from("appeal_material").upsert({
      ...identity, digest, manifest, files: contents, signature: kind === "response" ? signature : null,
    }, { onConflict: "contract_id,team_id,actor,kind", ignoreDuplicates: true });
    if (error) return new Response(null, { status: 503 });
    const { data } = await store.from("appeal_material").select("digest").match(identity).single();
    if (data?.digest !== digest) return Response.json({ error: "Retry with the same explanation and attachments." }, { status: 409 });
    return Response.json({ digest });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not read evidence." }, { status: 400 });
  }
}
