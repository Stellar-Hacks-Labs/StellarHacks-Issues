# Decision log

Decisions taken while building that change or extend the PRD. The PRD stays as
written; this file is what actually governs the code where the two differ.

Each entry says what was decided and why, because the reasoning is the part that
gets lost.

---

## 1. The community vote runs sealed inside the judging window

**PRD said** the community vote is a phase of its own, after the judge scores
are revealed.

**We decided** it is a timed window inside the judging phase, opened by a UTC
timestamp the organizer sets before the lock, usually right after the
presentations. Scorecards and ballots are revealed together.

**Why.** Voting after the judge scores are public turns the community share into
an echo of the judges rather than an independent signal. It also invites
tactical voting, because a team can read exactly how many votes they need to
overtake the leader. The whole sealing apparatus built for judges was pointless
if the crowd votes with the judge table in front of it.

**Side effect.** The reveal is now a single event covering both, which makes the
signature interaction stronger rather than weaker.

## 2. The community share has no ceiling

**Decided.** The organizer picks any split from zero to one hundred percent for
the community.

**Why.** An earlier version capped it at sixty percent so judges always kept a
decisive share. That cap was removed on request. Every hackathon admits its
participants by application, so the crowd casting those ballots was let in one
approval at a time, which is where the Sybil barrier actually sits.

**Consequence.** A judge share of zero is reachable, so the per project judge
quorum no longer blocks finalization when scorecards carry no weight. Judges in
that setup still score for written feedback and still hold their say over
disqualifications.

## 3. Registration is always by application

**PRD said** the organizer chooses between open registration and approved
registration.

**We decided** there is only one path: apply, get approved, take part. The
`RegistrationGate` option and the rule that tied a heavy community share to
approved registration were both removed, because a rule that is satisfied in
every possible configuration is dead code.

## 4. Collaborators review applications, and nothing else

**Decided.** The organizer can add helpers to the organizing team. Their reach
stops at approving and rejecting registration applications. Funding, rule
locking, screening, disqualification and settlement stay with the organizer.

**Why.** The collaborator list has to be able to grow in the middle of a running
hackathon, when applications pile up and one person cannot read them all.
Anything touching the prize or the ranking would be unsafe to hang off a list
that grows under time pressure.

**Note.** Removing a collaborator does not undo the applications they already
decided, and the record of who reviewed what is kept.

## 5. Project visibility has three levels

**Decided.** `Public`, `Participants`, `Restricted`.

**Why three rather than two.** A community vote asks participants to judge work
they have to be able to open, so a closed event still needs a level where
participants can read the gallery while outsiders cannot. `Restricted` and a
community vote are checked against each other at lock time and rejected
together.

**What this is not.** It is an access rule on the platform's own API, not a
privacy guarantee. The submission hash, timestamp and track stay readable by
anyone in every setting. A private hackathon still produces a receipt a stranger
can verify; they simply cannot read what the projects were.

## 6. Deadlines move forward only, within an announced allowance

**Decided.** A closing deadline can be pushed back, never pulled in, and never
after it has already passed. How many times and by how much is declared before
the lock. Opening timestamps cannot move at all.

**Why.** Extensions are a real operational need. Reopening a deadline that has
passed is not, because by then the organizer has seen what came in and can
decide who benefits. Moving an opening moment changes who could take part rather
than how long they had.

**Mechanically.** The constitution locks the announced schedule and the
extension allowance. Extensions live in mutable state, so the constitution hash
never changes. The transparency page shows the announced schedule, the effective
one, and every extension with its reason.

## 7. Vote secrecy: sealed tally, public ballots

**Decided.** Ballots are signed off chain, collected during the sealed window,
and committed as a Merkle root when the window closes. At the reveal the leaves
are published and anyone can recount.

**Why not commit and reveal.** The PRD already identified the judge who forgets
to reveal as a problem. Judges are five people and motivated; voters are
hundreds and are not. Half the ballots would be lost.

**Why not anonymous ballots.** Zero knowledge voting on Stellar is buildable,
but it breaks the self vote check, and a proof only a handful of people can
audit turns a verifiable claim into a trust me claim. It belongs in a later
version, if at all.

**Trust assumption.** The same one the judge easy mode carries: the backend
builds the tree and could in theory leave a ballot out. Countered by a signed
receipt, an immediate inclusion proof and the appeal window.

## 8. Builder profiles are derived, not declared

**Decided.** A profile splits in two. The identity fields a user writes, meaning
username, bio, GitHub and LinkedIn, are ordinary off chain rows. The record
itself, meaning which hackathons they joined, where they placed and what they
earned, is read back out of chain events by the indexer.

**Why.** It makes the achievement part unforgeable without putting anything
extra on chain, and it turns the portable builder record the PRD parked in V2
into something that falls out of the existing events for free. The Stellar
address is the key that joins the two halves.

---

## 9. Supabase is the data layer, and it is never the authority

**Decided.** Postgres, Auth, Storage and row level security come from Supabase,
provisioned through the Vercel Marketplace so environment variables and billing
land in the project rather than being hand wired. Google sign in runs through
Supabase Auth, which is what the PRD's identity layer already called for.

**The rule that comes with it.** Every table mirroring chain state must be
droppable and rebuildable by replaying events from ledger zero, and there is a
test for exactly that. No Supabase key may move money or change a result.

**Private judging data.** Scorecards and community ballots sit in Supabase as
Sub Rosa tlock ciphertext until the Drand round derived from the judging
deadline frozen on chain. The browser encrypts; the sealer independently checks
the round, so neither its service role nor the organizer can read the contents
early. RLS still denies every client role access to those tables as
defence-in-depth. Signed receipts, Merkle inclusion proofs and the appeal window
make refusal or omission visible; the service remains an availability dependency,
not a pre-deadline confidentiality dependency.

## 10. Registration is by application, with a snapshot that fixes the electorate

**Decided.** Every hackathon admits participants by application. Approval after
the registration deadline is legitimate and lets the person take part, but it
carries no vote.

**Why.** Clearing a backlog late is ordinary organiser work. Admitting an
electorate once you already know what it would decide is not, and the two look
identical without this rule.

## 11. Team size and multi team membership are the organizer's to set

**Decided.** `TeamPolicy` carries a maximum size, capped at ten, and a flag for
whether one person may join more than one team. Both are locked with the rules.

**Why ten.** Past that a hackathon team stops being a team and starts being a
company with an unfair head start. Fixing the ceiling means the judgement is
made once rather than argued at every event.

## 12. The prize goes to the captain, and there are no on chain shares

**Superseded by decision 21.** Left here because the reasoning still explains
why configurable shares were refused, which decision 21 keeps refusing.

**Decided.** The whole prize is paid to the team captain, who settles up with
their team off the platform.

**Why.** It keeps the contract out of arguments it cannot resolve and removes a
whole class of failure where shares do not add up at the deadline.

**What it costs.** A teammate the captain does not pay has no recourse on chain,
and the proof page cannot show the last hop of the money. Members are still
recorded, so the receipt shows who built the project.

## 13. The judging mode names the address that seals the scorecards

**Decided.** `JudgingMode::Easy(Address)` carries the sealer. `Strict` carries
nobody, because in that mode the judges commit for themselves.

**Why.** That address is the one piece of trust the design does not remove.
Hiding it would be dishonest, and naming it in the locked rules means a
participant reads who holds it before they start building.

## 14. Sealed reveals need no signature

**Decided.** `reveal_score` and `reveal_ballot` ask for no authorization. So do
`publish`, `advance_phase` and `settle_prize`.

**Why.** In the reveals, the inclusion proof is the authorization: an entry that
does not sit under the published root is refused, and one that does was written
by whoever it names before the window closed. In the others, the condition is
already settled on chain. Making any of them an organizer privilege would only
grant the power to sit on a funded hackathon or an earned prize.

## 15. Prizes are paid one position at a time

**Decided.** `settle_prize(track, rank)` pays a single winner.

**Why.** A Stellar account with no trustline for the prize asset cannot receive
it. One call paying everyone would let a single unprepared captain block every
other winner's money; paid separately, they block only themselves.

## 16. Proportional refunds to sponsors are refused rather than promised

**Decided.** `RefundRoute::Depositors` fails validation.

**Why.** The vault does not remember who deposited what, so the route cannot be
walked. Accepting the setting and quietly not honouring it would be worse than
not offering it. Recorded in the roadmap's deferred table.

## 17. An extension moves the schedule in force, never the announced one

**Decided.** `extend_deadline` writes to the schedule held in `HackathonState`.
The schedule inside the constitution stays exactly as it was hashed at the lock,
and the allowance is spent per deadline rather than from one shared budget.

**Why.** If an extension rewrote the locked rules, an hour granted after an
outage would change the constitution digest, and a legitimate announced
extension would be indistinguishable from tampering. Keeping the two apart means
a reader can hold both and see the difference as a list of recorded moves. The
budget is per deadline because that is how it is announced; one shared counter
would let a slipping submission window silently consume the room the judges were
promised.

**Consequence.** Two schedules exist and every reader has to know which one they
are looking at. The contract answers the question directly: `constitution()`
carries what was announced, `state()` carries what is in force.

## 18. Disqualification runs from screening to the reveal, and holds the ranking

**PRD said** disqualification is initiated in the screening phase, and no
disqualification is possible after the result is final.

**We decided** a case can be opened from screening through the reveal, and
`finalize_results` refuses while any case is still unresolved. An entry with an
open case cannot also be ruled out by screening.

**Why.** The PRD's timing rule only fixes the far end. The near end matters just
as much: an organizer who finds plagiarism during screening would otherwise have
to choose between waiting for the round to close and reaching for
`invalidate_submission`, which is the route that gives the team no window to
answer and asks no judge to agree. Making the heavier process available
throughout means the lighter one is never the only option for a contested call.

Holding the ranking closes the other end of the same problem. Ranking around an
entry whose standing is undecided would settle it by timing rather than by the
process, and there is no way back once the result is final. Blocking screening
while a case runs keeps one entry under one process, so the lighter route cannot
land first and leave the heavier one holding a verdict it can no longer apply.

**Consequence.** A case opened late in the reveal holds finalization for the
length of the appeal window. That delay is the announced cost of the process.

## 19. Cancellation is free until submissions open and closed once the ranking does

**PRD said** cancellation is unrestricted in draft and funding, and bound to the
declared policy once submission has opened.

**We decided** that, plus a far end the PRD left open: cancellation is refused
from finalization onward. `cancel` is the organizer alone in draft and funding;
`open_cancellation`, `approve_cancellation` and `resolve_cancellation` carry the
judge threshold from the open phase through the reveal; after that there is no
route at all.

**Why.** The moment `finalize_results` runs there are winners with a claim on
the pool. Cancelling then would take money from the people who won it and hand
it back to the organizer, which is the exact outcome the settlement path exists
to make impossible. Everything before that point costs teams their time, which
is why the judges sign; nothing before that point costs anyone their prize,
which is why the pool can still be returned in full.

**Consequence.** An organizer who wants out after the ranking has to use the no
award clause track by track, which they can only reach on tracks marked for it
before the lock. That is the intended asymmetry.

## 20. The error enum fits the fifty case cap, and validation errors pay for it

**Decided.** `Error` went from 104 cases to 48, two under the cap. Every constitution validation
failure now returns `ConstitutionInvalid`, and the SDK is what tells an
organizer which field. Errors that depend on chain state kept their own codes.
The four submission requirement errors left the contract entirely, along with
`SubmissionMetadata::validate`, and now live in the SDK as
`validateSubmission`.

**Why.** The contract spec caps an error enum at fifty cases, in
`Stellar-contract-spec.x` as `cases<50>`. Rust neither enforces it nor warns,
so the contract compiled, deployed and ran perfectly well at 104 while
publishing an interface that no strict XDR reader could parse. The official
JavaScript SDK is one: `new Client(...)` threw before it could be used, which
meant the contract was uncallable from a browser and unreadable by any wallet
or explorer. It was found the first time the SDK tried to load the bindings,
which is the first time anything outside Rust had looked at the interface.

Given a budget of fifty, the question is what a code is for. A caller already
knows which entry point they called and what they passed it, so the code only
has to say what went wrong that they could not have known. Fifteen codes
distinguishing "the weights do not add up" from "the appeal window is zero"
were spending the budget to tell a client something it was already holding: the
SDK validates the document field by field before it is ever signed. Whether a
deadline has passed or a prize was already paid cannot be known from the
request, so those kept their codes.

`SubmissionMetadata::validate` had a further problem: nothing on chain called
it. The metadata never reaches the contract, only its digest does, so the check
was validating something the contract cannot see. In the SDK it runs where the
metadata actually is and returns every missing field rather than only the
first.

**Consequence.** Every error code was renumbered, which the previous numbering
comment was written to avoid. It was the last moment that was cheap: nothing
was in production, and the only deployment was an uninitialized reference
instance. From here a value is never reused for a different meaning.

## 21. A prize is split equally and every member is paid directly

**Supersedes decision 12.**

**Decided.** A prize is divided equally between everybody on the team and the
contract pays each of them. `settle_prize(track, rank, member)` moves one
member's share. The captain takes the same share as anybody else; being captain
means being able to admit people and nothing about the money. There are still
no configurable shares. (Decision 35 adds an agreed split; equal is still what a
team gets without one.)

**Why.** Decision 12 named its own cost and then accepted it: a teammate the
captain does not pay has no recourse on chain, and the proof page stops at the
captain's address rather than showing where the money actually went. For a
product whose entire claim is that the result is verifiable end to end, ending
the trail one hop early is the wrong place to stop.

What made that cost look unavoidable was the fear of shares that do not add up
at the deadline. Equal shares remove it by construction: they always add up, and
there is no configuration for a team to get wrong. So the recourse is gained
without the failure mode coming back, which is why this reverses the outcome of
decision 12 while keeping its reasoning about configurable shares intact.

**One member at a time, and that is forced rather than chosen.** A Stellar
account holding no trustline for the prize asset cannot receive it, and the
transfer that fails takes the whole transaction with it. Paying a team in one
call would let a single unprepared member freeze their teammates' money exactly
as an unprepared winner used to freeze the other positions, which is the
failure decision 15 exists to prevent. The same reasoning now applies inside a
team as well as across positions.

**The remainder is spread, not kept.** A prize that does not divide evenly
leaves fewer units than there are members, and those go to the earliest members
one each. No two members differ by more than one unit, and the vault empties
exactly. Keeping the remainder back would strand money nobody could reach and
leave a total that does not add up on the proof page.

**Consequence.** `sweep_unclaimed` now only returns a position nobody won;
`sweep_share` returns one member's unclaimed share. A position closes when its
last share has gone, so `complete` refuses while any single member is still
owed rather than only while a position is.

## 22. The durable log is `chain_events` and `chain_reads`, not the chain

**The rule said** every derived table must be droppable and rebuildable by
replaying events from ledger zero.

**Decided.** It is rebuildable by replaying `chain_events` and `chain_reads`,
both of which the indexer fills from public chain data and neither of which any
client can write.

**Why the rule needed amending.** Three things a page needs are in no event at
all. `visibility` and `prize_asset` live in the constitution and `RulesLocked`
carries only its digest. A submission's `uri` is absent from `ProjectSubmitted`,
which carries the digest and the track. And the ranking is absent from
`TrackRanked`, which says how many projects were placed rather than which. All
three are readable from contract state, so the authority rule itself is intact:
nothing asks anybody to trust Postgres over the chain.

What is not intact is availability. Soroban entries carry a time to live, and a
finished hackathon is one nobody writes to, so its state expires. A rebuild that
called `ranking(track)` would work today and fail in a year, which is precisely
when somebody would be checking an old result. The alternative was to put every
missing field into the events, and that means paying ledger rent forever to
duplicate what is already readable, on every hackathon, against the chance that
one of them is audited late.

**So the read happens once, at ingest, while the state is live,** and the answer
is recorded in `chain_reads` beside the event that prompted it. From then on the
rebuild runs from Postgres alone.

**What this costs.** The indexer is no longer a pure function of the event
stream: it makes contract calls, and a call that fails at ingest is a gap that
has to be retried rather than a row that is merely late. `chain_reads` also
becomes as load bearing as `chain_events`, and losing either means losing the
ability to rebuild. Both are append only for that reason.

---

## 23. Everybody brings a wallet, and there is no passkey path

**The PRD said** identity is Google and signing is Stellar, with two ways to
arrive at an address: connect an existing wallet through Stellar Wallets Kit,
or, for somebody who has none, get a passkey smart wallet created for them in
under thirty seconds (FR-02).

**Decided.** Only the first way. Connect a wallet, or go and open one. There is
no passkey path and no wallet created on anybody's behalf.

**Why.** A passkey wallet on Soroban is not a key, it is a deployment. Every
user needs their own account contract with a `__check_auth` that verifies a
secp256r1 signature, and because that user has no XLM, every action they take
needs a relayer to sponsor the fee. That is a per user contract, an always on
service this project does not otherwise have, and an unaudited dependency
sitting directly in the path of prize money: `stellar/passkey-kit` is
maintained by the Foundation and still says in its own README that the smart
wallet contract, the SDKs and the relayer proxy have had no third party audit.

Against that, the thing it buys is narrower than it looks. Judges never
transact: `reveal_score` takes a merkle proof rather than a judge's
authorization, so a scorecard is signed off chain and revealed by anybody.
Community ballots work the same way. Winners never transact either, because
`settle_prize` is not gated on the recipient. The only calls that need a
signature from an ordinary participant are `apply`, `create_team` and
`submit_project`. Building a wallet system for three calls is the wrong shape.

**What this costs, and it is not nothing.** Section 2.1 is the strongest
argument in the PRD: Stellar spends prize money on events that leave no trace,
"ne yeni cüzdan, ne transaction". Passkey onboarding was the direct answer to
the first half of that. Without it a hackathon here still produces transactions
and a permanent record, but it does not produce new wallets, and a student who
has to install an extension before applying is a student who sometimes does not
apply. That is a real loss and it is being accepted knowingly rather than
overlooked.

**What was weighed and put aside.** Soroban separates the address that
authorizes a call from the account that pays for it, which suggested a third
route: any keypair signs the authorization entry, we submit and pay. It would
have removed the fee problem without any of the passkey machinery. It was not
pursued because it solves the cost of having a wallet, not the absence of one,
and the decision above is that having one is the participant's part of the
deal. It is worth revisiting if fees ever turn out to be what stops people.

**So the wallet layer is Stellar Wallets Kit, and only that.** The kit is not a
wallet; it is the one connect surface behind which Freighter, xBull, Albedo,
Lobstr, Hana and hardware wallets all sit.

Four modules are named one by one rather than taken through the kit's
`allowAllModules` helper. That helper pulls WalletConnect, Reown, Ledger,
Trezor and the Coinbase SDK into the browser, which is a great deal of code and
several open advisories for wallets nobody has asked for. Named individually
and loaded on demand, the whole wallet layer measures about three hundred
kilobytes and a visitor who never presses connect never fetches any of it.

The kit draws its own modal, in Preact, and it does not look like the rest of
this product. That is the price of not writing four wallet adapters ourselves,
and it is accepted for now; the kit takes a theme, so it can be brought closer
later without changing anything above it. Binding to a profile goes through
`wallet_challenges` and `wallet_links`, which already exist: a challenge is
issued to one person for one address, signed, and verified server side. No
client ever writes a link.

---

## 24. A judge signs the leaf as text, because that is what a wallet can carry

**The rule was** that a sealed entry is signed over the leaf: the exact thirty
two bytes the Merkle tree commits to, so a signature cannot be lifted off one
encoding and presented against another.

**Decided.** The same leaf, signed as its lowercase hexadecimal text.

**Why.** The signing moved. When the SDK was written the signer was a keypair in
a script, which can sign arbitrary bytes. A judge signs in a wallet, and every
wallet's message signing interface takes a string. A digest routinely contains
nulls and bytes above 0x7f, and handing those to a string interface is where
encodings get mangled, differently in each wallet, with no error to point at.
Hex is unambiguous everywhere and the thing signed is still the leaf, only
written down.

**What this does not touch.** The contract never sees these signatures. It
verifies a Merkle proof at the reveal and takes no signature at all, so this is
a convention between the judge, the SDK and the collection service. It is not in
`fixtures/` and cannot drift the contract and the SDK apart. `sdk/test/signing`
pins the payload, so changing it fails there rather than at a judge's wallet
with nothing to read.

**And it does not sign those bytes either, which a real wallet settled.** A
judge signed in Freighter and the service refused the card. Wallets implement
SEP-53: the message is prefixed with `Stellar Signed Message:\n`, that is
hashed with SHA-256, and the signature covers the digest. The prefix is the
point of the standard, because without it a signature over a message could be
replayed as a signature over a transaction.

So the SDK builds the SEP-53 payload rather than a wrapper of its own. Following
the standard is what makes a signature made in any Stellar wallet verifiable
here, and one made here verifiable by anything else that knows SEP-53. It was
found the only way it could be: by a person with a real extension, after the
whole path had already passed end to end with a keypair.

## 25. A ballot is ten points to place, and a voter may back their own project

**The PRD said** the community vote is one ballot per eligible wallet, cast for
one project, with the voter's own project blocked (FR-14, and M15.6 in the
roadmap).

**Decided.** A ballot is an amount rather than a mark. The rules hand each
wallet a number of points — ten by default — and the voter spreads them across
between one and three projects, spending all of them or none. Backing your own
project is allowed.

**Why the points.** Asking which single project is best asks a voter about
projects they never opened. Asking what they thought of the field is a question
they can actually answer, and the two projects somebody liked can come out five
and five without either being named second. It also makes the community score
say more: a crowd of single marks separates the winner from everyone else and
says nothing about the rest of the table, while a crowd of spreads ranks the
whole field.

The bounds are in the constitution rather than in the interface, because they
decide an outcome. An organizer who could raise the power mid week would be
handing more influence to whoever had not voted yet, and one who could lower it
would be shrinking ballots already cast. The contract refuses anything that does
not match what was frozen, and `validate_ballot` is where every one of those
conditions lives.

**Why the self vote.** This is the deliberate loosening and it is not free: a
team of five can place fifty points on itself. Two things make it defensible.
The electorate is closed — every voter was admitted by the organizer before
sign-ups shut, so the ballot box cannot be stuffed by arriving — and a team is
capped by its own size, which the rules also fix. Against that, the refusal cost
something real: a builder who spent a weekend on the event was the one person
forbidden from saying what they thought of it, and the rule could not tell an
honest opinion from a self-serving one.

What the contract will not do is hide it. `BallotCounted` carries the whole
ballot rather than a total, so a project's own members backing it is visible to
anybody replaying the log, and a reader can weigh it themselves. That is the
trade throughout this codebase: where a rule cannot separate the honest case
from the dishonest one, allow it and record it in the open.

**What it cost.** The constitution moved to version five, which moved every
digest in `fixtures/`: the leaf now covers the whole ballot — length first, then
each team and weight in ascending order — because a leaf per choice would let a
voter reveal the half that suited them. `reveal_ballot` takes the list,
`vote_count` became `vote_weight`, and the sealed column in Postgres went from
`team_id` to `choices`. No ballot already sealed could be carried across: the
total it was meant to place was never part of what its voter signed.

## 26. A judge declares their own conflicts, and nothing guesses at them

**The issue asked** for conflict declarations: judges declare, declarations are
recorded with timestamps, conflicted scoring is prevented, and the declarations
appear on the proof page.

**Decided.** The declaration is the judge's own statement and the only input.
The console asks before the scoresheets appear, the row's time is the database's
`now()` rather than the client's, the sealed collection service refuses a
scorecard from that judge for that project, and the proof page publishes every
declaration from the reveal onwards.

**Why nothing detects.** Automatic detection was the obvious missing half:
shared repositories, shared employers, a social graph. It is out of scope and
should stay there. A guess about somebody's relationships, published beside
their name on a page whose whole argument is that nothing here needs to be taken
on trust, would be worse than the gap it fills — and a judge cleared by the
absence of a signal is a judge the product has vouched for without knowing
anything.

**Why the refusal lives in the sealer.** The console hides a declared project
from the queue, which is a convenience; a card can arrive from anywhere. The
service that builds the Merkle tree is the one place every card passes through,
so that is where the declaration turns into a `409`. The contract still knows
nothing about conflicts: it verifies an inclusion proof at the reveal, and a
conflicted card that reached the tree would be counted. Keeping the refusal at
the single gate in front of the tree is what makes that unreachable.

**Why the public wait until phase five.** Before the reveal the scores are
sealed and the panel is still working, and a public list of who declared what
tells a team which judges are left to mark them. The wait is a policy against
the phase the indexer recorded, so neither we nor the organizer can open the
list early.

**Why a declaration cannot be withdrawn.** No client role has a delete grant,
and an update cannot move `declared_at` or change `judge`. A judge can correct
the relationship and the note. The organizer cannot clear a declaration either,
because an organizer who could clear one could clear the evidence of it; what
they can do is reassign the project, which is what the Conflicts tab on the
manage panel is for.

**What it cost.** The proof page makes a weaker claim than a reader might want,
and says so in the words on the page: these declarations were recorded before
the scores opened and each one blocked that judge's card, which is not a check
that every conflict was declared. Nobody can make the stronger claim, and
pretending otherwise would be the one failure this feature exists to prevent.

---

## 26. Undirected leftover leaves through a declared surplus route

**The gap was** that every route out of the vault was tied to a prize position,
so an undirected deposit beyond the table stayed in the vault at closure.
Asserted by `a_surplus_beyond_the_prize_table_has_no_route_out_yet`.

**Decided.** The sponsorship policy freezes a `SurplusRoute` before the lock:
pro rata across positions, return to a declared address, or roll forward into a
named next vault. Settlement computes the leftover as vault balance minus what
unpaid positions and the unsettled fee still claim, then walks the route.
`complete` refuses while anything remains.

**Why.** Accepting undirected deposits without a way out stranded sponsors who
over-funded an event. Naming the route after the lock would let an organizer
pick a destination once they already knew who paid. Freezing it with the rest
keeps the bargain the participant read.

**What this is not.** Proportional refunds to depositors on cancellation, which
decision 16 still refuses: the vault does not remember who deposited what for
undirected money, and directed sponsorships already refund from their own ledger.

---

## 27. A missing judge is answered by a frozen fallback policy

**The gap was** that projects short of the announced quorum were silently left
out of the ranking. The README recorded the fallback as unwritten; a team that
did nothing wrong learned it only by reading who was missing from the board.

**PRD said** extend the window once, call a pre-authorised backup judge, or mark
the project as short of quorum. Extending the window and appointing a live
substitute need entry points and mid-event authority this contract does not
have, and inventing them here would reopen the lock.

**Decided.** The constitution freezes a `MissingJudgeFallback` before the lock:
`Exclude` (the historical default), `RankAvailable(floor)` (rank on the
scorecards that arrived once the count clears a floor strictly below the
quorum), or `Reassign(allowance)` (rank when the shortfall is at most that many
judges). Ranking enforces the policy; a project admitted under it is marked
`under_fallback` on its placement and announced with
`ProjectRankedUnderFallback`. Validation failures reuse `ConstitutionInvalid`
so the error enum stays inside the fifty-case cap.

**Why.** Freezing the answer with the rules turns a black swan exclusion into a
bargain participants can read. Ranking-time policies are the ones the contract
can honour without inventing a mid-event judge swap. A silent judge still cannot
reorder a fully scored project beyond what the policy states: the fully scored
entry stays ahead on score, and the short one is either admitted under the floor
or left out.

---

## 28. One language of an event's words is authoritative, and only it is hashed

**The gap was** PRD open decision 5: the interface is bilingual, and the text an
organizer writes (description, rules, what each track is about) had one
language. Two languages of the same promise raise a question a hash has to
answer: if they disagree, which one did the organizer commit to.

**Decided.** Each event declares one authoritative language, `en` or `tr`, before
the lock. The constitution's existing `metadata_hash` is the hash of that
language's text and nothing else: `sdk/src/content.ts` defines the bytes
(`stelhacks.v1.content`, then the language code, description, rules and the
non empty track descriptions in a fixed order, NFC and `\n` normalised). A
translation is any other language's version of the same fields. It is stored
beside the event, shown with a visible label, and never read by the hash, so one
can be added or corrected after the lock without looking like tampering.

**The constitution format does not change.** `metadata_hash` was always in the
document and the create form sent thirty two zeroes for it. Nothing about the
XDR layout moved, so `CONSTITUTION_VERSION` stays at 7 and every digest in
`fixtures/constitution.*` is byte for byte what it was; `cargo test interop`
proves it. Events locked earlier carry zeroes, which the page reads as "no
digest of the text" and says so. The content recipe is versioned on its own
domain tag, `stelhacks.v1.content`, and is pinned by
`fixtures/content-metadata.json` and `.sha256`, which both the SDK and the
frontend suites must reach.

**Reading.** `?lang=` on the event page chooses a language. A translation with
text is used where there is one. Where it is blank the authoritative text stands
in, marked, per field rather than per event. An unknown language shows the
authoritative text. The page always states which language is authoritative and
whether the text it shows still matches the locked digest.

**What this is not.** Translating the structured rules (they are numbers and
symbols the contract decides on), or preventing edits to the authoritative text
after the lock. Those edits are possible, as they always were for the
description, and the page reports that the text no longer matches the digest in
the rules. The declared language itself is refused a change in the database once
the event leaves Draft.

---

## 29. Strict judging commits with a salted digest and reuses the sealed tally

**Decided.** `commit_scorecard` / `disclose_scorecard` implement
`JudgingMode::Strict`. The commitment is
`H(stelhacks.v1.scorecard-commitment ‖ scorecard_xdr ‖ salt)` with a
sixteen-byte salt. A disclose that does not open the posted digest is refused
with `CommitmentMismatch` and leaves state unchanged. A matching disclose
writes through the same score and criterion tally path as `reveal_score`, so
the ranking cannot disagree between the modes on the same marks. Disclose asks
for no signature: the commitment is the authorization, matching decision 14.

**Why.** The PRD already modelled the mode; the sealed path remains the
default. Naming a distinct domain keeps commitments from colliding with Merkle
leaves. Reusing the tally path is what makes "ranking matches sealed mode" a
property of one implementation rather than of two that can drift.

---

## 30. Ranked preferences are a frozen vote method, counted by Borda score

**The gap was** PRD §7.2: ranked-preference, quadratic and delegated modules.
The community vote that shipped is a points ballot, which decision 25 kept.

**Decided.** The constitution now freezes `VoteMethod`. `Points` is the method
every earlier hackathon ran. `Ranked` takes a ballot whose `weight` is a rank,
rejects duplicates, skipped ranks, more ranks than `max_choices`, and a
self-vote. The tally is Borda: first place is worth `max_choices` points, last
place on a full ballot is worth one. Those points feed the existing community
score and the existing tie-break chain. Instant-runoff was not chosen because
elimination order needs extra tie-breaks the ranking path does not have, and
Borda is a pure function both the contract and the SDK can recompute from the
same fixture.

**Why self-vote is refused here and allowed on points.** Decision 25 left
self-votes visible. Ranked first place is the whole Borda ceiling, so a team
ranking itself first would buy more influence than a points spread of the same
size. The ranked module closes that door; points hackathons stay as they were.

**What it cost.** `CONSTITUTION_VERSION` moved to nine, and every digest in
`fixtures/constitution.*` moved with it. Canonical points ballots hash as
before.

## 31. Quadratic voting spends a frozen credit budget

**The gap was** PRD §7.2 and issue 57: a community vote whose cost is the
square of the votes placed.

**Decided.** `VoteMethod::Quadratic` reuses `power` as the per-voter credit
budget. A ballot names projects in the same ascending order as a points
ballot; `weight` is the number of votes. Casting `n` votes for one project
costs `n²` credits. The sum of those costs must not exceed the budget.
Leftover credits are allowed, because an unused credit is not influence.
The tally adds the votes, not the credits. Self-votes are refused, matching
ranked preferences. The page refuses a ballot that would exceed the budget
before it is sealed, and the contract refuses the same ballot at the reveal.

**Why the version stays at nine.** The XDR layout did not move. `Quadratic`
is a new discriminant of the method field version nine already hashes.
Canonical points ballots still hash as before.

---

## 32. Participants without a wallet get a passkey smart account built here

**The PRD said** identity is Google and signing is Stellar, and somebody with
no wallet gets a passkey smart wallet created for them. Decision 23 refused
that and asked every participant to bring a wallet.

**Decided.** A signed-in participant with no wallet can create a passkey,
deploy `passkey-account` on testnet through a sponsored transaction, and link
the `C…` address with the existing challenge. Register, team, submit, vote and
claim then sign with that passkey. The comparison is in
`docs/passkey-wallets.md`.

**Why.** Decision 23 was right that `passkey-kit` is the wrong dependency for
this product: SDK 16 against our 17, no third party audit, an external
relayer. It was wrong that the alternative was "go and open a wallet". A
narrow account contract, a sponsor key the server holds, and the linking
challenge that already exists are enough for the participant path. Organizers
and judges are unchanged.

**What this costs.** A sponsor secret, a wasm this repository now builds, and
`C…` addresses in tables that used to accept only `G…`. Linking still refuses
an address the caller cannot sign for.

---

## 33. Metadata hosting is IPFS-compatible pinning

**Decided.** On submission freeze the canonical metadata JSON and available
assets are pinned through a pluggable backend (Supabase `pins` bucket by
default, or Kubo HTTP / web3.storage). The CID is recorded beside the digest
(`projects.content_cid`) and, when pinning succeeds, written into the on-chain
URI as `ipfs://<cid>`. The proof page links a public gateway URL. The
independent verifier recomputes `submission.hash.<team>` from that gateway
without calling the StelHacks API. Supabase `projects` remains the gallery
mirror.

**Why.** A digest on chain without fetchable bytes still forces readers to
trust this site for the write-up. Pinning closes open decision 4: the content
is content-addressed and checkable from public infrastructure.

**What this is not.** Replacing Supabase for day-to-day gallery reads, or
requiring every historical entry to revise its URI before the next reveal.

---

## 34. Delegated voting is one hop and freezes at the snapshot

**The gap was** PRD §7.2 and issue 58: an eligible voter may hand their
ballot to another eligible voter before the vote window.

**Decided.** Delegation and revocation are allowed only before
`community_vote_opens_at`. The record is public: `delegations` returns every
pair still in force, and the events name both addresses. Chains stop at one
hop. A cycle is the two-step form of the same refusal. A voter who delegated
cannot also reveal a ballot. A delegate who holds delegated weight cannot
place any of it on a project they belong to, and a delegator who belongs to
a project does not add weight to that project. The proof page lists the
pairs, and the SDK recounts the same weights from those pairs, the disclosed
ballots, and public membership.

---

## 35. GitHub repository verification is a badge, and optionally a gate

**The gap was** that a submission carries a GitHub URL with nothing proving the
team controls it. A free-text handle on a profile is a claim, not a proof.

**Decided.** Profiles may optionally link a GitHub account through OAuth; the
proved login lives in `github_links`, written only by the verifier. At submit
and again at submission freeze the platform asks GitHub whether a team member's
linked login owns the repository or is a collaborator. The standing is shown as
a badge and hashed into `SubmissionMetadata.repository_verified`. The
constitution freezes `require_verified_repository` so an organizer can turn that
badge into a hard gate; the default is off.

**Why.** Verification without a gate still helps judges. Making it compulsory
for every event would block design tracks and teams that cannot open their
repository yet. Freezing the gate with the rules means nobody discovers on the
last evening that verification was expected.

**Constitution version.** Ten, because the requirements gained the flag and
the metadata gained the standing bit; every digest in `fixtures/` moved with it.

---

## 36. Judges get guidance that is locked, and a practice round that is not counted

**The gap was** issue 74: a rubric was a name and a weight, so two judges could
read "technical" two ways and nobody found out until the scores were in.

**Decided, on guidance.** An organizer may write what each criterion means and
up to five example scores for it. It is part of the event's authoritative text,
so it is hashed into `metadata_hash` with the description and the rules, and the
contract does not change. The key is added to the hashed document only when some
guidance was written. An event locked before this keeps its digest. Teams see
the same guidance on the event page that judges see beside each mark. As with
the rest of the text, an edit after the lock is not refused; the event page and
the judging panel say that the text no longer matches.

**Decided, on calibration.** Between the lock and the start of judging, the
organizer may give the judges up to five sample projects to mark. Practice marks
live in `calibration_rounds` and `calibration_marks`, which only the service role
can read and nothing that ranks, seals, indexes or pays refers to.
`frontend/tests/calibration-isolation.test.ts` reads the source and fails if
that stops being true. A practice mark is not a scorecard: it has no leaf, no
scorecard signature and no team.

**What judges see.** The average and the typical difference for each criterion,
and only after the round closes. A figure that moved as each judge filed would
give that judge's mark away. At least three judges have to have marked a sample,
and both figures are rounded to the nearest five out of a hundred, so a judge on
a small panel cannot solve for a colleague's mark. The organizer sees the same
figures and how many judges have marked each sample.

**What this costs.** The service role can read practice marks, so this privacy is
the operator's promise and not a cryptographic one. That is acceptable for marks
that decide nothing, and it is why the real ones are sealed instead.

---

## 37. A white-labelled page may change its look, and may not hide the proof

**The gap was** PRD §7.2: white-label organizer installations.

**Decided.** An organizer may save a logo, colours, and fonts from the faces
the layout already loads. The save path reuses `lib/contrast.ts` and refuses
text below 4.5:1 or an accent below 3:1. A custom domain maps to one hackathon
or one organizer space only after a TXT record carries the claim token. Proof
and constitution links stay on the canonical StelHacks path, and the hackathon
layout always renders them. A theme has no field that can hide that link.

**Why the check is on the server as well as in the form.** A form can be
skipped. The handler calls the same planner and writes nothing when contrast
fails.

---

## 38. A team may agree another split, and only unanimously

**Amends decision 21.**

**Decided.** Shares stay equal until every current member has signed something
else. One member proposes numbers that name the whole team and add up to a
hundred percent, the others approve that proposal by its identifier, and the
last signature puts it in force. A proposal lapses after three days, at the
submission deadline, or when anybody joins or leaves. The split lives in the
contract because `settle_prize` does.

**Why this does not bring back what decision 21 removed.** That decision feared a
team reaching the deadline with shares that do not add up. Only whole, valid
splits are ever stored, and an unfinished one changes nothing, so there is
always exactly one answer to who is owed what.

**Everything locks at the deadline, not at the phase.** The phase moves only when
somebody calls `advance_phase`. `add_member` used to check the phase alone, which
left a gap where a team could take on another member, and so another equal
share, after entries had frozen. It now checks the deadline too.

**Leaving keeps the ratio.** The numbers are weights against each other. Somebody
who leaves takes theirs, and the rest keep the proportions they signed for. If
no weight is left the team is back on equal shares. A departing captain hands
over to the longest standing member, and the last member cannot leave.

**Joining costs nobody who signed.** A newcomer starts at zero in an agreed split,
because only they and the captain sign the join. A team still on equal shares
does divide by one more person, as it always has; members who want to rule that
out can sign an equal split, which then holds.

---

## 39. A prize position may be split into an immediate payment and milestones

**The gap was** PRD §7.2: a sponsor sometimes wants part of a prize paid only
after the winner ships.

**Decided.** The constitution may freeze a `follow_on` plan per prize position.
The immediate slice is what ordinary settlement pays. Each milestone names an
amount, a description hash, a deadline, and how many judges must approve on
top of the organizer. Evidence, approval, rejection and payment are recorded
in order, and the proof page reads that log. A rejected milestone cannot be
paid. After the deadline, whatever of the frozen amount is still in the vault
returns along the unclaimed refund route. Closure waits until every milestone
is paid, rejected and expired, or otherwise closed because the position itself
was returned. No payment may take the running total past the amount frozen at
the lock.

**Why the vault still has to reach zero.** Holding a milestone open forever
would leave money nobody can move. The deadline is what makes the remainder
returnable, and `complete` refuses while any milestone is still open.

**What it cost.** `CONSTITUTION_VERSION` moved to eleven, and every digest in
`fixtures/constitution.*` moved with it. An empty follow-on table hashes as
part of the new document; events locked before this version stay on the old
shape.

---

## Still open

- Team structure: maximum size, whether one person can be in more than one team.
- The remaining constitution pieces: disqualification threshold, appeal window,
  settlement safety window, prize claim period, no award refund route,
  cancellation policy.
