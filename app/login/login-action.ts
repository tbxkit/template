"use server";

// See components/package/add-to-basket-action.ts: exporting from a
// "use server" file makes this callable as a server-side RPC from
// login-form.tsx (a Client Component).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logger } from "@/lib/logger";
import { getPackage } from "@/lib/tebex";
import { performAddToBasket } from "@/lib/tebex/add-to-basket";
import { takePendingAction } from "@/lib/tebex/pending-action";
import { signInAs } from "@/lib/tebex/sign-in";
import type { LeftBehindItem } from "@/lib/tebex/types";
import { isSafeRedirectPath } from "./safe-redirect";

export type LoginResult =
  | { success: false; error: string }
  // Signed in, but not everything made it into the basket. Without anything
  // to report, the action redirects instead of returning.
  | {
      success: true;
      username: string;
      next: string;
      leftBehind: LeftBehindItem[];
    };

export async function loginAction(
  _prevState: LoginResult | null,
  formData: FormData,
): Promise<LoginResult> {
  const username = String(formData.get("username") ?? "").trim();
  const rawNext = String(formData.get("next") ?? "/");
  const next = isSafeRedirectPath(rawNext) ? rawNext : "/";

  if (!username) {
    // Not logged: an empty required field is communicated by the returned
    // error and the form UI, and the endpoint is trivially spammable.
    return { success: false, error: "Please enter a username." };
  }

  // No password: this mirrors the reference client's actual behavior for
  // username-auth stores, not an independent decision made here — Tebex
  // validates/creates the identity itself once a basket is created with it
  // (see lib/tebex/index.ts's createBasket).
  let leftBehind: LeftBehindItem[];
  try {
    leftBehind = await signInAs(username);
  } catch (error) {
    logger.error({ username, err: error }, "Could not switch username");
    return {
      success: false,
      error:
        "Could not change your username. Check it and try again. Your basket has not changed.",
    };
  }
  logger.debug({ username }, "Login succeeded");

  // Replays the add-to-basket call that redirected here in the first place
  // (see add-to-basket-action.ts), if there was one. Must come after
  // signInAs, so it lands in the basket of the player just signed in. A
  // failure here (e.g. the package sold out while the visitor was signing
  // in) doesn't undo the sign-in; it's reported with anything else that's
  // missing from the basket. performAddToBasket already logs it.
  const pending = await takePendingAction();
  if (pending) {
    const added = await performAddToBasket(pending);
    if (!added.success) {
      const pkg = await getPackage(pending.packageId).catch(() => null);
      leftBehind.push({
        name: pkg?.name ?? "The package you were adding",
        packageId: pkg ? pending.packageId : null,
        reason: "refused",
      });
    }
  }

  // Broad on purpose — see add-to-basket.ts.
  revalidatePath("/", "layout");

  if (leftBehind.length > 0) {
    return { success: true, username, next, leftBehind };
  }
  redirect(next);
}
