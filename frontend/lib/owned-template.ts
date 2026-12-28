import { organizerOf, linkedToAccount } from "./authority";
import { db } from "./chain";
import { rulesFor } from "./rules";
import { templateOf } from "./template";

export async function ownedTemplate(contract: string, userId: string) {
  if (!db || !/^C[A-Z2-7]{55}$/.test(contract)) return null;
  const owner = await organizerOf(contract);
  if (!owner || !(await linkedToAccount(owner, userId))) return null;
  const { data } = await db.from("hackathon_state").select("phase").eq("contract_id", contract).maybeSingle();
  if (data?.phase !== 8) return null;
  const rules = await rulesFor(contract);
  if (!rules) return null;
  const { data: content } = await db.from("hackathons").select("rules").eq("contract_id", contract).maybeSingle();
  return {
    contract, owner, fields: templateOf(rules), text: String(content?.rules ?? ""),
    previousDates: rules.schedule, previousPrizes: rules.tiers.map((t) => ({
      track: t.track, rank: t.rank, units: t.amount.toString(),
    })),
  };
}
