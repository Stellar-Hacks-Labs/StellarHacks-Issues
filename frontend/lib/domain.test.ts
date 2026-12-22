import { describe, expect, it } from "vitest";

import {
  canonicalConstitution,
  canonicalProof,
  normalizeHost,
  routeDomain,
  txtProves,
  txtValue,
  type DomainRecord,
} from "./domain";

const origin = "https://stelhacks.example";

const hackathon: DomainRecord = {
  host: "wave.example",
  verified: true,
  target: { kind: "hackathon", slug: "stellar-wave" },
};

const space: DomainRecord = {
  host: "org.example",
  verified: true,
  target: { kind: "organizer", organizer: "G" + "A".repeat(55) },
};

describe("custom domain routing", () => {
  it("normalizes a host and rejects a name that is not a domain", () => {
    expect(normalizeHost("Wave.Example:443")).toBe("wave.example");
    expect(normalizeHost("not a host")).toBeNull();
  });

  it("does not route a domain that has not been verified", () => {
    expect(routeDomain("wave.example", "/", [{ ...hackathon, verified: false }], origin)).toEqual({
      action: "pass",
    });
  });

  it("rewrites a verified hackathon host to that hackathon", () => {
    expect(routeDomain("wave.example", "/", [hackathon], origin)).toEqual({
      action: "rewrite",
      pathname: "/hackathons/stellar-wave",
    });
  });

  it("sends proof and constitution requests to the canonical record", () => {
    expect(routeDomain("wave.example", "/proof", [hackathon], origin)).toEqual({
      action: "redirect",
      location: canonicalProof("stellar-wave", origin),
    });
    expect(routeDomain("wave.example", "/constitution", [hackathon], origin)).toEqual({
      action: "redirect",
      location: canonicalConstitution("stellar-wave", origin),
    });
    expect(canonicalProof("stellar-wave", origin)).toBe(
      "https://stelhacks.example/hackathons/stellar-wave/proof",
    );
  });

  it("rewrites an organizer space and accepts only a matching TXT proof", () => {
    expect(routeDomain("org.example", "/", [space], origin)).toEqual({
      action: "rewrite",
      pathname: `/spaces/${space.target.kind === "organizer" ? space.target.organizer : ""}`,
    });
    expect(txtProves([txtValue("abc")], "abc")).toBe(true);
    expect(txtProves(["stel-hacks-verify=other"], "abc")).toBe(false);
  });
});
