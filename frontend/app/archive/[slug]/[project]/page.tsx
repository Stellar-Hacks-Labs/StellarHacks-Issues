import { notFound } from "next/navigation";

import { Measure } from "../../../components/primitives";
import { findArchiveProject } from "../../../../lib/archive";
import { presentProject } from "../../../../lib/import/present";
import { currentUser } from "../../../../lib/supabase/server";
import { verifiedGithubLogin } from "../../../../lib/import/github";
import { ArchiveBanner } from "../../banner";
import { ClaimButton } from "./claim-button";

/**
 * One imported project.
 *
 * Prize names from Devpost are shown as "listed on the source", never as a
 * place or a payment. Claiming is offered only to a signed-in builder; the
 * route still checks the GitHub identity before it writes anything.
 */

export const revalidate = 0;

export default async function ArchiveProjectPage({
  params,
}: {
  params: Promise<{ slug: string; project: string }>;
}) {
  const { slug, project: projectSlug } = await params;
  const found = await findArchiveProject(slug, projectSlug);

  if (found === null) {
    notFound();
  }

  const { hackathon, project } = found;
  const shown = presentProject(hackathon, project);
  const user = await currentUser();
  const verified = verifiedGithubLogin(user);

  return (
    <main className="flex-1">
      <section className="border-b border-rule">
        <Measure wide className="py-8 sm:py-10">
          <ArchiveBanner provider={hackathon.provider} sourceUrl={project.sourceUrl} />
          <p className="mt-6 text-[0.875rem] text-ink-soft">
            <a href={`/archive/${hackathon.slug}`} className="underline underline-offset-2">
              {hackathon.name}
            </a>
          </p>
          <h1 className="mt-2 text-[clamp(2rem,4vw,3rem)]">{project.title}</h1>
          {project.summary !== null && (
            <p className="mt-3 max-w-[40rem] text-[1.0625rem] leading-relaxed text-ink-soft">
              {project.summary}
            </p>
          )}
        </Measure>
      </section>

      <Measure wide className="grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div>
          <h2 className="text-[1.125rem]">Team</h2>
          {project.members.length === 0 ? (
            <p className="mt-3 text-ink-soft">The source listed no public handles.</p>
          ) : (
            <ul className="mt-3 space-y-1 text-ink-soft">
              {project.members.map((member) => (
                <li key={member.handle}>
                  {member.handle}
                  {member.github !== null ? ` · GitHub ${member.github}` : ""}
                </li>
              ))}
            </ul>
          )}

          {shown.listedOnSource.length > 0 && (
            <>
              <h2 className="mt-8 text-[1.125rem]">Listed on the source</h2>
              <p className="mt-2 text-[0.9375rem] text-ink-soft">
                These names were published by the original gallery. They are not a
                ranking or a payment from StelHacks.
              </p>
              <ul className="mt-3 space-y-1">
                {shown.listedOnSource.map((prize) => (
                  <li key={prize}>{prize}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        <aside className="space-y-4 text-[0.9375rem]">
          {project.tracks.length > 0 && (
            <p>
              <span className="block text-ink-faint">Tracks</span>
              {project.tracks.join(", ")}
            </p>
          )}
          {project.repositoryUrl !== null && (
            <p>
              <a href={project.repositoryUrl} className="underline underline-offset-2" rel="noreferrer">
                Repository
              </a>
            </p>
          )}
          {project.demoUrl !== null && (
            <p>
              <a href={project.demoUrl} className="underline underline-offset-2" rel="noreferrer">
                Demo
              </a>
            </p>
          )}
          {project.liveUrl !== null && (
            <p>
              <a href={project.liveUrl} className="underline underline-offset-2" rel="noreferrer">
                Live site
              </a>
            </p>
          )}

          <ClaimButton
            hackathonSlug={hackathon.slug}
            projectSlug={project.slug}
            signedIn={user !== null}
            verifiedGithub={verified}
          />
        </aside>
      </Measure>
    </main>
  );
}
