/**
 * When a hackathon has a showcase, and for whom.
 *
 * Two rules decide it and both are the platform's own rather than a new one.
 * The event has to have closed: the ranking exists from Finalization (phase 6)
 * and a Cancelled event has no result to show. And the gallery has to be public
 * (`docs/decisions.md` section 5): a Participants or Restricted event is still
 * readable only by the people the organizer fixed before the lock, and a
 * showcase for press and sponsors is exactly the audience that rule excludes.
 *
 * Anything else is refused as not found, so a showcase address does not
 * confirm that a private event exists.
 */

export const SHOWCASE_FIRST_PHASE = 6;
export const SHOWCASE_LAST_PHASE = 8;
const PUBLIC = 0;

export type Standing = "showcase" | "not-closed" | "not-public";

export function standingOf(phase: number | null, visibility: number | null): Standing {
  if (phase === null || phase < SHOWCASE_FIRST_PHASE || phase > SHOWCASE_LAST_PHASE) {
    return "not-closed";
  }

  return visibility === PUBLIC ? "showcase" : "not-public";
}
