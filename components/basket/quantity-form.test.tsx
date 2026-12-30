import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuantityForm } from "./quantity-form";

const { updateQuantityAction } = vi.hoisted(() => ({
  updateQuantityAction: vi.fn(),
}));

vi.mock("./update-quantity-action", () => ({ updateQuantityAction }));

beforeEach(() => {
  updateQuantityAction.mockReset();
});

function renderForm() {
  return render(<QuantityForm packageId={100} name="VIP Rank" quantity={2} />);
}

const input = () => screen.getByRole("spinbutton", { name: /VIP Rank/ });
const button = () => screen.getByRole("button", { name: /VIP Rank/ });

describe("QuantityForm", () => {
  it("names both controls after the package", () => {
    renderForm();

    expect(input()).toHaveValue(2);
    expect(button()).toHaveTextContent("Update");
  });

  it("submits the entered quantity and confirms it politely", async () => {
    updateQuantityAction.mockResolvedValueOnce({ success: true });
    renderForm();

    fireEvent.change(input(), { target: { value: "5" } });
    fireEvent.click(button());

    const message = await screen.findByText(/^Quantity updated to/);
    expect(message.closest("[aria-live]")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(updateQuantityAction).toHaveBeenCalledWith(100, 5);
  });

  it("submits what is in the field, even if it was typed before hydration", async () => {
    updateQuantityAction.mockResolvedValueOnce({ success: true });
    renderForm();

    // No change event: React never heard about this edit.
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input(), "7");
    fireEvent.click(button());

    expect(
      await screen.findByText("Quantity updated to 7."),
    ).toBeInTheDocument();
    expect(updateQuantityAction).toHaveBeenCalledWith(100, 7);
  });

  it("alerts on failure and keeps what was typed", async () => {
    updateQuantityAction.mockResolvedValueOnce({
      success: false,
      error: "Limit reached.",
    });
    renderForm();

    fireEvent.change(input(), { target: { value: "50" } });
    fireEvent.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Limit reached. The quantity is still 2.",
    );
    expect(input()).toHaveValue(50);
  });

  it("stays focusable while updating, but ignores a second submit", async () => {
    let finish: (value: { success: true }) => void = () => {};
    updateQuantityAction.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderForm();

    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute("aria-disabled", "true"),
    );
    expect(button()).toBeEnabled();
    fireEvent.click(button());
    finish({ success: true });

    await screen.findByText(/^Quantity updated to/);
    expect(updateQuantityAction).toHaveBeenCalledTimes(1);
  });
});
