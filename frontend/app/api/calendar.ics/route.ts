import { calendar, type CalendarItem } from "../../../lib/calendar";
import { db, findHackathon } from "../../../lib/chain";
import { rulesFor } from "../../../lib/rules";
import { currentUser } from "../../../lib/supabase/server";

export const dynamic = "force-dynamic";

function response(items: CalendarItem[]) {
  return new Response(calendar(items), { headers: {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": 'attachment; filename="stellarhacks.ics"',
    "Cache-Control": "private, no-store",
  } });
}

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("hackathon");
  if (slug !== null) {
    const event = await findHackathon(slug);
    if (!event) return new Response(null, { status: 404 });
    if (!event.rules) return new Response(null, { status: 503 });
    return response([{ contract: event.contract_id, name: event.name, rules: event.rules }]);
  }

  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!db) return new Response(null, { status: 503 });
  const wallets = await db.from("wallet_links").select("address").eq("profile_id", user.id);
  if (wallets.error) return new Response(null, { status: 503 });
  const addresses = new Set(wallets.data.map((row) => String(row.address)));
  if (!addresses.size) return response([]);
  const [entered, events] = await Promise.all([
    db.from("participants").select("contract_id").in("address", [...addresses]),
    db.from("hackathons").select("contract_id,name"),
  ]);
  if (entered.error || events.error) return new Response(null, { status: 503 });
  const joined = new Set(entered.data.map((row) => row.contract_id));
  const items: CalendarItem[] = [];
  // Bound RPC concurrency when checking the judge lists in frozen rules.
  for (let i = 0; i < events.data.length; i += 6) {
    const batch = await Promise.all(events.data.slice(i, i + 6).map(async (row) => ({
      contract: String(row.contract_id), name: String(row.name),
      rules: await rulesFor(row.contract_id).catch(() => null),
    })));
    for (const { contract, name, rules } of batch) {
      if (!rules) {
        if (joined.has(contract)) return new Response(null, { status: 503 });
        continue;
      }
      if (joined.has(contract) || rules.judgeAddresses.some((a) => addresses.has(a))) {
        items.push({ contract, name, rules });
      }
    }
  }
  return response(items);
}
