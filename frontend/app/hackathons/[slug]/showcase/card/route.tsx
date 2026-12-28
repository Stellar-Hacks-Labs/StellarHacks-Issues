import { ImageResponse } from "next/og";

import { localeOf, t } from "../../../../../lib/showcase/messages";
import { showcaseOf } from "../../../../../lib/showcase/read";
import { titleOf } from "../../../../../lib/words";

/**
 * The share card for an event, or for one project in it with `?team=N`.
 *
 * Drawn from the same public fields as the page and nothing else: names, the
 * track, the place and a few words of the summary. It fetches no image, so
 * rendering a card never makes a request to a site the team chose, and the card
 * for a project that has no banner is not different in kind from one that does.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, url] = [await params, new URL(request.url)];
  const locale = localeOf(url.searchParams.get("lang"));
  const showcase = await showcaseOf(slug);

  if (showcase === null) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }

  const team = Number(url.searchParams.get("team"));
  const project = Number.isInteger(team) ? showcase.projects.find((one) => one.team === team) : undefined;
  const name = showcase.hackathon.name;

  const headline = project?.title ?? name;
  const kicker = project === undefined ? t(locale, "ogKicker") : `${name} · ${titleOf(project.track)}`;
  const body =
    project === undefined
      ? t(locale, "ogProjects", { count: showcase.projects.length })
      : (project.summary ?? project.teamName ?? "");
  const badge =
    project?.prize == null
      ? null
      : [t(locale, "winnerBadge", { rank: project.prize.rank }), project.prize.label].filter(Boolean).join(" · ");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#f6f4ee",
          color: "#15171a",
        }}
      >
        <div style={{ display: "flex", fontSize: 32, letterSpacing: 2, textTransform: "uppercase" }}>{kicker}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {badge === null ? null : (
            <div style={{ display: "flex", alignSelf: "flex-start", padding: "8px 20px", background: "#15171a", color: "#fff", fontSize: 30 }}>
              {badge}
            </div>
          )}
          <div style={{ display: "flex", fontSize: headline.length > 36 ? 64 : 88, fontWeight: 700, lineHeight: 1.05 }}>
            {headline.slice(0, 90)}
          </div>
          <div style={{ display: "flex", fontSize: 34, color: "#4a5058" }}>{body.slice(0, 140)}</div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#4a5058" }}>StelHacks</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "cache-control": "public, max-age=3600, stale-while-revalidate=86400" },
    },
  );
}
