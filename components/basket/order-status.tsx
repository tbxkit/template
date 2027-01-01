import Link from "next/link";
import { formatCurrency } from "@/lib/tebex/currency";
import type { Basket } from "@/lib/tebex/types";
import { PurchaseConfetti } from "./purchase-confetti";

const LINK_CLASSNAME =
  "focus-ring rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary";

/**
 * What a visitor sees on returning from checkout. Only `basket.complete`, as
 * just read from Tebex, counts as paid — reaching this page proves nothing.
 */
export function OrderStatus({
  basket,
  currency,
  locale,
  isDemo = false,
}: {
  basket: Basket | null;
  currency: string;
  locale: string;
  isDemo?: boolean;
}) {
  if (isDemo) {
    return (
      <>
        <h1 className="text-3xl font-semibold text-foreground">
          No order was placed
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This is a demo. In a real store, buyers return to this page after
          paying, and see their order once Tebex confirms the payment.
        </p>
        <Link href="/" className={`${LINK_CLASSNAME} mt-6`}>
          Back to store
        </Link>
      </>
    );
  }

  if (basket?.complete) {
    return (
      <>
        <PurchaseConfetti />
        <h1 className="text-3xl font-semibold text-foreground">
          Thank you for your purchase!
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tebex has confirmed your payment
          {basket.username ? (
            <>
              {" "}
              for{" "}
              <strong className="font-medium text-foreground">
                {basket.username}
              </strong>
            </>
          ) : null}
          . Your receipt is sent by email.
        </p>
        <ul className="mt-6 w-full divide-y divide-border rounded-lg border border-border bg-card text-left text-sm text-card-foreground">
          {basket.packages.map((item, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a paid basket never changes; the same package can be listed twice
            <li key={index} className="px-4 py-3">
              {item.name} × {item.quantity}
              {item.gift_username ? ` (gift for ${item.gift_username})` : null}
            </li>
          ))}
          <li className="flex justify-between px-4 py-3 font-medium">
            <span>Total</span>
            <span>{formatCurrency(basket.total_price, currency, locale)}</span>
          </li>
        </ul>
        <Link href="/" className={`${LINK_CLASSNAME} mt-6`}>
          Back to store
        </Link>
      </>
    );
  }

  if (basket && basket.packages.length > 0) {
    return (
      <>
        <h1 className="text-3xl font-semibold text-foreground">
          Payment not confirmed yet
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tebex has not confirmed a payment for your basket. If you just paid,
          this can take a few minutes. If you received a receipt by email, your
          payment went through: do not pay again.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {/* A plain link: a full page load is a fresh check that also works
              without JavaScript. */}
          <a href="/checkout/complete" className={LINK_CLASSNAME}>
            Check again
          </a>
          <Link href="/cart" className={LINK_CLASSNAME}>
            Back to your basket
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="text-3xl font-semibold text-foreground">
        No order to show
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We can't find a recent order in this browser. If you paid, look for the
        receipt in your email.
      </p>
      <Link href="/" className={`${LINK_CLASSNAME} mt-6`}>
        Back to store
      </Link>
    </>
  );
}
