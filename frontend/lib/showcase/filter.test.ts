import { describe, expect, it } from "vitest";

import { applyFilter, arranged, pageOf, paidRanks, PAGE_SIZE, parseFilter, queryOf } from "./filter";
import { projects } from "./fixtures";

const tracks = ["payments", "tooling"];
const none = { track: null, prize: null, page: 1 };

describe("parseFilter", () => {
  it("keeps a track and a prize the event really has", () => {
    expect(parseFilter({ track: "tooling", prize: "2" }, tracks, [1, 2])).toEqual({ track: "tooling", prize: "2", page: 1 });
    expect(parseFilter({ prize: "winners" }, tracks, [1])).toMatchObject({ prize: "winners" });
  });

  it("drops anything the event does not have instead of showing an empty page", () => {
    expect(parseFilter({ track: "nope", prize: "9" }, tracks, [1, 2])).toEqual({ track: null, prize: null, page: 1 });
    expect(parseFilter({ track: ["payments", "tooling"] }, tracks, [])).toMatchObject({ track: "payments" });
  });

  it("only accepts a sensible page number", () => {
    expect(parseFilter({ page: "3" }, tracks, []).page).toBe(3);
    for (const bad of ["0", "-2", "1.5", "abc", "99999"]) {
      expect(parseFilter({ page: bad }, tracks, []).page).toBe(1);
    }
  });
});

describe("applyFilter", () => {
  it("returns everything with no filter", () => {
    expect(applyFilter(projects, none)).toHaveLength(4);
  });

  it("filters by track", () => {
    expect(applyFilter(projects, { ...none, track: "tooling" }).map((p) => p.team)).toEqual([3, 4]);
  });

  it("filters to prize winners", () => {
    expect(applyFilter(projects, { ...none, prize: "winners" }).map((p) => p.team)).toEqual([1, 2, 3]);
  });

  it("filters to one place, and combines with a track", () => {
    expect(applyFilter(projects, { ...none, prize: "1" }).map((p) => p.team)).toEqual([1, 3]);
    expect(applyFilter(projects, { track: "payments", prize: "1", page: 1 }).map((p) => p.team)).toEqual([1]);
    expect(applyFilter(projects, { track: "tooling", prize: "2", page: 1 })).toEqual([]);
  });
});

describe("ordering and paging", () => {
  it("puts winners first, by place, then the rest in entry order", () => {
    expect(arranged(projects).map((p) => p.team)).toEqual([1, 3, 2, 4]);
  });

  it("lists each paid place once", () => {
    expect(paidRanks(projects)).toEqual([1, 2]);
  });

  it("pages in blocks", () => {
    const many = Array.from({ length: PAGE_SIZE + 3 }, (_, i) => ({ ...projects[0]!, team: i + 1 }));

    expect(pageOf(many, 1)).toHaveLength(PAGE_SIZE);
    expect(pageOf(many, 2).map((p) => p.team)).toEqual([PAGE_SIZE + 1, PAGE_SIZE + 2, PAGE_SIZE + 3]);
  });

  it("writes a query without the defaults", () => {
    expect(queryOf(none)).toBe("");
    expect(queryOf({ track: "tooling", prize: "winners", page: 2 }, { lang: "tr" })).toBe(
      "?lang=tr&track=tooling&prize=winners&page=2",
    );
  });
});
