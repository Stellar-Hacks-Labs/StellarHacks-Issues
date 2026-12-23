import { expect, it } from "vitest";
import { calendar } from "./calendar";

const start = Date.parse("2026-03-08T01:30:00-05:00") / 1000;
const schedule = {
  registrationOpens: start, registrationCloses: start + 3600,
  submissionOpens: start + 3600, submissionCloses: start + 7200,
  screeningCloses: start + 9000, judgingCloses: start + 10000,
  communityVoteOpens: start + 9100, communityVoteCloses: start + 9900,
};
const item = { name: "İ".repeat(70) + ",\nBEGIN:VEVENT", contract: "C123",
  rules: { schedule, communityBps: 100, claim: { start: start + 20000, end: start + 30000 } } };

it("uses UTC across DST and escapes and folds user text by bytes", () => {
  const data = calendar([item]);
  expect(data).toContain("DTSTART:20260308T063000Z\r\nDTEND:20260308T073000Z");
  expect(data.split("\r\n").filter((line) => line === "BEGIN:VEVENT")).toHaveLength(5);
  expect(data.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
  expect(data.replace(/\r\n /g, "")).toContain("\\,\\nBEGIN:VEVENT");
});

it("retains event IDs across deadline extensions and omits unknown windows", () => {
  const data = calendar([{ ...item, rules: { schedule: { ...schedule, registrationCloses: start + 4200 }, communityBps: 0 } }]);
  expect(data).toContain("DTEND:20260308T074000Z");
  expect(data).toContain("UID:C123-Registration@stellarhacks");
  expect(data).not.toContain("-Voting@");
  expect(data).not.toContain("-Claim@");
});
