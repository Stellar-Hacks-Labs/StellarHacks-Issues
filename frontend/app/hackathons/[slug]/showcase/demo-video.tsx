"use client";

import { useState } from "react";

/**
 * A demo video that costs nothing until somebody asks for it.
 *
 * What is drawn first is a button over the team's own banner (or a hatch when
 * they have none). There is no frame, no player script and no thumbnail from
 * the video host, because a thumbnail is a request to that host and the
 * request is the thing being avoided. The host is named beside the button so
 * pressing it is an informed choice, and the frame is created only then,
 * with `loading="lazy"` and a sandbox that leaves the player what it needs and
 * nothing more.
 *
 * Labels arrive as props so this stays one small client component in either
 * language and ships no message catalogue.
 */

export function DemoVideo({
  src,
  host,
  watch,
  poster,
  labels,
}: {
  src: string;
  host: string;
  watch: string;
  poster: string | null;
  labels: { play: string; note: string; frame: string; watch: string };
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden border border-rule bg-ink">
        {playing ? (
          <iframe
            src={src}
            title={labels.frame}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            className="size-full"
          />
        ) : (
          <>
            {poster === null ? (
              <div className="hatch size-full" aria-hidden />
            ) : (
              <img src={poster} alt="" loading="lazy" decoding="async" className="size-full object-cover opacity-70" />
            )}
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={labels.play}
              className="absolute inset-0 grid place-items-center text-paper focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper"
            >
              <span className="grid size-14 place-items-center rounded-full bg-ink/80 ring-1 ring-inset ring-paper/30">
                <svg aria-hidden viewBox="0 0 16 16" fill="currentColor" className="size-6">
                  <path d="M5 3.2v9.6L13 8 5 3.2Z" />
                </svg>
              </span>
            </button>
          </>
        )}
      </div>

      <p className="mt-2 text-[0.8125rem] text-ink-soft">
        {labels.note.replace("{host}", host)}{" "}
        <a href={watch} target="_blank" rel="noreferrer" className="underline underline-offset-4">
          {labels.watch}
        </a>
      </p>
    </div>
  );
}
