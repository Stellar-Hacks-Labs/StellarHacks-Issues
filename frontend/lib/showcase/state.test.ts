import { describe, expect, it } from "vitest";

import { standingOf } from "./state";

describe("standingOf", () => {
  it("shows a closed public event", () => {
    for (const phase of [6, 7, 8]) {
      expect(standingOf(phase, 0)).toBe("showcase");
    }
  });

  it("waits until the ranking exists", () => {
    for (const phase of [null, 0, 2, 4, 5]) {
      expect(standingOf(phase, 0)).toBe("not-closed");
    }
  });

  it("never shows a cancelled event", () => {
    expect(standingOf(9, 0)).toBe("not-closed");
  });

  it("never shows a participants-only or restricted gallery, or one whose level is unknown", () => {
    expect(standingOf(8, 1)).toBe("not-public");
    expect(standingOf(8, 2)).toBe("not-public");
    expect(standingOf(8, null)).toBe("not-public");
  });
});
