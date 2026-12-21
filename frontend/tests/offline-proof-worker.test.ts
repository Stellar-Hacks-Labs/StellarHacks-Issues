// @vitest-environment node
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, test } from "vitest";
import { offlineProofHtml } from "../lib/offline-proof";

const origin = "https://stelhacks.example";
const proofUrl = `${origin}/hackathons/demo/proof`;
const worker = readFileSync(new URL("../public/offline-proof-sw.js", import.meta.url), "utf8");

test("a recorded change refreshes the saved proof and offline results always say stale", async () => {
  const saved = new Map<string, Response>();
  const callbacks = new Map<string, (event: unknown) => void>();
  let revision = 1;
  let online = true;
  let removed = false;
  const snapshot = () => offlineProofHtml({
    name: "Demo", contract: "demo-contract", digest: `constitution-${revision}`,
    rules: { revision },
    roots: { scores: null, ballots: null },
    results: [], capturedAt: "2026-12-22T00:00:00.000Z",
  });
  vm.runInNewContext(worker, {
    URL, Response, TextEncoder,
    self: {
      addEventListener: (name: string, callback: (event: unknown) => void) => callbacks.set(name, callback),
      location: { origin },
    },
    caches: { open: async () => ({
      match: async (key: string) => saved.get(key)?.clone(),
      put: async (key: string, response: Response) => saved.set(key, response),
      delete: async (key: string) => saved.delete(key),
      keys: async () => [...saved.keys()],
    }) },
    fetch: async (input: string | { url: string }) => {
      if (!online) throw new Error("Offline");
      if (removed) return new Response(null, { status: 404 });
      if (typeof input !== "string") return new Response(`Online proof ${revision}`);
      return new Response(snapshot(), { headers: { "X-Stelhacks-Offline-Proof": "1" } });
    },
  });

  async function message(action: string) {
    let result: unknown;
    let done: Promise<unknown> | undefined;
    callbacks.get("message")?.({
      data: { action, slug: "demo" },
      source: { url: proofUrl },
      ports: [{ postMessage: (value: unknown) => { result = value; } }],
      waitUntil: (promise: Promise<unknown>) => { done = promise; },
    });
    await done;
    return result;
  }

  async function navigate(): Promise<Response> {
    let response: Promise<Response> | undefined;
    callbacks.get("fetch")?.({
      request: { url: proofUrl, method: "GET", mode: "navigate" },
      respondWith: (value: Promise<Response>) => { response = value; },
    });
    if (!response) throw new Error("The service worker did not handle the navigation");
    return await response;
  }

  expect(await message("save-proof")).toEqual({ saved: true });
  revision = 2;
  online = false;
  expect(await (await navigate()).text()).toContain("Offline copy · stale");
  expect(await (await navigate()).text()).toContain("constitution-1");

  online = true;
  expect(await (await navigate()).text()).toBe("Online proof 2");
  expect(await message("refresh-proof")).toEqual({ saved: true });
  online = false;
  const updated = await (await navigate()).text();
  expect(updated).toContain("Offline copy · stale");
  expect(updated).toContain("constitution-2");

  online = true;
  removed = true;
  expect((await navigate()).status).toBe(404);
  online = false;
  expect((await navigate()).status).toBe(503);
});
