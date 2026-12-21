import en from "../../messages/en/showcase.json";
import tr from "../../messages/tr/showcase.json";

export type Locale = "en" | "tr";

const catalogues: Record<Locale, Record<string, string>> = { en, tr };

export function localeOf(value: string | string[] | null | undefined): Locale {
  const one = Array.isArray(value) ? value[0] : value;

  return one === "tr" ? "tr" : "en";
}

/** A message, with `{name}` placeholders filled. A missing key reads as English, then as the key. */
export function t(locale: Locale, key: string, vars: Record<string, string | number> = {}): string {
  const text = catalogues[locale][key] ?? catalogues.en[key] ?? key;

  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    vars[name] === undefined ? whole : String(vars[name]),
  );
}
