import createClient from "openapi-fetch";
import { demoFetch, isDemoMode } from "./demo";
import type { paths } from "./generated/schema";

// The live Tebex Headless API. Overridable via TEBEX_API_BASE only so the
// end-to-end tests can point every Tebex call at a local fixture server
// (see test/e2e/) — production deployments leave it unset and hit Tebex.
const API_BASE =
  process.env.TEBEX_API_BASE?.replace(/\/$/, "") ??
  "https://headless.tebex.io/api";

// Demo requests are answered by `demoFetch` and never leave the process. The
// host is one that can't exist, in case one ever did.
const DEMO_API_BASE = "http://demo.invalid/api";

function accountBaseUrl(): string {
  const token = process.env.TEBEX_PUBLIC_TOKEN?.trim();

  if (!token) {
    throw new Error(
      "TEBEX_PUBLIC_TOKEN is not set. Set it to your store's public token, or set DEMO_MODE=1 to run with sample data.",
    );
  }

  return `${API_BASE}/accounts/${token}`;
}

/**
 * Builds a fresh openapi-fetch client scoped to the store's public token.
 * Cheap to create per call — there's no connection state worth reusing,
 * and it keeps the "token missing" check at call-time rather than import-time.
 */
export function tebexClient() {
  if (isDemoMode()) {
    return createClient<paths>({
      baseUrl: `${DEMO_API_BASE}/accounts/demo`,
      headers: { "Content-Type": "application/json" },
      fetch: demoFetch,
    });
  }
  return createClient<paths>({
    baseUrl: accountBaseUrl(),
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * A non-OK Tebex response. `detail` is Tebex's own explanation when it gave
 * one (see `extractErrorDetail`) and is safe to show; `message` may instead
 * contain the request URL, which includes the basket ident.
 */
export class TebexRequestError extends Error {
  constructor(
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "TebexRequestError";
  }
}

type TebexResult<T> = { data?: T; error?: unknown; response: Response };

// Tebex's own error responses follow this shape (an RFC 7807-style problem
// object) across the endpoints this app has hit one on — confirmed against a
// live store's `applyCoupon`/`applyGiftCard`/`applyCreatorCode`/`addPackageToBasket`
// 422s. `detail` is written to be a human-readable, user-safe explanation
// (e.g. "The selected coupon code is invalid."), so it's safe to surface
// directly rather than replacing it with a hand-written generic message.
function extractErrorDetail(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const detail = (error as Record<string, unknown>).detail;
  return typeof detail === "string" && detail.length > 0 ? detail : undefined;
}

/**
 * Basket-package mutations (add/remove/update-quantity) are NOT scoped under
 * `/accounts/{token}/...` like every other endpoint this app calls —
 * confirmed against a live store. This contradicts both the generated schema
 * (which declares the path as `/{basketIdent}/packages`, missing a `baskets/`
 * segment, implicitly relative to the account-scoped base like everything
 * else in `paths`) and Tebex's own published docs (which claim account
 * scoping applies here too). The real, working endpoint is
 * `{API_BASE}/baskets/{basketIdent}/packages`, relative to the bare API root
 * with no account token in the path at all. Since no key in the generated
 * `paths` type matches this, these calls can't go through `tebexClient()`'s
 * typed `GET`/`POST` — this is a plain `fetch` instead, but still funneled
 * through `resolveTebexResponse` for the same not-found/error handling every
 * other call gets.
 */
export async function basketPackageRequest<T>(
  path: string,
  init: RequestInit,
): Promise<TebexResult<T>> {
  const options = {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  };
  const response = isDemoMode()
    ? await demoFetch(new Request(`${DEMO_API_BASE}${path}`, options))
    : await fetch(`${API_BASE}${path}`, options);

  if (response.ok) {
    // The update-quantity endpoint declares no response body at all.
    const body = await response.text();
    return { data: (body ? JSON.parse(body) : null) as T, response };
  }
  const error = await response.json().catch(() => undefined);
  return { error, response };
}

/**
 * Resolves an openapi-fetch call the way the Tebex Headless API actually
 * behaves: expected "not found" responses (the status varies per endpoint —
 * Tebex doesn't consistently use 404) resolve to `null` instead of throwing,
 * so route handlers can call Next's `notFound()`. Any other non-OK response
 * throws, rather than being silently swallowed.
 *
 * Deliberately does not log: a per-request line here fires on every catalog
 * read and every basket mutation — pure volume, no operator signal. A
 * genuine failure is logged once, with business context, by the Server
 * Action that catches the thrown error (see AGENTS.md → Logging).
 */
export async function resolveTebexResponse<T>(
  result: Promise<TebexResult<T>>,
  notFoundStatuses: number[] = [404],
): Promise<T | null> {
  const { data, error, response } = await result;

  if (notFoundStatuses.includes(response.status)) {
    return null;
  }

  if (!response.ok || data === undefined) {
    const detail = extractErrorDetail(error);
    throw new TebexRequestError(
      detail ??
        `Tebex API request failed (${response.status}): ${response.url}`,
      detail,
    );
  }

  return data;
}
