import Link from "next/link";

import { Measure } from "../components/primitives";
import { listArchives } from "../../lib/archive";
import { providerName } from "../../lib/import/present";

/**
 * Galleries imported from other platforms.
 *
 * Kept off `/hackathons` on purpose. That listing promises every event has
 * its rules and its prize on chain; an imported archive has neither.
 */

export const revalidate = 0;

export default async function Archives() {
  const archives = await listArchives();

  return (
    <main className="flex-1">
      <section className="border-b border-rule">
        <Measure wide className="py-7 sm:py-8">
          <h1 className="text-[clamp(2rem,4vw,3rem)]">Imported archives</h1>
          <p className="mt-3 max-w-[40rem] text-[1.0625rem] leading-relaxed text-ink-soft">
            Past galleries brought over from Devpost. These pages are archives.
            They are not on-chain results.
          </p>
        </Measure>
      </section>

      <Measure wide className="py-10">
        {archives.length === 0 ? (
          <p className="text-ink-soft">No galleries have been imported yet.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {archives.map((archive) => (
              <li key={archive.slug}>
                <Link
                  href={`/archive/${archive.slug}`}
                  className="block rounded-lg p-5 ring-1 ring-rule hover:bg-paper-sunk"
                >
                  <p className="text-[0.75rem] font-medium uppercase tracking-[0.14em] text-ink-faint">
                    Imported from {providerName(archive.provider)}
                  </p>
                  <h2 className="mt-2 text-[1.25rem]">{archive.name}</h2>
                  {archive.tagline !== null && (
                    <p className="mt-2 text-ink-soft">{archive.tagline}</p>
                  )}
                  <p className="mt-3 text-[0.9375rem] text-ink-soft">
                    {archive.projectCount} {archive.projectCount === 1 ? "project" : "projects"} · not
                    on chain
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Measure>
    </main>
  );
}
