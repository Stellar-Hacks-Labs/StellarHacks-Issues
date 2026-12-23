import type { Rules } from "./rules";

export type CalendarItem = { contract: string; name: string; rules: Pick<Rules, "schedule" | "communityBps" | "claim"> };

function utc(seconds: number) {
  return new Date(seconds * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function text(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/[,;]/g, "\\$&");
}

// RFC 5545 folds at 75 octets, counting the continuation space.
function fold(line: string) {
  const bytes = new TextEncoder();
  let result = "";
  let length = 0;
  for (const char of line) {
    const size = bytes.encode(char).length;
    if (length + size > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += char;
    length += size;
  }
  return result;
}

export function calendar(items: CalendarItem[], now = Math.floor(Date.now() / 1000)) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//StellarHacks//Phase calendar//EN"];
  for (const { contract, name, rules } of items) {
    const s = rules.schedule;
    const periods: [string, number, number][] = [
      ["Registration", s.registrationOpens, s.registrationCloses],
      ["Submission", s.submissionOpens, s.submissionCloses],
      ["Judging", s.screeningCloses, s.judgingCloses],
    ];
    if (rules.communityBps > 0) periods.push(["Voting", s.communityVoteOpens, s.communityVoteCloses]);
    if (rules.claim) periods.push(["Claim", rules.claim.start, rules.claim.end]);
    for (const [phase, from, until] of periods) {
      if (!(from > 0 && until > from && until <= 253402300799)) continue;
      lines.push("BEGIN:VEVENT", `UID:${contract}-${phase}@stellarhacks`, `DTSTAMP:${utc(now)}`,
        `DTSTART:${utc(from)}`, `DTEND:${utc(until)}`, `SUMMARY:${text(name)} - ${phase}`, "END:VEVENT");
    }
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
