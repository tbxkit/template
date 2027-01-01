"use server";

// See add-to-basket-action.ts: exporting from a "use server" file makes this
// callable as a server-side RPC from a Client Component.

import { revalidatePath } from "next/cache";
import { logger, redactBasketIdent } from "@/lib/logger";
import { getPackage, updatePackageQuantity } from "@/lib/tebex";
import { TebexRequestError } from "@/lib/tebex/client";
import { canChangeQuantity } from "@/lib/tebex/quantity";
import { getCurrentBasket } from "@/lib/tebex/session";

export type UpdateQuantityResult =
  | { success: true }
  | { success: false; error: string };

export async function updateQuantityAction(
  packageId: number,
  quantity: number,
): Promise<UpdateQuantityResult> {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    return { success: false, error: "Enter a whole number of 1 or more." };
  }

  try {
    const [basket, pkg] = await Promise.all([
      getCurrentBasket(),
      getPackage(packageId),
    ]);
    // app/cart/page.tsx applies the same rule before offering the control;
    // re-checked because this can be called with anything.
    if (!basket || !canChangeQuantity(basket, packageId, pkg)) {
      logger.warn(
        { packageId, quantity },
        "Rejected quantity change: not possible for this package",
      );
      return { success: false, error: "This quantity can't be changed." };
    }

    await updatePackageQuantity(basket.ident, packageId, quantity);
    logger.debug(
      { basketIdent: redactBasketIdent(basket.ident), packageId, quantity },
      "Package quantity updated",
    );
    // Broad on purpose — see add-to-basket.ts.
    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    const detail =
      error instanceof TebexRequestError ? error.detail : undefined;
    if (detail) {
      logger.warn({ packageId, err: error }, "Quantity change refused");
    } else {
      logger.error({ packageId, err: error }, "Failed to change quantity");
    }
    return {
      success: false,
      error: detail ?? "Could not change the quantity. Please try again.",
    };
  }
}
