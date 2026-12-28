import { describe, expect, it } from "vitest";

import { planTheme } from "./theme";

const readable = {
  ink: "#1a1a1a",
  paper: "#ffffff",
  accent: "#1a1a1a",
  displayFont: "bricolage",
  bodyFont: "system",
  logoUrl: "https://cdn.example/logo.png",
};

describe("saving an organizer theme", () => {
  it("accepts colours that meet WCAG contrast and fonts from the design system", () => {
    expect(planTheme(readable)).toMatchObject({
      ok: true,
      theme: { ink: "#1a1a1a", paper: "#ffffff", displayFont: "bricolage" },
    });
  });

  it("refuses a theme whose text fails WCAG contrast", () => {
    const plan = planTheme({ ...readable, ink: "#777777", paper: "#888888" });

    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.error).toContain("WCAG");
    }
  });

  it("refuses an accent that is too close to the page colour", () => {
    const plan = planTheme({ ...readable, accent: "#f4f4f4" });

    expect(plan.ok).toBe(false);
  });

  it("refuses a font outside the design system", () => {
    expect(planTheme({ ...readable, displayFont: "comic" })).toMatchObject({ ok: false });
  });

  it("refuses a request that hides the proof link", () => {
    expect(planTheme({ ...readable, hideProof: true })).toEqual({
      ok: false,
      error: "the proof link cannot be hidden",
    });
  });
});
