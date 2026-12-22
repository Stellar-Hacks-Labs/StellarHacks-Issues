import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { archiveProblems } from "./archive.ts";
import { parseDevpost } from "./devpost.ts";
import { presentHackathon, presentProject } from "./present.ts";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

describe("Devpost mapping", () => {
  it("maps every accepted source onto the same archive shape", () => {
    const sourceUrl = "https://stellar-ledger.devpost.com/";
    const archives = ["gallery.json", "export.csv", "gallery.html"].map((name) =>
      parseDevpost({ sourceUrl, body: readFileSync(join(fixtures, name), "utf8") }),
    );

    for (const archive of archives) {
      expect(archiveProblems(archive)).toEqual([]);
      expect(archive.provider).toBe("devpost");
      expect(archive.sourceUrl.startsWith("https://")).toBe(true);
      expect(archive).not.toHaveProperty("contractId");
      expect(archive).not.toHaveProperty("ranking");
      expect(archive).not.toHaveProperty("phase");
    }
  });

  it("never presents imported data as an on-chain result", () => {
    const archive = parseDevpost({
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: readFileSync(join(fixtures, "gallery.json"), "utf8"),
    });
    const page = presentHackathon(archive);
    const project = presentProject(archive, archive.projects[0]!);

    expect(page.onChain).toBe(false);
    expect(page.kind).toBe("imported-archive");
    expect(page.banner).toMatch(/not an on-chain result/i);
    expect(page.banner).toMatch(/Imported from Devpost/);
    expect(project.listedOnSource).toEqual(["Best Use of Stellar"]);
    expect(JSON.stringify(page)).not.toMatch(/ranking|prize paid|winner/i);
  });
});
