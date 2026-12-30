import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const site = vi.hoisted(() => ({ SITE_URL: "" }));
vi.mock("@/lib/site", () => site);

import { TebexRequestError } from "./client";
import { createBasket, updatePackageQuantity } from "./index";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TEBEX_PUBLIC_TOKEN", "test-token");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function createdBody(username?: string): Promise<unknown> {
  fetchMock.mockResolvedValue(Response.json({ data: { ident: "new" } }));
  await createBasket(username);
  return (fetchMock.mock.calls[0][0] as Request).json();
}

describe("createBasket", () => {
  it("sends the pages to return to after checkout", async () => {
    site.SITE_URL = "https://store.example.com/";

    expect(await createdBody("Notch")).toEqual({
      username: "Notch",
      complete_url: "https://store.example.com/checkout/complete",
      cancel_url: "https://store.example.com/cart",
    });
  });

  it.each([
    "",
    "http://localhost:3000",
    "store.example.com",
  ])("leaves the return pages out when SITE_URL is %j", async (url) => {
    site.SITE_URL = url;

    expect(await createdBody("Notch")).toEqual({ username: "Notch" });
  });
});

describe("updatePackageQuantity", () => {
  it("puts the quantity on the basket's package and accepts an empty body", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    await updatePackageQuantity("abc", 100, 3);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/baskets\/abc\/packages\/100$/);
    expect(init).toMatchObject({ method: "PUT", body: '{"quantity":3}' });
  });

  it("exposes Tebex's own explanation on failure", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ detail: "Limit reached." }, { status: 422 }),
    );

    await expect(updatePackageQuantity("abc", 100, 3)).rejects.toMatchObject({
      detail: "Limit reached.",
    });
  });

  it("treats a missing basket as a failure, without a showable detail", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 404 }));

    const error = await updatePackageQuantity("abc", 100, 3).catch((e) => e);
    expect(error).toBeInstanceOf(TebexRequestError);
    expect(error.detail).toBeUndefined();
  });
});
