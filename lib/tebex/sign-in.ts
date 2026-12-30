// No "use server" directive, for the reason given in ./add-to-basket.ts:
// this is a server-only helper, not an endpoint of its own.

import { logger, redactBasketIdent } from "@/lib/logger";
import {
  addPackageToBasket,
  applyCoupon,
  applyCreatorCode,
  applyGiftCard,
  createBasket,
  getPackage,
} from "./index";
import {
  getCurrentBasket,
  setCurrentBasket,
  setCurrentUsername,
} from "./session";
import type { Basket, BasketPackage, LeftBehindItem } from "./types";

/**
 * Signs the visitor in as `username`. Only callable from a Server Action.
 *
 * A basket's username is fixed when it's created, and Tebex delivers to that
 * player. So if the open basket belongs to someone else (a corrected typo,
 * or a basket created without a username), the visitor continues on a new
 * basket and its contents are copied over. Whatever can't be copied is
 * returned, so the caller can tell the visitor: nothing disappears silently.
 *
 * Usernames are compared exactly, including case. Some games treat "notch"
 * and "Notch" as two players, and the mistakes aren't equally bad: a needless
 * new basket costs a few requests, a wrong match delivers to the wrong
 * player. If Tebex itself resolves both spellings to the same name, the
 * original basket is kept.
 *
 * Throws, with nothing changed, if the new basket can't be created.
 */
export async function signInAs(username: string): Promise<LeftBehindItem[]> {
  const current = await getCurrentBasket();
  if (!current || current.username === username) {
    await setCurrentUsername(username);
    return [];
  }

  const replacement = await createBasket(username);
  if (current.username !== null && replacement.username === current.username) {
    await setCurrentUsername(username);
    return [];
  }

  await setCurrentBasket(replacement);
  await setCurrentUsername(username);
  logger.debug(
    {
      from: redactBasketIdent(current.ident),
      to: redactBasketIdent(replacement.ident),
      username,
    },
    "Username changed; continuing on a new basket",
  );

  return copyBasketContents(current, replacement.ident);
}

// One request at a time: these all modify the same basket, and codes can
// depend on the packages already being there (e.g. a minimum basket value).
async function copyBasketContents(
  from: Basket,
  ident: string,
): Promise<LeftBehindItem[]> {
  const leftBehind: LeftBehindItem[] = [];

  for (const item of from.packages) {
    const reason = await copyPackage(item, ident);
    if (reason) {
      leftBehind.push({ name: item.name, packageId: item.id, reason });
    }
  }

  const codes: [string, () => Promise<unknown>][] = [
    ...from.coupons.map(({ code }): [string, () => Promise<unknown>] => [
      `Coupon ${code}`,
      () => applyCoupon(ident, code),
    ]),
    ...from.giftcards.map(
      ({ card_number }): [string, () => Promise<unknown>] => [
        `Gift card ${card_number}`,
        () => applyGiftCard(ident, card_number),
      ],
    ),
  ];
  const creatorCode = from.creator_code;
  if (creatorCode) {
    codes.push([
      `Creator code ${creatorCode}`,
      () => applyCreatorCode(ident, creatorCode),
    ]);
  }
  for (const [name, apply] of codes) {
    try {
      await apply();
    } catch (error) {
      logger.warn({ err: error }, "Could not copy a code to the new basket");
      leftBehind.push({ name, packageId: null, reason: "refused" });
    }
  }

  return leftBehind;
}

async function copyPackage(
  item: BasketPackage,
  ident: string,
): Promise<LeftBehindItem["reason"] | null> {
  // Without the recipient's name this would become a purchase for the buyer.
  if (item.is_gift && !item.gift_username) return "unknown-recipient";

  try {
    const pkg = await getPackage(item.id);
    if (!pkg) return "refused";
    // A basket doesn't report which options were chosen, so they can't be
    // copied. Adding without them would guess at what the visitor wants.
    if (pkg.variables.length > 0) return "needs-options";

    await addPackageToBasket(
      ident,
      item.id,
      item.quantity,
      undefined,
      item.gift_username ?? undefined,
    );
    return null;
  } catch (error) {
    logger.error(
      { packageId: item.id, err: error },
      "Could not copy a package to the new basket",
    );
    return "refused";
  }
}
