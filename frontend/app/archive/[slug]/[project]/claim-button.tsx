"use client";

import { useState } from "react";

import { Button } from "../../../components/primitives";

/**
 * Asking to attach this imported entry to the signed-in profile.
 *
 * The button does not decide the claim. It posts to the route that reads the
 * GitHub identity from the session, so a visitor cannot claim by typing a
 * handle the page already shows.
 */
export function ClaimButton({
  hackathonSlug,
  projectSlug,
  signedIn,
  verifiedGithub,
}: {
  hackathonSlug: string;
  projectSlug: string;
  signedIn: boolean;
  verifiedGithub: string | null;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!signedIn) {
    return (
      <p className="text-ink-soft">
        Sign in with GitHub to claim this imported entry.
      </p>
    );
  }

  if (verifiedGithub === null) {
    return (
      <p className="text-ink-soft">
        Link a GitHub account to this profile before claiming.
      </p>
    );
  }

  return (
    <div>
      <Button
        type="button"
        intent="quiet"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMessage(null);

          try {
            const answer = await fetch("/api/archive/claim", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ hackathonSlug, projectSlug }),
            });
            const body = (await answer.json()) as { error?: string };

            setMessage(answer.ok ? "Claimed. This entry is on your profile as imported." : (body.error ?? "Could not claim."));
          } catch {
            setMessage("Could not claim.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Claim this entry
      </Button>
      {message !== null && <p className="mt-2 text-ink-soft">{message}</p>}
    </div>
  );
}
