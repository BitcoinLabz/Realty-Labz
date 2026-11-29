"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createMileageLogAction, updateMileageLogAction } from "@/app/actions/mileage";
import type { FormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { MODAL_FOOTER_BUTTON_CLASS, MODAL_FOOTER_CLASS } from "@/components/ui/modal";
import { submitKeepingValues } from "@/lib/form-submit";
import { todayLocalIso } from "@/lib/format";
import { Field } from "@/components/ui/field";
import { Toast } from "@/components/ui/toast";

const initialState: FormState = {};

export type MileageFormValues = {
  id?: string;
  date: string;
  miles: string;
  isBusiness: boolean;
  note: string;
};

function pillClass(active: boolean) {
  return `rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
    active ? "border-accent bg-accent/10 text-accent" : "border-border text-foreground hover:bg-surface"
  }`;
}

export function MileageForm({
  defaultValues,
  onDone,
  onCancel,
  inModal = false,
}: {
  defaultValues?: MileageFormValues;
  onDone?: () => void;
  /** Shows a Cancel button that closes without saving. */
  onCancel?: () => void;
  /** Inside a Modal: pinned Save/Cancel, and the date starts on today. */
  inModal?: boolean;
}) {
  const isEdit = !!defaultValues?.id;
  const action = isEdit ? updateMileageLogAction : createMileageLogAction;
  const [state, formAction, isPending] = useActionState(action, initialState);
  const [isBusiness, setIsBusiness] = useState(defaultValues?.isBusiness ?? true);
  const formRef = useRef<HTMLFormElement>(null);

  const succeeded = !state.error && !state.fieldErrors && state !== initialState;

  useEffect(() => {
    if (succeeded) {
      formRef.current?.reset();
      // Resetting local UI state after a successful useActionState submit
      // -- the established pattern across every form in this app.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsBusiness(true);
      onDone?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [succeeded]);

  return (
    <form ref={formRef} onSubmit={submitKeepingValues(formAction)} className="flex flex-col gap-4">
      {isEdit ? <input type="hidden" name="id" defaultValue={defaultValues!.id} /> : null}

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">Trip type</span>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setIsBusiness(true)} className={pillClass(isBusiness)}>
            Business
          </button>
          <button type="button" onClick={() => setIsBusiness(false)} className={pillClass(!isBusiness)}>
            Personal
          </button>
        </div>
        <input type="hidden" name="isBusiness" value={isBusiness ? "true" : "false"} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="Miles"
          name="miles"
          type="number"
          step="0.1"
          min="0"
          defaultValue={defaultValues?.miles}
          required
          error={state.fieldErrors?.miles}
        />
        <Field
          label="Date"
          name="date"
          type="date"
          // Only in the popup, which renders in the browser: on the page the
          // server would pick "today" in UTC and could disagree with the phone.
          defaultValue={defaultValues?.date ?? (inModal ? todayLocalIso() : undefined)}
          required
          error={state.fieldErrors?.date}
        />
      </div>

      <Field
        label="Note (optional)"
        name="note"
        type="text"
        placeholder="e.g. Showing to Joe Smith"
        defaultValue={defaultValues?.note}
        error={state.fieldErrors?.note}
      />

      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <Toast message={succeeded ? (isEdit ? "Trip updated." : "Trip logged.") : null} signal={state} />

      <div className={inModal ? MODAL_FOOTER_CLASS : "flex gap-2"}>
        <Button type="submit" disabled={isPending} className={inModal ? MODAL_FOOTER_BUTTON_CLASS : ""}>
          {isPending ? "Saving…" : isEdit ? "Save changes" : inModal ? "Save" : "Log trip"}
        </Button>
        {onCancel || isEdit ? (
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel ?? onDone}
            className={inModal ? MODAL_FOOTER_BUTTON_CLASS : ""}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
