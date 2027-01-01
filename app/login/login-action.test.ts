import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInAs, takePendingAction, performAddToBasket, getPackage } =
  vi.hoisted(() => ({
    signInAs: vi.fn(),
    takePendingAction: vi.fn(),
    performAddToBasket: vi.fn(),
    getPackage: vi.fn(),
  }));

vi.mock("@/lib/tebex", () => ({ getPackage }));
vi.mock("@/lib/tebex/sign-in", () => ({ signInAs }));
vi.mock("@/lib/tebex/pending-action", () => ({ takePendingAction }));
vi.mock("@/lib/tebex/add-to-basket", () => ({ performAddToBasket }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { loginAction } from "./login-action";

function form(username: string, next = "/cart"): FormData {
  const data = new FormData();
  data.set("username", username);
  data.set("next", next);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  signInAs.mockResolvedValue([]);
  takePendingAction.mockResolvedValue(null);
});

describe("loginAction", () => {
  it("redirects back once everything is in the right basket", async () => {
    await expect(loginAction(null, form(" Notch "))).rejects.toThrow(
      "redirect:/cart",
    );
    expect(signInAs).toHaveBeenCalledWith("Notch");
  });

  it("replays the pending add only after the basket has been switched", async () => {
    const pending = { packageId: 1, quantity: 2 };
    takePendingAction.mockResolvedValue(pending);
    performAddToBasket.mockResolvedValue({ success: true });

    await expect(loginAction(null, form("Notch"))).rejects.toThrow("redirect:");

    expect(performAddToBasket).toHaveBeenCalledWith(pending);
    expect(signInAs.mock.invocationCallOrder[0]).toBeLessThan(
      performAddToBasket.mock.invocationCallOrder[0],
    );
  });

  it("stays on the page to report items that were left behind", async () => {
    const leftBehind = [
      { name: "VIP Rank", packageId: 100, reason: "needs-options" },
    ];
    signInAs.mockResolvedValue(leftBehind);

    expect(await loginAction(null, form("Notch", "//evil.example"))).toEqual({
      success: true,
      username: "Notch",
      next: "/",
      leftBehind,
    });
  });

  it("reports a pending add that failed", async () => {
    takePendingAction.mockResolvedValue({ packageId: 1, quantity: 2 });
    performAddToBasket.mockResolvedValue({ success: false, error: "nope" });
    getPackage.mockResolvedValue({ name: "Crate Key" });

    expect(await loginAction(null, form("Notch"))).toMatchObject({
      success: true,
      leftBehind: [{ name: "Crate Key", packageId: 1, reason: "refused" }],
    });
  });

  it("keeps the pending add when the switch itself fails", async () => {
    signInAs.mockRejectedValue(new Error("down"));

    expect(await loginAction(null, form("Notch"))).toMatchObject({
      success: false,
    });
    expect(takePendingAction).not.toHaveBeenCalled();
  });
});
