"use client";

import { useEffect, useState } from "react";

import { Mark } from "../components/marks";
import {
  confirmGithubLink,
  githubLinkState,
  startGithubLink,
  unlinkGithub,
  type GithubLinkState,
} from "../../lib/github-link";

/**
 * Optional proved GitHub login on the account page.
 *
 * Separate from the free-text handle in the profile form. That field is still
 * useful as a public link; this one is what submission verification reads when
 * it asks whether the team controls a repository.
 */

export function GithubLinkCard({ autoConfirm = false }: { autoConfirm?: boolean }) {
  const [state, setState] = useState<GithubLinkState>({ kind: "unknown" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    void (async () => {
      if (autoConfirm) {
        const confirmed = await confirmGithubLink();

        if (!alive) {
          return;
        }

        if (confirmed === "linked") {
          setNote("GitHub account linked.");
        }
      }

      const next = await githubLinkState();

      if (alive) {
        setState(next);
      }
    })();

    return () => {
      alive = false;
    };
  }, [autoConfirm]);

  async function link() {
    setBusy(true);
    setNote(null);
    const started = await startGithubLink("/account?github_link=1");
    setBusy(false);

    if (started === "signed-out") {
      setNote("Sign in first.");
      return;
    }

    if (started === "failed") {
      setNote("GitHub link could not be started on this deployment.");
    }
  }

  async function clear() {
    setBusy(true);
    setNote(null);
    const cleared = await unlinkGithub();
    setBusy(false);

    if (cleared === "cleared") {
      setState({ kind: "unlinked" });
      setNote("GitHub link removed.");
      return;
    }

    setNote(cleared === "signed-out" ? "Sign in first." : "Could not remove the link.");
  }

  return (
    <section className="grid gap-3 rounded-2xl bg-paper p-5 ring-1 ring-inset ring-rule">
      <div className="flex items-start gap-3">
        <Mark where="github" className="mt-0.5 size-5 shrink-0" />
        <div className="grid gap-1">
          <h2 className="text-[1.0625rem] font-semibold text-ink">GitHub verification</h2>
          <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
            Optional. Link the account you use on GitHub so repository badges on
            submissions can prove the team controls the code.
          </p>
        </div>
      </div>

      {state.kind === "linked" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-[1rem] text-verified">
            Linked as <span className="font-semibold">@{state.login}</span>
          </p>
          <button
            type="button"
            onClick={() => void clear()}
            disabled={busy}
            className="h-9 rounded-full px-4 text-[0.9375rem] font-medium text-ink ring-1 ring-inset ring-rule transition-colors hover:bg-paper-sunk disabled:opacity-50"
          >
            Unlink
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void link()}
          disabled={busy || state.kind === "unknown"}
          className="flex h-11 w-fit items-center justify-center gap-2 rounded-full bg-ink px-5 text-[1rem] font-medium text-paper transition-opacity disabled:opacity-50"
        >
          <Mark where="github" className="size-4" />
          {busy ? "Working…" : "Link GitHub account"}
        </button>
      )}

      {note !== null && <p className="text-[0.9375rem] text-ink-soft">{note}</p>}
    </section>
  );
}
