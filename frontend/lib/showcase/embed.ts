/**
 * Which demo videos can be played in place, and from where.
 *
 * Only two providers are accepted, and only on their privacy-enhanced hosts:
 * YouTube through `youtube-nocookie.com` and Vimeo through its player with the
 * do-not-track flag. The id is validated rather than copied, so a pasted link
 * can never put anything but an id into the frame's address.
 *
 * Nothing here makes a request. The page draws a facade from the result and
 * the frame is only created after somebody presses play.
 */

export type Embed = {
  provider: "youtube" | "vimeo";
  id: string;
  /** The host the frame will load from, said to the reader before they press play. */
  host: string;
  /** The frame's address. Has autoplay set, because it is only ever used after a click. */
  src: string;
  /** Where the video lives on its own site, for a reader who would rather go there. */
  watch: string;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{1,12}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
]);

export function embedOf(url: string | null | undefined): Embed | null {
  if (url === null || url === undefined) {
    return null;
  }

  let parsed: URL;

  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const parts = parsed.pathname.split("/").filter((part) => part.length > 0);

  if (host === "youtu.be") {
    return youtube(parts[0]);
  }

  if (YOUTUBE_HOSTS.has(host)) {
    if (parts[0] === "watch") {
      return youtube(parsed.searchParams.get("v") ?? undefined);
    }

    if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") {
      return youtube(parts[1]);
    }

    return null;
  }

  if (host === "vimeo.com") {
    return vimeo(parts[0]);
  }

  if (host === "player.vimeo.com" && parts[0] === "video") {
    return vimeo(parts[1]);
  }

  return null;
}

function youtube(id: string | undefined): Embed | null {
  if (id === undefined || !YOUTUBE_ID.test(id)) {
    return null;
  }

  return {
    provider: "youtube",
    id,
    host: "www.youtube-nocookie.com",
    src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
    watch: `https://www.youtube.com/watch?v=${id}`,
  };
}

function vimeo(id: string | undefined): Embed | null {
  if (id === undefined || !VIMEO_ID.test(id)) {
    return null;
  }

  return {
    provider: "vimeo",
    id,
    host: "player.vimeo.com",
    src: `https://player.vimeo.com/video/${id}?dnt=1&autoplay=1`,
    watch: `https://vimeo.com/${id}`,
  };
}

/** The frame hosts the showcase is allowed to open, for its Content-Security-Policy. */
export const FRAME_HOSTS = ["https://www.youtube-nocookie.com", "https://player.vimeo.com"] as const;
