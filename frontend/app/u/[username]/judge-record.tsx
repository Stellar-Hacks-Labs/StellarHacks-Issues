import type { CountedMetric, JudgeTrackRecord } from "../../../lib/judge-record";
import { explorerFor } from "../../../lib/explorer";

/**
 * The public half of a judge's history: counts that each open the record they
 * came from.
 *
 * Numbers are links. A count of one opens that source; a count of many opens
 * the first source and the list under it still names every row, so nothing on
 * the panel is an uncheckable claim.
 */

const METRICS: {
  key: keyof JudgeTrackRecord;
  title: string;
  said: string;
}[] = [
  {
    key: "hackathonsJudged",
    title: "Hackathons judged",
    said: "Events whose locked constitution named this wallet on the bench.",
  },
  {
    key: "scorecardsOnTime",
    title: "Scorecards on time",
    said: "Revealed scorecards. Inclusion under the sealed root is the on-time proof.",
  },
  {
    key: "quorumParticipation",
    title: "Quorum participation",
    said: "Scorecards that counted toward a team that made the published ranking.",
  },
  {
    key: "conflictDeclarations",
    title: "Conflict declarations",
    said: "Public recusals recorded on chain for this wallet.",
  },
  {
    key: "appealsUpheldAgainst",
    title: "Appeals upheld against",
    said: "Disqualification votes this judge signed that the case later did not uphold.",
  },
];

export function JudgeRecordPanel({
  record,
  addresses,
}: {
  record: JudgeTrackRecord;
  addresses: string[];
}) {
  return (
    <section className="rounded-lg bg-paper p-6 ring-1 ring-rule">
      <h2 className="text-[1.1875rem]">Judge track record</h2>
      <p className="mt-2 max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-soft">
        Derived from public chain records only. Sealed scores never appear here.
      </p>

      {addresses.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-[0.8125rem] text-ink-faint">
          {addresses.map((address) => (
            <li key={address}>
              <a
                href={explorerFor("account", address)}
                target="_blank"
                rel="noreferrer"
                className="tabular underline underline-offset-4 hover:text-ink-soft"
              >
                {shorten(address)}
              </a>
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-6 grid gap-6">
        {METRICS.map((metric) => (
          <Metric key={metric.key} title={metric.title} said={metric.said} value={record[metric.key]} />
        ))}
      </dl>
    </section>
  );
}

function Metric({
  title,
  said,
  value,
}: {
  title: string;
  said: string;
  value: CountedMetric;
}) {
  const anchor = value.sources[0]?.href;

  return (
    <div className="grid gap-2 border-t border-rule pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <dt className="text-[1rem] font-medium text-ink">{title}</dt>
        <dd className="tabular-nums text-[1.25rem] text-ink">
          {anchor !== undefined ? (
            <a href={anchor} className="underline underline-offset-4 hover:text-ink-soft">
              {value.count}
            </a>
          ) : (
            value.count
          )}
        </dd>
      </div>

      <p className="text-[0.875rem] text-ink-soft">{said}</p>

      {value.sources.length > 0 && (
        <ul className="grid gap-1.5">
          {value.sources.map((source) => (
            <li key={`${source.href}:${source.label}`}>
              <a
                href={source.href}
                className="text-[0.875rem] text-ink underline underline-offset-4 hover:text-ink-soft"
              >
                {source.name ?? source.slug ?? source.contractId}
                <span className="text-ink-faint"> — {source.label}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function shorten(address: string): string {
  return address.length <= 12 ? address : `${address.slice(0, 4)}…${address.slice(-4)}`;
}
