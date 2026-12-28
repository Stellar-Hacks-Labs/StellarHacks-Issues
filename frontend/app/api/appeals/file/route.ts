import { StrKey } from "@stellar/stellar-sdk/base";
import { appealStore, caseRoles, casesOf, linkedAppealWallets } from "../../../../lib/appeals-server";
import { rulesFor } from "../../../../lib/rules";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const contract = params.get("contract") ?? "";
  const team = Number(params.get("team"));
  const file = params.get("file");
  if (!StrKey.isValidContract(contract) || !Number.isInteger(team) || team < 1 || team > 2_147_483_647 ||
      file === null || !/^[0-2]$/.test(file)) return new Response(null, { status: 400 });
  const wallets = await linkedAppealWallets();
  if (wallets.length === 0) return new Response(null, { status: 401 });
  const store = appealStore();
  if (!store) return new Response(null, { status: 503 });

  const [rules, cases] = await Promise.all([rulesFor(contract), casesOf(contract)]);
  const roles = await caseRoles(contract, team, wallets, rules);
  if (!roles.members.length && !roles.judges.length) return new Response(null, { status: 403 });

  const evidence = cases.find(item => item.team === team)?.evidence;
  if (!evidence) return new Response(null, { status: 404 });
  const { data } = await store.from("appeal_material").select("files,manifest").match({
    contract_id: contract, team_id: team, actor: evidence.member, digest: evidence.digest, kind: "appeal",
  }).maybeSingle();
  const index = Number(file);
  const bytes = data?.files?.[index];
  const name = data?.manifest?.files?.[index]?.name;
  if (typeof bytes !== "string" || typeof name !== "string") return new Response(null, { status: 404 });
  return new Response(Uint8Array.from(Buffer.from(bytes, "base64")), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="evidence"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16)}`)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
