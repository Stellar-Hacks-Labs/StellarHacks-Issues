import { describe, expect, it } from "vitest";

import { planContent } from "./content-write";

describe("planning a write to an event's words", () => {
  it("accepts a translation into the other language", () => {
    const plan = planContent({ translations: { en: { description: "Hello", rules: "  " } } }, "tr");

    expect(plan).toEqual({
      ok: true,
      patch: {},
      translations: [{ language: "en", description: "Hello", rules: null }],
      tracks: [],
    });
  });

  /** The authoritative language has one home; a second copy could be taken for the hashed one. */
  it("refuses a translation into the authoritative language", () => {
    expect(planContent({ translations: { tr: { description: "x" } } }, "tr")).toMatchObject({ ok: false });
  });

  it("judges against the language being set in the same request", () => {
    expect(
      planContent({ content_language: "en", translations: { en: { description: "x" } } }, "tr"),
    ).toMatchObject({ ok: false });
    expect(
      planContent({ content_language: "en", translations: { tr: { description: "x" } } }, "tr"),
    ).toMatchObject({ ok: true });
  });

  it("refuses a language the interface does not speak", () => {
    expect(planContent({ content_language: "fr" }, "en")).toMatchObject({ ok: false });
    expect(planContent({ translations: { fr: {} } }, "en")).toMatchObject({ ok: false });
    expect(
      planContent({ track_descriptions: [{ track: "payments", language: "fr", description: "x" }] }, "en"),
    ).toMatchObject({ ok: false });
  });

  it("allows a track description in any supported language, authoritative included", () => {
    const plan = planContent(
      {
        track_descriptions: [
          { track: "payments", language: "en", description: "Pay" },
          { track: "payments", language: "tr", description: "" },
        ],
      },
      "en",
    );

    expect(plan).toMatchObject({
      ok: true,
      tracks: [
        { track: "payments", language: "en", description: "Pay" },
        { track: "payments", language: "tr", description: null },
      ],
    });
  });

  it("keeps written guidance, drops the blank parts and refuses the rest", () => {
    const technical = { text: "Look at the tests.", anchors: [{ score: 90, example: "Runs on mainnet." }] };

    expect(
      planContent({ judging_guidance: { payments: { technical, impact: { text: " ", anchors: [] } } } }, "en"),
    ).toMatchObject({ ok: true, patch: { judging_guidance: { payments: { technical } } } });

    /* Clearing every box clears the column rather than leaving the old text hashed. */
    expect(planContent({ judging_guidance: {} }, "en")).toMatchObject({
      ok: true,
      patch: { judging_guidance: null },
    });

    for (const wrong of [
      "text",
      { "no spaces": {} },
      { payments: { technical: { text: "x".repeat(2001) } } },
      { payments: { technical: { anchors: [{ score: 101, example: "x" }] } } },
      { payments: { technical: { anchors: [{ score: 4.5, example: "x" }] } } },
      { payments: { technical: { anchors: Array(6).fill({ score: 1, example: "x" }) } } },
    ]) {
      expect(planContent({ judging_guidance: wrong }, "en")).toMatchObject({ ok: false });
    }
  });

  it("turns blank rules into null and refuses oversize text", () => {
    expect(planContent({ rules: "  " }, "en")).toMatchObject({ ok: true, patch: { rules: null } });
    expect(planContent({ rules: "x".repeat(20_001) }, "en")).toMatchObject({ ok: false });
    expect(
      planContent({ track_descriptions: [{ track: "a", language: "en", description: "x".repeat(2001) }] }, "en"),
    ).toMatchObject({ ok: false });
  });
});
