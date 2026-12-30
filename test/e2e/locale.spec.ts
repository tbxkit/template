import { expect, test } from "@playwright/test";

// The store on this port reports Dutch as its language. A server has only one
// locale of its own, so at least two of these browsers differ from it.
const DUTCH_STORE = "http://127.0.0.1:3101";

for (const locale of ["en-US", "de-DE", "ar-EG"]) {
  test(`prices follow the store's language in a ${locale} browser`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ locale });
    const page = await context.newPage();
    // React reports a server/client difference (error #418) as a page error.
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(`${DUTCH_STORE}/login?next=/package/200`);
    await page.getByLabel("Username").fill("Notch");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => url.pathname === "/package/200");
    await expect(page.getByText("US$ 5,00")).toBeVisible();
    await page.getByRole("button", { name: "Add to basket" }).click();
    await expect(page.getByText("Added to your basket.")).toBeVisible();

    await page.goto(`${DUTCH_STORE}/cart`, { waitUntil: "networkidle" });
    await expect(page.getByText("US$ 5,00")).toHaveCount(2);
    // Works only once hydrated, so any difference has been reported by now.
    await page.getByRole("button", { name: /^Update quantity/ }).click();
    await expect(page.getByText("Quantity updated to 1.")).toBeVisible();
    expect(errors).toEqual([]);

    await context.close();
  });
}
