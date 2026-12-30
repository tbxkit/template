import { expect, test } from "@playwright/test";

const DEMO = "http://127.0.0.1:3102";

test("the demo can be shopped, but not paid", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && !url.startsWith(DEMO)) outside.push(url);
  });
  const notice = page.getByRole("complementary", { name: "Demo notice" });

  await page.goto(DEMO);
  await expect(notice).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex",
  );
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Ranks" })).toBeVisible();
  await expect(main.getByText("Sale", { exact: true }).first()).toBeVisible();

  await page.goto(`${DEMO}/package/300`);
  await expect(page.getByText("$12.50")).toBeVisible();
  await page.getByRole("button", { name: "Add to basket" }).click();
  await expect(page.getByText("Added to your basket.")).toBeVisible();

  await page.goto(`${DEMO}/cart`);
  await expect(notice).toBeVisible();
  await page
    .getByRole("spinbutton", { name: "Quantity of Starter Bundle" })
    .fill("3");
  await page.getByRole("button", { name: /^Update quantity/ }).click();
  await expect(page.getByText("$22.50")).toBeVisible();

  await page.getByRole("button", { name: "Checkout" }).click();
  await expect(page.getByText(/In a real store, this opens/)).toBeVisible();
  await expect(page).toHaveURL(`${DEMO}/cart`);

  await page.goto(`${DEMO}/checkout/complete`);
  await expect(
    page.getByRole("heading", { name: "No order was placed" }),
  ).toBeVisible();

  expect(outside).toEqual([]);
});

test("a real store shows no trace of the demo", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Fixture Store",
  );
  await expect(
    page.getByRole("complementary", { name: "Demo notice" }),
  ).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
