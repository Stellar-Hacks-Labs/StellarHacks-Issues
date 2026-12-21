import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { decode } from "../src/decode.js";
import { encode, sampleLog } from "../src/drill/sample-log.js";
import { project } from "../src/project.js";
import { Phase } from "../src/records.js";

describe("the sample log the drill runs on", () => {
  const { events, reads } = sampleLog();
  const rows = project(decode(events), reads);

  it("decodes through the contract's own description into a whole hackathon", () => {
    expect(rows.hackathon_state).toHaveLength(1);
    expect(rows.hackathon_state[0]!.phase).toBe(Phase.Open);
    expect(rows.participants).toHaveLength(2);
    expect(rows.team_members).toHaveLength(2);
    expect(rows.submissions[0]!.uri).toBe("ipfs://cid");
    expect(rows.scores).toHaveLength(1);
    expect(rows.results).toHaveLength(1);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(sampleLog())).toBe(JSON.stringify(sampleLog()));
  });

  it("matches the committed copy, so the file the drill is run on is the one the code makes", () => {
    const committed = readFileSync(join(import.meta.dirname, "data", "drill-log.json"), "utf8");

    expect(JSON.parse(committed)).toEqual(JSON.parse(JSON.stringify(sampleLog())));
  });

  it("refuses an event the contract does not publish", () => {
    expect(() => encode("NoSuchEvent", {})).toThrow(/publishes no event/);
  });
});
