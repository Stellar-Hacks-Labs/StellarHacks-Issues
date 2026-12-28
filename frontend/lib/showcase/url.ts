/**
 * An address a team wrote, or nothing when it is not an https link.
 *
 * Teams type these, so they are checked before anything draws them as a link
 * or an image: `javascript:` and `data:` addresses never reach the page.
 */
export function httpsOnly(url: string | null): string | null {
  if (url === null) {
    return null;
  }

  try {
    const parsed = new URL(url);

    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}
