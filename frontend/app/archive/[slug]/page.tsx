import Link from "next/link";
import { notFound } from "next/navigation";

import { Measure } from "../../components/primitives";
import { findArchive } from "../../../lib/archive";
import { ArchiveBanner } from "../banner";

/**
 * One imported gallery, read only.
 *
 * There is no phase, no prize table and no proof strip. Those belong to an
 * event the contract ran. This page shows what the other platform published
 * and says so at the top.
 */

export const revalidate = 0;

export default async function ArchiveHackathon({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const archive = await findArchive(slug);

  if (archive === null) {
    notFound();
  }

  return (
    <main className="flex-1">
      <section className="border-b border-rule">
        <Measure wide className="py-8 sm:py-10">
          <ArchiveBanner provider={archive.provider} sourceUrl={archive.sourceUrl} />
          <h1 className="mt-6 text-[clamp(2rem,4vw,3rem)]">{archive.name}</h1>
          {archive.tagline !== null && (
            <p className="mt-3 max-w-[40rem] text-[1.0625rem] leading-relaxed text-ink-soft">
              {archive.tagline}
            </p>
          )}
        </Measure>
      </section>

      <Measure wide className="py-10">
        <h2 className="text-[1.25rem]">Projects</h2>
        {archive.projects.length === 0 ? (
          <p className="mt-4 text-ink-soft">This archive has no projects.</p>
        ) : (
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {archive.projects.map((project) => (
              <li key={project.sourceId}>
                <Link
                  href={`/archive/${archive.slug}/${project.slug}`}
                  className="block rounded-lg p-5 ring-1 ring-rule hover:bg-paper-sunk"
                >
                  <h3 className="text-[1.125rem]">{project.title}</h3>
                  {project.summary !== null && (
                    <p className="mt-2 text-ink-soft">{project.summary}</p>
                  )}
                  {project.tracks.length > 0 && (
                    <p className="mt-3 text-[0.875rem] text-ink-faint">{project.tracks.join(" · ")}</p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Measure>
    </main>
  );
}
