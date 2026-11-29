"use client";

import { Plus } from "lucide-react";
import { ModalButton } from "@/components/ui/modal";
import { TransactionForm } from "./transaction-form";
import type { DealOption } from "./types";

// "Log income or expense" button + popup (2026-11-29), the same pattern as
// Add a client (src/app/(app)/clients/add-client-form.tsx).
export function LogEntryButton({ deals, defaultOpen = false }: { deals: DealOption[]; defaultOpen?: boolean }) {
  return (
    <ModalButton
      label="Log income or expense"
      title="Log income or an expense"
      description="One-time by default. Tick “Make this a recurring cost” for something that repeats, and it logs itself from then on."
      icon={<Plus size={16} />}
      defaultOpen={defaultOpen}
    >
      {(close) => <TransactionForm deals={deals} onDone={close} onCancel={close} inModal />}
    </ModalButton>
  );
}
