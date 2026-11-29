import Link from "next/link";
import { AlertTriangle, CalendarX, ChevronRight, CreditCard, FileWarning, Landmark, PenLine } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { AttentionItem } from "@/lib/finance-data";

const KIND_ICON = {
  overdue: CalendarX,
  missingDocs: FileWarning,
  awaitingSignature: PenLine,
  taxDue: Landmark,
  paymentFailed: CreditCard,
} as const;

// Only overdue dates get the alarm colour. Missing paperwork and a quiet
// signature request are nudges, not emergencies -- colouring all three red
// would train the user to ignore the section entirely.
const KIND_TONE = {
  overdue: "text-danger",
  missingDocs: "text-muted",
  awaitingSignature: "text-muted",
  taxDue: "text-warning",
  paymentFailed: "text-danger",
} as const;

// Long lists stop being triage and start being a backlog to scroll past.
const MAX_SHOWN = 4;

/**
 * The dashboard's one-stop triage list. Everything here was already findable
 * -- on the transaction page, the client page, the forms list -- but only if
 * you went looking. This turns "check five places" into "read one list", and
 * renders nothing at all when there's nothing to do.
 */
export function AttentionList({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) return null;

  const shown = items.slice(0, MAX_SHOWN);
  const hidden = items.length - shown.length;

  return (
    <Card
      title="Needs your attention"
      icon={AlertTriangle}
      tone="danger"
      description={`${items.length} thing${items.length === 1 ? "" : "s"} to look at: missed dates, missing paperwork or signatures, payments.`}
    >
      {/* Compact rows, the same shape as Coming up, so this list never
          becomes the longest thing on Home. */}
      <div className="-my-1 flex flex-col">
        {shown.map((item) => {
          const Icon = KIND_ICON[item.kind];
          return (
            <Link
              key={item.id}
              href={item.href}
              className="flex items-center gap-3 rounded-xl py-2 transition-colors hover:bg-surface"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface">
                <Icon size={18} className={KIND_TONE[item.kind]} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
                <p className="truncate text-xs text-muted">{item.detail}</p>
              </div>
              <ChevronRight size={16} className="shrink-0 text-muted" />
            </Link>
          );
        })}
        {hidden > 0 ? (
          <p className="pt-2 text-sm text-muted">
            and {hidden} more {hidden === 1 ? "item" : "items"} on your transactions.
          </p>
        ) : null}
      </div>
    </Card>
  );
}
