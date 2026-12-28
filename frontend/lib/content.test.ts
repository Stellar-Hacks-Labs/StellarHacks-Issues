import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  commitmentOf,
  hashContent,
  hrefFor,
  languageFrom,
  resolveText,
  resolveTrack,
  toHex,
  type LocalizedContent,
} from "./content";

const fixtures = join(__dirname, "../../fixtures");

function sample(): LocalizedContent {
  return JSON.parse(readFileSync(join(fixtures, "content-metadata.json"), "utf8")) as LocalizedContent;
}

function guided(): LocalizedContent {
  return JSON.parse(readFileSync(join(fixtures, "content-guidance.json"), "utf8")) as LocalizedContent;
}

describe("content hashing", () => {
  it("reaches the digest the SDK reaches from the same text", async () => {
    const expected = readFileSync(join(fixtures, "content-metadata.sha256"), "utf8").trim();

    expect(toHex(await hashContent(sample()))).toBe(expected);
  });

  it("reaches the committed digest when there is judging guidance", async () => {
    const expected = readFileSync(join(fixtures, "content-guidance.sha256"), "utf8").trim();

    expect(toHex(await hashContent(guided()))).toBe(expected);
  });

  it("commits to the guidance and every example score", async () => {
    const base = toHex(await hashContent(guided()));

    for (const change of [
      (c: LocalizedContent) => (c.versions.tr!.guidance!["payments"]!["technical"]!.text += "!"),
      (c: LocalizedContent) => (c.versions.tr!.guidance!["payments"]!["technical"]!.anchors![0]!.score = 89),
      (c: LocalizedContent) => c.versions.tr!.guidance!["payments"]!["technical"]!.anchors!.pop(),
      (c: LocalizedContent) => delete c.versions.tr!.guidance!["tooling"],
    ]) {
      const changed = guided();
      change(changed);
      expect(toHex(await hashContent(changed))).not.toBe(base);
    }

    const reordered = guided();
    reordered.versions.tr!.guidance!["payments"]!["technical"]!.anchors!.reverse();
    expect(toHex(await hashContent(reordered))).toBe(base);
  });

  /** Events locked before guidance existed must keep the digest on chain. */
  it("hashes an event without guidance exactly as before", async () => {
    const content = sample();
    const base = toHex(await hashContent(content));

    content.versions.tr!.guidance = { payments: { technical: { text: "", anchors: [] } } };
    expect(toHex(await hashContent(content))).toBe(base);
  });

  it("does not move when a translation is edited, added or removed", async () => {
    const base = toHex(await hashContent(sample()));

    const edited = sample();
    edited.versions.en = { description: "Something else entirely." };
    expect(toHex(await hashContent(edited))).toBe(base);

    const removed = sample();
    delete removed.versions.en;
    expect(toHex(await hashContent(removed))).toBe(base);
  });

  it("moves when the authoritative text, a track description or the language changes", async () => {
    const base = toHex(await hashContent(sample()));

    const text = sample();
    text.versions.tr!.rules = "Başka kurallar.";
    expect(toHex(await hashContent(text))).not.toBe(base);

    const track = sample();
    track.versions.tr!.tracks!["payments"] = "Başka.";
    expect(toHex(await hashContent(track))).not.toBe(base);

    const relabelled: LocalizedContent = { authoritative: "en", versions: { en: sample().versions.tr! } };
    expect(toHex(await hashContent(relabelled))).not.toBe(base);
  });
});

describe("what the page says about the commitment", () => {
  it("is silent for an event locked before content was hashed", async () => {
    expect(await commitmentOf(sample(), null)).toBe("none");
    expect(await commitmentOf(sample(), "0".repeat(64))).toBe("none");
  });

  it("matches while the authoritative text is untouched, translations included", async () => {
    const stored = toHex(await hashContent(sample()));
    const translated = sample();
    translated.versions.en = { description: "Fixed a typo." };

    expect(await commitmentOf(translated, stored)).toBe("matches");
  });

  it("differs once the authoritative text was edited after the lock", async () => {
    const stored = toHex(await hashContent(sample()));
    const edited = sample();
    edited.versions.tr!.description += " ";

    expect(await commitmentOf(edited, stored)).toBe("differs");
  });
});

describe("content fallback", () => {
  const description = (version: { description?: string }) => version.description;
  const rules = (version: { rules?: string }) => version.rules;

  it("shows a translation that exists, marked as not authoritative", () => {
    const resolved = resolveText(sample(), "en", description)!;

    expect(resolved).toMatchObject({ language: "en", authoritative: false, fellBack: false });
  });

  it("falls back per field, and says so", () => {
    const content = sample();
    delete content.versions.en!.rules;

    expect(resolveText(content, "en", description)!.language).toBe("en");
    expect(resolveText(content, "en", rules)).toMatchObject({
      language: "tr",
      authoritative: true,
      fellBack: true,
    });
  });

  it("treats a blank translation as a missing one", () => {
    const content = sample();
    content.versions.en!.description = "  \n ";

    expect(resolveText(content, "en", description)!.fellBack).toBe(true);
  });

  it("serves the authoritative text unmarked when it is asked for or the ask is unknown", () => {
    expect(resolveText(sample(), "tr", description)!.fellBack).toBe(false);
    expect(resolveText(sample(), languageFrom("fr"), description)).toMatchObject({
      language: "tr",
      fellBack: false,
    });
  });

  it("resolves track descriptions the same way", () => {
    expect(resolveTrack(sample(), "en", "payments")).toMatchObject({ language: "en" });
    expect(resolveTrack(sample(), "en", "tooling")).toMatchObject({ language: "tr", fellBack: true });
    expect(resolveTrack(sample(), "en", "unknown")).toBeNull();
  });

  it("reads the language from the query, ignoring anything unsupported", () => {
    expect(languageFrom("tr")).toBe("tr");
    expect(languageFrom(["en", "tr"])).toBe("en");
    expect(languageFrom("de")).toBeNull();
    expect(languageFrom(undefined)).toBeNull();
  });

  it("keeps the tab when the language changes", () => {
    expect(hrefFor("projects", "tr")).toBe("?tab=projects&lang=tr");
    expect(hrefFor("details", "en")).toBe("?lang=en");
    expect(hrefFor("results", null)).toBe("?tab=results");
  });
});
