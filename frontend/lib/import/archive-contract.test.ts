import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { archiveProblems, type ImportAdapter } from "./archive";
import { devpostAdapter } from "./devpost";
import { doraHacksAdapter } from "./dorahacks";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

/**
 * The shape every import adapter has to produce.
 *
 * DoraHacks plugs in beside Devpost. Running both through this suite is
 * what keeps a second source from inventing its own archive, which is the
 * only way the claim flow and the labelled pages can stay shared.
 */
export function assertAdapterContract(adapter: ImportAdapter, sample: { sourceUrl: string; body: string }) {
  const archive = adapter.parse(sample);

  expect(archive.provider).toBe(adapter.provider);
  expect(archiveProblems(archive)).toEqual([]);
  expect(archive.sourceUrl).toBe(sample.sourceUrl);
}

describe("archive contract", () => {
  it("is satisfied by the Devpost adapter", () => {
    assertAdapterContract(devpostAdapter, {
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: readFileSync(join(fixtures, "gallery.json"), "utf8"),
    });
  });

  it("is satisfied by the DoraHacks adapter", () => {
    assertAdapterContract(doraHacksAdapter, {
      sourceUrl: "https://dorahacks.io/hackathon/stellar-meridian",
      body: readFileSync(join(fixtures, "hackathon.json"), "utf8"),
    });
  });

  it("is satisfied by a wrapped DoraHacks API dump", () => {
    assertAdapterContract(doraHacksAdapter, {
      sourceUrl: "https://dorahacks.io/hackathon/stellar-meridian",
      body: readFileSync(join(fixtures, "api.json"), "utf8"),
    });
  });
});
