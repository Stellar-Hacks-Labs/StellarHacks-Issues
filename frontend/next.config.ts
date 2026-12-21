import type { NextConfig } from "next";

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
