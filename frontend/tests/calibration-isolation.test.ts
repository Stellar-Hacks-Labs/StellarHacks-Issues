// @vitest-environment node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

/**
 * Calibration data is excluded from every ranking path.
 *
 * Checked over the source rather than over one ranking, because the promise is
 * about paths nobody has written yet. A ranking, seal, index or payout that
 * wants practice marks has to name one of the two tables or import the file
 * that reads them, and either turns this red.
 */

const root = join(__dirname, "../..");
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
  .split("\n")
  .filter((path) => /\.(ts|tsx|mts|mjs|js|rs|sql|py|sh)$/.test(path));

const naming = (pattern: RegExp) =>
  files.filter((path) => pattern.test(readFileSync(join(root, path), "utf8"))).sort();

test("only the calibration store names the calibration tables", () => {
  expect(files.length).toBeGreaterThan(200);
  expect(naming(/calibration_(rounds|marks)/)).toEqual([
    "backend/supabase/migrations/20261223090000_judge_calibration.sql",
    "backend/supabase/tests/schema.test.ts",
    "frontend/lib/calibration-server.ts",
  ]);
});

test("only the calibration handler reads the store", () => {
  expect(naming(/from ["'][^"']*calibration-server["']/)).toEqual([
    "frontend/app/api/calibration/route.ts",
  ]);
});

test("nothing that ranks, seals, indexes, verifies or pays mentions calibration", () => {
  const ranking = naming(/calibration/i).filter(
    (path) =>
      /^(contracts|sdk|backend\/(?!supabase\/))/.test(path) ||
      /^frontend\/lib\/(results|judge|judged|rubric|strict|roots|verify|vote|prizes|fallback|judge-record.*|statistics.*)\.ts$/.test(path),
  );

  expect(ranking).toEqual([]);
});
