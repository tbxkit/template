import type { Metadata } from "next";
import { BasketEmpty } from "@/components/basket/basket-empty";
import { BasketSummary } from "@/components/basket/basket-summary";
import { CheckoutPanel } from "@/components/basket/checkout-panel";
import { getPackage, getWebstore } from "@/lib/tebex";
import { isDemoMode } from "@/lib/tebex/demo";
import { canChangeQuantity } from "@/lib/tebex/quantity";
import { getCurrentBasket } from "@/lib/tebex/session";
import type { Basket } from "@/lib/tebex/types";

export const metadata: Metadata = {
  title: "Your Basket",
  // Per-visitor basket contents — never indexable content. Matches
  // /login, /account, /search; robots.ts itself stays a blanket `allow`
  // rather than also disallowing these paths, since combining a robots.txt
  // disallow with a page's own noindex is counterproductive (a disallowed
  // page can never be crawled, so the crawler never sees the noindex tag).
  robots: { index: false },
};

// A basket doesn't say whether a package allows quantities, so this asks the
// (cached) catalog. A failed lookup only costs that package its quantity
// field; it must never keep a visitor from their basket.
async function getEditableQuantityIds(basket: Basket): Promise<number[]> {
  const ids = [...new Set(basket.packages.map((item) => item.id))];
  const packages = await Promise.all(
    ids.map((id) => getPackage(id).catch(() => null)),
  );
  return ids.filter((id, index) =>
    canChangeQuantity(basket, id, packages[index]),
  );
}

export default async function CartPage() {
  const [basket, webstore] = await Promise.all([
    getCurrentBasket(),
    getWebstore(),
  ]);

  const editableQuantityIds = basket
    ? await getEditableQuantityIds(basket)
    : [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">Your Basket</h1>
      <div className="mt-8">
        {!basket || basket.packages.length === 0 ? (
          <BasketEmpty />
        ) : (
          <CheckoutPanel
            basket={basket}
            canChangeUsername={webstore.supports_usernames}
            isDemo={isDemoMode()}
          >
            <BasketSummary
              basket={basket}
              currency={webstore.currency}
              locale={webstore.locale}
              editableQuantityIds={editableQuantityIds}
            />
          </CheckoutPanel>
        )}
      </div>
    </div>
  );
}
