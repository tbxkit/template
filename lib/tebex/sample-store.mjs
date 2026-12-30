// @ts-check

// A stand-in for the Tebex Headless API with invented content. Two things use
// it: demo mode, inside the app itself (./demo.ts), and the end-to-end tests,
// as a server (test/e2e/fixture-server.mjs). Plain JavaScript with JSDoc types
// because that server runs directly under Node, without a build step.
//
// Response envelopes mirror what ./index.ts expects:
//   - account-scoped endpoints return `{ data: ... }`
//   - the basket-package mutations return the Basket object directly
// Field shapes only need to satisfy ./mapper.ts.

/**
 * @typedef {object} SampleLine
 * @property {number} id
 * @property {string} name
 * @property {string | null} image
 * @property {{ quantity: number, price: number }} in_basket
 */

/**
 * @typedef {object} SampleBasket
 * @property {number} id
 * @property {string} ident
 * @property {boolean} complete
 * @property {SampleLine[]} packages
 * @property {number} base_price
 * @property {number} total_price
 * @property {string} currency
 * @property {string | null} username
 * @property {string | null} complete_url
 * @property {string | null} cancel_url
 * @property {{ checkout?: string, payment?: string }} links
 * @property {boolean} needsUsername
 */

/** The most of one package a basket accepts, to have something to refuse. */
const MAX_QUANTITY = 20;

/** Baskets live in memory; the oldest make room for new ones. */
const MAX_BASKETS = 1000;

const SHAPES = {
  star: "M100 40l18 40 43 5-32 29 9 43-38-22-38 22 9-43-32-29 43-5z",
  key: "M75 60a28 28 0 1 0 14 52l41 41 14-14-9-9 11-11-12-12-11 11-16-16a28 28 0 0 0-32-42zm-5 18a10 10 0 1 1 0 20 10 10 0 0 1 0-20z",
  box: "M100 45l52 26v58l-52 26-52-26V71zm0 14L68 75l32 16 32-16zM60 87v35l33 16v-35zm80 0l-33 16v35l33-16z",
  drop: "M100 42c24 32 38 50 38 70a38 38 0 0 1-76 0c0-20 14-38 38-70z",
};

/**
 * Generated artwork, so the demo needs neither image files nor a network.
 * @param {keyof typeof SHAPES} shape
 * @param {number} hue
 */
function artwork(shape, hue) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 45% 32%)"/><stop offset="1" stop-color="hsl(${hue + 40} 50% 16%)"/></linearGradient></defs><path fill="url(#g)" d="M0 0h200v200H0z"/><path fill="hsl(${hue} 80% 78%)" fill-rule="evenodd" d="${SHAPES[shape]}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const RANKS = { id: 1, name: "Ranks" };
const KEYS = { id: 2, name: "Keys" };
const BUNDLES = { id: 3, name: "Bundles" };

const PACKAGE_DEFAULTS = {
  media: [],
  type: "single",
  discount: 0,
  expiration_date: null,
  variables: /** @type {object[]} */ ([]),
  disable_quantity: false,
  disable_gifting: false,
};

const PACKAGES = [
  {
    ...PACKAGE_DEFAULTS,
    id: 100,
    name: "VIP Rank",
    description:
      "<p>A name tag in the chat, two extra homes and a seat at the front of the queue.</p>",
    image: artwork("star", 40),
    category: RANKS,
    base_price: 10,
    total_price: 10,
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 101,
    name: "MVP Rank",
    description:
      "<p>Everything in the smaller rank, plus:</p><ul><li>five extra homes</li><li>a pet lantern</li><li>access to the rooftop lounge</li></ul>",
    image: artwork("star", 265),
    category: RANKS,
    base_price: 20,
    discount: 5,
    total_price: 15,
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 102,
    name: "Lamplighter Membership",
    description: "<p>A monthly key, a monthly color and our gratitude.</p>",
    image: artwork("star", 170),
    type: "subscription",
    category: RANKS,
    base_price: 6,
    total_price: 6,
    disable_quantity: true,
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 200,
    name: "Crate Key",
    description: "<p>Opens one crate in the market square.</p>",
    image: artwork("key", 25),
    category: KEYS,
    base_price: 5,
    total_price: 5,
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 201,
    name: "Season Pass",
    description: "<p>One per player: every reward of the current season.</p>",
    image: artwork("key", 200),
    category: KEYS,
    base_price: 10,
    total_price: 10,
    disable_quantity: true,
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 202,
    name: "Name Color",
    description: "<p>Tell us the color you want for your name.</p>",
    image: artwork("drop", 320),
    category: KEYS,
    base_price: 10,
    total_price: 10,
    variables: [{ identifier: "color", type: "text", options: [] }],
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 300,
    name: "Starter Bundle",
    description: "<p>Tools, food and a boat: enough for a first week.</p>",
    image: artwork("box", 130),
    category: BUNDLES,
    base_price: 12.5,
    discount: 5,
    total_price: 7.5,
  },
  {
    ...PACKAGE_DEFAULTS,
    id: 301,
    name: "Builder Bundle",
    description: "<p>Stacks of stone, glass and timber for a town hall.</p>",
    image: artwork("box", 215),
    category: BUNDLES,
    base_price: 18,
    total_price: 18,
  },
];

const CATEGORIES = [
  {
    ...RANKS,
    description: "<p>Permanent perks and memberships.</p>",
    image_url: null,
    display_type: "grid",
  },
  {
    ...KEYS,
    description: "<p>Keys, passes and extras.</p>",
    image_url: null,
    display_type: "list",
  },
  {
    ...BUNDLES,
    description: "<p>A head start, in one go.</p>",
    image_url: null,
    display_type: "grid",
  },
].map((category) => ({
  ...category,
  packages: PACKAGES.filter((pkg) => pkg.category.id === category.id),
}));

const WEBSTORE = {
  id: 1,
  name: "Lanternfall Demo Store",
  description: "Ranks, keys and bundles for a town that does not exist.",
  logo: null,
  currency: "USD",
  lang: "en",
  disabled: false,
  platform_type: "Sample Game",
  supports_usernames: false,
  supports_gifting: false,
};

/** @param {SampleBasket} basket */
function recalculate(basket) {
  const total = basket.packages.reduce(
    (sum, line) => sum + line.in_basket.price * line.in_basket.quantity,
    0,
  );
  basket.base_price = total;
  basket.total_price = total;
}

const notFound = () => Response.json({}, { status: 404 });

/** @param {string} detail */
const refused = (detail) => Response.json({ detail }, { status: 422 });

/**
 * @param {object} options
 * @param {Map<string, SampleBasket>} options.baskets Supplied by the caller,
 *   who decides how long they live.
 * @param {string} options.identPrefix
 * @param {(token: string) => Partial<typeof WEBSTORE>} [options.webstoreFor]
 *   Changes the store for an account token.
 * @param {(ident: string) => string} [options.checkoutUrlFor] Without it,
 *   baskets have no checkout.
 * @returns {(request: Request) => Promise<Response>}
 */
export function createSampleStore({
  baskets,
  identPrefix,
  webstoreFor = () => ({}),
  checkoutUrlFor,
}) {
  return async function handle(request) {
    const { method } = request;
    const path = new URL(request.url).pathname.replace(/\/+$/, "");
    const body = async () => {
      const parsed = await request.json().catch(() => null);
      return parsed ?? {};
    };

    // --- account-scoped: everything but the basket-package mutations -------
    const account = path.match(/^\/api\/accounts\/([^/]+)(\/.*)?$/);
    if (account) {
      const webstore = { ...WEBSTORE, ...webstoreFor(account[1]) };
      const rest = account[2] ?? "/";

      if (method === "GET" && rest === "/") {
        return Response.json({ data: webstore });
      }
      if (method === "GET" && rest === "/categories") {
        return Response.json({ data: CATEGORIES });
      }
      const item = rest.match(/^\/(categories|packages)\/(\d+)$/);
      if (method === "GET" && item) {
        const list = item[1] === "categories" ? CATEGORIES : PACKAGES;
        const data = list.find(({ id }) => id === Number(item[2]));
        return data ? Response.json({ data }) : notFound();
      }

      if (method === "POST" && rest === "/baskets") {
        const { username, complete_url, cancel_url } = await body();
        const ident = `${identPrefix}${crypto.randomUUID()}`;
        const data = {
          id: baskets.size + 1,
          ident,
          complete: false,
          packages: [],
          coupons: [],
          giftcards: [],
          creator_code: null,
          base_price: 0,
          total_price: 0,
          currency: webstore.currency,
          username: username ?? null,
          complete_url: complete_url ?? null,
          cancel_url: cancel_url ?? null,
          links: checkoutUrlFor ? { checkout: checkoutUrlFor(ident) } : {},
          needsUsername: webstore.supports_usernames,
        };
        baskets.set(ident, data);
        for (const oldest of baskets.keys()) {
          if (baskets.size <= MAX_BASKETS) break;
          baskets.delete(oldest);
        }
        return Response.json({ data });
      }

      const basketPath = rest.match(/^\/baskets\/([^/]+)(\/.+)?$/);
      const data = basketPath && baskets.get(decodeURIComponent(basketPath[1]));
      if (!data) return notFound();
      if (method === "GET" && !basketPath[2]) return Response.json({ data });
      if (method === "GET" && basketPath[2].startsWith("/auth")) {
        return Response.json([[]]);
      }
      if (method === "POST") {
        return refused("This sample store does not accept any codes.");
      }
      return notFound();
    }

    // --- basket packages: not account-scoped, no `{ data }` envelope -------
    const basketPath = path.match(
      /^\/api\/baskets\/([^/]+)\/packages(?:\/(remove|\d+))?$/,
    );
    const basket = basketPath && baskets.get(decodeURIComponent(basketPath[1]));
    if (!basket) return notFound();
    const target = basketPath[2];
    const input = await body();

    if (method === "POST" && target === undefined) {
      if (basket.complete) return refused("This basket is already complete.");
      if (basket.needsUsername && !basket.username) {
        return refused("User must login before adding packages to basket");
      }
      const pkg = PACKAGES.find(({ id }) => id === Number(input.package_id));
      if (!pkg) return refused("Invalid product provided.");

      const line = basket.packages.find(({ id }) => id === pkg.id);
      const quantity = pkg.disable_quantity
        ? 1
        : (line?.in_basket.quantity ?? 0) + (Number(input.quantity) || 1);
      if (quantity > MAX_QUANTITY) {
        return refused(`You can buy at most ${MAX_QUANTITY} of this package.`);
      }
      if (line) {
        line.in_basket.quantity = quantity;
      } else {
        basket.packages.push({
          id: pkg.id,
          name: pkg.name,
          image: pkg.image,
          in_basket: { quantity, price: pkg.total_price },
        });
      }
      recalculate(basket);
      return Response.json(basket);
    }

    if (method === "POST" && target === "remove") {
      basket.packages = basket.packages.filter(
        ({ id }) => id !== Number(input.package_id),
      );
      recalculate(basket);
      return Response.json(basket);
    }

    // Returns no body, as the OpenAPI spec declares.
    if (method === "PUT") {
      const line = basket.packages.find(({ id }) => id === Number(target));
      if (!line) return notFound();
      if (input.quantity > MAX_QUANTITY) {
        return refused(`You can buy at most ${MAX_QUANTITY} of this package.`);
      }
      line.in_basket.quantity = input.quantity;
      recalculate(basket);
      return new Response(null, { status: 200 });
    }

    return notFound();
  };
}
