"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { type LoginResult, loginAction } from "@/app/login/login-action";
import type { LeftBehindItem } from "@/lib/tebex/types";

/**
 * Username-only login form for username-auth stores
 * (`Webstore.supports_usernames`). No password field — this mirrors the
 * reference client's actual behavior, not an independent decision (Tebex
 * validates/creates the identity itself once a basket is created with it).
 */
export function LoginForm({ next }: { next: string }) {
  const [state, formAction, isPending] = useActionState(loginAction, null);

  if (state?.success) return <LeftBehindNotice result={state} />;

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <div>
        <label
          htmlFor="username"
          className="mb-1 block text-sm font-medium text-foreground"
        >
          Username
        </label>
        <input
          id="username"
          name="username"
          type="text"
          required
          autoComplete="username"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="focus-ring rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
      >
        {isPending ? "Signing in…" : "Sign in"}
      </button>
      {state && !state.success ? (
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

const LEFT_BEHIND_REASONS: Record<LeftBehindItem["reason"], string> = {
  "needs-options": "Choose its options again.",
  "unknown-recipient": "Enter who the gift is for again.",
  refused: "It could not be added.",
};

// Replaces the form once signed in, if something is missing from the basket.
// Not exported: only ever the outcome of the form above.
function LeftBehindNotice({
  result,
}: {
  result: Extract<LoginResult, { success: true }>;
}) {
  const ref = useRef<HTMLElement>(null);

  // The button that had focus is gone. Without this, focus falls back to the
  // top of the document and a screen reader says nothing about the outcome.
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="left-behind-heading"
      className="focus-ring mt-6 rounded-lg border border-border bg-card p-4 text-sm text-card-foreground"
    >
      <h2 id="left-behind-heading" className="text-base font-semibold">
        Signed in as {result.username}, but your basket is not complete
      </h2>
      <p className="mt-2 text-muted-foreground">
        These are not in your basket. Add them again if you still want them.
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {result.leftBehind.map((item, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static list; the same package can appear twice (e.g. once as a gift)
          <li key={index}>
            {item.packageId === null ? (
              <span className="font-medium">{item.name}</span>
            ) : (
              <Link
                href={`/package/${item.packageId}`}
                className="focus-ring rounded-sm font-medium underline underline-offset-2"
              >
                {item.name}
              </Link>
            )}{" "}
            <span className="text-muted-foreground">
              {LEFT_BEHIND_REASONS[item.reason]}
            </span>
          </li>
        ))}
      </ul>
      <Link
        href={result.next}
        className="focus-ring mt-4 inline-block rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Continue
      </Link>
    </section>
  );
}
