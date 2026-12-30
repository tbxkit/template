"use client";

import { startTransition, useActionState, useState } from "react";
import { updateQuantityAction } from "./update-quantity-action";

export function QuantityForm({
  packageId,
  name,
  quantity,
}: {
  packageId: number;
  name: string;
  quantity: number;
}) {
  // What the visitor typed; null means "whatever the basket says", so the
  // field follows the server again after a successful update.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? String(quantity);

  const [state, formAction, isPending] = useActionState(
    async (_previous: unknown, formData: FormData) => {
      // From the field itself, not `value`: something typed before this page
      // was hydrated never reached `draft`.
      const entered = String(formData.get("quantity") ?? "");
      setDraft(entered);
      const requested = Number(entered);
      const result = await updateQuantityAction(packageId, requested);
      if (result.success) startTransition(() => setDraft(null));
      return { ...result, requested };
    },
    null,
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (isPending) event.preventDefault();
      }}
    >
      <div className="flex items-center gap-2">
        <input
          type="number"
          name="quantity"
          min={1}
          step={1}
          required
          value={value}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={`Quantity of ${name}`}
          className="focus-ring w-20 rounded-lg border border-border bg-background px-3 py-1 text-sm text-foreground"
        />
        {/* aria-disabled, not disabled: a disabled button drops keyboard
            focus, sending the visitor back to the top of the page. */}
        <button
          type="submit"
          aria-disabled={isPending}
          aria-label={
            isPending
              ? `Updating… quantity of ${name}`
              : `Update quantity of ${name}`
          }
          className="focus-ring rounded-lg border border-border px-3 py-1 text-sm font-medium text-foreground transition-colors hover:border-primary aria-disabled:opacity-60"
        >
          {isPending ? "Updating…" : "Update"}
        </button>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {state?.success && !isPending
          ? `Quantity updated to ${state.requested}.`
          : null}
      </p>
      {state && !state.success && !isPending ? (
        <p role="alert" className="text-sm text-muted-foreground">
          {state.error} The quantity is still {quantity}.
        </p>
      ) : null}
    </form>
  );
}
