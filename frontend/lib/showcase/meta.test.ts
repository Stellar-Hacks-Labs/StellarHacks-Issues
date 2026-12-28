import { describe, expect, it } from "vitest";

import { projects } from "./fixtures";
import { cardPath, showcaseMetadata } from "./meta";
import { originOf } from "./origin";

const base = { origin: "https://stelhacks.example", slug: "hack", name: "Hack", locale: "en" as const, count: 4 };

describe("share card metadata", () => {
  it("points the event's preview at its own card with the large format", () => {
    const meta = showcaseMetadata({ ...base, project: null });
    const images = meta.openGraph?.images as { url: string; width: number; height: number }[];

    expect((meta.metadataBase as URL).href).toBe("https://stelhacks.example/");
    expect(meta.openGraph?.title).toBe("Hack showcase");
    expect(images[0]).toMatchObject({ url: "/hackathons/hack/showcase/card", width: 1200, height: 630 });
    expect((meta.twitter as { card: string }).card).toBe("summary_large_image");
  });

  it("gives a shared project link its own card, title and summary", () => {
    const meta = showcaseMetadata({ ...base, project: projects[0]! });
    const images = meta.openGraph?.images as { url: string }[];

    expect(meta.openGraph?.title).toBe("Ledger Lantern · Hack");
    expect(meta.description).toBe("Streams payments to a wallet.");
    expect(images[0]?.url).toBe("/hackathons/hack/showcase/card?team=1");
  });

  it("carries the language into the card and the locale tag", () => {
    expect(cardPath("hack", "tr", 3)).toBe("/hackathons/hack/showcase/card?team=3&lang=tr");
    expect(showcaseMetadata({ ...base, locale: "tr", project: null }).openGraph).toMatchObject({ locale: "tr_TR" });
  });
});

describe("originOf", () => {
  const headers = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

  it("uses the forwarded host and protocol", () => {
    expect(originOf(headers({ "x-forwarded-host": "stelhacks.example", "x-forwarded-proto": "https" }))).toBe(
      "https://stelhacks.example",
    );
    expect(originOf(headers({ host: "localhost:3000" }))).toBe("http://localhost:3000");
  });

  it("refuses a host that is not a host", () => {
    expect(originOf(headers({ host: 'x"><script>' }))).toBe("http://localhost:3000");
  });
});
