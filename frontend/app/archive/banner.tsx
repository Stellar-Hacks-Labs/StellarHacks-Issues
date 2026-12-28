import { presentHackathon } from "../../lib/import/present";
import type { ImportProvider } from "../../lib/import/archive";

/**
 * The label every archive surface carries.
 *
 * It sits above the title rather than in a footnote, because a reader who
 * skims a project list is exactly the reader who would otherwise take an
 * imported gallery for a result this platform computed.
 */
export function ArchiveBanner({
  provider,
  sourceUrl,
}: {
  provider: ImportProvider;
  sourceUrl: string;
}) {
  const notice = presentHackathon({ provider, sourceUrl });

  return (
    <aside className="rounded-lg bg-paper-sunk px-4 py-3 text-[0.9375rem] leading-relaxed text-ink ring-1 ring-rule">
      <p className="font-medium">{notice.banner}</p>
      <p className="mt-1 text-ink-soft">
        Source:{" "}
        <a href={notice.sourceUrl} className="underline underline-offset-2" rel="noreferrer">
          {notice.sourceUrl}
        </a>
      </p>
    </aside>
  );
}
