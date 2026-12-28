import { NextResponse } from "next/server";

import { isContractAddress } from "../../../lib/address";
import { linkedAppealWallets } from "../../../lib/appeals-server";
import { linkedToAccount, organizerOf, rememberLink } from "../../../lib/authority";
import { beforeJudging, planMarks, planSamples, takesMarks, viewOf } from "../../../lib/calibration";
import {
  closeRound,
  discardRound,
  fileMarks,
  marksOf,
  openRound,
  roundOf,
} from "../../../lib/calibration-server";
import { signedByOrganizer } from "../../../lib/organizer";
import { rulesFor } from "../../../lib/rules";
import { phaseOf } from "../../../lib/running";
import { currentUser } from "../../../lib/supabase/server";

/**
 * The calibration round, for the organizer who runs it and the judges in it.
 *
 * Both roles come off the contract: the organizer is who `team()` names, and a
 * judge is an address in the frozen rules. A write takes a session and proof of
 * that key, the same pair `/api/hackathon` asks for.
 *
 * Reading the samples takes neither. The spreads go to judges and the organizer
 * only, and nobody is ever sent another judge's marks: `viewOf` builds the
 * whole answer.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const contract = query.get("contract") ?? "";
  const address = query.get("address");

  if (!isContractAddress(contract)) {
    return refuse("a contract address is needed", 400);
  }

  try {
    const round = await roundOf(contract);

    if (round === null) {
      return NextResponse.json({ round: null });
    }

    const [rows, rules, phase, organizer, wallets] = await Promise.all([
      marksOf(contract),
      rulesFor(contract),
      phaseOf(contract),
      organizerOf(contract),
      linkedAppealWallets(),
    ]);

    const judges = rules?.judgeAddresses ?? [];

    return NextResponse.json({
      round: viewOf({
        round,
        rows,
        phase,
        rubric: Object.fromEntries(
          (rules?.tracks ?? []).map((track) => [track.id, track.criteria.map(({ id }) => id)]),
        ),
        viewer: {
          judge: address !== null && wallets.includes(address) ? address : null,
          onPanel: wallets.some((wallet) => wallet === organizer || judges.includes(wallet)),
        },
      }),
    });
  } catch {
    return refuse("the calibration round could not be read", 503);
  }
}

interface Body {
  contract?: unknown;
  /** The wallet acting, which has to be the organizer's or a judge's. */
  actor?: unknown;
  action?: unknown;
  samples?: unknown;
  sample?: unknown;
  marks?: unknown;
  signature?: unknown;
  issuedAt?: unknown;
}

export async function POST(request: Request) {
  const user = await currentUser();

  if (user === null) {
    return refuse("sign in first", 401);
  }

  const body = (await request.json().catch(() => null)) as Body | null;

  if (
    body === null ||
    typeof body.contract !== "string" ||
    !isContractAddress(body.contract) ||
    typeof body.actor !== "string"
  ) {
    return refuse("a contract and the wallet acting are needed", 400);
  }

  const { contract, actor } = { contract: body.contract, actor: body.actor };
  const [rules, phase, organizer] = await Promise.all([
    rulesFor(contract),
    phaseOf(contract),
    organizerOf(contract),
  ]);

  if (rules === null) {
    return refuse("no rules could be read at that address", 404);
  }

  const marking = body.action === "mark";

  if (marking ? !rules.judgeAddresses.includes(actor) : actor !== organizer) {
    return refuse(marking ? "that wallet is not a judge here" : "that is not the organizer", 403);
  }

  if (!(await linkedToAccount(actor, user.id))) {
    const signed =
      typeof body.signature === "string" &&
      (await signedByOrganizer({
        organizer: actor,
        contract,
        account: user.id,
        issuedAt: Number(body.issuedAt),
        signature: body.signature,
        purpose: "calibration",
      }));

    if (!signed) {
      return NextResponse.json(
        { error: "that wallet has not been proved to be yours", prove: true },
        { status: 403 },
      );
    }

    await rememberLink(actor, user.id);
  }

  if (!beforeJudging(phase)) {
    return refuse("calibration runs after the rules are locked and before judging opens", 409);
  }

  try {
    if (body.action === "open") {
      const plan = planSamples(body.samples, rules.tracks.map((track) => track.id));

      if (!plan.ok) {
        return refuse(plan.error, 400);
      }

      return (await openRound(contract, plan.samples))
        ? NextResponse.json({ ok: true })
        : refuse("this event already has a calibration round", 409);
    }

    const round = await roundOf(contract);

    if (round === null) {
      return refuse("there is no calibration round", 404);
    }

    if (body.action === "close") {
      await closeRound(contract);

      return NextResponse.json({ ok: true });
    }

    if (body.action === "discard") {
      await discardRound(contract);

      return NextResponse.json({ ok: true });
    }

    if (!marking) {
      return refuse("that is not something this can do", 400);
    }

    if (!takesMarks(round, phase)) {
      return refuse("the calibration round is closed", 409);
    }

    const sample = typeof body.sample === "number" ? round.samples[body.sample] : undefined;
    const criteria = rules.tracks.find((track) => track.id === sample?.track)?.criteria ?? [];
    const marks = planMarks(body.marks, criteria.map(({ id }) => id));

    if (sample === undefined || marks === null) {
      return refuse("every criterion needs a whole mark from 0 to 100", 400);
    }

    const assigned = (rules.judgeTracks ?? []).find((judge) => judge.address === actor);

    if (assigned !== undefined && !assigned.tracks.includes(sample.track)) {
      return refuse("that sample is on a track you do not judge", 403);
    }

    await fileMarks(contract, { sample: Number(body.sample), judge: actor, marks });

    return NextResponse.json({ ok: true });
  } catch {
    return refuse("the calibration round could not be saved", 503);
  }
}

function refuse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}
