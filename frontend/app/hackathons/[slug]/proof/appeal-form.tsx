"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { responseChallenge } from "../../../../lib/appeal-material";
import { arg, send } from "../../../../lib/send";
import { proveAddress } from "../../../../lib/wallet";

export function AppealForm({ contract, team, wallets, kind }: {
  contract: string;
  team: number;
  wallets: string[];
  kind: "appeal" | "response" | "resolve";
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const actor = String(form.get("actor"));
    const text = String(form.get("text") ?? "").trim();
    form.set("contract", contract);
    form.set("team", String(team));
    form.set("kind", kind);
    setPending(true);
    setStatus("");
    try {
      if (kind === "response") {
        form.set("signature", await proveAddress(actor, responseChallenge({
          version: 1, contract, team, actor, kind, text, links: [], files: [],
        })));
      }
      let digest: string | undefined;
      if (kind !== "resolve") {
        const response = await fetch("/api/appeals", { method: "POST", body: form });
        const payload = await response.json().catch(() => null);
        if (!response.ok || typeof payload?.digest !== "string" || !/^[0-9a-f]{64}$/.test(payload.digest)) {
          throw new Error(payload?.error ?? "Evidence could not be saved.");
        }
        digest = payload.digest;
      }
      const teamArg = await arg.u32(team);
      const result = kind === "appeal" && digest
        ? await send(contract, "submit_appeal", [await arg.address(actor), teamArg, await arg.bytes32(Uint8Array.from(digest.match(/../g)!, byte => Number.parseInt(byte, 16)))], actor)
        : kind === "response"
          ? await send(contract, "approve_disqualification", [await arg.address(actor), teamArg], actor)
          : await send(contract, "resolve_disqualification", [teamArg], actor);
      if (!result.ok) throw new Error(result.why);
      setStatus("Confirmed on chain. The timeline updates when indexing catches up.");
      router.refresh();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update the case.");
    } finally {
      setPending(false);
    }
  }

  const button = kind === "appeal" ? "Submit appeal" : kind === "response" ? "Record response and vote to uphold" : "Resolve case";
  return (
    <form className="grid gap-3 border-t border-rule pt-4" onSubmit={submit}>
      <label className="grid gap-1">Linked wallet
        <select name="actor" className="rounded border border-rule p-2">
          {wallets.map(wallet => <option key={wallet}>{wallet}</option>)}
        </select>
      </label>
      {kind !== "resolve" && (
        <label className="grid gap-1">{kind === "appeal" ? "Appeal explanation" : "Reason (public after resolution)"}
          <textarea required maxLength={5_000} className="rounded border border-rule p-2" name="text" rows={4} />
        </label>
      )}
      {kind === "appeal" && <>
        <label className="grid gap-1">Evidence links, one HTTPS URL per line
          <textarea maxLength={8_008} name="links" className="rounded border border-rule p-2" />
        </label>
        <label className="grid gap-1">Evidence files, up to 3 files totaling 2 MiB
          <input name="files" type="file" multiple />
        </label>
      </>}
      <button className="justify-self-start underline" disabled={pending}>{pending ? "Waiting for confirmation…" : button}</button>
      {status && <p role="status">{status}</p>}
    </form>
  );
}
