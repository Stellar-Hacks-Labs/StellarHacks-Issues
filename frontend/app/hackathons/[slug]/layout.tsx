import type { CSSProperties, ReactNode } from "react";

import { canonicalConstitution, canonicalProof } from "../../../lib/domain";
import { fontStack } from "../../../lib/theme";
import { canonicalOrigin, contractOfSlug, themeOf } from "../../../lib/white-label";

/**
 * Dress one hackathon, and keep the proof link on the page.
 *
 * The link is rendered here rather than inside the theme, so a saved theme has
 * no field that can remove it. Proof and constitution addresses point at the
 * canonical StelHacks record even when the reader arrived on a custom domain.
 */
export default async function HackathonLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const contract = await contractOfSlug(slug);
  const theme = contract === null ? null : await themeOf(contract);
  const origin = canonicalOrigin();

  const style: CSSProperties | undefined =
    theme === null
      ? undefined
      : {
          color: theme.ink,
          background: theme.paper,
          fontFamily: fontStack(theme.bodyFont),
          ["--color-ink" as string]: theme.ink,
          ["--color-paper" as string]: theme.paper,
          ["--color-signal-deep" as string]: theme.accent,
          ["--font-display" as string]: fontStack(theme.displayFont),
        };

  return (
    <div style={style}>
      <p className="border-b border-rule px-6 py-3 text-[0.875rem]">
        {theme?.logoUrl ? (
          // The logo is an organizer URL, already required to be https when saved.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={theme.logoUrl} alt="" className="mr-3 inline-block h-6 w-6 object-contain" />
        ) : null}
        <a className="underline underline-offset-4" href={canonicalProof(slug, origin)}>
          Proof
        </a>
        <span aria-hidden="true"> · </span>
        <a className="underline underline-offset-4" href={canonicalConstitution(slug, origin)}>
          Constitution
        </a>
      </p>
      {children}
    </div>
  );
}
