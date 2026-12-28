"use client";

import { useCallback, useEffect, useState } from "react";

import { CalibrationSpread } from "../../components/calibration-spread";
import { Button } from "../../components/primitives";
import { MAX_SAMPLES, beforeJudging, type RoundView, type Sample } from "../../../lib/calibration";
import { readRound, writeRound } from "../../../lib/calibration-client";
import { worthOf } from "../../../lib/marks";
import type { Rules } from "../../../lib/rules";
import { titleOf } from "../../../lib/words";

const field =
  "h-11 w-full rounded-[0.625rem] bg-paper px-3 text-[1rem] text-ink ring-1 ring-inset ring-rule outline-none focus:ring-2 focus:ring-ink";

/**
 * The organizer's side of the calibration round: choose samples, close, read.
 *
 * The organizer sees how many judges have marked each sample and, once it is
 * closed, the same spread the judges see. Never a judge's own marks.
 */
export function CalibrationRound({
  contractId,
  organizer,
  phase,
  rules,
}: {
  contractId: string;
  /** The connected wallet, when it is the organizer's. */
  organizer: string;
  phase: number;
  rules: Rules;
}) {
  const [round, setRound] = useState<RoundView | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  const load = useCallback(
    () =>
      readRound(contractId, organizer)
        .then(setRound)
        .catch((error: Error) => setRefused(error.message)),
    [contractId, organizer],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setRefused(null);

    try {
      await writeRound(contractId, organizer, body);
      await load();
    } catch (error) {
      setRefused(error instanceof Error ? error.message : "It was not saved.");
    } finally {
      setBusy(false);
    }
  }

  const may = beforeJudging(phase);

  /* Nothing to say about a round that was never run and no longer can be. */
  if (round === undefined ? refused === null : round === null && !may) {
    return null;
  }

  return (
    <section className="rounded-[1.25rem] bg-paper p-8 ring-1 ring-rule sm:p-10">
      <h2 className="text-[1.25rem] font-semibold text-ink">Judge calibration</h2>

      <p className="mt-2 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-soft">
        Optional. Judges mark a few sample projects before judging opens, then see how far apart
        they were, without names. Practice marks never count toward a result. Use past or made up
        projects, not entries in this event.
      </p>

      {round === null && (
        <NewRound
          tracks={rules.tracks.map((track) => track.id)}
          busy={busy}
          onOpen={(samples) => void act({ action: "open", samples })}
        />
      )}

      {round != null && (
        <>
          <div className="mt-5 grid gap-5">
            {round.samples.map((sample, at) => {
              const track = rules.tracks.find((one) => one.id === sample.track);
              const judges = (rules.judgeTracks ?? []).filter((judge) =>
                judge.tracks.includes(sample.track),
              ).length;

              return (
                <div key={at} className="border-t border-rule pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <a
                      href={sample.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[1rem] text-ink underline underline-offset-4"
                    >
                      {sample.title}
                    </a>

                    <span className="text-[0.9375rem] text-ink-soft">
                      {titleOf(sample.track)} · {round.marked[at] ?? 0} of {judges}{" "}
                      {judges === 1 ? "judge" : "judges"}
                    </span>
                  </div>

                  {!round.open && round.spreads !== null && (
                    <CalibrationSpread
                      spread={round.spreads[at] ?? null}
                      worth={Object.fromEntries(
                        (track?.criteria ?? []).map((one) => [one.id, worthOf(one)]),
                      )}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {may && (
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {round.open && (
                <Button disabled={busy} onClick={() => void act({ action: "close" })}>
                  Close and show the spread
                </Button>
              )}

              <Button
                intent="ghost"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Delete this round and every practice mark in it?")) {
                    void act({ action: "discard" });
                  }
                }}
              >
                Delete the round
              </Button>
            </div>
          )}
        </>
      )}

      {refused !== null && (
        <p role="alert" className="mt-4 text-[0.9375rem] text-broken">
          {refused}
        </p>
      )}
    </section>
  );
}

function NewRound({
  tracks,
  busy,
  onOpen,
}: {
  tracks: string[];
  busy: boolean;
  onOpen: (samples: Sample[]) => void;
}) {
  const blank = { track: tracks[0] ?? "", title: "", url: "", note: "" };
  const [samples, setSamples] = useState([blank]);
  const change = (at: number, next: Partial<typeof blank>) =>
    setSamples(samples.map((one, i) => (i === at ? { ...one, ...next } : one)));

  return (
    <div className="mt-5 grid gap-5">
      {samples.map((sample, at) => (
        <fieldset key={at} className="grid gap-3 sm:grid-cols-2">
          <legend className="label mb-2 text-ink-faint">Sample {at + 1}</legend>

          <input
            aria-label={`Sample ${at + 1} title`}
            placeholder="Project name"
            maxLength={120}
            value={sample.title}
            onChange={(event) => change(at, { title: event.target.value })}
            className={field}
          />

          <input
            aria-label={`Sample ${at + 1} link`}
            type="url"
            placeholder="https://"
            value={sample.url}
            onChange={(event) => change(at, { url: event.target.value })}
            className={field}
          />

          <select
            aria-label={`Sample ${at + 1} track`}
            value={sample.track}
            onChange={(event) => change(at, { track: event.target.value })}
            className={field}
          >
            {tracks.map((track) => (
              <option key={track} value={track}>
                {titleOf(track)}
              </option>
            ))}
          </select>

          <input
            aria-label={`Sample ${at + 1} note`}
            placeholder="Note for the judges, optional"
            maxLength={500}
            value={sample.note}
            onChange={(event) => change(at, { note: event.target.value })}
            className={field}
          />
        </fieldset>
      ))}

      <div className="flex flex-wrap items-center gap-4">
        <Button
          disabled={busy || samples.some((one) => one.title.trim() === "" || one.url.trim() === "")}
          onClick={() => onOpen(samples)}
        >
          {busy ? "Opening" : "Open the round"}
        </Button>

        {samples.length < MAX_SAMPLES && (
          <Button intent="ghost" onClick={() => setSamples([...samples, blank])}>
            Add a sample
          </Button>
        )}
      </div>
    </div>
  );
}
