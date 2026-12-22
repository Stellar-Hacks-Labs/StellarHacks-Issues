import { currentUser } from "./supabase/server";
import { linkedToAccount, organizerOf, rememberLink } from "./authority";
import { signedByOrganizer } from "./organizer";

/**
 * The same organizer proof the metadata handler already requires.
 *
 * A theme or a domain is still a write about somebody else's event if this
 * check is skipped, so both handlers call it rather than each deciding again.
 */

export type OrganizerProof =
  | { ok: true; account: string; organizer: string }
  | { ok: false; status: number; error: string };

export async function proveOrganizer(
  contract: string,
  proof: { signature?: unknown; issuedAt?: unknown },
): Promise<OrganizerProof> {
  const user = await currentUser();

  if (user === null) {
    return { ok: false, status: 401, error: "sign in first" };
  }

  const organizer = await organizerOf(contract);

  if (organizer === null) {
    return { ok: false, status: 404, error: "no hackathon could be read at that address" };
  }

  const linked = await linkedToAccount(organizer, user.id);
  const signed =
    !linked &&
    typeof proof.signature === "string" &&
    typeof proof.issuedAt === "number" &&
    (await signedByOrganizer({
      organizer,
      contract,
      account: user.id,
      issuedAt: proof.issuedAt,
      signature: proof.signature,
    }));

  if (!linked && !signed) {
    return { ok: false, status: 403, error: "the organizer has to sign this" };
  }

  if (signed) {
    await rememberLink(organizer, user.id);
  }

  return { ok: true, account: user.id, organizer };
}
