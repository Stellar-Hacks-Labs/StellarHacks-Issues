import { HackathonCard } from "../../components/hackathon-card";
import { Measure } from "../../components/primitives";
import { listHackathons } from "../../../lib/chain";

/**
 * One organizer's public space, which a verified custom domain may open.
 *
 * The cards are the same ones the listing uses. Nothing here replaces the
 * proof page of any event in the list.
 */
export const dynamic = "force-dynamic";

export default async function OrganizerSpace({
  params,
}: {
  params: Promise<{ organizer: string }>;
}) {
  const { organizer } = await params;
  const hackathons = await listHackathons({ organizer, limit: 24 }).catch(() => []);

  return (
    <main className="flex-1">
      <Measure wide className="py-10 sm:py-14">
        <h1 className="text-[clamp(1.75rem,3.5vw,2.5rem)]">Organizer space</h1>
        <p className="mt-3 text-ink-soft">{organizer}</p>
        <div className="mt-8 grid gap-6">
          {hackathons.length === 0 ? (
            <p>No hackathon is listed for this organizer.</p>
          ) : (
            hackathons.map((hackathon) => (
              <HackathonCard key={hackathon.contract_id} hackathon={hackathon} />
            ))
          )}
        </div>
      </Measure>
    </main>
  );
}
