"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import type { Basket } from "@/lib/tebex/types";
import { PromoCodes } from "./promo-codes";

// Same as Tebex.js's own limit for its launch callback.
const LAUNCH_TIMEOUT_MS = 10_000;

const CHECKOUT_CLASSNAME =
  "focus-ring rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 aria-disabled:opacity-60";

// Tebex.js exposes one shared `checkout` object for the whole page, which
// outlives this component. Dropping the previous listeners before adding new
// ones keeps events from being handled twice after navigating back here.
let removeListeners = () => {};

/**
 * Wraps the basket summary (`children`) with the way to payment: the Tebex.js popup, on
 * top of a plain link to Tebex's hosted checkout for the same basket. A
 * Client Component because launching and reacting to the popup is unavoidably
 * interactive. `BasketSummary` is passed in rather than rendered from here, so
 * it stays a Server Component: its prices are formatted once, on the server,
 * and can't come out differently in the browser.
 *
 * The link is the reliable half. It works before or without JavaScript, and
 * takes over if the popup's code can't be loaded, launching it fails, or its
 * payment page never answers (typically blocked by a browser extension).
 *
 * Uses the `@tebexio/tebex.js` npm package rather than the CDN `<script>`
 * tag Tebex's docs also offer: the same library, but with real types and a
 * plain ESM import instead of a `window.Tebex` global. Imported on click, not
 * at the top: it's large, and a blocked file then only costs the popup rather
 * than breaking the whole basket page.
 */
export function CheckoutPanel({
  basket,
  children,
  canChangeUsername = false,
  isDemo = false,
}: {
  basket: Basket;
  children: ReactNode;
  /** True on username stores, where the visitor chose the name themselves. */
  canChangeUsername?: boolean;
  /** Replaces the way to payment with an explanation of it. */
  isDemo?: boolean;
}) {
  const router = useRouter();
  const [isOpening, setIsOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isWindowSilent, setIsWindowSilent] = useState(false);
  // Guards against a second click before `isOpening` has rendered.
  const openingRef = useRef(false);

  async function openPopup() {
    const { checkout } = await import("@tebexio/tebex.js");

    removeListeners();
    // "auto" matches this store's own light/dark theming (see
    // themes/default.css) rather than forcing one look regardless of the
    // visitor's system preference.
    checkout.init({ ident: basket.ident, theme: "auto" });
    const unsubscribes = [
      // Only a cue to go and look: the page asks Tebex whether it's paid.
      // The refresh updates the header's basket count, which lives in the
      // root layout and isn't rendered again by navigating.
      checkout.on("payment:complete", () => {
        router.push("/checkout/complete");
        router.refresh();
      }),
      checkout.on("payment:error", () => {
        setError(
          "There was a problem processing your payment. Please try again.",
        );
      }),
      // A coupon may have been applied inside the popup, or a payment may
      // have been confirmed since the status page was first shown.
      checkout.on("close", () => router.refresh()),
    ];
    removeListeners = () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };

    // `launch()` resolves once Tebex's page inside the popup has answered. If
    // that page is blocked it never settles, leaving an overlay over the
    // basket that can't be closed.
    //
    // On a small screen (including many laptops: under 800 by 760 pixels)
    // Tebex.js opens a separate window instead of an overlay. That may just be
    // slow, with the visitor already looking at it, so rather than taking over
    // this offers the hosted checkout next to it.
    const launched = checkout.launch().then(() => setIsWindowSilent(false));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        launched,
        new Promise<void>((resolve, reject) => {
          timer = setTimeout(() => {
            if (checkout.lightbox) {
              reject(new Error("Tebex.js checkout did not load"));
            } else {
              setIsWindowSilent(true);
              resolve();
            }
          }, LAUNCH_TIMEOUT_MS);
        }),
      ]);
    } catch (launchError) {
      removeListeners();
      if (checkout.lightbox) checkout.destroy();
      throw launchError;
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleCheckout(event: MouseEvent) {
    // Leave "open in a new tab" and the like to the browser.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    if (openingRef.current) return;

    openingRef.current = true;
    setIsOpening(true);
    setError(null);
    setIsWindowSilent(false);
    try {
      await openPopup();
    } catch {
      if (basket.checkout_url) {
        window.location.assign(basket.checkout_url);
      } else {
        setError("Checkout could not be opened. Please try again.");
      }
    } finally {
      openingRef.current = false;
      setIsOpening(false);
    }
  }

  const label = isOpening ? "Opening checkout…" : "Checkout";

  return (
    <div>
      {children}
      <PromoCodes basket={basket} />
      <div className="mt-6 flex flex-col items-end gap-2">
        {basket.username ? (
          <p className="text-sm text-muted-foreground">
            Buying as{" "}
            <strong className="font-medium text-foreground">
              {basket.username}
            </strong>
            {canChangeUsername ? (
              <>
                {" · "}
                <Link
                  href="/login?next=/cart"
                  className="focus-ring rounded-sm underline underline-offset-2 hover:text-foreground"
                >
                  Change username
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
        {isDemo ? (
          <DemoCheckout />
        ) : basket.checkout_url ? (
          <a
            href={basket.checkout_url}
            onClick={handleCheckout}
            aria-disabled={isOpening}
            className={CHECKOUT_CLASSNAME}
          >
            {label}
          </a>
        ) : (
          <button
            type="button"
            onClick={handleCheckout}
            aria-disabled={isOpening}
            className={CHECKOUT_CLASSNAME}
          >
            {label}
          </button>
        )}
        {isWindowSilent && basket.checkout_url ? (
          <p role="alert" className="text-sm text-muted-foreground">
            Checkout opened in a separate window. If it does not load there,{" "}
            <a
              href={basket.checkout_url}
              className="focus-ring rounded-sm underline underline-offset-2 hover:text-foreground"
            >
              continue on the Tebex checkout page
            </a>
            .
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-muted-foreground">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

// Not exported: only ever stands in for the checkout control above.
function DemoCheckout() {
  const [isExplained, setIsExplained] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsExplained(true)}
        className={CHECKOUT_CLASSNAME}
      >
        Checkout
      </button>
      <p
        aria-live="polite"
        className="max-w-md text-right text-sm text-muted-foreground"
      >
        {isExplained
          ? "This is a demo, so checkout stops here. In a real store, this opens Tebex's secure checkout, where the buyer pays. Tebex then delivers the packages to the player."
          : null}
      </p>
    </>
  );
}
