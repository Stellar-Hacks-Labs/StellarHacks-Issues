import { beforeEach, describe, expect, it, vi } from "vitest";

import { projects } from "../../lib/showcase/fixtures";

vi.mock("../../lib/showcase/read", () => ({ showcaseOf: vi.fn() }));

import { showcaseOf } from "../../lib/showcase/read";
import { GET } from "./[slug]/route";

const open = {
  hackathon: { name: "Hack" },
  tracks: ["payments", "tooling"],
  projects,
} as unknown as Awaited<ReturnType<typeof showcaseOf>>;

function call(query = "") {
  return GET(new Request(`https://stelhacks.example/embed/hack${query}`), {
    params: Promise.resolve({ slug: "hack" }),
  });
}

describe("GET /embed/[slug]", () => {
  beforeEach(() => vi.mocked(showcaseOf).mockReset());

  it("serves the widget as html that any site may frame, with no secrets in it", async () => {
    vi.mocked(showcaseOf).mockResolvedValue(open);

    const response = await call();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors *");
    expect(response.headers.get("x-frame-options")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(body).toContain("Ledger Lantern");
    expect(body).not.toMatch(/<script/i);
  });

  it("honours track, limit and language, and ignores an unknown track", async () => {
    vi.mocked(showcaseOf).mockResolvedValue(open);

    const narrowed = await (await call("?track=tooling&limit=1&lang=tr")).text();

    expect(narrowed).toContain('lang="tr"');
    expect(narrowed).not.toContain("Ledger Lantern");
    expect(narrowed.match(/<li>/g)).toHaveLength(1);
    expect(await (await call("?track=zzz")).text()).toContain("Ledger Lantern");
  });

  it("is a bare 404 for an event with no public showcase", async () => {
    vi.mocked(showcaseOf).mockResolvedValue(null);

    const response = await call();

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("Not found");
  });
});
