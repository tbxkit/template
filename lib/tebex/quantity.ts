import type { Basket, Package } from "./types";

/**
 * Whether the quantity of a package already in the basket can be edited.
 *
 * Besides the store owner's own `disable_quantity`, two limits come from the
 * Tebex endpoint, which addresses a line by package id alone: it can't tell
 * two lines of one package apart, and whether it preserves a gift's recipient
 * is unconfirmed. A gift is removed and added again instead.
 */
export function canChangeQuantity(
  basket: Basket,
  packageId: number,
  pkg: Package | null,
): boolean {
  if (!pkg || pkg.disable_quantity) return false;
  const lines = basket.packages.filter((item) => item.id === packageId);
  return lines.length === 1 && !lines[0].is_gift;
}
