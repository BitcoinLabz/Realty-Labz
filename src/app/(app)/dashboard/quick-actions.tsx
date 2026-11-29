"use client";

import Link from "next/link";
import { Car, FilePlus2, Receipt, UserPlus } from "lucide-react";
import { ModalButton, QUICK_TILE_CLASS } from "@/components/ui/modal";
import { ClientForm } from "@/app/(app)/clients/client-form";
import { TransactionForm } from "@/app/(app)/finances/income/transaction-form";
import { MileageForm } from "@/app/(app)/mileage/mileage-form";
import type { DealOption } from "@/app/(app)/finances/income/types";

// The four things an agent does most, one tap from Home (2026-11-29). Three
// open their form in a popup right here -- no page change, and you land back
// on Home when you save. Starting a deal is a guided page of its own, so
// that one is a link.
export function QuickActions({ deals }: { deals: DealOption[] }) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-3">
      <ModalButton
        variant="tile"
        label="Log expense"
        title="Log income or an expense"
        icon={<Receipt size={20} />}
      >
        {(close) => <TransactionForm deals={deals} onDone={close} onCancel={close} inModal />}
      </ModalButton>
      <ModalButton variant="tile" label="Log a trip" title="Log a trip" icon={<Car size={20} />}>
        {(close) => <MileageForm onDone={close} onCancel={close} inModal />}
      </ModalButton>
      <ModalButton variant="tile" label="Add client" title="Add a client" icon={<UserPlus size={20} />}>
        {(close) => <ClientForm onDone={close} onCancel={close} inModal />}
      </ModalButton>
      <Link href="/transactions/new" className={QUICK_TILE_CLASS}>
        <FilePlus2 size={20} />
        New deal
      </Link>
    </div>
  );
}
