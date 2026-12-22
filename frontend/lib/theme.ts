import { contrastRatio, meetsWCAG_AA } from "./contrast";

/**
 * Organizer theme settings, checked before anything is saved.
 *
 * A theme is presentation. It does not change a rule, a score, or a payment.
 * What it can do is make a page unreadable, or drop the proof link that lets a
 * reader check the result without trusting the organizer. Both of those are
 * refused here, so a handler and a form share one answer.
 */

/** Faces already loaded by the root layout, plus the system stack. */
export const THEME_FONTS = ["bricolage", "archivo", "system", "jetbrains"] as const;

export type ThemeFont = (typeof THEME_FONTS)[number];

export interface Theme {
  logoUrl: string | null;
  ink: string;
  paper: string;
  accent: string;
  displayFont: ThemeFont;
  bodyFont: ThemeFont;
}

export type ThemePlan = { ok: true; theme: Theme } | { ok: false; error: string };

const HEX = /^#[0-9a-fA-F]{6}$/;
const LOGO_MAX = 2048;

function refuse(error: string): ThemePlan {
  return { ok: false, error };
}

function isFont(value: unknown): value is ThemeFont {
  return typeof value === "string" && (THEME_FONTS as readonly string[]).includes(value);
}

function colour(value: unknown, name: string): string | null {
  return typeof value === "string" && HEX.test(value) ? value.toLowerCase() : null;
}

/**
 * Whether a draft may be saved.
 *
 * Text needs 4.5:1 against the page. The accent is a UI colour, so 3:1 is the
 * bar, which is the same split `meetsWCAG_AA` already uses for large text and
 * components. A request that asks to hide the proof link is refused even when
 * every colour passes.
 */
export function planTheme(input: unknown): ThemePlan {
  if (typeof input !== "object" || input === null) {
    return refuse("a theme is an object");
  }

  const body = input as Record<string, unknown>;

  if (body["hideProof"] === true || body["hide_proof"] === true || body["showProof"] === false) {
    return refuse("the proof link cannot be hidden");
  }

  const ink = colour(body["ink"], "ink");
  const paper = colour(body["paper"], "paper");
  const accent = colour(body["accent"], "accent");

  if (ink === null || paper === null || accent === null) {
    return refuse("ink, paper and accent have to be #RRGGBB colours");
  }

  const text = meetsWCAG_AA(ink, paper);

  if (!text.pass) {
    return refuse(
      `ink on paper is ${text.ratio.toFixed(2)}:1, below the WCAG AA ${text.required}:1 needed for text`,
    );
  }

  const mark = contrastRatio(accent, paper);

  if (mark < 3) {
    return refuse(`accent on paper is ${mark.toFixed(2)}:1, below the 3:1 needed for a UI colour`);
  }

  if (!isFont(body["displayFont"]) || !isFont(body["bodyFont"])) {
    return refuse(`fonts have to be one of ${THEME_FONTS.join(", ")}`);
  }

  let logoUrl: string | null = null;

  if (body["logoUrl"] !== undefined && body["logoUrl"] !== null && body["logoUrl"] !== "") {
    if (typeof body["logoUrl"] !== "string" || body["logoUrl"].length > LOGO_MAX) {
      return refuse("the logo has to be an https URL of at most 2048 characters");
    }

    try {
      const url = new URL(body["logoUrl"]);

      if (url.protocol !== "https:") {
        return refuse("the logo has to be an https URL");
      }
    } catch {
      return refuse("the logo has to be an https URL");
    }

    logoUrl = body["logoUrl"];
  }

  return {
    ok: true,
    theme: {
      logoUrl,
      ink,
      paper,
      accent,
      displayFont: body["displayFont"],
      bodyFont: body["bodyFont"],
    },
  };
}

/** CSS font stack for a theme face the layout already loaded. */
export function fontStack(font: ThemeFont): string {
  switch (font) {
    case "bricolage":
      return 'var(--font-display-loaded), "Helvetica Neue", Arial, sans-serif';
    case "archivo":
      return 'var(--font-technical), "Helvetica Neue", Arial, sans-serif';
    case "jetbrains":
      return 'var(--font-mono-loaded), ui-monospace, "SF Mono", monospace';
    case "system":
      return '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif';
  }
}
