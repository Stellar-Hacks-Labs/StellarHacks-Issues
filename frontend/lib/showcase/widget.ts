import { applyFilter, arranged, type ShowcaseProject } from "./filter";
import { t, type Locale } from "./messages";
import { titleOf } from "../words";
import { httpsOnly } from "./url";

/**
 * The embeddable widget, as one self-contained HTML document.
 *
 * It is a string rather than a React page on purpose. A page inside the app
 * would inherit the header, the wallet provider and a bundle of script, and an
 * organizer's visitors would pay for all of it inside a frame. This document
 * has no script, no font, no cookie and no request except the project banners,
 * and its policy forbids everything else.
 *
 * It carries no secret and reads nothing a signed-out visitor could not: it is
 * built from the same public model as the showcase page.
 */

export const WIDGET_LIMIT = { min: 1, max: 12, fallback: 6 } as const;

/**
 * Any site may frame the widget, which is the point of it, so `frame-ancestors`
 * is open. Everything else is closed: no script can run, nothing can be
 * submitted, nothing can navigate the frame by itself, and images may only come
 * over https.
 */
export const WIDGET_HEADERS: Record<string, string> = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy": [
    "default-src 'none'",
    "img-src https: data:",
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors *",
  ].join("; "),
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-resource-policy": "cross-origin",
  "cache-control": "public, max-age=300, s-maxage=300, stale-while-revalidate=3600",
};

export function limitOf(value: string | null): number {
  const n = Number(value);

  return Number.isInteger(n) && n >= WIDGET_LIMIT.min && n <= WIDGET_LIMIT.max ? n : WIDGET_LIMIT.fallback;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderWidget(input: {
  origin: string;
  slug: string;
  name: string;
  locale: Locale;
  projects: ShowcaseProject[];
  track: string | null;
  limit: number;
}): string {
  const { origin, slug, name, locale, track, limit } = input;
  const pool = applyFilter(input.projects, { track, prize: null, page: 1 });
  const shown = arranged(pool).slice(0, limit);
  const home = `${origin}/hackathons/${slug}/showcase${locale === "en" ? "" : "?lang=" + locale}`;

  const items = shown
    .map((project) => {
      const banner = httpsOnly(project.bannerUrl);
      const href = `${origin}/hackathons/${slug}/projects/${project.team}`;
      const badge =
        project.prize === null
          ? ""
          : `<span class="b">${escapeHtml(t(locale, "winnerBadge", { rank: project.prize.rank }))}</span>`;

      return [
        "<li>",
        `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">`,
        banner === null
          ? '<span class="i" aria-hidden="true"></span>'
          : `<img class="i" src="${escapeHtml(banner)}" alt="" loading="lazy" decoding="async" width="320" height="128">`,
        `<span class="k">${escapeHtml(titleOf(project.track))}</span>`,
        `<strong>${escapeHtml(project.title)}</strong>`,
        project.summary === null ? "" : `<span class="s">${escapeHtml(project.summary)}</span>`,
        badge,
        "</a>",
        "</li>",
      ].join("");
    })
    .join("");

  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(t(locale, "title", { name }))}</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#15171a;background:#fff}
h1{font-size:1.05rem;margin:0 0 12px}
ul{list-style:none;margin:0;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}
li a{display:flex;flex-direction:column;gap:4px;height:100%;padding:0 0 12px;border:1px solid #d8dbe0;color:inherit;text-decoration:none;overflow:hidden}
li a:hover,li a:focus-visible{border-color:#15171a;outline:2px solid #15171a;outline-offset:-2px}
.i{display:block;width:100%;aspect-ratio:5/2;object-fit:cover;background:#eceef1;border-bottom:1px solid #d8dbe0;margin-bottom:6px}
li a>:not(.i){margin:0 12px}
.k{font-size:.75rem;letter-spacing:.04em;text-transform:uppercase;color:#4a5058}
.s{color:#4a5058;font-size:.875rem;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.b{align-self:flex-start;font-size:.75rem;font-weight:600;padding:2px 8px;background:#15171a;color:#fff}
footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:14px;font-size:.875rem}
footer a{color:#15171a}
@media (prefers-reduced-motion:no-preference){li a{transition:border-color .15s}}
</style>
</head>
<body>
<h1>${escapeHtml(name)}${track === null ? "" : ` · ${escapeHtml(titleOf(track))}`}</h1>
${shown.length === 0 ? `<p>${escapeHtml(t(locale, "empty"))}</p>` : `<ul>${items}</ul>`}
<footer><a href="${escapeHtml(home)}" target="_blank" rel="noopener">${escapeHtml(t(locale, "widgetAll", { count: input.projects.length }))}</a><span>${escapeHtml(t(locale, "widgetPowered"))}</span></footer>
</body>
</html>`;
}

/** The snippet an organizer pastes, written so it keeps working and keeps the widget sandboxed. */
export function snippetOf(input: {
  origin: string;
  slug: string;
  name: string;
  locale: Locale;
  track: string | null;
}): string {
  const query = new URLSearchParams();

  if (input.track !== null) query.set("track", input.track);
  if (input.locale !== "en") query.set("lang", input.locale);

  const text = query.toString();
  const src = `${input.origin}/embed/${input.slug}${text === "" ? "" : `?${text}`}`;

  return `<iframe src="${escapeHtml(src)}" title="${escapeHtml(t(input.locale, "embedFrame", { name: input.name }))}" width="100%" height="560" style="border:0;max-width:100%" loading="lazy" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
}
