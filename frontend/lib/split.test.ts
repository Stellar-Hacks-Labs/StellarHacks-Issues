// @vitest-environment node
import { Keypair } from "@stellar/stellar-sdk/base";
import { Spec } from "@stellar/stellar-sdk/contract";
import { describe, expect, it } from "vitest";

import entries from "./contract-spec.json";
import { arg } from "./send";
import {
  evenPercent,
  openProposal,
  percentages,
  proposalFrom,
  sharesFromPercent,
  splitOf,
  waitingOn,
} from "./split";

const members = ["A", "B", "C"];

describe("typing a split", () => {
  it("reads decimals exactly, with a point or a comma", () => {
    expect(sharesFromPercent(members, ["14.35", "0,65", "85"])).toEqual({
      shares: [
        { member: "A", bps: 1_435 },
        { member: "B", bps: 65 },
        { member: "C", bps: 8_500 },
      ],
    });
  });

  it("refuses what the contract would refuse, and says why", () => {
    expect(sharesFromPercent(members, ["50", "50", "1"])).toEqual({
      why: "The shares add up to 101%, and they have to add up to 100%.",
    });
    for (const bad of ["", "-5", "1.234", "x"]) {
      expect(sharesFromPercent(["A"], [bad])).toHaveProperty("why");
    }
  });

  it("starts from an even split that already adds up, for every team size", () => {
    for (let size = 1; size <= 10; size += 1) {
      const team = Array.from({ length: size }, (_, index) => `M${index}`);
      expect(sharesFromPercent(team, evenPercent(size))).toHaveProperty("shares");
    }
  });
});

describe("a proposal being signed", () => {
  const proposal = proposalFrom({
    id: 4,
    proposer: "B",
    shares: members.map((member) => ({ member, bps: 1 })),
    expires_at: BigInt(100),
    approvals: ["B"],
  })!;

  it("names who has not signed", () => {
    expect(waitingOn(proposal)).toEqual(["A", "C"]);
  });

  it("closes when the contract stops taking signatures", () => {
    expect(openProposal({ agreed: null, proposal }, 100)).toBe(proposal);
    expect(openProposal({ agreed: null, proposal }, 101)).toBeNull();
  });
});

it("shows what the vault will pay after somebody left with their share", () => {
  expect(
    percentages([
      { member: "A", bps: 5_000 },
      { member: "C", bps: 2_000 },
    ]),
  ).toEqual([
    { member: "A", percent: "71.43%" },
    { member: "C", percent: "28.57%" },
  ]);
});

it("does not call a team equal when the contract could not be asked", async () => {
  expect(await splitOf("C", 1)).toBeNull();
});

it("encodes a split the way the contract's own interface does", async () => {
  const spec = new Spec(entries as string[]);
  const shares = [
    { member: Keypair.random().publicKey(), bps: 6_000 },
    { member: Keypair.random().publicKey(), bps: 4_000 },
  ];
  const [, , expected] = spec.funcArgsToScVals("propose_split", {
    team_id: 1,
    proposer: shares[0]!.member,
    shares,
  });

  expect((await arg.shares(shares)).value.toXdr("base64")).toBe(expected!.toXdr("base64"));
});
