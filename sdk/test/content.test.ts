import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  canonicalContent,
  hashContent,
  resolveText,
  type LocalizedContent,
} from "../src/content.js";
import { toHex as hex } from "../src/hex.js";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../../fixtures");

function sample(): LocalizedContent {
  return JSON.parse(readFileSync(join(fixtures, "content-metadata.json"), "utf8")) as LocalizedContent;
}

function guided(): LocalizedContent {
  return JSON.parse(readFileSync(join(fixtures, "content-guidance.json"), "utf8")) as LocalizedContent;
}

describe("content hashing", () => {
  it("reaches the committed digest from the committed text", () => {
    const expected = readFileSync(join(fixtures, "content-metadata.sha256"), "utf8").trim();

    expect(hex(hashContent(sample()))).toBe(expected);
  });

  it("reaches the committed digest when there is judging guidance", () => {
    const expected = readFileSync(join(fixtures, "content-guidance.sha256"), "utf8").trim();

    expect(hex(hashContent(guided()))).toBe(expected);
  });

  it("commits to the guidance and every example score", () => {
    const base = hex(hashContent(guided()));

    for (const change of [
      (c: LocalizedContent) => (c.versions.tr!.guidance!["payments"]!["technical"]!.text += "!"),
      (c: LocalizedContent) => (c.versions.tr!.guidance!["payments"]!["technical"]!.anchors![0]!.score = 89),
      (c: LocalizedContent) => c.versions.tr!.guidance!["payments"]!["technical"]!.anchors!.pop(),
      (c: LocalizedContent) => delete c.versions.tr!.guidance!["tooling"],
    ]) {
      const changed = guided();
      change(changed);
      expect(hex(hashContent(changed))).not.toBe(base);
    }

    const reordered = guided();
    reordered.versions.tr!.guidance!["payments"]!["technical"]!.anchors!.reverse();
    expect(hex(hashContent(reordered))).toBe(base);
  });

  /** Events locked before guidance existed must keep the digest on chain. */
  it("hashes an event without guidance exactly as before", () => {
    const content = sample();
    const base = hex(hashContent(content));

    content.versions.tr!.guidance = { payments: { technical: { text: "", anchors: [] } } };
    expect(hex(hashContent(content))).toBe(base);
  });

  /**
   * The property the whole feature rests on. If a translation could move the
   * digest, fixing a typo in the English text of a Turkish event would look
   * like tampering with the rules.
   */
  it("does not move when a translation is edited, added or removed", () => {
    const base = hex(hashContent(sample()));

    const edited = sample();
    edited.versions.en = { ...edited.versions.en, description: "Something else entirely." };
    expect(hex(hashContent(edited))).toBe(base);

    const extended = sample();
    extended.versions.en = { ...extended.versions.en, tracks: { tooling: "Dev tools." } };
    expect(hex(hashContent(extended))).toBe(base);

    const removed = sample();
    delete removed.versions.en;
    expect(hex(hashContent(removed))).toBe(base);
  });

  it("moves when anything authoritative is edited", () => {
    const base = hex(hashContent(sample()));

    for (const change of [
      (c: LocalizedContent) => (c.versions.tr!.description += "!"),
      (c: LocalizedContent) => (c.versions.tr!.rules = "Takımlar en fazla altı kişiden oluşur."),
      (c: LocalizedContent) => (c.versions.tr!.tracks!["payments"] = "Başka bir şey."),
      (c: LocalizedContent) => (c.versions.tr!.tracks!["new"] = "Yeni track."),
    ]) {
      const changed = sample();
      change(changed);
      expect(hex(hashContent(changed))).not.toBe(base);
    }
  });

  it("is a different digest when the same words are declared as the other language", () => {
    const content = sample();
    const relabelled: LocalizedContent = { authoritative: "en", versions: { en: content.versions.tr! } };

    expect(hex(hashContent(relabelled))).not.toBe(hex(hashContent(content)));
  });

  it("reads one text one way whatever the line endings, order or blank tracks", () => {
    const base = hex(hashContent(sample()));

    const shuffled = sample();
    const tr = shuffled.versions.tr!;
    tr.description = tr.description!.replace(/\n/g, "\r\n");
    tr.tracks = { tooling: tr.tracks!["tooling"]!, payments: tr.tracks!["payments"]!, empty: "" };

    expect(hex(hashContent(shuffled))).toBe(base);
    expect(canonicalContent("tr", tr)).toEqual(canonicalContent("tr", sample().versions.tr!));
  });
});

describe("content fallback", () => {
  const description = (version: { description?: string }) => version.description;
  const rules = (version: { rules?: string }) => version.rules;

  it("shows the translation when the reader asks for one that exists", () => {
    expect(resolveText(sample(), "en", description)).toEqual({
      text: "Build payments on Stellar.\nThree days, five second settlement.",
      language: "en",
      authoritative: false,
      fellBack: false,
    });
  });

  it("shows the authoritative text, unmarked, to a reader who asks for it", () => {
    const resolved = resolveText(sample(), "tr", description)!;

    expect(resolved.authoritative).toBe(true);
    expect(resolved.fellBack).toBe(false);
    expect(resolved.language).toBe("tr");
  });

  it("falls back to the authoritative text, marked, where a translation is blank", () => {
    const content = sample();
    content.versions.en!.rules = "   ";

    expect(resolveText(content, "en", rules)).toEqual({
      text: "Takımlar en fazla beş kişiden oluşur.",
      language: "tr",
      authoritative: true,
      fellBack: true,
    });
  });

  it("decides per field, so a half translated event is half translated", () => {
    const content = sample();
    delete content.versions.en!.rules;

    expect(resolveText(content, "en", description)!.language).toBe("en");
    expect(resolveText(content, "en", rules)!.language).toBe("tr");
  });

  it("treats an unsupported language as a request for the authoritative one", () => {
    expect(resolveText(sample(), "fr", description)!.fellBack).toBe(false);
    expect(resolveText(sample(), undefined, description)!.language).toBe("tr");
  });

  it("says nothing rather than inventing text when no language has any", () => {
    expect(resolveText({ authoritative: "en", versions: {} }, "tr", description)).toBeNull();
  });
});
