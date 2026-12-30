import { beforeEach, describe, expect, it, vi } from "vitest";
import { TebexRequestError } from "@/lib/tebex/client";

const { getPackage, updatePackageQuantity, getCurrentBasket } = vi.hoisted(
  () => ({
    getPackage: vi.fn(),
    updatePackageQuantity: vi.fn(),
    getCurrentBasket: vi.fn(),
  }),
);

vi.mock("@/lib/tebex", () => ({ getPackage, updatePackageQuantity }));
vi.mock("@/lib/tebex/session", () => ({ getCurrentBasket }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  redactBasketIdent: (ident: string) => ident,
}));

import { updateQuantityAction } from "./update-quantity-action";

beforeEach(() => {
  vi.resetAllMocks();
  getPackage.mockResolvedValue({ disable_quantity: false });
  getCurrentBasket.mockResolvedValue({
    ident: "abc",
    packages: [{ id: 100, is_gift: false }],
  });
});

describe("updateQuantityAction", () => {
  it("updates the quantity in the current basket", async () => {
    expect(await updateQuantityAction(100, 3)).toEqual({ success: true });
    expect(updatePackageQuantity).toHaveBeenCalledWith("abc", 100, 3);
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects a quantity of %s", async (n) => {
    expect(await updateQuantityAction(100, n)).toMatchObject({
      success: false,
    });
    expect(updatePackageQuantity).not.toHaveBeenCalled();
  });

  it("refuses when the package disables quantity selection", async () => {
    getPackage.mockResolvedValue({ disable_quantity: true });

    expect(await updateQuantityAction(100, 3)).toMatchObject({
      success: false,
    });
    expect(updatePackageQuantity).not.toHaveBeenCalled();
  });

  it("refuses when the package is on more than one line", async () => {
    getCurrentBasket.mockResolvedValue({
      ident: "abc",
      packages: [{ id: 100 }, { id: 100 }],
    });

    expect(await updateQuantityAction(100, 3)).toMatchObject({
      success: false,
    });
    expect(updatePackageQuantity).not.toHaveBeenCalled();
  });

  it("shows Tebex's explanation, but never a raw error message", async () => {
    updatePackageQuantity.mockRejectedValueOnce(
      new TebexRequestError("Limit reached.", "Limit reached."),
    );
    expect(await updateQuantityAction(100, 3)).toEqual({
      success: false,
      error: "Limit reached.",
    });

    updatePackageQuantity.mockRejectedValueOnce(
      new TebexRequestError("failed (500): https://api/baskets/abc"),
    );
    const result = await updateQuantityAction(100, 3);
    expect(result).toMatchObject({ success: false });
    expect(JSON.stringify(result)).not.toContain("abc");
  });
});
