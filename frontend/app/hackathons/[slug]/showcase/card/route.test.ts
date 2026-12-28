import { beforeEach, describe, expect, it, vi } from "vitest";

import { projects } from "../../../../../lib/showcase/fixtures";

vi.mock("../../../../../lib/showcase/read", () => ({ showcaseOf: vi.fn() }));

import { showcaseOf } from "../../../../../lib/showcase/read";
import { GET } from "./route";

const open = { hackathon: { name: "Hack" }, tracks: [], projects } as unknown as Awaited<ReturnType<typeof showcaseOf>>;

function call(query = "") {
  return GET(new Request(`https://stelhacks.example/hackathons/hack/showcase/card${query}`), {
    params: Promise.resolve({ slug: "hack" }),
  });
}

describe("GET showcase card", () => {
  beforeEach(() => vi.mocked(showcaseOf).mockReset());

  it("renders a 1200x630 png for the event and for a project", async () => {
    vi.mocked(showcaseOf).mockResolvedValue(open);

    for (const query of ["", "?team=1", "?team=999", "?lang=tr"]) {
      const response = await call(query);
      const bytes = new Uint8Array(await response.arrayBuffer());

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/png");
      expect(response.headers.get("cache-control")).toContain("public");
      expect([...bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
      expect(new DataView(bytes.buffer).getUint32(16)).toBe(1200);
      expect(new DataView(bytes.buffer).getUint32(20)).toBe(630);
    }
  });

  it("does not draw a card for an event with no public showcase", async () => {
    vi.mocked(showcaseOf).mockResolvedValue(null);

    expect((await call()).status).toBe(404);
  });
});
