// Where a transaction page's "Back" link goes (2026-11-29). It used to
// always go to the deal's client, so opening a deal from the Transactions
// list and tapping Back dropped you somewhere you'd never been. Links into a
// deal now say where they came from (?from=...), so Back returns there, and
// the answer survives a refresh. Pure and tested (deal-back-link.test.ts).

export type DealOrigin = "client" | "home" | "team";

export function dealBackLink(params: {
  from: string | undefined;
  client: { id: string; name: string } | null;
  /** Broker/office admin: their home is the brokerage Overview. */
  oversight: boolean;
}): { href: string; label: string } {
  const { from, client, oversight } = params;
  if (from === "client" && client) return { href: `/clients/${client.id}`, label: client.name };
  if (from === "home" && !oversight) return { href: "/dashboard", label: "Home" };
  if (from === "team") return { href: "/team", label: "Overview" };
  return { href: "/transactions", label: "Transactions" };
}

/** Appends ?from=... to a deal link. */
export function dealHref(dealId: string, from?: DealOrigin): string {
  return from ? `/transactions/${dealId}?from=${from}` : `/transactions/${dealId}`;
}
