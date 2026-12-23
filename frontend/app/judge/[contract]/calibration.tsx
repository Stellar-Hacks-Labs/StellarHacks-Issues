"use client";

import { useCallback, useEffect, useState } from "react";

import { CalibrationSpread } from "../../components/calibration-spread";
import { GuidanceNote } from "../../components/guidance-note";
import { Button } from "../../components/primitives";
import { useWallet } from "../../components/wallet-context";
import type { RoundView, Sample } from "../../../lib/calibration";
import { readRound, writeRound } from "../../../lib/calibration-client";
import type { CriterionGuidance } from "../../../lib/content";
import { writtenContentOf } from "../../../lib/guidance";
import { figure, rawOf, within, worthOf } from "../../../lib/marks";
import { rulesFor, type Criterion, type Rules } from "../../../lib/rules";
import { titleOf } from "../../../lib/words";

/**
 * Practice before judging, on projects that are not in the event.
 *
 * Above the scoring desk and absent from it: this marks samples through its own
 * handler, never builds a scorecard and never asks the wallet to sign one. An
 * event without a round draws nothing here.
 */
export function Calibration({ contractId }: { contractId: string }) {
  const { wallet } = useWallet();
  const address = wallet?.address ?? null;
  const [round, setRound] = useState<RoundView | null>(null);
  const [rules, setRules] = useState<Rules | null>(null);
  const [guidance, setGuidance] = useState<Record<string, Record<string, CriterionGuidance>>>({});

  const load = useCallback(async () => {
    const found = await readRound(contractId, address).catch(() => null);

    if (found !== null) {
      const [frozen, written] = await Promise.all([
        rulesFor(contractId).catch(() => null),
        fetch(`/api/hackathon?contract=${contractId}`)
          .then((answer) => (answer.ok ? answer.json() : null))
          .then((row: Record<string, unknown> | null) => (row === null ? null : writtenContentOf(row)))
          .catch(() => null),
      ]);

      setRules(frozen);
      setGuidance(written?.versions[written.authoritative]?.guidance ?? {});
    }

    setRound(found);
  }, [contractId, address]);

  useEffect(() => {
    void load();
  }, [load]);

  const assigned = rules?.judgeTracks?.find((judge) => judge.address === address)?.tracks;

  if (round === null || rules === null || assigned === undefined) {
    return null;
  }

  const samples = round.samples
    .map((sample, at) => ({ sample, at }))
    .filter(({ sample }) => assigned.includes(sample.track));

  if (samples.length === 0) {
    return null;
  }

  return (
    <section className="mb-10 rounded-[1.25rem] bg-paper p-6 ring-1 ring-rule sm:p-8">
      <h2 className="text-[1.5rem] font-semibold text-ink">Calibration</h2>

      <p className="mt-2 max-w-[44rem] text-[1rem] leading-relaxed text-ink-soft">
        {round.open
          ? "Mark these sample projects the way you would mark a real one. It is practice: these marks never count toward any result. When the organizer closes the round you will see how far apart the panel was, without names."
          : "The practice round is over. This is how far apart the panel was on each sample. These marks do not count toward any result."}
      </p>

      <div className="mt-6 grid gap-8">
        {samples.map(({ sample, at }) => {
          const criteria = rules.tracks.find((track) => track.id === sample.track)?.criteria ?? [];

          return (
            <article key={at} className="border-t border-rule pt-5">
              <SampleHeading sample={sample} />

              {round.open ? (
                <Practice
                  key={address}
                  criteria={criteria}
                  guidance={guidance[sample.track] ?? {}}
                  given={round.mine[at]}
                  onFile={async (marks) => {
                    await writeRound(contractId, address!, { action: "mark", sample: at, marks });
                    await load();
                  }}
                />
              ) : round.spreads === null ? (
                <p className="mt-3 text-[0.9375rem] text-ink-soft">
                  Sign in with the account your judge wallet is linked to, to see the spread.
                </p>
              ) : (
                <CalibrationSpread
                  spread={round.spreads[at] ?? null}
                  worth={Object.fromEntries(criteria.map((one) => [one.id, worthOf(one)]))}
                />
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SampleHeading({ sample }: { sample: Sample }) {
  return (
    <>
      <p className="label text-ink-faint">{titleOf(sample.track)}</p>
      <h3 className="mt-1 text-[1.125rem] font-semibold text-ink">
        <a href={sample.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
          {sample.title}
        </a>
      </h3>
      {sample.note !== undefined && (
        <p className="mt-1 max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-soft">
          {sample.note}
        </p>
      )}
    </>
  );
}

function Practice({
  criteria,
  guidance,
  given,
  onFile,
}: {
  criteria: Criterion[];
  guidance: Record<string, CriterionGuidance>;
  /** What this judge already filed, out of a hundred per criterion. */
  given: Record<string, number> | undefined;
  onFile: (marks: Record<string, number>) => Promise<void>;
}) {
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      criteria
        .filter((criterion) => given?.[criterion.id] !== undefined)
        .map((criterion) => [
          criterion.id,
          figure((given![criterion.id]! * worthOf(criterion)) / 100),
        ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  async function file() {
    setBusy(true);
    setSaid(null);

    try {
      await onFile(
        Object.fromEntries(
          criteria.map((criterion) => [
            criterion.id,
            rawOf(Number(typed[criterion.id]) || 0, worthOf(criterion)),
          ]),
        ),
      );
      setSaid("Saved. You can change these until the round closes.");
    } catch (error) {
      setSaid(error instanceof Error ? error.message : "It was not saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 max-w-[40rem]">
      {criteria.map((criterion) => {
        const worth = worthOf(criterion);

        return (
          <div key={criterion.id} className="border-b border-rule py-3">
            <label className="flex items-center justify-between gap-4 text-[1rem] text-ink">
              {titleOf(criterion.id)}

              <span className="flex items-center gap-2">
                <input
                  value={typed[criterion.id] ?? ""}
                  onChange={(event) =>
                    setTyped({ ...typed, [criterion.id]: within(event.target.value, worth) })
                  }
                  inputMode="decimal"
                  placeholder="0"
                  aria-label={`Practice mark for ${titleOf(criterion.id)}, out of ${figure(worth)}`}
                  className="tabular h-10 w-20 rounded-[0.5rem] bg-paper-sunk px-3 text-right ring-1 ring-inset ring-rule outline-none focus:ring-2 focus:ring-ink"
                />
                <span className="label w-12 text-ink-faint">of {figure(worth)}</span>
              </span>
            </label>

            {guidance[criterion.id] !== undefined && (
              <GuidanceNote guidance={guidance[criterion.id]!} worth={worth} />
            )}
          </div>
        );
      })}

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button
          intent="ghost"
          disabled={busy || criteria.some((criterion) => (typed[criterion.id] ?? "") === "")}
          onClick={() => void file()}
        >
          {busy ? "Saving" : given === undefined ? "Save practice marks" : "Update practice marks"}
        </Button>

        {said !== null && (
          <p role="status" className="text-[0.9375rem] text-ink-soft">
            {said}
          </p>
        )}
      </div>
    </div>
  );
}
