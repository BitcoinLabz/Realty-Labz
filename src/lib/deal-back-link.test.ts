import { describe, expect, it } from "vitest";
import { dealBackLink, dealHref } from "./deal-back-link";

const client = { id: "c1", name: "Colin Elgas" };

describe("dealBackLink", () => {
  it("goes back to the Transactions list by default", () => {
    expect(dealBackLink({ from: undefined, client, oversight: false })).toEqual({
      href: "/transactions",
      label: "Transactions",
    });
  });

  it("goes back to the client only when the deal was opened from the client", () => {
    expect(dealBackLink({ from: "client", client, oversight: false })).toEqual({
      href: "/clients/c1",
      label: "Colin Elgas",
    });
    // A deal with no client can't go back to one.
    expect(dealBackLink({ from: "client", client: null, oversight: false }).href).toBe("/transactions");
  });

  it("goes back to Home or the brokerage Overview", () => {
    expect(dealBackLink({ from: "home", client, oversight: false }).href).toBe("/dashboard");
    expect(dealBackLink({ from: "team", client, oversight: true }).href).toBe("/team");
    // A broker has no Home dashboard to return to.
    expect(dealBackLink({ from: "home", client, oversight: true }).href).toBe("/transactions");
  });

  it("ignores anything it doesn't recognise", () => {
    expect(dealBackLink({ from: "https://evil.example", client, oversight: false }).href).toBe("/transactions");
  });
});

describe("dealHref", () => {
  it("adds where the link came from", () => {
    expect(dealHref("d1", "client")).toBe("/transactions/d1?from=client");
    expect(dealHref("d1")).toBe("/transactions/d1");
  });
});
