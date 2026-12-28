import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { GuidanceFields } from "../app/create/guidance-fields";
import type { CriterionGuidance } from "../lib/content";
import { guidanceFrom } from "../lib/guidance";
import { assertNoViolations, renderAndCheckA11y } from "./a11y/render";

const judge = `G${"A".repeat(55)}`;
const shown = vi.hoisted(() => ({ commitment: "matches", open: true }));

vi.mock("../app/components/wallet-context", () => ({
  useWallet: () => ({ wallet: { address: `G${"A".repeat(55)}` }, known: true }),
}));
vi.mock("../lib/submissions", () => ({
  entriesOf: async () => [{ team: 1, track: "payments", uri: "https://example.com", invalid: false }],
}));
vi.mock("../lib/rubric", () => ({
  rubricOf: async () => [
    { track: "payments", criteria: [{ id: "technical", weightBps: 4_000 }, { id: "impact", weightBps: 6_000 }] },
  ],
}));
vi.mock("../lib/running", () => ({ phaseOf: async () => 4 }));
vi.mock("../lib/rules", () => ({
  rulesFor: async () => ({
    sealer: "G",
    metadataHash: "ab",
    schedule: { judgingCloses: 1, screeningCloses: 1 },
    tracks: [
      { id: "payments", criteria: [{ id: "technical", weightBps: 4_000 }, { id: "impact", weightBps: 6_000 }] },
    ],
    judgeTracks: [{ address: `G${"A".repeat(55)}`, tracks: ["payments"] }],
  }),
}));
vi.mock("../lib/judge", () => ({ sealingConfigured: () => true }));
vi.mock("../lib/content", async (original) => ({
  ...(await original<typeof import("../lib/content")>()),
  commitmentOf: async () => shown.commitment,
}));

const { JudgeConsole } = await import("../app/judge/[contract]/console");
const { Calibration } = await import("../app/judge/[contract]/calibration");

const posted = vi.fn();

beforeEach(() => {
  shown.commitment = "matches";
  shown.open = true;
  posted.mockReset();
  vi.stubGlobal("fetch", async (address: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      posted(address, JSON.parse(String(init.body)));
      return Response.json({ ok: true });
    }

    if (address.startsWith("/api/calibration")) {
      return Response.json({
        round: {
          samples: [{ track: "payments", title: "Old project", url: "https://example.com/" }],
          open: shown.open,
          marked: [3],
          mine: {},
          spreads: shown.open ? null : [[{ criterion: "technical", average: 60, apart: 15 }]],
        },
      });
    }

    return address.startsWith("/api/hackathon")
      ? Response.json({
          content_language: "en",
          judging_guidance: {
            payments: {
              technical: { text: "Look at the tests.", anchors: [{ score: 75, example: "Edge cases covered." }] },
            },
          },
        })
      : Response.json({ cards: {} });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the scoresheet shows guidance under its criterion, with examples in that criterion's points", async () => {
  render(<JudgeConsole contractId="C1" />);

  expect(await screen.findByText("Look at the tests.")).toBeTruthy();
  expect(screen.getByText("Edge cases covered.")).toBeTruthy();
  expect(screen.getByText("30 of 40")).toBeTruthy();
  expect(screen.queryByText(/changed since its rules were locked/)).toBeNull();
});

test("a judge is told when the text no longer matches what was locked", async () => {
  shown.commitment = "differs";
  render(<JudgeConsole contractId="C1" />);

  expect(await screen.findByText(/changed since its rules were locked/)).toBeTruthy();
});

test("practice marks go to the calibration handler on the contract's scale", async () => {
  render(<Calibration contractId="C1" />);

  fireEvent.change(await screen.findByLabelText(/Practice mark for Technical/), { target: { value: "30" } });
  fireEvent.change(screen.getByLabelText(/Practice mark for Impact/), { target: { value: "30" } });
  fireEvent.click(screen.getByRole("button", { name: "Save practice marks" }));

  await screen.findByText(/Saved/);
  expect(posted.mock.calls).toEqual([
    ["/api/calibration", { contract: "C1", actor: judge, action: "mark", sample: 0, marks: { technical: 75, impact: 50 } }],
  ]);
});

test("a closed round shows the spread and no form", async () => {
  shown.open = false;
  render(<Calibration contractId="C1" />);

  expect(await screen.findByText("about 24 of 40")).toBeTruthy();
  expect(screen.getByText("about 6")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  cleanup();

  assertNoViolations(await renderAndCheckA11y(<Calibration contractId="C1" />));
});

test("an organizer writes guidance and an example score beside a criterion", () => {
  let written: CriterionGuidance | undefined;

  function Form() {
    const [guidance, setGuidance] = useState<CriterionGuidance>();
    written = guidance;

    return <GuidanceFields guidance={guidance} onChange={setGuidance} />;
  }

  render(<Form />);
  fireEvent.click(screen.getByRole("button", { name: /add judging guidance/ }));
  fireEvent.change(screen.getByLabelText("What judges should look for"), { target: { value: " Tests. " } });
  fireEvent.click(screen.getByRole("button", { name: /add an example score/ }));
  fireEvent.change(screen.getByLabelText("Example 1, score out of 100"), { target: { value: "900" } });
  fireEvent.change(screen.getByLabelText("Example 1, what earns that score"), { target: { value: "Runs." } });

  expect(guidanceFrom([{ id: "payments", criteria: [{ id: "technical", guidance: written }] }])).toEqual({
    ok: true,
    guidance: { payments: { technical: { text: "Tests.", anchors: [{ score: 100, example: "Runs." }] } } },
  });
});
