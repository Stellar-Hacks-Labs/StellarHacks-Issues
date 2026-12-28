import { writeFileSync } from "node:fs";

import { xdr } from "@stellar/stellar-sdk";
import { spec } from "@stelhacks/sdk";

import type { StoredEvent, StoredRead } from "../records.js";

/**
 * A small, deterministic log for exercising the drill without a chain.
 *
 * Synthetic, not recorded: every event is encoded with the contract's own
 * published description (the same spec `decodeEvent` reads), so it decodes the
 * way a real one does, but nobody observed it on a network. It exists so the
 * rebuild and the comparison can be run, and tested, anywhere.
 *
 *   npx tsx src/drill/sample-log.ts <out.json>
 */
const CONTRACT = "CCQ7LAZ7TH3DPWK3MCL2JFOM3JLMK6UKFTOMR2TERRXVLYBZ55LEHHNB";
const ORGANIZER = "GB45FLZ24LKDNR2OSMHGI45PA47PY4W4VSTK7BPTATZTPN7JVEG3Y4WP";
const CAPTAIN = "GA3A3NY4VLTTUPJCJSTJ457KAOXKPZ3PQER4M2F5TQRFG5TTNEOBQZ3K";
const MEMBER = "GD5UICFSMKGZAEP67EPBIXVENKEUXSUWT7RUT27YH4HHYVGRQURDMVXL";
const JUDGE = "GCZYAVTGEEWBFJNBFNPWOYNFPBA4C5O7YFYVZXUHWLKXZCV4LCAJH2QC";
const VAULT = "CCM6LIBBBDYVNPHKCSRORFR3LXLGWO5J4DFRLWDHYBBK7UDBCMMPGCF5";
const ASSET = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

/** An event as the chain would publish it, built from the contract's own description. */
export function encode(name: string, fields: Record<string, unknown>): { topics: string[]; value: string } {
  const definition = spec.entries
    .filter((entry) => entry.switch().name === "scSpecEntryEventV0")
    .map((entry) => entry.eventV0())
    .find((candidate) => candidate.name().toString() === name);

  if (definition === undefined) {
    throw new Error(`the contract publishes no event named ${name}`);
  }

  const topics = definition.prefixTopics().map((topic) => xdr.ScVal.scvSymbol(topic.toString()));
  const data: { name: string; value: xdr.ScVal }[] = [];

  for (const param of definition.params()) {
    const key = param.name().toString();

    if (!(key in fields)) {
      throw new Error(`${name} needs ${key}`);
    }

    const value = spec.nativeToScVal(fields[key], param.type());

    if (param.location().name === "scSpecEventParamLocationData") {
      data.push({ name: key, value });
    } else {
      topics.push(value);
    }
  }

  let value: xdr.ScVal;

  switch (definition.dataFormat().name) {
    case "scSpecEventDataFormatSingleValue":
      value = data[0]?.value ?? xdr.ScVal.scvVoid();
      break;
    case "scSpecEventDataFormatVec":
      value = xdr.ScVal.scvVec(data.map((entry) => entry.value));
      break;
    default:
      value = xdr.ScVal.scvMap(
        [...data]
          .sort((left, right) => left.name.localeCompare(right.name))
          .map((entry) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(entry.name), val: entry.value })),
      );
  }

  return { topics: topics.map((topic) => topic.toXDR("base64")), value: value.toXDR("base64") };
}

/** Topic symbol the chain publishes, which is not the contract's name for the event. */
function topicOf(encoded: { topics: string[] }): string {
  return xdr.ScVal.fromXDR(encoded.topics[0]!, "base64").sym().toString();
}

export function sampleLog(): { events: StoredEvent[]; reads: StoredRead[] } {
  let ledger = 1000;
  const events: StoredEvent[] = [];

  const emit = (name: string, fields: Record<string, unknown>): void => {
    ledger += 7;
    const encoded = encode(name, fields);

    events.push({
      contract_id: CONTRACT,
      ledger,
      event_index: 0,
      name: topicOf(encoded),
      payload: {
        topics: encoded.topics,
        value: encoded.value,
        tx_hash: ledger.toString(16).padStart(8, "0").repeat(8),
      },
      occurred_at: new Date(Date.UTC(2026, 7, 25, 0, 0, ledger)).toISOString(),
    });
  };

  const hash = (byte: number): Buffer => Buffer.alloc(32, byte);

  emit("Created", { organizer: ORGANIZER });
  emit("RulesLocked", { constitution_hash: hash(0xab) });
  emit("VaultBound", { vault: VAULT });
  emit("Published", { funded: 10000n, required: 10000n });
  emit("ApplicationDecided", { applicant: CAPTAIN, approved: true, reason: hash(0) });
  emit("ApplicationDecided", { applicant: MEMBER, approved: true, reason: hash(0) });
  emit("ApplicationDecided", { applicant: JUDGE, approved: false, reason: hash(7) });
  emit("TeamFounded", { captain: CAPTAIN, team: 1 });
  emit("MemberJoined", { member: MEMBER, team: 1 });
  emit("ProjectSubmitted", { team: 1, track: "payments", metadata_hash: hash(1), revised: false });
  emit("ProjectSubmitted", { team: 1, track: "payments", metadata_hash: hash(2), revised: true });
  emit("ScoreRevealed", { judge: JUDGE, team: 1, weighted: 860000 });
  emit("TrackRanked", { track: "payments", ranked: 1 });
  const ranked = events[events.length - 1]!.ledger;
  emit("PrizePaid", { to: CAPTAIN, track: "payments", rank: 1, team: 1, amount: 2500n });
  // Far past 2^53, so a comparison that parsed amounts as JavaScript numbers
  // would round it and report a difference that is not there.
  emit("PrizePaid", { to: MEMBER, track: "payments", rank: 1, team: 1, amount: 170141183460469231731687303715884105727n });

  const reads: StoredRead[] = [
    {
      contract_id: CONTRACT,
      ledger: events[1]!.ledger,
      kind: "constitution",
      key: "",
      data: { visibility: 0, prize_asset: ASSET, judges: [JUDGE] },
    },
    { contract_id: CONTRACT, ledger: events[10]!.ledger, kind: "submission", key: "1", data: { uri: "ipfs://cid" } },
    {
      contract_id: CONTRACT,
      ledger: ranked,
      kind: "ranking",
      key: "payments",
      data: {
        placements: [
          { rank: 1, team: 1, final_score: 688000, judge_average: 860000, community: 0, decided_by: 0 },
        ],
      },
    },
  ];

  return { events, reads };
}

if (process.argv[1]?.endsWith("sample-log.ts") && process.argv[2] !== undefined) {
  writeFileSync(process.argv[2], `${JSON.stringify(sampleLog(), null, 2)}\n`);
}
