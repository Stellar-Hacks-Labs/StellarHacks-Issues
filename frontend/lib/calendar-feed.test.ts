import { it, expect, vi } from "vitest";
import { GET } from "../app/api/calendar.ics/route";
import { currentUser } from "./supabase/server";

vi.mock("./supabase/server", () => ({ currentUser: vi.fn() }));
vi.mock("./chain", () => ({
  db: { from: (table: string) => ({ select: () =>
    table === "wallet_links" ? { eq: () => ({ data: [{ address: "mine" }] }) } :
    table === "participants" ? { in: () => ({ data: [{ contract_id: "joined" }] }) } :
    { data: ["joined", "judging", "other"].map(contract_id => ({ contract_id, name: contract_id })) }
  }) },
}));
vi.mock("./rules", () => ({
  rulesFor: async (contract: string) => ({
    judgeAddresses: contract === "judging" ? ["mine"] : [],
    schedule: { registrationOpens: 100, registrationCloses: 200 },
  }),
}));

it("checks the session and includes both joined and judged events only once", async () => {
  const req = new Request("https://example.org/api/calendar.ics");
  vi.mocked(currentUser).mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "u" } as never);
  expect((await GET(req)).status).toBe(401);
  const body = await (await GET(req)).text();
  expect(body).toContain("UID:joined-");
  expect(body).toContain("UID:judging-");
  expect(body).not.toContain("UID:other-");
  expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
});
