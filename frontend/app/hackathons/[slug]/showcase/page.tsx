import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Measure } from "../../../components/primitives";
import {
  applyFilter,
  arranged,
  pageOf,
  paidRanks,
  PAGE_SIZE,
  parseFilter,
  queryOf,
} from "../../../../lib/showcase/filter";
import { localeOf, t } from "../../../../lib/showcase/messages";
import { showcaseMetadata } from "../../../../lib/showcase/meta";
import { originOf } from "../../../../lib/showcase/origin";
import { showcaseOf } from "../../../../lib/showcase/read";
import { snippetOf } from "../../../../lib/showcase/widget";
import { titleOf } from "../../../../lib/words";
import { ShowcaseGrid } from "./grid";

/**
 * What a closed hackathon made, laid out for people who were not in it.
 *
 * The audience is a sponsor, a journalist or a hiring manager who follows a
 * link: they want to see the work, filter it to the part they care about, play
 * a demo and send a link on. So the page is server rendered, the filters are a
 * form that works without script, and nothing third-party is contacted until a
 * video is played.
 *
 * It exists only for an event that has closed and is public. See
 * `lib/showcase/state.ts`.
 */

export const revalidate = 0;

type Props = PageProps<"/hackathons/[slug]/showcase">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, asked, requestHeaders] = await Promise.all([params, searchParams, headers()]);
  const showcase = await showcaseOf(slug);

  if (showcase === null) {
    return {};
  }

  const team = Number(Array.isArray(asked["project"]) ? asked["project"][0] : asked["project"]);

  return showcaseMetadata({
    origin: originOf(requestHeaders),
    slug,
    name: showcase.hackathon.name,
    locale: localeOf(asked["lang"]),
    count: showcase.projects.length,
    project: showcase.projects.find((project) => project.team === team) ?? null,
  });
}

export default async function Showcase({ params, searchParams }: Props) {
  const [{ slug }, asked, requestHeaders] = await Promise.all([params, searchParams, headers()]);
  const showcase = await showcaseOf(slug);

  if (showcase === null) {
    notFound();
  }

  const locale = localeOf(asked["lang"]);
  const { hackathon, tracks, projects } = showcase;
  const filter = parseFilter(asked, tracks, paidRanks(projects));
  const narrowed = arranged(applyFilter(projects, filter));
  const pages = Math.max(1, Math.ceil(narrowed.length / PAGE_SIZE));
  const page = Math.min(filter.page, pages);
  const shown = pageOf(narrowed, page);
  const highlighted = Number(Array.isArray(asked["project"]) ? asked["project"][0] : asked["project"]);
  const lang: Record<string, string> = locale === "en" ? {} : { lang: locale };
  const origin = originOf(requestHeaders);

  return (
    <main className="flex-1">
      <Measure wide className="py-10">
        <p className="label text-ink-faint">
          <Link href={`/hackathons/${slug}`} className="hover:text-ink">
            {hackathon.name}
          </Link>
          {" / "}
          <span className="text-ink">{t(locale, "eyebrow")}</span>
        </p>

        <h1 className="display mt-3 text-[2.25rem] font-bold leading-tight">
          {t(locale, "title", { name: hackathon.name })}
        </h1>
        <p className="mt-3 max-w-[44rem] text-[1.0625rem] leading-relaxed text-ink-soft">
          {t(locale, "intro", { name: hackathon.name })}
        </p>

        {/* A plain GET form. The narrowed view is the address, so it can be sent
            to somebody, and it needs no script to work. */}
        <form
          method="get"
          aria-label={t(locale, "filters")}
          className="mt-8 flex flex-wrap items-end gap-4 border-y border-rule py-5"
        >
          {locale !== "en" && <input type="hidden" name="lang" value={locale} />}

          <label className="flex flex-col gap-1 text-[0.875rem]">
            <span className="label text-ink-soft">{t(locale, "track")}</span>
            <select name="track" defaultValue={filter.track ?? ""} className="h-10 min-w-48 border border-rule bg-paper px-3">
              <option value="">{t(locale, "allTracks")}</option>
              {tracks.map((track) => (
                <option key={track} value={track}>
                  {titleOf(track)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[0.875rem]">
            <span className="label text-ink-soft">{t(locale, "prize")}</span>
            <select name="prize" defaultValue={filter.prize ?? ""} className="h-10 min-w-48 border border-rule bg-paper px-3">
              <option value="">{t(locale, "anyPrize")}</option>
              <option value="winners">{t(locale, "winners")}</option>
              {paidRanks(projects).map((rank) => (
                <option key={rank} value={String(rank)}>
                  {t(locale, "place", { rank })}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className="h-10 bg-ink px-5 text-[0.875rem] text-paper hover:bg-ink/90">
            {t(locale, "apply")}
          </button>
          {(filter.track !== null || filter.prize !== null) && (
            <Link href={`/hackathons/${slug}/showcase${queryOf({ track: null, prize: null, page: 1 }, lang)}`} className="h-10 content-center text-[0.875rem] underline underline-offset-4">
              {t(locale, "reset")}
            </Link>
          )}
        </form>

        <p role="status" className="mt-4 text-[0.875rem] text-ink-soft">
          {t(locale, "count", { shown: narrowed.length, total: projects.length })}
        </p>

        <h2 className="sr-only">{t(locale, "projects")}</h2>

        {shown.length === 0 ? (
          <p className="mt-8 text-[1rem] text-ink-soft">
            {t(locale, projects.length === 0 ? "empty" : "emptyFiltered")}
          </p>
        ) : (
          <ShowcaseGrid
            slug={slug}
            locale={locale}
            projects={shown}
            highlighted={Number.isInteger(highlighted) ? highlighted : null}
          />
        )}

        {pages > 1 && (
          <nav aria-label={t(locale, "pagination")} className="mt-8 flex items-center gap-4 text-[0.875rem]">
            {page > 1 && (
              <Link href={`/hackathons/${slug}/showcase${queryOf({ ...filter, page: page - 1 }, lang)}`} rel="prev" className="underline underline-offset-4">
                {t(locale, "previous")}
              </Link>
            )}
            <span aria-current="page">
              {page} / {pages}
            </span>
            {page < pages && (
              <Link href={`/hackathons/${slug}/showcase${queryOf({ ...filter, page: page + 1 }, lang)}`} rel="next" className="underline underline-offset-4">
                {t(locale, "more")}
              </Link>
            )}
          </nav>
        )}

        <section aria-labelledby="embed-title" className="mt-14 border-t border-rule pt-8">
          <h2 id="embed-title" className="display text-[1.3125rem] font-bold">
            {t(locale, "embedTitle")}
          </h2>
          <p className="mt-2 max-w-[44rem] text-[0.9375rem] text-ink-soft">{t(locale, "embedHelp")}</p>
          <label className="mt-4 block">
            <span className="label text-ink-soft">{t(locale, "embedLabel")}</span>
            <textarea
              readOnly
              rows={3}
              value={snippetOf({ origin, slug, name: hackathon.name, locale, track: filter.track })}
              className="mt-1 block w-full border border-rule bg-paper-sunk p-3 font-mono text-[0.8125rem]"
            />
          </label>
        </section>
      </Measure>
    </main>
  );
}
