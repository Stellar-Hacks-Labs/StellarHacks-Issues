import Link from "next/link";

import { Measure } from "../../components/primitives";
import {
  CONTENT_LANGUAGES,
  LANGUAGE_NAMES,
  hrefFor,
  isWritten,
  type Commitment,
  type ContentLanguage,
  type LocalizedContent,
} from "../../../lib/content";

/**
 * Which language the event's words are in, which one counts, and a way to change.
 *
 * Above the tabs and not inside the details one because the choice applies to
 * every tab that carries the organizer's text, and because the statement about
 * which language is authoritative is a fact about the whole event.
 *
 * The statement is printed whatever language is being read. A reader on the
 * English translation of a Turkish event is the reader most in need of being
 * told that the Turkish is the text the organizer is held to.
 */
export function ContentLanguage({
  content,
  shown,
  tab,
  commitment,
  partial,
}: {
  content: LocalizedContent;
  /** The language the reader is being shown, which is not always the one they asked for. */
  shown: ContentLanguage;
  tab: string;
  commitment: Commitment;
  /** Whether some of what is on the page fell back to the authoritative text. */
  partial: boolean;
}) {
  const authoritative = content.authoritative;
  const name = LANGUAGE_NAMES[authoritative];

  return (
    <div className="border-b border-rule bg-paper-sunk/60">
      <Measure wide>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-3 text-[0.9375rem]">
          <p className="max-w-[44rem] text-ink-soft">
            <span className="text-ink">Authoritative language: {name}.</span>{" "}
            {shown === authoritative
              ? `If a translation and this text ever disagree, this is the text the organizer is held to.`
              : `You are reading a translation. If it disagrees with the ${name} text, the ${name} text governs.`}{" "}
            {commitment === "matches" && "It matches the digest locked into the rules."}
            {commitment === "differs" &&
              "It has changed since the rules were locked, so it no longer matches the digest in them."}
            {commitment === "none" && "This event's rules were locked without a digest of its text."}
            {partial && ` Parts without a translation are shown in ${name}.`}
          </p>

          <nav aria-label="Language of the event text" className="flex items-center gap-2">
            <span className="label text-ink-faint">Read in</span>

            {CONTENT_LANGUAGES.map((language) => {
              const written = language === authoritative || isWritten(content, language);

              return (
                <Link
                  key={language}
                  href={hrefFor(tab, language)}
                  scroll={false}
                  lang={language}
                  aria-current={language === shown ? "true" : undefined}
                  className={`rounded-full px-3 py-1 ring-1 ring-inset ring-rule ${
                    language === shown ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-sunk"
                  }`}
                >
                  {LANGUAGE_NAMES[language]}
                  {!written && <span className="label ml-2 opacity-70">not translated</span>}
                </Link>
              );
            })}
          </nav>
        </div>
      </Measure>
    </div>
  );
}
