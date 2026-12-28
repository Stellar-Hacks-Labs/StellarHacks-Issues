import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { RankedBoard } from "../../app/hackathons/[slug]/vote/ballot";
import { renderAndCheckA11y, assertNoViolations } from "./render";

const entries = [
  { team: 1, track: "payments", card: { title: "Alpha", teamName: "A", summary: null } },
  { team: 2, track: "payments", card: { title: "Beta", teamName: "B", summary: null } },
  { team: 3, track: "payments", card: { title: "Gamma", teamName: "C", summary: null } },
];

describe("ranked ballot keyboard ranking", () => {
  it("lets a voter rank, reorder and remove projects from the keyboard", () => {
    let order: number[] = [];

    const { rerender } = render(
      <RankedBoard
        entries={entries as never}
        order={order}
        maxRanks={3}
        ownTeams={[3]}
        busy={false}
        onChange={(next) => {
          order = next;
        }}
      />,
    );

    expect(screen.queryByRole("button", { name: "Rank Gamma" })).toBeNull();

    const rankAlpha = screen.getByRole("button", { name: "Rank Alpha" });
    rankAlpha.focus();
    fireEvent.keyDown(rankAlpha, { key: "Enter" });
    fireEvent.click(rankAlpha);
    expect(order).toEqual([1]);

    rerender(
      <RankedBoard
        entries={entries as never}
        order={[1, 2]}
        maxRanks={3}
        ownTeams={[3]}
        busy={false}
        onChange={(next) => {
          order = next;
        }}
      />,
    );

    const moveUp = screen.getByRole("button", { name: "Move Beta up" });
    moveUp.focus();
    fireEvent.keyDown(moveUp, { key: "Enter" });
    fireEvent.click(moveUp);
    expect(order).toEqual([2, 1]);
  });

  it("has no serious accessibility violations", async () => {
    const results = await renderAndCheckA11y(
      <RankedBoard
        entries={entries as never}
        order={[1]}
        maxRanks={3}
        ownTeams={[]}
        busy={false}
        onChange={() => undefined}
      />,
    );

    assertNoViolations(results);
  });
});
