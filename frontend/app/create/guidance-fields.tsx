"use client";

import { useState } from "react";

import type { CriterionGuidance } from "../../lib/content";
import { ANCHOR_TEXT, GUIDANCE_TEXT, MAX_ANCHORS } from "../../lib/guidance";

const field =
  "w-full bg-paper px-3 text-[0.9375rem] text-ink ring-1 ring-inset ring-rule outline-none transition-shadow duration-150 ease-settle focus:ring-ink";

/**
 * Guidance for one criterion, folded until somebody wants it.
 *
 * Optional, and most small events will leave it alone, so it costs the rubric
 * one quiet line. Example scores are out of a hundred whatever the criterion
 * weighs, so changing a weight afterwards does not change what they mean.
 */
export function GuidanceFields({
  guidance,
  onChange,
}: {
  guidance: CriterionGuidance | undefined;
  onChange: (next: CriterionGuidance) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchors = guidance?.anchors ?? [];
  const written = (guidance?.text ?? "").length > 0 || anchors.length > 0;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 text-[0.8125rem] text-ink-faint underline-offset-4 transition-colors hover:text-ink hover:underline"
      >
        {written ? "Edit judging guidance" : "+ add judging guidance"}
      </button>
    );
  }

  return (
    <div className="mt-2 mb-4 grid gap-2 border-l-2 border-rule pl-3">
      <textarea
        aria-label="What judges should look for"
        rows={3}
        value={guidance?.text ?? ""}
        onChange={(event) =>
          onChange({ ...guidance, text: event.target.value.slice(0, GUIDANCE_TEXT) })
        }
        placeholder="What judges should look for"
        className={`resize-y py-2 leading-relaxed ${field}`}
      />

      {anchors.map((anchor, at) => {
        const change = (next: Partial<typeof anchor>) =>
          onChange({
            ...guidance,
            anchors: anchors.map((one, i) => (i === at ? { ...one, ...next } : one)),
          });

        return (
          <div key={at} className="flex items-start gap-2">
            <input
              aria-label={`Example ${at + 1}, score out of 100`}
              inputMode="numeric"
              value={String(anchor.score)}
              onChange={(event) =>
                change({
                  score: Math.min(100, Number(event.target.value.replace(/[^0-9]/g, "").slice(0, 3))),
                })
              }
              className={`tabular h-10 !w-16 shrink-0 text-center ${field}`}
            />

            <textarea
              aria-label={`Example ${at + 1}, what earns that score`}
              rows={2}
              value={anchor.example}
              onChange={(event) => change({ example: event.target.value.slice(0, ANCHOR_TEXT) })}
              placeholder="What a project with this score looks like"
              className={`resize-y py-2 leading-relaxed ${field}`}
            />

            <button
              type="button"
              aria-label={`Remove example ${at + 1}`}
              onClick={() => onChange({ ...guidance, anchors: anchors.filter((_, i) => i !== at) })}
              className="h-10 px-1 text-ink-faint hover:text-ink"
            >
              ×
            </button>
          </div>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-3 text-[0.8125rem] text-ink-faint">
        {anchors.length < MAX_ANCHORS ? (
          <button
            type="button"
            onClick={() => onChange({ ...guidance, anchors: [...anchors, { score: 50, example: "" }] })}
            className="underline-offset-4 hover:text-ink hover:underline"
          >
            + add an example score, out of 100
          </button>
        ) : (
          <span>Up to {MAX_ANCHORS} examples.</span>
        )}

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="underline-offset-4 hover:text-ink hover:underline"
        >
          Done
        </button>
      </div>
    </div>
  );
}
