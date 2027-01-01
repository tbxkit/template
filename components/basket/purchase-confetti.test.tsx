import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PurchaseConfetti } from "./purchase-confetti";

const { confetti } = vi.hoisted(() => ({ confetti: vi.fn() }));
vi.mock("canvas-confetti", () => ({ default: confetti }));

const originalMatchMedia = window.matchMedia;
afterEach(() => {
  window.matchMedia = originalMatchMedia;
  confetti.mockReset();
});

describe("PurchaseConfetti", () => {
  it("fires a confetti burst", async () => {
    render(<PurchaseConfetti />);

    await vi.waitFor(() => expect(confetti).toHaveBeenCalledTimes(1));
  });

  it("stays still when the visitor prefers reduced motion", async () => {
    window.matchMedia = (query: string) =>
      ({ matches: query.includes("reduce") }) as MediaQueryList;

    render(<PurchaseConfetti />);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(confetti).not.toHaveBeenCalled();
  });
});
