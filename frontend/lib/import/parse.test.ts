import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { archiveProblems } from "./archive.ts";
import { parseDevpost } from "./devpost.ts";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

function read(name: string): string {
  return readFileSync(join(fixtures, name), "utf8");
}

describe("Devpost parsing", () => {
  it("reads a JSON export, including public handles, links and tracks", () => {
    const archive = parseDevpost({
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: read("gallery.json"),
    });

    expect(archiveProblems(archive)).toEqual([]);
    expect(archive.provider).toBe("devpost");
    expect(archive.sourceUrl).toBe("https://stellar-ledger.devpost.com/");
    expect(archive.projects).toHaveLength(2);
    expect(archive.projects[0]?.members.map((member) => member.github)).toEqual([
      "ada-lovelace",
      "lin-archive",
    ]);
    expect(archive.projects[0]?.tracks).toEqual(["Payments"]);
    expect(archive.projects[0]?.repositoryUrl).toBe("https://github.com/ada-lovelace/lantern");
  });

  it("reads a CSV export an organizer downloaded from Devpost", () => {
    const archive = parseDevpost({
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: read("export.csv"),
      format: "csv",
    });

    expect(archiveProblems(archive)).toEqual([]);
    expect(archive.projects.map((project) => project.title)).toEqual(["Ledger Lantern", "Tiny Tab"]);
    expect(archive.projects[0]?.listedPrizes).toEqual(["Best Use of Stellar"]);
    expect(archive.projects[0]?.members[1]?.github).toBe("lin-archive");
  });

  it("reads a public gallery page and records the page URL as the source", () => {
    const archive = parseDevpost({
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: read("gallery.html"),
    });

    expect(archiveProblems(archive)).toEqual([]);
    expect(archive.name).toBe("Stellar x Ledger Community Hackathon");
    expect(archive.sourceUrl).toBe("https://stellar-ledger.devpost.com/");
    expect(archive.projects.map((project) => project.sourceId)).toEqual(["101", "102"]);
    expect(archive.projects[0]?.sourceUrl).toBe("https://devpost.com/software/ledger-lantern");
    expect(archive.projects[0]?.members.map((member) => member.handle)).toEqual(["ada", "lin"]);
  });
});
