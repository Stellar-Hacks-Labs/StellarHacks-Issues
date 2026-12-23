import { describe, expect, it } from "vitest";

import { planMarks, planSamples, spreadOf, takesMarks, viewOf, type MarkRow } from "./calibration";

const rubric = { payments: ["technical", "impact"] };
const round = {
  samples: [{ track: "payments", title: "Old project", url: "https://example.com/" }],
  closed: false,
};
const row = (judge: string, technical: number, impact = 50): MarkRow => ({
  sample: 0,
  judge,
  marks: { technical, impact },
});
const panel = [row("A", 81), row("B", 62), row("C", 43)];
const judge = { judge: "A", onPanel: true };

describe("what a judge is shown", () => {
  /** An average that moves when one judge files gives that judge's mark away. */
  it("shows no spread while the round is open", () => {
    const view = viewOf({ round, rows: panel, phase: 3, rubric, viewer: judge });

    expect(view).toMatchObject({ open: true, marked: [3], spreads: null });
  });

  it("shows the spread once the round is closed, or once judging has opened", () => {
    const expected = [
      [
        { criterion: "technical", average: 60, apart: 15 },
        { criterion: "impact", average: 50, apart: 0 },
      ],
    ];

    for (const over of [
      viewOf({ round: { ...round, closed: true }, rows: panel, phase: 3, rubric, viewer: judge }),
      viewOf({ round, rows: panel, phase: 4, rubric, viewer: judge }),
    ]) {
      expect(over.open).toBe(false);
      expect(over.spreads).toEqual(expected);
    }
  });

  it("never carries another judge's marks or address", () => {
    const view = viewOf({
      round: { ...round, closed: true },
      rows: [row("GJUDGEONE", 81), row("GJUDGETWO", 62), row("GJUDGETHREE", 43)],
      phase: 3,
      rubric,
      viewer: { judge: "GJUDGEONE", onPanel: true },
    });

    expect(view.mine).toEqual({ 0: { technical: 81, impact: 50 } });

    const sent = JSON.stringify(view);
    for (const secret of ["GJUDGE", "62", "43"]) {
      expect(sent).not.toContain(secret);
    }
  });

  it("keeps the spread from anybody outside the panel, and from a panel too small to hide in", () => {
    const closed = { ...round, closed: true };
    const outside = { judge: null, onPanel: false };

    expect(viewOf({ round: closed, rows: panel, phase: 3, rubric, viewer: outside }).spreads).toBeNull();
    expect(spreadOf(panel.slice(0, 2), ["technical"])).toBeNull();
  });
});

describe("when practice marks are taken", () => {
  it("is after the rules lock, before judging opens, and while the round is open", () => {
    expect([0, 1, 2, 3, 4, 5, null].map((phase) => takesMarks(round, phase))).toEqual([
      false, true, true, true, false, false, false,
    ]);
    expect(takesMarks({ closed: true }, 3)).toBe(false);
  });
});

describe("what may be written", () => {
  it("wants one whole mark for every criterion and nothing else", () => {
    expect(planMarks({ technical: 0, impact: 100 }, rubric.payments)).toEqual({ technical: 0, impact: 100 });

    for (const wrong of [null, {}, { technical: 5 }, { technical: 5, impact: 101 }, { technical: 5, impact: 1.5 }, { technical: 5, impact: "6" }, { technical: 5, impact: 6, extra: 7 }]) {
      expect(planMarks(wrong, rubric.payments)).toBeNull();
    }
  });

  it("wants samples that name a track of the event and an https link", () => {
    const sample = { track: "payments", title: " Old project ", url: "https://example.com", note: "" };

    expect(planSamples([sample], ["payments"])).toEqual({
      ok: true,
      samples: [{ track: "payments", title: "Old project", url: "https://example.com/" }],
    });

    for (const wrong of [
      [],
      Array(6).fill(sample),
      [{ ...sample, track: "other" }],
      [{ ...sample, title: " " }],
      [{ ...sample, url: "javascript:alert(1)" }],
      [{ ...sample, url: "https://user:pass@example.com" }],
      [null],
    ]) {
      expect(planSamples(wrong, ["payments"])).toMatchObject({ ok: false });
    }
  });
});
