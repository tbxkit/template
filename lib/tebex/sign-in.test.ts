import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Basket, BasketPackage } from "./types";

const api = vi.hoisted(() => ({
  addPackageToBasket: vi.fn(),
  applyCoupon: vi.fn(),
  applyCreatorCode: vi.fn(),
  applyGiftCard: vi.fn(),
  createBasket: vi.fn(),
  getPackage: vi.fn(),
}));
const session = vi.hoisted(() => ({
  getCurrentBasket: vi.fn(),
  setCurrentBasket: vi.fn(),
  setCurrentUsername: vi.fn(),
}));

vi.mock("./index", () => api);
vi.mock("./session", () => session);
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  redactBasketIdent: (ident: string) => ident,
}));

import { signInAs } from "./sign-in";

function buildItem(overrides: Partial<BasketPackage> = {}): BasketPackage {
  return {
    id: 100,
    name: "VIP Rank",
    image: null,
    quantity: 1,
    price: 10,
    is_gift: false,
    gift_username: null,
    ...overrides,
  };
}

function buildBasket(overrides: Partial<Basket> = {}): Basket {
  return {
    id: 1,
    ident: "old",
    complete: false,
    packages: [],
    coupons: [],
    giftcards: [],
    creator_code: null,
    base_price: 0,
    total_price: 0,
    currency: "USD",
    username: "Ntoch",
    checkout_url: null,
    ...overrides,
  };
}

const replacement = buildBasket({ ident: "new", username: "Notch" });

beforeEach(() => {
  vi.resetAllMocks();
  api.createBasket.mockResolvedValue(replacement);
  api.getPackage.mockResolvedValue({ variables: [] });
});

describe("signInAs — no basket to replace", () => {
  it("only remembers the username when there's no open basket", async () => {
    session.getCurrentBasket.mockResolvedValue(null);

    expect(await signInAs("Notch")).toEqual([]);
    expect(session.setCurrentUsername).toHaveBeenCalledWith("Notch");
    expect(api.createBasket).not.toHaveBeenCalled();
  });

  it("keeps the basket when the username is unchanged", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({ username: "Notch", packages: [buildItem()] }),
    );

    expect(await signInAs("Notch")).toEqual([]);
    expect(api.createBasket).not.toHaveBeenCalled();
  });
});

describe("signInAs — different username", () => {
  it("continues on a new basket for the new player, with the old items", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({
        packages: [
          buildItem({ quantity: 3 }),
          buildItem({ id: 200, is_gift: true, gift_username: "Alex" }),
        ],
        coupons: [{ code: "SAVE10" }],
        giftcards: [{ card_number: "0127" }],
        creator_code: "creator",
      }),
    );

    expect(await signInAs("Notch")).toEqual([]);

    expect(api.createBasket).toHaveBeenCalledWith("Notch");
    expect(session.setCurrentBasket).toHaveBeenCalledWith(replacement);
    expect(session.setCurrentUsername).toHaveBeenCalledWith("Notch");
    expect(api.addPackageToBasket.mock.calls).toEqual([
      ["new", 100, 3, undefined, undefined],
      ["new", 200, 1, undefined, "Alex"],
    ]);
    expect(api.applyCoupon).toHaveBeenCalledWith("new", "SAVE10");
    expect(api.applyGiftCard).toHaveBeenCalledWith("new", "0127");
    expect(api.applyCreatorCode).toHaveBeenCalledWith("new", "creator");
  });

  it("replaces an anonymous basket, which can't be given a username", async () => {
    session.getCurrentBasket.mockResolvedValue(buildBasket({ username: null }));

    await signInAs("Notch");

    expect(session.setCurrentBasket).toHaveBeenCalledWith(replacement);
  });

  it("treats a difference in case as a different player", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({ username: "notch" }),
    );

    await signInAs("Notch");

    expect(session.setCurrentBasket).toHaveBeenCalledWith(replacement);
  });

  it("keeps the old basket when Tebex resolves both spellings to one name", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({ username: "Notch", packages: [buildItem()] }),
    );

    expect(await signInAs("notch")).toEqual([]);

    expect(session.setCurrentBasket).not.toHaveBeenCalled();
    expect(api.addPackageToBasket).not.toHaveBeenCalled();
  });

  it("changes nothing when the new basket can't be created", async () => {
    session.getCurrentBasket.mockResolvedValue(buildBasket());
    api.createBasket.mockRejectedValue(new Error("down"));

    await expect(signInAs("Notch")).rejects.toThrow("down");
    expect(session.setCurrentBasket).not.toHaveBeenCalled();
    expect(session.setCurrentUsername).not.toHaveBeenCalled();
  });
});

describe("signInAs — items that can't come along", () => {
  it("reports a package whose options Tebex doesn't give back", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({ packages: [buildItem()] }),
    );
    api.getPackage.mockResolvedValue({ variables: [{ identifier: "color" }] });

    expect(await signInAs("Notch")).toEqual([
      { name: "VIP Rank", packageId: 100, reason: "needs-options" },
    ]);
    expect(api.addPackageToBasket).not.toHaveBeenCalled();
  });

  it("never turns a gift with an unknown recipient into an own purchase", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({ packages: [buildItem({ is_gift: true })] }),
    );

    expect(await signInAs("Notch")).toEqual([
      { name: "VIP Rank", packageId: 100, reason: "unknown-recipient" },
    ]);
    expect(api.addPackageToBasket).not.toHaveBeenCalled();
  });

  it("reports what Tebex refuses and still moves the rest", async () => {
    session.getCurrentBasket.mockResolvedValue(
      buildBasket({
        packages: [
          buildItem(),
          buildItem({ id: 200, name: "Crate Key" }),
          buildItem({ id: 300, name: "Gone" }),
        ],
        coupons: [{ code: "SAVE10" }],
      }),
    );
    api.addPackageToBasket.mockRejectedValueOnce(new Error("no stock"));
    api.getPackage
      .mockResolvedValueOnce({ variables: [] })
      .mockResolvedValueOnce({ variables: [] })
      .mockResolvedValueOnce(null);
    api.applyCoupon.mockRejectedValue(new Error("invalid"));

    expect(await signInAs("Notch")).toEqual([
      { name: "VIP Rank", packageId: 100, reason: "refused" },
      { name: "Gone", packageId: 300, reason: "refused" },
      { name: "Coupon SAVE10", packageId: null, reason: "refused" },
    ]);
    expect(api.addPackageToBasket).toHaveBeenCalledTimes(2);
  });
});
