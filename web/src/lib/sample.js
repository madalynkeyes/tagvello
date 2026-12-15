// Sample data for the landing-page story and the demo (/demo/...).
// It is illustrative, not recorded prices, and the UI labels it as sample data.

const day = 24 * 60 * 60 * 1000;
const today = new Date();
today.setHours(6, 0, 0, 0);
const daysAgo = (n) => new Date(today.getTime() - n * day).toISOString();

export const sampleStores = [
  { store_id: 1, city: "Provo" },
  { store_id: 2, city: "Orem" },
  { store_id: 3, city: "Salt Lake City", store_name: "Salt Lake Smith's" },
  { store_id: 4, city: "Saratoga Springs" },
  { store_id: 5, city: "North Ogden" },
  { store_id: 6, city: null, store_name: "Walmart.com", retailer: "Walmart", is_online: true },
].map((s) => ({ store_name: `${s.city} Smith's`, retailer: "Smith's", is_online: false, ...s }));

// The stores that sell a product: every Smith's, plus Walmart.com for national brands
// (Walmart doesn't carry Kroger's store brand).
const storesFor = (p) => sampleStores.filter((s) => !s.is_online || p.walmart);
const productOf = (id) => sampleProducts.find((x) => x.product_id === id) || sampleProducts[0];

// Weekly price steps per store, oldest first (8 weeks), as a fraction of the regular price.
const shape = {
  1: [1, 1, 0.97, 0.97, 1, 0.93, 0.87, 0.81],
  2: [1, 0.97, 0.97, 0.9, 0.9, 0.86, 0.8, 0.76],
  3: [1.03, 1.03, 1, 1, 0.97, 0.97, 0.9, 0.86],
  4: [1, 1, 1, 0.94, 0.94, 0.9, 0.9, 0.84],
  5: [1.03, 1, 1, 1, 0.97, 0.94, 0.9, 0.9],
};
const offset = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 0 };
function seriesFor(productId) {
  const p = productOf(productId);
  const out = {};
  for (const sid of [1, 2, 3, 4, 5]) {
    // rotate which store is cheapest per product so the data varies
    const key = ((sid - 1 + offset[p.product_id]) % 5) + 1;
    out[sid] = shape[key].map((f) => Number((Math.round(p.regular * f * 10) / 10 - 0.01).toFixed(2)));
    // A few products end differently so the demo shows every kind of verdict.
    const before = out[sid].slice(0, -1);
    const avg = before.reduce((a, b) => a + b, 0) / before.length;
    if (p.ending === "fake_sale") out[sid][7] = Number((Math.round(avg * 10) / 10 - 0.01).toFixed(2)); // "sale" at the usual price
    if (p.ending === "up") out[sid][7] = Number((Math.round(avg * 1.12 * 10) / 10 - 0.01).toFixed(2));
  }
  if (p.walmart) out[6] = p.walmart;
  return out;
}

// Real catalog items; photos load from Kroger's image server
// the same way live search results do. Prices here are illustrative.
const img = (upc) => `https://www.kroger.com/product/images/large/front/${upc}`;

export const sampleProducts = [
  { product_id: 1, name: "Kroger Hardwood Smoked Thick Cut Bacon", brand: "Kroger", size: "24 oz", target: 7.99, regular: 9.99, image_url: img("0001111097210"), tint: "#f6ded6" },
  { product_id: 2, name: "Kroger Raspberry Jam Seedless", brand: "Kroger", size: "18 oz", target: 2.99, regular: 4.69, image_url: img("0001111012377"), tint: "#f4dbe3" },
  { product_id: 3, name: "Kroger Country Club Original Crackers", brand: "Kroger", size: "18.27 oz", target: 2.99, regular: 3.99, image_url: img("0001111014754"), tint: "#f6ead3", ending: "fake_sale" },
  // National brands: both stores carry these. `walmart` is 8 weeks of Walmart.com prices, oldest first.
  { product_id: 4, name: "Cheerios Family Size Cereal", brand: "Cheerios", size: "18 oz", target: 3.99, regular: 5.0, image_url: img("0001600017003"), tint: "#f8ecc6", walmart: [4.97, 4.97, 4.97, 4.97, 4.97, 4.97, 4.97, 4.97] },
  { product_id: 5, name: "Doritos Nacho Cheese Tortilla Chips", brand: "Doritos", size: "9.25 oz", target: 3.99, regular: 5.79, image_url: img("0002840051646"), tint: "#f9ddd0", walmart: [4.48, 4.48, 4.48, 4.48, 4.24, 4.24, 4.24, 3.97] },
  { product_id: 6, name: "Heinz Tomato Ketchup", brand: "Heinz", size: "32 oz", target: 4.25, regular: 5.49, image_url: img("0001300000605"), tint: "#f7dcd5", ending: "up", walmart: [4.48, 4.48, 4.48, 4.48, 4.48, 4.48, 4.48, 4.78] },
];

export const tintFor = (id) => sampleProducts.find((p) => p.product_id === id)?.tint;

export function sampleHistory(productId) {
  const s = seriesFor(productId);
  const points = [];
  for (const store of storesFor(productOf(productId))) {
    s[store.store_id].forEach((price, i) => {
      points.push({ ...store, price: String(price), observed_at: daysAgo((7 - i) * 7) });
    });
  }
  return points;
}

// Walmart.com has one price and no sale tag, so its price is always the regular one.
const regularAt = (store, p, price) => (store.is_online ? price : Math.max(p.regular, price));

export function sampleStorePrices(productId) {
  const p = productOf(productId);
  const s = seriesFor(p.product_id);
  return storesFor(p)
    .map((store) => {
      const price = s[store.store_id].at(-1);
      const regular = regularAt(store, p, price);
      return {
        ...store,
        url: null,
        price: String(price),
        regular_price: String(regular),
        promo_price: price < regular ? String(price) : null,
        observed_at: daysAgo(0),
      };
    })
    .sort((a, b) => a.price - b.price);
}

export function sampleStats(productId) {
  const p = productOf(productId);
  const s = seriesFor(productId);
  return storesFor(p).map((store) => {
    const prices = s[store.store_id];
    const price = prices.at(-1);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    const regular = regularAt(store, p, price);
    const onSale = price < regular;
    return {
      ...store,
      regular_price: String(regular),
      promo_price: onSale ? String(price) : null,
      on_sale: onSale,
      n_obs: prices.length,
      first_seen: daysAgo(49),
      price: String(price),
      avg_30d: avg.toFixed(2),
      low_30d: String(Math.min(...prices)),
      high_30d: String(Math.max(...prices)),
      pct_vs_avg: (((price - avg) / avg) * 100).toFixed(1),
      is_lowest_30d: price <= Math.min(...prices) && Math.min(...prices) < Math.max(...prices),
    };
  });
}

export function sampleWatchlist() {
  return sampleProducts.map((p) => {
    const best = sampleStorePrices(p.product_id)[0];
    return {
      product_id: p.product_id,
      name: p.name,
      brand: p.brand,
      size: p.size,
      image_url: p.image_url,
      best_price: best.price,
      best_store: best.city,
      best_store_name: best.store_name,
      last_checked_at: daysAgo(0),
    };
  });
}

export function sampleAlerts() {
  return sampleProducts.map((p, i) => ({
    id: i + 1,
    product_id: p.product_id,
    target_price: String(p.target),
    enabled: p.product_id !== 5,
    created_at: daysAgo(40 - i * 6),
  }));
}

export const sampleSearch = sampleProducts.map((p) => {
  const best = sampleStorePrices(p.product_id)[0];
  return {
    kroger_product_id: `s${p.product_id}`,
    name: p.name,
    brand: p.brand,
    size: p.size,
    image_url: p.image_url,
    regular_price: String(p.regular),
    promo_price: Number(best.price) < p.regular ? best.price : null,
    price: best.price,
  };
});

export function sampleMe() {
  return {
    email: "you@example.com",
    created_at: daysAgo(18),
    emails_enabled: true,
    items_tracked: sampleProducts.length,
    alerts_on: sampleAlerts().filter((a) => a.enabled).length,
    emails_sent: 7,
  };
}

export function sampleExportCsv() {
  const rows = [["product", "size", "store", "price", "observed_at"]];
  for (const p of sampleProducts) {
    for (const h of sampleHistory(p.product_id)) rows.push([p.name, p.size, h.store_name, h.price, h.observed_at]);
  }
  return rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",")).join("\n");
}
