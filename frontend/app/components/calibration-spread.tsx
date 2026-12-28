import { MIN_JUDGES, type CriterionSpread } from "../../lib/calibration";
import { figure } from "../../lib/marks";
import { titleOf } from "../../lib/words";

/** How far apart the panel was on one sample, in each criterion's own points. */
export function CalibrationSpread({
  spread,
  worth,
}: {
  spread: CriterionSpread[] | null;
  /** What each criterion is worth out of the hundred, by symbol. */
  worth: Record<string, number>;
}) {
  if (spread === null) {
    return (
      <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
        Fewer than {MIN_JUDGES} judges marked this one, so the marks stay private.
      </p>
    );
  }

  return (
    <table className="mt-3 w-full max-w-[40rem] text-left text-[0.9375rem]">
      <thead className="text-ink-faint">
        <tr>
          <th className="py-2 font-normal">Criterion</th>
          <th className="py-2 font-normal">Panel average</th>
          <th className="py-2 font-normal">Typical difference</th>
        </tr>
      </thead>

      <tbody>
        {spread.map((row) => {
          const points = worth[row.criterion] ?? 0;

          return (
            <tr key={row.criterion} className="border-t border-rule">
              <th className="py-2.5 pr-4 font-normal text-ink">{titleOf(row.criterion)}</th>
              <td className="tabular py-2.5 pr-4 text-ink">
                about {figure((row.average * points) / 100)} of {figure(points)}
              </td>
              <td className="tabular py-2.5 text-ink">
                {row.apart === 0 ? "close to none" : `about ${figure((row.apart * points) / 100)}`}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
