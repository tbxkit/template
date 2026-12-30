import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Basket } from "@/lib/tebex/types";
import { OrderStatus } from "./order-status";

vi.mock("./purchase-confetti", () => ({
  PurchaseConfetti: () => <div data-testid="confetti" />,
}));

function buildBasket(overrides: Partial<Basket> = {}): Basket {
  return {
    id: 1,
    ident: "abc",
    complete: false,
    packages: [
      {
        id: 100,
        name: "VIP Rank",
        image: null,
        quantity: 2,
        price: 10,
        is_gift: false,
        gift_username: null,
      },
    ],
    coupons: [],
    giftcards: [],
    creator_code: null,
    base_price: 20,
    total_price: 20,
    currency: "USD",
    username: "Notch",
    checkout_url: null,
    ...overrides,
  };
}

describe("OrderStatus", () => {
  it("thanks the buyer only when Tebex reports the basket as paid", () => {
    render(
      <OrderStatus
        basket={buildBasket({ complete: true })}
        currency="USD"
        locale="en"
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Thank you for your purchase!" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/VIP Rank/)).toHaveTextContent("VIP Rank × 2");
    expect(screen.getByText("Notch")).toBeInTheDocument();
    expect(screen.getByTestId("confetti")).toBeInTheDocument();
  });

  it.each([
    false,
    true,
  ])("never speaks of a payment in the demo (complete: %s)", (complete) => {
    render(
      <OrderStatus
        basket={buildBasket({ complete })}
        currency="USD"
        locale="en"
        isDemo
      />,
    );

    expect(
      screen.getByRole("heading", { name: "No order was placed" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/thank you/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("confetti")).not.toBeInTheDocument();
  });

  it("says so when the payment isn't confirmed, and offers another check", () => {
    render(<OrderStatus basket={buildBasket()} currency="USD" locale="en" />);

    expect(
      screen.getByRole("heading", { name: "Payment not confirmed yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/thank you/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("confetti")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check again" })).toHaveAttribute(
      "href",
      "/checkout/complete",
    );
    expect(
      screen.getByRole("link", { name: "Back to your basket" }),
    ).toHaveAttribute("href", "/cart");
  });

  it.each([
    ["there's no basket", null],
    ["the basket is empty", buildBasket({ packages: [] })],
  ])("claims nothing about a payment when %s", (_, basket) => {
    render(<OrderStatus basket={basket} currency="USD" locale="en" />);

    expect(
      screen.getByRole("heading", { name: "No order to show" }),
    ).toBeInTheDocument();
  });
});
