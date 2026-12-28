import Link from "next/link";
import { notFound } from "next/navigation";

import { Card, Chain, Eyebrow, Measure } from "../../../components/primitives";
import { findHackathon } from "../../../../lib/chain";
import { explorerFor } from "../../../../lib/explorer";
import { countHackers } from "../../../../lib/hackers";
import { cardsOf } from "../../../../lib/project";
import { decisions, resultsOf, tracksOf } from "../../../../lib/results";
import { rootsOf } from "../../../../lib/roots";
import { entriesOf } from "../../../../lib/submissions";
import {
  explain as explainFallback,
  labelOf as labelFallback,
} from "../../../../lib/fallback";
import { addressOf, explain, labelOf } from "../../../../lib/surplus";
import { coreWasmHash, releaseTagLabel, WASM_RELEASE } from "../../../../lib/wasm-release";
import { titleOf } from "../../../../lib/words";
import { OfflineCopy } from "./offline-copy";
import { BundleDownload } from "./bundle-download";
import { AppealTimeline } from "./appeal-timeline";
import { AuditCheckpoint } from "./audit-checkpoint";
import { fromRows } from "../../../../lib/conflicts";
import { serverClient } from "../../../../lib/supabase/server";
import { Conflicts } from "./conflicts";
import { delegationsOf } from "../../../../lib/delegations";
import { kindOf, milestoneDecisionsOf } from "../../../../lib/milestones";
import { percentages, splitOf } from "../../../../lib/split";
import { canonicalConstitution, canonicalProof } from "../../../../lib/domain";
import { canonicalOrigin } from "../../../../lib/white-label";

/**
 * The whole receipt, on one page.
 *
 * Everywhere else the chain is mentioned in passing: a digest under a heading,
 * a strip at the foot of a page, a dialog behind a button. Each of those is the
 * right size for the page it is on and none of them answers the question this
 * one does, which is "show me all of it".
 *
 * Read with no account and no wallet. That is not a nicety: a proof somebody
 * has to sign in to see is a proof about their relationship with us rather than
 * about the event, and the whole argument this page makes is that nothing here
 * depends on us at all.
 *
 * Nothing sealed appears. Before the reveal the scorecards and the ballots are
 * digests nobody can open, including us, and a page that showed a placeholder
 * where they will be would be inviting a reader to watch a space. It shows the
 * root instead, which is the thing that will prove them.
 */

export const dynamic = "force-dynamic";

export default async function Proof({ params }: PageProps<"/hackathons/[slug]/proof">) {
  const { slug } = await params;
  const hackathon = await findHackathon(slug);

  if (hackathon === null) {
    notFound();
  }

  const contract = hackathon.contract_id;
  const tracks = await tracksOf(contract);

  const [entries, cards, results, roots, hackers, declared, delegations, milestones] = await Promise.all([
    entriesOf(contract, false),
    cardsOf(contract),
    resultsOf(contract, tracks),
    rootsOf(contract),
    countHackers(contract),
    /* Read with no session, like the rest of this page. The policy opens the
       declarations to everybody from the reveal and to nobody before it, so a
       visitor reading this page gets exactly what a visitor is allowed to
       know, and the page never has to decide that for itself. */
    declarationsOf(contract),
    delegationsOf(contract),
    milestoneDecisionsOf(contract),
  ]);

  const splits = await Promise.all(
    entries.map(async (entry) => ({
      team: entry.team,
      split: await splitOf(contract, entry.team),
    })),
  );

  const rules = hackathon.rules;
  const ranked = results.filter((result) => result.places.length > 0);

  return (
    <main className="flex-1">
      <Measure className="py-10 sm:py-14">
        <Eyebrow>Proof</Eyebrow>

        <h1 className="mt-2 text-[clamp(1.75rem,3.5vw,2.5rem)] text-balance">{hackathon.name}</h1>

        <p className="mt-4 max-w-[42rem] text-ink-soft">
          Case decisions, votes and proof digests come from the chain. Follow links to check them against
          a block explorer, and hash the rules yourself to see that they are the ones announced
          before anybody entered.
        </p>

        <p className="mt-4">
          <Link
            href={`/hackathons/${slug}`}
            className="text-[0.9375rem] underline underline-offset-4 hover:text-ink"
          >
            Back to the hackathon
          </Link>
        </p>

        <p className="mt-4 text-[0.9375rem]">
          <a className="underline underline-offset-4" href={canonicalProof(slug, canonicalOrigin())}>
            Canonical proof
          </a>
          <span aria-hidden="true"> · </span>
          <a className="underline underline-offset-4" href={canonicalConstitution(slug, canonicalOrigin())}>
            Canonical constitution
          </a>
        </p>

        <OfflineCopy key={slug} slug={slug} />

        <div className="mt-10 grid gap-6">
          <AuditCheckpoint contract={contract} />
          <Section title="The rules" id="rules">
            <Line
              label="Rules digest"
              said="A fingerprint of the frozen rules. Rebuild them from the public page, hash them, and compare."
              value={hackathon.constitution_hash}
              waiting="The rules are not locked yet."
            />
            {rules !== null && (
              <>
                <Line label="Document version" value={String(rules.version)} plain />
                <Line
                  label="Score split"
                  value={`${rules.judgeBps / 100}% judges, ${rules.communityBps / 100}% community`}
                  plain
                />
                {rules.communityBps > 0 && (
                  <Line
                    label="One ballot"
                    value={
                      rules.voteMethod === 1
                        ? `Ranked preferences, up to ${rules.maxChoices} projects, Borda count`
                        : rules.voteMethod === 2
                          ? `Quadratic votes, ${rules.votePower} credits, cost = votes², up to ${rules.maxChoices} projects`
                          : `${rules.votePower} points across at most ${rules.maxChoices} projects`
                    }
                    plain
                  />
                )}
                <Line label="Judges" value={String(rules.judges)} plain />
                <Line label="Scorecards a project needs" value={String(rules.judgeQuorum)} plain />
                <Line
                  label="Judging mode"
                  value={
                    rules.sealer === null
                      ? "Strict — judges commit and disclose on chain"
                      : `Easy — sealed by ${rules.sealer}`
                  }
                  plain
                />
                <Line
                  label="Missing-judge fallback"
                  said={explainFallback(rules.missingJudgeFallback)}
                  value={labelFallback(rules.missingJudgeFallback)}
                  plain
                />
              </>
            )}
          </Section>

          <Section title="The money">
            <Line
              label="Prize vault"
              said="Holds the prize. It has no owner and no withdrawal; only the hackathon contract can move anything out, and only once a result is final."
              value={hackathon.vault_id}
              kind="contract"
              waiting="No vault is bound yet."
            />
            <Line
              label="Prize token"
              said="The token the prizes are denominated in and paid in."
              value={hackathon.asset ?? hackathon.prize_asset}
              kind="contract"
            />
            {rules !== null && (
              <Line
                label="Surplus route"
                said={explain(rules.sponsorship.surplus)}
                value={addressOf(rules.sponsorship.surplus) ?? labelOf(rules.sponsorship.surplus)}
                kind={addressOf(rules.sponsorship.surplus) !== null ? "account" : undefined}
                plain={addressOf(rules.sponsorship.surplus) === null}
              />
            )}
          </Section>

          <Section title="Who is responsible">
            <Line
              label="Hackathon contract"
              said="Holds the rules, the phase and the result."
              value={contract}
              kind="contract"
            />
            <Line
              label="Organizer"
              said="The only key that can screen entries or move the event on. It cannot change the rules or reach the money."
              value={hackathon.organizer}
              kind="account"
            />
            <Line label="Admitted to take part" value={String(hackers)} plain />
          </Section>

          <Section title="The code">
            <Line
              label="Wasm hash"
              said="SHA-256 of the hackathon-core Wasm this deployment ships. Rebuild the release tag in the pinned container and compare; the digests must match."
              value={coreWasmHash(WASM_RELEASE)}
            />
            <Line
              label="Release tag"
              said="The git tag whose container build produced that hash. CI publishes the same digests on the GitHub Release for the tag."
              value={releaseTagLabel(WASM_RELEASE)}
              waiting="No release tag has been cut yet; the hash above is the recorded testnet build."
              plain
            />
          </Section>

          <Section title="The entries">
            {entries.length === 0 ? (
              <Empty>Nothing has been entered yet.</Empty>
            ) : (
              <ul className="grid gap-4">
                {entries.map((entry) => (
                  <li key={entry.team} className="grid gap-1.5">
                    <p className="font-medium">
                      {cards[entry.team]?.title ?? `Team ${entry.team}`}
                      {entry.invalid && (
                        <span className="ml-2 text-[0.875rem] font-normal text-ink-faint">
                          ruled out in screening
                        </span>
                      )}
                    </p>

                    <p className="text-[0.875rem] text-ink-faint">Track: {titleOf(entry.track)}</p>

                    <Chain title="What the contract pinned about this project">
                      {entry.digest}
                    </Chain>

                    {entry.contentCid !== null && (
                      <>
                        <p className="text-[0.875rem] text-ink-faint">
                          Content CID:{" "}
                          <span className="font-mono text-ink-soft">{entry.contentCid}</span>
                        </p>
                        {entry.fetchUrl !== null && (
                          <p className="text-[0.875rem] text-ink-faint">
                            Fetch independently:{" "}
                            <a
                              href={entry.fetchUrl}
                              className="underline underline-offset-4 hover:text-ink break-all"
                              rel="noreferrer"
                              target="_blank"
                            >
                              {entry.fetchUrl}
                            </a>
                          </p>
                        )}
                        <p className="text-[0.8125rem] text-ink-faint">
                          Hash the JSON at that URL the same way the submit form does
                          (sorted keys, SHA-256) and compare it to the digest above. No
                          StelHacks API is required.
                        </p>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {splits.length > 0 && (
            <Section title="How teams share a prize">
              <p className="max-w-[40rem] text-[0.875rem] text-ink-soft">
                Equal between members unless every one of them signed another split. The contract
                takes no change after the submission deadline and pays each wallet directly.
              </p>

              <ul className="grid gap-4">
                {splits.map(({ team, split }) => (
                  <li key={team} className="grid gap-1.5">
                    <p className="font-medium">{cards[team]?.title ?? `Team ${team}`}</p>

                    {split === null ? (
                      <Empty>The split could not be read from the contract just now.</Empty>
                    ) : split.agreed === null ? (
                      <Empty>Equal shares.</Empty>
                    ) : (
                      <>
                        <ul className="grid gap-1">
                          {percentages(split.agreed.shares).map((share) => (
                            <li
                              key={share.member}
                              className="flex flex-wrap justify-between gap-x-6 text-[0.875rem]"
                            >
                              <span className="tabular break-all">{share.member}</span>
                              <span className="tabular-nums text-ink-soft">{share.percent}</span>
                            </li>
                          ))}
                        </ul>

                        <p className="text-[0.8125rem] text-ink-faint">
                          Proposal {split.agreed.proposal}, signed by the whole team on{" "}
                          {new Date(split.agreed.agreedAt * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC.
                        </p>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <AppealTimeline contract={contract} rules={rules} />

          <Section title="Delegations">
            {delegations.length === 0 ? (
              <Empty>No vote is currently delegated.</Empty>
            ) : (
              <ul className="grid gap-2">
                {delegations.map((entry) => (
                  <li key={entry.voter} className="text-[0.9375rem] text-ink-soft">
                    <span className="tabular-nums">{entry.voter}</span>
                    {" delegates to "}
                    <span className="tabular-nums">{entry.delegate}</span>
                    {". Delegated weight is one ballot, dropped for any project the delegator belongs to."}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="The sealed work">
            <Line
              label="Scorecard root"
              said="One digest committing to every scorecard, published while they were all still unreadable. A judge holding a receipt can prove theirs is under it."
              value={roots.scores}
              waiting="The judging window has not closed yet."
            />
            <Line
              label="Ballot root"
              said="The same for the community vote."
              value={roots.ballots}
              waiting={
                rules !== null && rules.communityBps === 0
                  ? "This hackathon is decided by its judges, so there is no community vote."
                  : "The vote has not closed yet."
              }
            />
          </Section>

          <Section title="Milestone decisions">
            {milestones.length === 0 ? (
              <Empty>No milestone has been recorded yet.</Empty>
            ) : (
              <ol className="grid gap-3">
                {milestones.map((decision, index) => (
                  <li key={`${decision.track}-${decision.rank}-${decision.index}-${index}`}>
                    <p>
                      {titleOf(decision.track)} · place {decision.rank} · milestone{" "}
                      {decision.index + 1} · {kindOf(decision.kind)}
                    </p>
                    {decision.reason.length > 0 && <Chain>{decision.reason}</Chain>}
                  </li>
                ))}
              </ol>
            )}
          </Section>

          <Section title="Declared conflicts">
            <Conflicts
              phase={hackathon.phase}
              declarations={declared.declarations}
              cards={cards}
              unreadable={declared.unreadable}
            />
          </Section>

          <Section title="The result">
            {ranked.length === 0 ? (
              <Empty>No ranking has been computed yet.</Empty>
            ) : (
              ranked.map((result) => (
                <div key={result.track} className="grid gap-3">
                  <p className="label text-[0.8125rem] tracking-[0.16em] text-ink-faint">
                    {titleOf(result.track)}
                  </p>

                  <ol className="grid gap-2">
                    {result.places.map((place) => (
                      <li
                        key={place.team}
                        className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"
                      >
                        <span>
                          <span className="tabular-nums text-ink-faint">{place.rank}.</span>{" "}
                          {cards[place.team]?.title ?? `Team ${place.team}`}
                        </span>

                        <span className="text-[0.875rem] text-ink-soft">
                          decided {decisions[place.decidedBy] ?? "on score"}
                          {place.underFallback && " · ranked under fallback"}
                          {place.paid && " · prize paid"}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))
            )}
          </Section>

          <Section title="Take it with you">
            <BundleDownload contractId={contract} />
          </Section>
        </div>
      </Measure>
    </main>
  );
}

/** One titled card, which is how every long page here is broken up. */
/**
 * The declarations for this event, as a visitor.
 *
 * No session and no service role: `conflict_declarations` is readable by
 * anybody from the reveal onwards and by the judge or organizer before it, so
 * reading it with the anonymous key is what makes this page's answer the same
 * answer a stranger gets. A deployment with no database configured has no
 * declarations to show rather than an error on a page about proof.
 */
async function declarationsOf(contract: string) {
  const db = await serverClient();

  if (db === null) {
    return { declarations: [], unreadable: 0 };
  }

  const { data } = await db
    .from("conflict_declarations")
    .select("contract_id, judge, team_id, relationship, note, declared_at")
    .eq("contract_id", contract);

  return fromRows(data ?? []);
}

function Section({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <h2 id={id} className="text-[1.25rem]">{title}</h2>

      <div className="mt-5 grid gap-5">{children}</div>
    </Card>
  );
}

/**
 * One fact, with what it means underneath and a way to check it beside.
 *
 * A value that is not there yet says why in the same place the value would
 * have been, rather than being left out. Which of the two is right depends on
 * whether the absence is information: "no vault bound yet" tells a reader
 * where the event has got to, and an empty space tells them nothing.
 */
function Line({
  label,
  said,
  value,
  kind,
  waiting,
  plain = false,
}: {
  label: string;
  said?: string;
  value: string | null | undefined;
  kind?: "contract" | "account";
  waiting?: string;
  /** A value to read rather than to check: a count, a percentage, a version. */
  plain?: boolean;
}) {
  const missing = value === null || value === undefined || value.length === 0;

  if (missing && waiting === undefined) {
    return null;
  }

  return (
    <div className="grid gap-1.5">
      <p className="text-[0.875rem] font-medium">{label}</p>

      {said !== undefined && <p className="max-w-[40rem] text-[0.875rem] text-ink-soft">{said}</p>}

      {missing ? (
        <p className="text-[0.875rem] text-ink-faint">{waiting}</p>
      ) : plain ? (
        <p>{value}</p>
      ) : kind === undefined ? (
        <Chain>{value}</Chain>
      ) : (
        <a
          href={explorerFor(kind, value)}
          target="_blank"
          rel="noreferrer"
          className="tabular break-all text-[0.875rem] text-ink underline underline-offset-4 hover:text-ink-soft"
        >
          {value}
        </a>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[0.9375rem] text-ink-faint">{children}</p>;
}
