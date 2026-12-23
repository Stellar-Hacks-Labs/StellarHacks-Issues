import type { RoundView } from "./calibration";
import { challengeFor } from "./organizer-challenge";
import { proveAddressHex } from "./wallet";

/** The round as this reader may see it, or null when the event has none. */
export async function readRound(contract: string, address: string | null): Promise<RoundView | null> {
  const query = new URLSearchParams({ contract, ...(address === null ? {} : { address }) });
  const answer = await fetch(`/api/calibration?${query}`);
  const said = (await answer.json()) as { round?: RoundView | null; error?: string };

  if (!answer.ok) {
    throw new Error(said.error ?? "The calibration round could not be read.");
  }

  return said.round ?? null;
}

/**
 * One write, asked for without a signature first.
 *
 * A wallet already linked to the account needs no second proof, so the wallet
 * only opens when the server says it has never seen one.
 */
export async function writeRound(
  contract: string,
  actor: string,
  body: Record<string, unknown>,
): Promise<void> {
  const send = async (proof: object) => {
    const answer = await fetch("/api/calibration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contract, actor, ...body, ...proof }),
    });

    return answer.ok ? null : ((await answer.json()) as { error?: string; prove?: boolean });
  };

  let refused = await send({});

  if (refused?.prove === true) {
    const account = await accountId();
    const issuedAt = Math.floor(Date.now() / 1000);

    if (account !== null) {
      const signature = await proveAddressHex(
        actor,
        challengeFor(contract, account, issuedAt, "calibration"),
      );

      refused = await send({ issuedAt, signature });
    }
  }

  if (refused !== null) {
    throw new Error(refused.error ?? "It was not saved.");
  }
}

async function accountId(): Promise<string | null> {
  const { browserClient } = await import("./supabase/client");
  const { data } = (await browserClient()?.auth.getUser()) ?? { data: { user: null } };

  return data.user?.id ?? null;
}
