import type { Metadata } from "next";
import { OrderStatus } from "@/components/basket/order-status";
import { logger, redactBasketIdent } from "@/lib/logger";
import { getWebstore } from "@/lib/tebex";
import { isDemoMode } from "@/lib/tebex/demo";
import { getSessionBasket } from "@/lib/tebex/session";

export const metadata: Metadata = {
  title: "Order Status",
  robots: { index: false },
};

// Where a visitor lands after checkout, from the Tebex.js popup as well as
// from Tebex's hosted page (`complete_url`, see createBasket). Anyone can open
// this URL, so it takes nothing from it: the basket is read again from Tebex.
// Not a Server Action's job to clear the basket cookie here — a completed
// basket is ignored everywhere else (getCurrentBasket) and replaced on the
// next add (ensureBasket), so this page keeps working when reloaded.
export default async function CheckoutCompletePage() {
  const [basket, webstore] = await Promise.all([
    getSessionBasket(),
    getWebstore(),
  ]);

  if (basket?.complete) {
    // Repeats when the page is reloaded; the ident tells the lines apart.
    logger.info(
      { basketIdent: redactBasketIdent(basket.ident) },
      "Checkout completed",
    );
  }

  return (
    // Announces the change when the status is refreshed in place, after the
    // Tebex.js popup closes (see checkout-panel.tsx).
    <div
      aria-live="polite"
      className="mx-auto flex max-w-xl flex-col items-center px-6 py-16 text-center"
    >
      <OrderStatus
        basket={basket}
        currency={webstore.currency}
        locale={webstore.locale}
        isDemo={isDemoMode()}
      />
    </div>
  );
}
