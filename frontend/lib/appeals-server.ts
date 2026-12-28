import "server-only";

import { createClient } from "@supabase/supabase-js";
import { indexCases, type Case, type EventRow } from "./appeal-events";
import { db } from "./chain";
import type { Rules } from "./rules";
import type { AppealManifest } from "./appeal-material";
import { currentUser, serverClient } from "./supabase/server";

const types = ["disqualification_opened", "appeal_submitted", "disqualification_approved", "disqualification_resolved"];

type Material = { actor: string; team_id: number; kind: "appeal" | "response"; digest: string; manifest: AppealManifest };

export function appealStore() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}

export async function casesOf(contract: string): Promise<Case[]> {
  if (!db) return [];
  const all: EventRow[] = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await db.from("chain_events").select("name,payload,occurred_at")
      .eq("contract_id", contract).in("name", types).order("ledger").order("event_index").range(offset, offset + 249);
    if (error) throw new Error("Could not read the appeal timeline.");
    all.push(...data);
    if (data.length < 250) break;
  }
  return indexCases(all);
}

export async function linkedAppealWallets(): Promise<string[]> {
  const [user, session] = await Promise.all([currentUser(), serverClient()]);
  if (!user || !session) return [];
  const { data } = await session.from("wallet_links").select("address").eq("profile_id", user.id);
  return (data ?? []).map(row => String(row.address));
}

export async function caseRoles(contract: string, team: number, wallets: string[], rules: Rules | null) {
  if (!db || wallets.length === 0) return { members: [], judges: [] };
  const [membership, submission] = await Promise.all([
    db.from("team_members").select("address").eq("contract_id", contract).eq("team_id", team).in("address", wallets),
    db.from("submissions").select("track").eq("contract_id", contract).eq("team_id", team).maybeSingle(),
  ]);
  const track = submission.data?.track;
  const bench = rules?.tracks.some(item => item.id === track) ? track : rules?.sponsorship.borrowsFrom;
  const judges = track && bench
    ? (rules?.judgeTracks ?? []).filter(item => wallets.includes(item.address) && item.tracks.includes(bench)).map(item => item.address)
    : [];
  return { members: (membership.data ?? []).map(row => String(row.address)), judges };
}

export async function caseMaterial(contract: string, team: number): Promise<Material[]> {
  const store = appealStore();
  if (!store) return [];
  const { data } = await store.from("appeal_material")
    .select("team_id,actor,kind,digest,manifest").eq("contract_id", contract).eq("team_id", team);
  return (data ?? []) as Material[];
}
