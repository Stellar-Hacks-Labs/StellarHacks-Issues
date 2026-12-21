import { describe, expect, it } from "vitest";

import en from "../../messages/en/showcase.json";
import tr from "../../messages/tr/showcase.json";
import { localeOf, t } from "./messages";

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("showcase messages", () => {
  it("has the same keys in English and Turkish", () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
  });

  it("uses the same placeholders in both languages", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(tr[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it("fills placeholders and falls back to English, then the key", () => {
    expect(t("tr", "count", { shown: 2, total: 5 })).toBe("5 projeden 2 tanesi gösteriliyor");
    expect(t("en", "title", { name: "Hack" })).toBe("Hack showcase");
    expect(t("tr", "no.such.key")).toBe("no.such.key");
  });

  it("reads only tr as Turkish", () => {
    expect(localeOf("tr")).toBe("tr");
    expect(localeOf("fr")).toBe("en");
    expect(localeOf(undefined)).toBe("en");
  });
});
