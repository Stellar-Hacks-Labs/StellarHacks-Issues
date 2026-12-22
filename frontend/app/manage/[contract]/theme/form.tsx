"use client";

import { useState } from "react";

import { Button } from "../../../components/primitives";
import { challengeFor } from "../../../../lib/organizer";
import { planTheme, THEME_FONTS } from "../../../../lib/theme";
import { proveAddressHex } from "../../../../lib/wallet";
import { useWallet } from "../../../components/wallet-context";

/**
 * Theme and domain controls for one hackathon.
 *
 * The form runs the same planner the handler runs, so a contrast failure is
 * visible before the request. The handler checks again and is what actually
 * refuses the save.
 */
export function ThemeForm({ contractId, slug }: { contractId: string; slug: string | null }) {
  const [ink, setInk] = useState("#1a1a1a");
  const [paper, setPaper] = useState("#ffffff");
  const [accent, setAccent] = useState("#1a1a1a");
  const [displayFont, setDisplayFont] = useState("bricolage");
  const [bodyFont, setBodyFont] = useState("system");
  const [logoUrl, setLogoUrl] = useState("");
  const [host, setHost] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<string | null>(null);
  const { wallet } = useWallet();

  /** Linked wallets save without a prompt. Anyone else signs once, as the details form does. */
  async function send(path: string, method: "POST" | "PUT", payload: Record<string, unknown>) {
    const first = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (first.status !== 403 || wallet === null) {
      return first;
    }

    const { browserClient } = await import("../../../../lib/supabase/client");
    const db = browserClient();
    const account = db === null ? null : (await db.auth.getUser()).data.user?.id ?? null;

    if (account === null) {
      return first;
    }

    const issuedAt = Math.floor(Date.now() / 1000);
    const signature = await proveAddressHex(
      wallet.address,
      challengeFor(contractId, account, issuedAt),
    ).catch(() => null);

    if (signature === null) {
      return first;
    }

    return fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, issuedAt, signature }),
    });
  }

  async function saveTheme() {
    const draft = { ink, paper, accent, displayFont, bodyFont, logoUrl };
    const plan = planTheme(draft);

    if (!plan.ok) {
      setSaid(plan.error);
      return;
    }

    const answer = await send("/api/theme", "POST", { contract: contractId, ...draft });
    const body = (await answer.json().catch(() => ({}))) as { error?: string };

    setSaid(answer.ok ? "Theme saved." : (body.error ?? "The theme was not saved."));
  }

  async function claimDomain() {
    if (slug === null) {
      setSaid("Save a public name before mapping a domain.");
      return;
    }

    const answer = await send("/api/domain", "POST", {
      contract: contractId,
      host,
      target: { kind: "hackathon", slug },
    });
    const body = (await answer.json().catch(() => ({}))) as {
      error?: string;
      txtName?: string;
      txtValue?: string;
    };

    if (!answer.ok) {
      setSaid(body.error ?? "The domain was not claimed.");
      return;
    }

    setChallenge(`${body.txtName} TXT ${body.txtValue}`);
    setSaid("Publish that TXT record, then verify the domain.");
  }

  async function verifyDomain() {
    const answer = await send("/api/domain", "PUT", { contract: contractId, host });
    const body = (await answer.json().catch(() => ({}))) as { error?: string };

    setSaid(answer.ok ? "Domain verified." : (body.error ?? "The domain is not verified yet."));
  }

  return (
    <div className="mt-8 grid gap-8">
      <section className="grid gap-3">
        <h2 className="text-[1.25rem]">Theme</h2>
        <label className="grid gap-1 text-[0.875rem]">
          Ink
          <input value={ink} onChange={(event) => setInk(event.target.value)} />
        </label>
        <label className="grid gap-1 text-[0.875rem]">
          Paper
          <input value={paper} onChange={(event) => setPaper(event.target.value)} />
        </label>
        <label className="grid gap-1 text-[0.875rem]">
          Accent
          <input value={accent} onChange={(event) => setAccent(event.target.value)} />
        </label>
        <label className="grid gap-1 text-[0.875rem]">
          Display font
          <select value={displayFont} onChange={(event) => setDisplayFont(event.target.value)}>
            {THEME_FONTS.map((font) => (
              <option key={font} value={font}>{font}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[0.875rem]">
          Body font
          <select value={bodyFont} onChange={(event) => setBodyFont(event.target.value)}>
            {THEME_FONTS.map((font) => (
              <option key={font} value={font}>{font}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[0.875rem]">
          Logo URL
          <input value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} />
        </label>
        <Button type="button" onClick={() => void saveTheme()}>Save theme</Button>
      </section>

      <section className="grid gap-3">
        <h2 className="text-[1.25rem]">Custom domain</h2>
        <label className="grid gap-1 text-[0.875rem]">
          Host
          <input value={host} onChange={(event) => setHost(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button type="button" onClick={() => void claimDomain()}>Claim domain</Button>
          <Button type="button" onClick={() => void verifyDomain()}>Verify domain</Button>
        </div>
        {challenge !== null && <p className="text-[0.875rem]">{challenge}</p>}
      </section>

      {said !== null && <p role="status">{said}</p>}
    </div>
  );
}
