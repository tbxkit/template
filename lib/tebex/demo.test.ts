import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDemoMode } from "./demo";
import {
  addPackageToBasket,
  applyCoupon,
  createBasket,
  getBasket,
  getCategories,
  getPackage,
  getWebstore,
  removePackageFromBasket,
  updatePackageQuantity,
} from "./index";

const fetchMock = vi.fn();

function env(values: {
  token?: string;
  demo?: string;
  node?: "development" | "production";
}) {
  vi.stubEnv("TEBEX_PUBLIC_TOKEN", values.token);
  vi.stubEnv("DEMO_MODE", values.demo);
  vi.stubEnv("NODE_ENV", values.node ?? "production");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("isDemoMode", () => {
  it("is automatic in development without a token", () => {
    env({ node: "development" });
    expect(isDemoMode()).toBe(true);
  });

  it.each(["", "  "])("treats the token %j as missing", (token) => {
    env({ node: "development", token });
    expect(isDemoMode()).toBe(true);
  });

  it.each(["0", "false"])("can be turned off with DEMO_MODE=%s", (demo) => {
    env({ node: "development", demo });
    expect(isDemoMode()).toBe(false);
  });

  it("is never automatic in production", () => {
    env({});
    expect(isDemoMode()).toBe(false);
  });

  it.each(["1", "true"])("can be asked for with DEMO_MODE=%s", (demo) => {
    env({ demo });
    expect(isDemoMode()).toBe(true);
  });

  it.each([
    "yes",
    "production",
    "0",
  ])("doesn't guess at DEMO_MODE=%s in production", (demo) => {
    env({ demo });
    expect(isDemoMode()).toBe(false);
  });

  it.each([
    "development",
    "production",
  ] as const)("stays off with a token in %s", (node) => {
    env({ node, token: "abc" });
    expect(isDemoMode()).toBe(false);
  });

  it("refuses a token and DEMO_MODE together", () => {
    env({ token: "abc", demo: "1" });
    expect(() => isDemoMode()).toThrow(/DEMO_MODE.*TEBEX_PUBLIC_TOKEN/);
  });
});

describe("without a token or demo mode", () => {
  it("fails, and says what to set", async () => {
    env({});

    await expect(getWebstore()).rejects.toThrow(
      /TEBEX_PUBLIC_TOKEN is not set.*DEMO_MODE=1/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("the demo store", () => {
  beforeEach(() => env({ demo: "1" }));

  afterEach(() => {
    // Every call in this block must have stayed inside the process.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("has a catalog with packages, including one on sale", async () => {
    const packages = (await getCategories()).flatMap((c) => c.packages);

    expect((await getWebstore()).name).toContain("Demo");
    expect(packages.length).toBeGreaterThan(4);
    expect(packages.some((p) => p.total_price < p.base_price)).toBe(true);
    for (const pkg of packages) {
      expect(await getPackage(pkg.id)).toEqual(pkg);
    }
    expect(await getPackage(999)).toBeNull();
  });

  it("keeps a basket, without any way to pay for it", async () => {
    const { ident } = await createBasket();
    await addPackageToBasket(ident, 200, 1);
    await addPackageToBasket(ident, 200, 1);
    expect((await getBasket(ident))?.packages).toMatchObject([
      { id: 200, quantity: 2 },
    ]);

    await updatePackageQuantity(ident, 200, 5);
    const basket = await getBasket(ident);
    expect(basket).toMatchObject({
      total_price: 25,
      complete: false,
      checkout_url: null,
    });

    await removePackageFromBasket(ident, 200);
    expect((await getBasket(ident))?.packages).toEqual([]);
  });

  it("refuses codes instead of pretending to apply them", async () => {
    const { ident } = await createBasket();

    await expect(applyCoupon(ident, "SAVE10")).rejects.toThrow(/sample store/i);
  });

  it("leaves no trace once a real store is connected", async () => {
    const { ident } = await createBasket();
    env({ token: "abc" });

    // Same browser cookie, now with a live store: not worth a request.
    expect(await getBasket(ident)).toBeNull();
  });
});
