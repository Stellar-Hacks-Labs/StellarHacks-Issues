import type { CriterionGuidance } from "../../lib/content";
import { figure } from "../../lib/marks";

/**
 * What the organizer says about scoring one criterion, under its name.
 *
 * The sentence is always in view and the examples are folded: a judge needs the
 * first on every project and the second when a mark is in doubt. An example's
 * score is shown in the criterion's own points, because that is what is being
 * typed beside it.
 */
export function GuidanceNote({
  guidance,
  worth,
}: {
  guidance: CriterionGuidance;
  /** What the criterion is worth out of the hundred. */
  worth: number;
}) {
  const anchors = [...(guidance.anchors ?? [])].sort((a, b) => b.score - a.score);

  return (
    <div className="mt-2 max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-soft">
      {guidance.text !== undefined && <p className="whitespace-pre-line">{guidance.text}</p>}

      {anchors.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer text-ink underline-offset-4 hover:underline">
            {anchors.length === 1 ? "One example" : `${anchors.length} examples`}
          </summary>

          <dl className="mt-2 grid gap-2">
            {anchors.map((anchor, at) => (
              <div key={at} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3">
                <dt className="tabular text-ink">
                  {figure((anchor.score * worth) / 100)} of {figure(worth)}
                </dt>
                <dd className="whitespace-pre-line">{anchor.example}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
