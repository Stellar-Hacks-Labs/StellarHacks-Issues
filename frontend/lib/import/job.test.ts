import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { devpostAdapter } from "./devpost.ts";
import { runImport } from "./job.ts";
import { memoryStore } from "./store.ts";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

function body(name: string): string {
  return readFileSync(join(fixtures, name), "utf8");
}

describe("import job", () => {
  it("writes nothing on a dry run and still reports what it would do", async () => {
    const store = memoryStore();
    const report = await runImport({
      adapter: devpostAdapter,
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: body("gallery.json"),
      store,
      dryRun: true,
    });

    expect(report.dryRun).toBe(true);
    expect(report.created).toEqual(["101", "102"]);
    expect(await store.list()).toEqual([]);
  });

  it("updates rather than duplicates when the same gallery is imported again", async () => {
    const store = memoryStore();
    const sourceUrl = "https://stellar-ledger.devpost.com/";

    await runImport({
      adapter: devpostAdapter,
      sourceUrl,
      body: body("gallery.json"),
      store,
    });

    const second = await runImport({
      adapter: devpostAdapter,
      sourceUrl,
      body: body("updated.json"),
      store,
    });

    const stored = await store.list();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.projects).toHaveLength(2);
    expect(stored[0]?.projects.find((project) => project.sourceId === "101")?.summary).toBe(
      "Streams payments, now with receipts.",
    );
    expect(second.updated).toEqual(["101"]);
    expect(second.unchanged).toEqual(["102"]);
    expect(second.created).toEqual([]);
  });

  it("resumes from a checkpoint instead of starting the gallery again", async () => {
    const store = memoryStore();
    const sourceUrl = "https://stellar-ledger.devpost.com/";
    const checkpoints: number[] = [];

    await runImport({
      adapter: devpostAdapter,
      sourceUrl,
      body: body("gallery.json"),
      store,
      onProgress: async (checkpoint) => {
        checkpoints.push(checkpoint.nextIndex);
        if (checkpoint.nextIndex === 1) {
          throw new Error("stopped");
        }
      },
    }).catch(() => undefined);

    expect((await store.get("devpost", "stellar-ledger"))?.projects).toHaveLength(1);

    const resumed = await runImport({
      adapter: devpostAdapter,
      sourceUrl,
      body: body("gallery.json"),
      store,
      checkpoint: { sourceUrl, nextIndex: 1, completed: ["101"] },
    });

    expect(resumed.created).toEqual(["102"]);
    expect((await store.get("devpost", "stellar-ledger"))?.projects).toHaveLength(2);
    expect(checkpoints[0]).toBe(1);
  });

  it("waits between projects when a rate limit interval is set", async () => {
    const waits: number[] = [];
    let now = 0;

    await runImport({
      adapter: devpostAdapter,
      sourceUrl: "https://stellar-ledger.devpost.com/",
      body: body("gallery.json"),
      store: memoryStore(),
      intervalMs: 1000,
      now: () => now,
      sleep: async (ms) => {
        waits.push(ms);
        now += ms;
      },
    });

    expect(waits).toEqual([1000]);
  });
});
