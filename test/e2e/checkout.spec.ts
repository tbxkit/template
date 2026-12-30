import { type BrowserContext, expect, type Page, test } from "@playwright/test";

// Basket identity and the way to payment. Tebex's own pages are never loaded:
// anything on tebex.io is refused, or answered by a stand-in below.

const FIXTURE = "http://127.0.0.1:4599";
const USERNAME_STORE = "http://127.0.0.1:3101";

test.beforeEach(async ({ context }) => {
  await context.route(/tebex\.io/, (route) => route.abort("blockedbyclient"));
});

// By path, not a glob: "**/cart" also matches "/login?next=/cart".
async function waitForPath(page: Page, path: string) {
  await page.waitForURL((url) => url.pathname === path);
}

async function addToBasket(page: Page, id: number, origin = "") {
  await page.goto(`${origin}/package/${id}`);
  await page.getByRole("button", { name: "Add to basket" }).click();
  await expect(page.getByText("Added to your basket.")).toBeVisible();
}

async function signIn(page: Page, username: string, next: string) {
  await page.goto(`${USERNAME_STORE}/login?next=${next}`);
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function basketIdent(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  const cookie = cookies.find(({ name }) => name === "tebex_basket_ident");
  expect(cookie).toBeDefined();
  return cookie?.value ?? "";
}

async function pay(ident: string) {
  const response = await fetch(`${FIXTURE}/test/baskets/${ident}/complete`, {
    method: "POST",
  });
  expect(response.ok).toBe(true);
}

/** Stands in for Tebex's hosted checkout page. */
async function serveHostedCheckout(context: BrowserContext) {
  await context.route("https://pay.tebex.io/**", (route) =>
    route.request().isNavigationRequest() &&
    route.request().frame().parentFrame() === null
      ? route.fulfill({
          contentType: "text/html",
          body: "<h1>Hosted checkout</h1>",
        })
      : route.abort("blockedbyclient"),
  );
}

test.describe("changing the username", () => {
  test("moves the basket to the corrected player", async ({
    page,
    context,
  }) => {
    // The add itself is what asks for a username, and is replayed after it.
    await page.goto(`${USERNAME_STORE}/package/200`);
    await page.getByRole("button", { name: "Add to basket" }).click();
    await page.getByLabel("Username").fill("Ntoch");
    await page.getByRole("button", { name: "Sign in" }).click();
    await waitForPath(page, "/package/200");

    await page.goto(`${USERNAME_STORE}/cart`);
    const main = page.getByRole("main");
    await expect(main.getByText("Ntoch")).toBeVisible();
    const wrongBasket = await basketIdent(context);

    await main.getByRole("link", { name: "Change username" }).click();
    await page.getByLabel("Username").fill("Notch");
    await page.getByRole("button", { name: "Sign in" }).click();
    await waitForPath(page, "/cart");

    await expect(main.getByText("Notch")).toBeVisible();
    await expect(main.getByText("Ntoch")).toHaveCount(0);
    await expect(main.getByText("Crate Key")).toBeVisible();
    expect(await basketIdent(context)).not.toBe(wrongBasket);
  });

  test("keeps the basket when the same name is entered again", async ({
    page,
    context,
  }) => {
    await signIn(page, "Notch", "/package/200");
    await waitForPath(page, "/package/200");
    await addToBasket(page, 200, USERNAME_STORE);
    const ident = await basketIdent(context);

    await signIn(page, "Notch", "/cart");
    await waitForPath(page, "/cart");

    expect(await basketIdent(context)).toBe(ident);
  });

  test("reports what could not be moved, with focus on the report", async ({
    page,
  }) => {
    await signIn(page, "Ntoch", "/package/202");
    await waitForPath(page, "/package/202");
    await page.getByLabel("color").fill("red");
    await page.getByRole("button", { name: "Add to basket" }).click();
    await expect(page.getByText("Added to your basket.")).toBeVisible();

    await signIn(page, "Notch", "/cart");

    const notice = page.getByRole("region", { name: /Signed in as Notch/ });
    await expect(notice).toBeFocused();
    await expect(page).toHaveTitle(/^Sign In/);
    await expect(notice).toMatchAriaSnapshot(`
      - region /Signed in as Notch/:
        - heading /Signed in as Notch/ [level=2]
        - paragraph
        - list:
          - listitem:
            - link "Name Color"
            - text: Choose its options again.
        - link "Continue"
    `);
    await notice.getByRole("link", { name: "Name Color" }).click();
    await waitForPath(page, "/package/202");
  });
});

test.describe("a basket that is already paid for", () => {
  test("is not shown as open, and the next add starts a new one", async ({
    page,
    context,
  }) => {
    await addToBasket(page, 100);
    const paid = await basketIdent(context);
    await pay(paid);

    await page.goto("/cart");
    await expect(
      page.getByRole("heading", { name: "Your basket is empty" }),
    ).toBeVisible();
    // The accessible name would be "Cart 1" with something in the basket.
    await expect(
      page.getByRole("link", { name: "Cart", exact: true }),
    ).toBeVisible();

    await addToBasket(page, 200);
    expect(await basketIdent(context)).not.toBe(paid);
    await page.goto("/cart");
    await expect(page.getByText("Crate Key")).toBeVisible();
    await expect(page.getByText("VIP Rank")).toHaveCount(0);
  });
});

test.describe("changing a quantity", () => {
  test("updates the total and announces it, keeping focus", async ({
    page,
  }) => {
    await addToBasket(page, 200);
    await page.goto("/cart");

    const field = page.getByRole("spinbutton", {
      name: "Quantity of Crate Key",
    });
    const update = page.getByRole("button", {
      name: "Update quantity of Crate Key",
    });
    await field.fill("3");
    await update.focus();
    await page.keyboard.press("Enter");

    await expect(page.getByText("Quantity updated to 3.")).toBeVisible();
    await expect(page.getByText(/15[.,]00/)).toBeVisible();
    await expect(field).toHaveValue("3");
    await expect(update).toBeFocused();
    await expect(page.getByRole("link", { name: "Cart 3" })).toBeVisible();
  });

  test("explains a refusal and says what still applies", async ({ page }) => {
    await addToBasket(page, 200);
    await page.goto("/cart");

    await page
      .getByRole("spinbutton", { name: "Quantity of Crate Key" })
      .fill("50");
    await page.getByRole("button", { name: /^Update quantity/ }).click();

    // Next.js adds an alert of its own (the route announcer), hence the filter.
    await expect(
      page.getByRole("alert").filter({ hasText: "at most 20" }),
    ).toHaveText(
      "You can buy at most 20 of this package. The quantity is still 1.",
    );
  });

  test("is not offered when the package has a fixed quantity", async ({
    page,
  }) => {
    await addToBasket(page, 201);
    await page.goto("/cart");

    await expect(page.getByText("Season Pass")).toBeVisible();
    await expect(page.getByText("Qty: 1")).toBeVisible();
    await expect(page.getByRole("spinbutton")).toHaveCount(0);
  });
});

test.describe("getting to payment", () => {
  test("offers the hosted checkout when a separate window stays silent", async ({
    page,
    context,
  }) => {
    test.slow(); // Waits out the popup's 10 second limit.
    // Tebex.js uses a window instead of an overlay on a viewport this low.
    await page.setViewportSize({ width: 1280, height: 700 });
    await addToBasket(page, 100);
    await page.goto("/cart");

    const opened = page.waitForEvent("popup");
    await page.getByRole("link", { name: "Checkout" }).click();
    await opened;

    await expect(
      page
        .getByRole("alert")
        .getByRole("link", { name: "continue on the Tebex checkout page" }),
    ).toHaveAttribute(
      "href",
      `https://pay.tebex.io/${await basketIdent(context)}`,
      { timeout: 25_000 },
    );
  });

  test("goes to the hosted checkout when the popup is blocked", async ({
    page,
    context,
  }) => {
    test.slow(); // Waits out the popup's 10 second limit.
    await page.setViewportSize({ width: 1280, height: 900 });
    await serveHostedCheckout(context);
    await addToBasket(page, 100);
    await page.goto("/cart");

    await page.getByRole("link", { name: "Checkout" }).click();

    await page.waitForURL(
      `https://pay.tebex.io/${await basketIdent(context)}`,
      {
        timeout: 25_000,
      },
    );
  });

  test("goes there directly when the popup's code can't be loaded", async ({
    page,
    context,
  }) => {
    await serveHostedCheckout(context);
    await addToBasket(page, 100);
    await page.goto("/cart", { waitUntil: "networkidle" });
    // Everything the page itself needs is in; what's left is loaded on click.
    await context.route("**/_next/static/**", (route) => route.abort());

    await page.getByRole("link", { name: "Checkout" }).click();

    await page.waitForURL(
      `https://pay.tebex.io/${await basketIdent(context)}`,
      {
        timeout: 5_000,
      },
    );
  });

  test("works without JavaScript", async ({ page, context, browser }) => {
    await addToBasket(page, 100);
    const ident = await basketIdent(context);

    const plain = await browser.newContext({
      javaScriptEnabled: false,
      storageState: await context.storageState(),
    });
    await serveHostedCheckout(plain);
    const plainPage = await plain.newPage();
    await plainPage.goto("http://127.0.0.1:3100/cart");
    await plainPage
      .getByRole("link", { name: "Check out your basket on Tebex" })
      .click();
    await plainPage.waitForURL(`https://pay.tebex.io/${ident}`);
    await plain.close();
  });
});

test.describe("returning from checkout", () => {
  test("only confirms a payment Tebex reports", async ({ page, context }) => {
    await addToBasket(page, 100);

    // The URL alone, as anyone could open it.
    await page.goto("/checkout/complete?status=success");
    await expect(
      page.getByRole("heading", { name: "Payment not confirmed yet" }),
    ).toBeVisible();

    await pay(await basketIdent(context));
    await page.getByRole("link", { name: "Check again" }).click();
    await expect(
      page.getByRole("heading", { name: "Thank you for your purchase!" }),
    ).toBeVisible();
    await expect(page.getByText("VIP Rank × 1")).toBeVisible();
  });

  test("has nothing to say without a basket", async ({ page }) => {
    await page.goto("/checkout/complete");

    await expect(
      page.getByRole("heading", { name: "No order to show" }),
    ).toBeVisible();
  });

  test("Tebex is told where to send the buyer back to", async ({
    page,
    context,
  }) => {
    await addToBasket(page, 100);
    const response = await fetch(
      `${FIXTURE}/api/accounts/any/baskets/${await basketIdent(context)}`,
    );

    expect((await response.json()).data).toMatchObject({
      complete_url: "http://127.0.0.1:3100/checkout/complete",
      cancel_url: "http://127.0.0.1:3100/cart",
    });
  });
});
