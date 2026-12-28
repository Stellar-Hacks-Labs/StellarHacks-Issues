import { findHackathon } from "../../../../lib/chain";
import { offlineProofHtml } from "../../../../lib/offline-proof";
import { resultsOf, tracksOf } from "../../../../lib/results";
import { rootsOf } from "../../../../lib/roots";
import { currentUser, serverClient } from "../../../../lib/supabase/server";

export async function GET(_request: Request, { params }: RouteContext<"/api/offline-proof/[slug]">) {
  const [{ slug }, user, db] = await Promise.all([params, currentUser(), serverClient()]);
  if (!user || !db) return new Response(null, { status: 401 });
  const event = await findHackathon(slug);
  if (!event) return new Response(null, { status: 404 });
  const wallets = await db.from("wallet_links").select("address").eq("profile_id", user.id);
  if (wallets.error) return new Response(null, { status: 503 });
  const addresses = (wallets.data ?? []).map(row => row.address);
  if (!addresses.length) return new Response(null, { status: 403 });
  const membership = await db.from("team_members").select("team_id")
    .eq("contract_id", event.contract_id).in("address", addresses).limit(1);
  if (membership.error) return new Response(null, { status: 503 });
  if (!membership.data?.length) return new Response(null, { status: 403 });

  const tracks = await tracksOf(event.contract_id);
  const [results, roots] = await Promise.all([resultsOf(event.contract_id, tracks), rootsOf(event.contract_id)]);
  return new Response(offlineProofHtml({
    name: event.name, contract: event.contract_id, digest: event.constitution_hash,
    rules: event.rules, results, roots, capturedAt: new Date().toISOString(),
  }), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-Stelhacks-Offline-Proof": "1",
    },
  });
}
