// Serves lib/tebex/sample-store.mjs over HTTP for the end-to-end tests. The app
// points every Tebex call here via TEBEX_API_BASE (see lib/tebex/client.ts) so
// the suite runs deterministically, offline, and with no real store token.
//
// The account token picks the store: USERNAME_STORE_TOKEN is one where players
// sign in with a username and the store language is Dutch, any other token is
// one where they don't, in English.
//
// `POST /test/baskets/<ident>/complete` isn't Tebex's: it's how a test pays.
// It lives here, not in the sample store, so the app's demo mode can't pay.

import { createServer } from "node:http";
import { createSampleStore } from "../../lib/tebex/sample-store.mjs";

const PORT = Number(process.env.FIXTURE_PORT ?? 4599);
const USERNAME_STORE_TOKEN = "e2e-username-token";

const baskets = new Map();
const handle = createSampleStore({
  baskets,
  identPrefix: "fixture-",
  checkoutUrlFor: (ident) => `https://pay.tebex.io/${ident}`,
  webstoreFor: (token) => ({
    name: "Fixture Store",
    ...(token === USERNAME_STORE_TOKEN
      ? { supports_usernames: true, lang: "nl" }
      : {}),
  }),
});

function complete(ident) {
  const basket = baskets.get(ident);
  if (!basket) return new Response(null, { status: 404 });
  basket.complete = true;
  basket.links = { payment: "https://pay.tebex.io/payments/fixture" };
  return Response.json(basket);
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request(new URL(req.url, `http://127.0.0.1:${PORT}`), {
    method: req.method,
    body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
  });

  const paid = req.url.match(/^\/test\/baskets\/([^/]+)\/complete$/);
  const response = paid ? complete(paid[1]) : await handle(request);

  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT);
