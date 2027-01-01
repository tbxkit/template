import { describe, expect, it } from "vitest";
import { canChangeQuantity } from "./quantity";
import type { Basket, BasketPackage, Package } from "./types";

const line = (overrides: Partial<BasketPackage> = {}) =>
  ({ id: 100, is_gift: false, ...overrides }) as BasketPackage;
const basket = (...packages: BasketPackage[]) => ({ packages }) as Basket;
const pkg = (disable_quantity = false) => ({ disable_quantity }) as Package;

describe("canChangeQuantity", () => {
  it("allows an ordinary single line", () => {
    expect(canChangeQuantity(basket(line()), 100, pkg())).toBe(true);
  });

  it.each([
    ["the package disables quantity", basket(line()), pkg(true)],
    ["the package is unknown", basket(line()), null],
    ["the package isn't in the basket", basket(line({ id: 1 })), pkg()],
    ["the line is a gift", basket(line({ is_gift: true })), pkg()],
    [
      "the package is on two lines",
      basket(line(), line({ is_gift: true })),
      pkg(),
    ],
  ])("refuses when %s", (_, b, p) => {
    expect(canChangeQuantity(b, 100, p)).toBe(false);
  });
});
