import { describe, expect, it } from "vitest";

import { projects } from "./fixtures";
import { escapeHtml, limitOf, renderWidget, snippetOf, WIDGET_HEADERS } from "./widget";
import { httpsOnly } from "./url";

const input = { origin: "https://stelhacks.example", slug: "hack", name: "Hack <3", locale: "en" as const, projects, track: null, limit: 6 };

describe("renderWidget", () => {
  const html = renderWidget(input);

  it("is a script-free document", () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<iframe/i);
    expect(html).not.toMatch(/\son\w+=/i);
  });

  it("escapes what teams typed", () => {
    expect(html).not.toContain("<b>Soroban</b>");
    expect(html).toContain("&lt;b&gt;Soroban&lt;/b&gt; Linter");
    expect(html).toContain("Hack &lt;3");
    expect(html).toContain("Lints &quot;contracts&quot; &amp; more.");
  });

  it("lists winners first, links back to the platform and lazy loads images", () => {
    expect(html.indexOf("Ledger Lantern")).toBeLessThan(html.indexOf("Unplaced"));
    expect(html).toContain('href="https://stelhacks.example/hackathons/hack/projects/1"');
    expect(html).toContain('href="https://stelhacks.example/hackathons/hack/showcase"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("See all 4 projects");
  });

  it("requests nothing from a video host", () => {
    expect(html).not.toMatch(/youtube|vimeo|ytimg/i);
  });

  it("narrows to a track and caps the count", () => {
    const tooling = renderWidget({ ...input, track: "tooling" });

    expect(tooling).toContain("Unplaced");
    expect(tooling).not.toContain("Ledger Lantern");
    expect(renderWidget({ ...input, limit: 1 }).match(/<li>/g)).toHaveLength(1);
  });

  it("only draws https images", () => {
    const risky = renderWidget({ ...input, projects: [{ ...projects[0]!, bannerUrl: "javascript:alert(1)" }] });

    expect(risky).not.toContain("javascript:");
    expect(httpsOnly("http://x.example/a.png")).toBeNull();
    expect(httpsOnly("data:image/png;base64,AAAA")).toBeNull();
    expect(httpsOnly("https://x.example/a.png")).toBe("https://x.example/a.png");
  });

  it("speaks Turkish when asked", () => {
    expect(renderWidget({ ...input, locale: "tr" })).toContain("4 projenin tamamını gör");
  });
});

describe("widget headers", () => {
  const policy = WIDGET_HEADERS["content-security-policy"]!;

  it("may be framed anywhere but can run and fetch nothing", () => {
    expect(policy).toContain("frame-ancestors *");
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/script-src/);
    expect(policy).toContain("form-action 'none'");
    expect(policy).toContain("base-uri 'none'");
    expect(WIDGET_HEADERS["x-frame-options"]).toBeUndefined();
    expect(WIDGET_HEADERS["x-content-type-options"]).toBe("nosniff");
  });

  it("clamps the project count", () => {
    expect(limitOf(null)).toBe(6);
    expect(limitOf("3")).toBe(3);
    expect(limitOf("0")).toBe(6);
    expect(limitOf("500")).toBe(6);
  });
});

describe("snippetOf", () => {
  it("builds a sandboxed, lazy frame and escapes the title", () => {
    const snippet = snippetOf({ origin: input.origin, slug: "hack", name: 'A "B"', locale: "tr", track: "tooling" });

    expect(snippet).toContain('src="https://stelhacks.example/embed/hack?track=tooling&amp;lang=tr"');
    expect(snippet).toContain('loading="lazy"');
    expect(snippet).toContain("sandbox=");
    expect(snippet).not.toContain("allow-scripts");
    expect(snippet).toContain("A &quot;B&quot;");
    expect(escapeHtml("<&>")).toBe("&lt;&amp;&gt;");
  });
});
