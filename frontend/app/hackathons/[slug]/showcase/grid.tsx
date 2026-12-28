import Link from "next/link";

import type { ShowcaseProject } from "../../../../lib/showcase/filter";
import { embedOf } from "../../../../lib/showcase/embed";
import { t, type Locale } from "../../../../lib/showcase/messages";
import { titleOf } from "../../../../lib/words";
import { DemoVideo } from "./demo-video";

/**
 * The projects, as a list of articles.
 *
 * Rendered on the server and free of script apart from the one small video
 * facade. Every image is lazy, every outbound link is a plain link, and no
 * third party is contacted until a reader presses play on a video.
 */

export function ShowcaseGrid({
  slug,
  locale,
  projects,
  highlighted,
}: {
  slug: string;
  locale: Locale;
  projects: ShowcaseProject[];
  highlighted: number | null;
}) {
  return (
    <ul className="mt-8 grid gap-6 lg:grid-cols-2">
      {projects.map((project) => {
        const embed = embedOf(project.demoVideoUrl);
        const here = `?project=${project.team}${locale === "en" ? "" : `&lang=${locale}`}#project-${project.team}`;

        return (
          <li key={project.team}>
            <article
              id={`project-${project.team}`}
              aria-labelledby={`project-${project.team}-title`}
              className={`flex h-full flex-col gap-4 border bg-paper p-5 ${
                highlighted === project.team ? "border-ink ring-1 ring-inset ring-ink" : "border-rule"
              }`}
            >
              {embed === null ? (
                project.bannerUrl === null ? null : (
                  <img
                    src={project.bannerUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width={640}
                    height={256}
                    className="aspect-[5/2] w-full border border-rule object-cover"
                  />
                )
              ) : (
                <DemoVideo
                  src={embed.src}
                  host={embed.host}
                  watch={embed.watch}
                  poster={project.bannerUrl}
                  labels={{
                    play: t(locale, "playDemo", { title: project.title }),
                    note: t(locale, "playNote", { host: "{host}" }),
                    frame: t(locale, "videoFrame", { title: project.title }),
                    watch: t(locale, "watchOn"),
                  }}
                />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <span className="label bg-paper px-2.5 py-1.5 text-ink ring-1 ring-inset ring-rule">
                  {titleOf(project.track)}
                </span>
                {project.prize !== null && (
                  <span className="label bg-ink px-2.5 py-1.5 text-paper">
                    {t(locale, "winnerBadge", { rank: project.prize.rank })}
                    {project.prize.label === null ? "" : ` · ${project.prize.label}`}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 id={`project-${project.team}-title`} className="display text-[1.3125rem] font-bold leading-tight">
                  <Link href={`/hackathons/${slug}/projects/${project.team}`} className="hover:text-ink-soft">
                    {project.title}
                  </Link>
                </h3>
                {project.teamName !== null && project.teamName !== project.title && (
                  <p className="mt-1 text-[0.875rem] text-ink-soft">{project.teamName}</p>
                )}
                {project.summary !== null && (
                  <p className="mt-2 text-[1rem] leading-relaxed text-ink-soft">{project.summary}</p>
                )}
              </div>

              <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-rule pt-4 text-[0.875rem]">
                {project.repositoryUrl !== null && (
                  <li>
                    <a href={project.repositoryUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      {t(locale, "repository")}
                    </a>
                  </li>
                )}
                {project.liveUrl !== null && (
                  <li>
                    <a href={project.liveUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      {t(locale, "live")}
                    </a>
                  </li>
                )}
                <li>
                  <a href={here} className="underline underline-offset-4">
                    {t(locale, "shareLink")}
                  </a>
                </li>
                <li>
                  <a
                    href={`/hackathons/${slug}/showcase/card?team=${project.team}${locale === "en" ? "" : `&lang=${locale}`}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {t(locale, "share")}
                  </a>
                </li>
              </ul>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
