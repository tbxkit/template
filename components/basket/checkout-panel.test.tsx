import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Basket } from "@/lib/tebex/types";
import { CheckoutPanel } from "./checkout-panel";

// The mocked Tebex.js `on()` callbacks are invoked directly in tests below,
// bypassing React's synthetic event system — the resulting setState calls
// need an explicit act() to flush before assertions, unlike fireEvent
// (which already wraps in act() internally).
async function fireHandler(handler: () => void) {
  await act(async () => {
    handler();
  });
}

const { checkout, handlers, routerRefresh, routerPush, unsubscribe } =
  vi.hoisted(() => {
    const handlers: Record<string, () => void> = {};
    const unsubscribe = vi.fn();
    return {
      handlers,
      unsubscribe,
      routerRefresh: vi.fn(),
      routerPush: vi.fn(),
      checkout: {
        init: vi.fn(),
        launch: vi.fn(),
        destroy: vi.fn(),
        lightbox: {} as object | null,
        on: vi.fn((event: string, callback: () => void) => {
          handlers[event] = callback;
          return unsubscribe;
        }),
      },
    };
  });

vi.mock("@tebexio/tebex.js", () => ({ checkout }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh, push: routerPush }),
}));

const assign = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(handlers)) delete handlers[key];
  checkout.launch.mockResolvedValue(undefined);
  checkout.lightbox = {};
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// PromoCodes has its own dedicated test file (promo-codes.test.tsx) and
// transitively depends on Server Actions that call the live Tebex API —
// stubbed here so this file can stay focused on CheckoutPanel's own
// checkout-launch/event state machine.
vi.mock("./promo-codes", () => ({
  PromoCodes: () => <div data-testid="promo-codes-stub" />,
}));

const HOSTED_URL = "https://pay.tebex.io/basket-ident";

function buildBasket(overrides: Partial<Basket> = {}): Basket {
  return {
    id: 1,
    ident: "basket-ident",
    complete: false,
    packages: [
      {
        id: 100,
        name: "VIP Rank",
        image: null,
        quantity: 1,
        price: 10,
        is_gift: false,
        gift_username: null,
      },
    ],
    coupons: [],
    giftcards: [],
    creator_code: null,
    base_price: 10,
    total_price: 10,
    currency: "USD",
    username: null,
    checkout_url: HOSTED_URL,
    ...overrides,
  };
}

const checkoutLink = () => screen.getByRole("link", { name: "Checkout" });

async function openCheckout() {
  fireEvent.click(checkoutLink());
  await waitFor(() => expect(checkout.launch).toHaveBeenCalled());
  await waitFor(() => expect(checkoutLink()).toBeInTheDocument());
}

describe("CheckoutPanel — idle state", () => {
  it("renders the basket summary and a link to the hosted checkout", () => {
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    expect(screen.getByText("summary")).toBeInTheDocument();
    expect(checkoutLink()).toHaveAttribute("href", HOSTED_URL);
  });

  it("falls back to a button when Tebex gives no hosted checkout", () => {
    render(
      <CheckoutPanel basket={buildBasket({ checkout_url: null })}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    expect(
      screen.getByRole("button", { name: "Checkout" }),
    ).toBeInTheDocument();
  });

  it("shows who the purchase is for, with a way to correct it", () => {
    render(
      <CheckoutPanel
        basket={buildBasket({ username: "Notch" })}
        canChangeUsername
      >
        <p>summary</p>
      </CheckoutPanel>,
    );

    expect(screen.getByText("Notch")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Change username" }),
    ).toHaveAttribute("href", "/login?next=/cart");
  });
});

describe("CheckoutPanel — opening the popup", () => {
  it("launches Tebex.js with the basket's ident instead of navigating", async () => {
    render(
      <CheckoutPanel basket={buildBasket({ ident: "abc-123" })}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    // fireEvent returns false when the default action was prevented.
    expect(fireEvent.click(checkoutLink())).toBe(false);
    await waitFor(() => expect(checkout.launch).toHaveBeenCalled());

    expect(checkout.init).toHaveBeenCalledWith({
      ident: "abc-123",
      theme: "auto",
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it("leaves a modified click to the browser", () => {
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );
    // Reading the event at the document, then stopping jsdom from navigating.
    let handled = true;
    document.addEventListener(
      "click",
      (event) => {
        handled = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );

    fireEvent.click(checkoutLink(), { ctrlKey: true });

    expect(handled).toBe(false);
    expect(checkout.launch).not.toHaveBeenCalled();
  });

  it("drops the previous launch's listeners on a new launch", async () => {
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    await openCheckout();
    unsubscribe.mockClear();
    checkout.launch.mockClear();
    await openCheckout();

    expect(unsubscribe).toHaveBeenCalledTimes(3);
  });
});

describe("CheckoutPanel — popup unavailable", () => {
  it("goes to the hosted checkout when launching fails", async () => {
    checkout.launch.mockRejectedValue(new Error("blocked"));
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    fireEvent.click(checkoutLink());

    await waitFor(() => expect(assign).toHaveBeenCalledWith(HOSTED_URL));
  });

  it("removes the overlay and moves on when the popup never answers", async () => {
    vi.useFakeTimers();
    checkout.launch.mockReturnValue(new Promise(() => {}));
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    fireEvent.click(checkoutLink());
    await act(() => vi.advanceTimersByTimeAsync(9_000));
    expect(assign).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(2_000));

    expect(checkout.destroy).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith(HOSTED_URL);
  });

  it("offers the hosted checkout next to a separate window that stays silent", async () => {
    vi.useFakeTimers();
    checkout.lightbox = null;
    checkout.launch.mockReturnValue(new Promise(() => {}));
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    fireEvent.click(checkoutLink());

    await act(() => vi.advanceTimersByTimeAsync(11_000));

    expect(checkout.destroy).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    expect(checkoutLink()).toHaveAttribute("aria-disabled", "false");
    expect(
      screen.getByRole("link", { name: "continue on the Tebex checkout page" }),
    ).toHaveAttribute("href", HOSTED_URL);
  });

  it("says so when there's no hosted checkout either", async () => {
    checkout.launch.mockRejectedValue(new Error("blocked"));
    render(
      <CheckoutPanel basket={buildBasket({ checkout_url: null })}>
        <p>summary</p>
      </CheckoutPanel>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Checkout" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Checkout could not be opened. Please try again.",
    );
  });
});

describe("CheckoutPanel — demo", () => {
  it("explains what would happen, and never opens Tebex", async () => {
    render(
      // With a hosted checkout, which the demo doesn't have: even then.
      <CheckoutPanel basket={buildBasket()} isDemo>
        <p>summary</p>
      </CheckoutPanel>,
    );

    expect(
      screen.queryByRole("link", { name: "Checkout" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Checkout" }));

    expect(
      await screen.findByText(/In a real store, this opens/),
    ).toBeInTheDocument();
    expect(checkout.init).not.toHaveBeenCalled();
    expect(checkout.launch).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("CheckoutPanel — popup events", () => {
  it("shows payment errors and stays on the basket", async () => {
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );
    await openCheckout();

    await fireHandler(handlers["payment:error"]);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "There was a problem processing your payment. Please try again.",
    );
    expect(checkoutLink()).toBeInTheDocument();
  });

  it("re-fetches the basket on close", async () => {
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );
    await openCheckout();

    await fireHandler(handlers.close);

    expect(routerRefresh).toHaveBeenCalled();
  });

  it("leaves the verdict on payment:complete to the order status page", async () => {
    render(
      <CheckoutPanel basket={buildBasket()}>
        <p>summary</p>
      </CheckoutPanel>,
    );
    await openCheckout();

    await fireHandler(handlers["payment:complete"]);

    expect(routerPush).toHaveBeenCalledWith("/checkout/complete");
    expect(routerRefresh).toHaveBeenCalled();
    expect(screen.queryByText(/thank you/i)).not.toBeInTheDocument();
  });
});
