import { originOf } from "../../../lib/showcase/origin";
import { localeOf } from "../../../lib/showcase/messages";
import { showcaseOf } from "../../../lib/showcase/read";
import { limitOf, renderWidget, WIDGET_HEADERS } from "../../../lib/showcase/widget";

/**
 * The showcase as a frame an organizer can put on their own site.
 *
 * `?track=` narrows it to one track, `?limit=` sets how many projects (1 to
 * 12), `?lang=tr` switches the language. Nothing else is read from the address,
 * and nothing about the reader is: there is no cookie, no session and no
 * secret in this route, so it is safe to serve to any origin.
 *
 * An event that has not closed, or is not public, answers 404 with the same
 * headers, so the route does not say which of the two it was.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, url] = [await params, new URL(request.url)];
  const locale = localeOf(url.searchParams.get("lang"));
  const showcase = await showcaseOf(slug);

  if (showcase === null) {
    return new Response("Not found", {
      status: 404,
      headers: { ...WIDGET_HEADERS, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }

  const asked = url.searchParams.get("track");
  const html = renderWidget({
    origin: originOf(request.headers),
    slug,
    name: showcase.hackathon.name,
    locale,
    projects: showcase.projects,
    track: asked !== null && showcase.tracks.includes(asked) ? asked : null,
    limit: limitOf(url.searchParams.get("limit")),
  });

  return new Response(html, { status: 200, headers: WIDGET_HEADERS });
}
