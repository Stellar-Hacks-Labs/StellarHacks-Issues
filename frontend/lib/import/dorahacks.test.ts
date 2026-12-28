import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { archiveProblems } from "./archive";
import { parseDoraHacks } from "./dorahacks";
import { presentHackathon, presentProject } from "./present";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const sourceUrl = "https://dorahacks.io/hackathon/stellar-meridian";

function read(name: string): string {
  return readFileSync(join(fixtures, name), "utf8");
}

describe("DoraHacks mapping", () => {
  it("reads a recorded hackathon export, including BUIDLs, tracks and bounties", () => {
    const archive = parseDoraHacks({ sourceUrl, body: read("hackathon.json") });

    expect(archiveProblems(archive)).toEqual([]);
    expect(archive.provider).toBe("dorahacks");
    expect(archive.sourceId).toBe("stellar-meridian");
    expect(archive.name).toBe("Stellar Meridian Hackathon");
    expect(archive.sourceUrl).toBe(sourceUrl);
    expect(archive.projects).toHaveLength(3);
    expect(archive.projects[0]?.title).toBe("Ledger Lantern");
    expect(archive.projects[0]?.tracks).toEqual(["Payments"]);
    expect(archive.projects[0]?.listedPrizes).toEqual(["Best Use of Stellar"]);
    expect(archive.projects[0]?.repositoryUrl).toBe("https://github.com/ada-lovelace/lantern");
    expect(archive.projects[0]?.members.map((member) => member.github)).toEqual([
      "ada-lovelace",
      "lin-archive",
    ]);
    expect(archive.projects[1]?.tracks).toEqual(["Tooling"]);
  });

  it("maps a wrapped API dump onto the same archive shape", () => {
    const recorded = parseDoraHacks({ sourceUrl, body: read("hackathon.json") });
    const api = parseDoraHacks({ sourceUrl, body: read("api.json") });

    expect(archiveProblems(api)).toEqual([]);
    expect(Object.keys(api).sort()).toEqual(Object.keys(recorded).sort());
    expect(Object.keys(api.projects[0] ?? {}).sort()).toEqual(Object.keys(recorded.projects[0] ?? {}).sort());
    expect(api.projects.map((project) => project.sourceId)).toEqual(["501", "502"]);
    expect(api.projects[0]?.listedPrizes).toEqual(["Best Use of Stellar"]);
    expect(api.projects[0]?.members.map((member) => member.handle)).toEqual(["ada", "lin"]);
    expect(api.projects[0]?.repositoryUrl).toBe("https://github.com/ada-lovelace/lantern");
  });

  it("drops addresses that are not https and still records a source URL", () => {
    const archive = parseDoraHacks({ sourceUrl, body: read("hackathon.json") });
    const unsafe = archive.projects.find((project) => project.sourceId === "503");

    expect(unsafe?.sourceUrl).toBe("https://dorahacks.io/buidl/503");
    expect(unsafe?.repositoryUrl).toBeNull();
    expect(unsafe?.liveUrl).toBeNull();
    expect(unsafe?.demoUrl).toBeNull();
  });

  it("never presents imported data as an on-chain result", () => {
    const archive = parseDoraHacks({ sourceUrl, body: read("hackathon.json") });
    const page = presentHackathon(archive);
    const project = presentProject(archive, archive.projects[0]!);

    expect(page.onChain).toBe(false);
    expect(page.kind).toBe("imported-archive");
    expect(page.banner).toMatch(/not an on-chain result/i);
    expect(page.banner).toMatch(/Imported from DoraHacks/);
    expect(project.listedOnSource).toEqual(["Best Use of Stellar"]);
    expect(JSON.stringify(page)).not.toMatch(/ranking|prize paid|winner/i);
    expect(archive).not.toHaveProperty("contractId");
    expect(archive).not.toHaveProperty("ranking");
    expect(archive).not.toHaveProperty("phase");
  });
});
