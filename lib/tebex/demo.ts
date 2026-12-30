import { createSampleStore } from "./sample-store.mjs";

// Marks a basket as belonging to the demo, so its ident is recognizable in a
// visitor's cookie after a real store has been connected (see getBasket).
export const DEMO_BASKET_PREFIX = "demo-";

/**
 * Whether to serve invented sample data instead of a real Tebex store.
 *
 * In development this is automatic when there's no token, so a fresh clone has
 * something to show. A production build never decides it on its own: a live
 * store that lost its token must fail, not quietly turn into a demo. There it
 * takes an explicit DEMO_MODE=1. Any value but "1" or "true" means off.
 *
 * Throws when a token is set as well, since either choice could be the wrong
 * one: showing a demo in place of a real store, or a real store as a demo.
 */
export function isDemoMode(): boolean {
  const hasToken = Boolean(process.env.TEBEX_PUBLIC_TOKEN?.trim());
  const setting = process.env.DEMO_MODE?.trim();
  const isRequested = setting === "1" || setting === "true";

  if (hasToken && isRequested) {
    throw new Error(
      "DEMO_MODE and TEBEX_PUBLIC_TOKEN are both set. Remove DEMO_MODE to run your store, or the token to run the demo.",
    );
  }
  if (hasToken) return false;
  return isRequested || (!setting && process.env.NODE_ENV === "development");
}

// On `globalThis` because Next.js can load this module more than once in one
// process (per route bundle, and again after an edit in development), which
// would otherwise each get their own baskets. They're gone after a restart and
// aren't shared between server instances: fine for a demo.
type SampleBaskets = Parameters<typeof createSampleStore>[0]["baskets"];
const globals = globalThis as typeof globalThis & {
  __demoBaskets?: SampleBaskets;
};
globals.__demoBaskets ??= new Map();

/** Answers a Tebex API request from sample data, without any network. */
export const demoFetch = createSampleStore({
  baskets: globals.__demoBaskets,
  identPrefix: DEMO_BASKET_PREFIX,
});
