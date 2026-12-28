import type { NextConfig } from "next";

import { API_VERSION } from "./lib/public-api/openapi";
import { EDGE_CACHE_HEADER } from "./lib/public-api/cache";

/**
 * One header rule, for the public API's prefix.
 *
 * The routes set their own `cache-control` per answer, because how long an
 * answer may be reused depends on the event's phase — a settled hackathon never
 * changes again, one mid judging changes every few minutes. This rule is the
 * floor underneath that: it applies to anything served from the prefix without
 * a route having set one, so a new route cannot accidentally ship as
 * uncacheable and put every dashboard's polling straight onto the database.
 *
 * The value is imported rather than written here, so the config and the routes
 * cannot disagree about the policy.
 */

/**
 * The showcase opens a video frame only after a click, and only from the two
 * hosts below. Saying so in a policy turns "we do not load anything else" from
 * a habit into something the browser enforces. Only the two directives that
 * matter are set, so nothing else on the page is restricted by it.
 *
 * It may not be framed by other sites: the embeddable widget is its own route
 * (`/embed/[slug]`) with its own, open, policy.
 */
const showcasePolicy = [
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: `/api/${API_VERSION}/:path*`,
        headers: [EDGE_CACHE_HEADER],
      },
      {
        source: "/hackathons/:slug/showcase",
        headers: [
          { key: "Content-Security-Policy", value: showcasePolicy },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
