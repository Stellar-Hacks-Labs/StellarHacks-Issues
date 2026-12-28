import type { Metadata } from "next";

import { t, type Locale } from "./messages";
import type { ShowcaseProject } from "./filter";

/**
 * The tags a link preview is drawn from.
 *
 * The image is our own route and not a screenshot, and it is generated from the
 * same public fields the page shows. A project link (`?project=N`) gets a card
 * about that project; anything else gets the event's.
 */

export function cardPath(slug: string, locale: Locale, team?: number): string {
  const query = new URLSearchParams();

  if (team !== undefined) query.set("team", String(team));
  if (locale !== "en") query.set("lang", locale);

  const text = query.toString();

  return `/hackathons/${slug}/showcase/card${text === "" ? "" : `?${text}`}`;
}

export function showcaseMetadata(input: {
  origin: string;
  slug: string;
  name: string;
  locale: Locale;
  count: number;
  project: ShowcaseProject | null;
}): Metadata {
  const { origin, slug, name, locale, count, project } = input;
  const title = project === null ? t(locale, "title", { name }) : `${project.title} · ${name}`;
  const description =
    project === null
      ? t(locale, "ogDescription", { count, name })
      : (project.summary ?? t(locale, "ogDescription", { count, name }));
  const image = {
    url: cardPath(slug, locale, project?.team),
    width: 1200,
    height: 630,
    alt: title,
  };

  return {
    metadataBase: new URL(origin),
    description,
    openGraph: {
      type: "website",
      siteName: "StelHacks",
      title,
      description,
      locale: locale === "tr" ? "tr_TR" : "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    alternates: { canonical: `/hackathons/${slug}/showcase` },
  };
}
