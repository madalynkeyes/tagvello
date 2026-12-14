// Sample data for the landing-page story and the demo (/demo/...).
// It is illustrative, not recorded prices, and the UI labels it as sample data.

const day = 24 * 60 * 60 * 1000;
const today = new Date();
today.setHours(6, 0, 0, 0);
const daysAgo = (n) => new Date(today.getTime() - n * day).toISOString();

export const sampleStores = [
  { store_id: 1, city: "Provo" },
  { store_id: 2, city: "Orem" },
  { store_id: 3, city: "Lehi" },
  { store_id: 4, city: "American Fork" },
  { store_id: 5, city: "Spanish Fork" },
];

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
  const p = sampleProducts.find((x) => x.product_id === productId) || sampleProducts[0];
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
  return out;
}

// Real Smith's (Kroger) catalog items; photos load from Kroger's image server
// the same way live search results do. Prices here are illustrative.
const img = (upc) => `https://www.kroger.com/product/images/large/front/${upc}`;

export const sampleProducts = [
  { product_id: 1, name: "Kroger Hardwood Smoked Thick Cut Bacon", brand: "Kroger", size: "24 oz", target: 7.99, regular: 9.99, image_url: img("0001111097210"), tint: "#f6ded6" },
  { product_id: 2, name: "Kroger Raspberry Jam Seedless", brand: "Kroger", size: "18 oz", target: 2.99, regular: 4.69, image_url: img("0001111012377"), tint: "#f4dbe3" },
  { product_id: 3, name: "Kroger Country Club Original Crackers", brand: "Kroger", size: "18.27 oz", target: 2.99, regular: 3.99, image_url: img("0001111014754"), tint: "#f6ead3", ending: "fake_sale" },
  { product_id: 4, name: "Kroger Ultimate Caesar Salad Kit", brand: "Kroger", size: "17.4 oz", target: 4.49, regular: 5.99, image_url: img("0001111065146"), tint: "#e0eedc" },
  { product_id: 5, name: "Kroger Original Kettle Cooked Potato Chips", brand: "Kroger", size: "8 oz", target: 1.99, regular: 2.29, image_url: img("0001111002994"), tint: "#f5ecd2" },
  { product_id: 6, name: "Kroger Tomato Ketchup", brand: "Kroger", size: "40 oz", target: 1.89, regular: 2.19, image_url: img("0001111090436"), tint: "#f7dcd5", ending: "up" },
];

export const tintFor = (id) => sampleProducts.find((p) => p.product_id === id)?.tint;

export function sampleHistory(productId) {
  const s = seriesFor(productId);
  const points = [];
  for (const store of sampleStores) {
    s[store.store_id].forEach((price, i) => {
      points.push({ store_id: store.store_id, city: store.city, price: String(price), observed_at: daysAgo((7 - i) * 7) });
    });
  }
  return points;
}

export function sampleStorePrices(productId) {
  const p = sampleProducts.find((x) => x.product_id === productId) || sampleProducts[0];
  const s = seriesFor(p.product_id);
  return sampleStores
    .map((store) => {
      const price = s[store.store_id].at(-1);
      return {
        store_id: store.store_id,
        city: store.city,
        price: String(price),
        regular_price: String(p.regular),
        promo_price: price < p.regular ? String(price) : null,
        observed_at: daysAgo(0),
      };
    })
    .sort((a, b) => a.price - b.price);
}

export function sampleStats(productId) {
  const p = sampleProducts.find((x) => x.product_id === productId) || sampleProducts[0];
  const s = seriesFor(productId);
  return sampleStores.map((store) => {
    const prices = s[store.store_id];
    const price = prices.at(-1);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    const onSale = price < p.regular;
    return {
      regular_price: String(p.regular),
      promo_price: onSale ? String(price) : null,
      on_sale: onSale,
      n_obs: prices.length,
      first_seen: daysAgo(49),
      store_id: store.store_id,
      city: store.city,
      price: String(price),
      avg_30d: avg.toFixed(2),
      low_30d: String(Math.min(...prices)),
      high_30d: String(Math.max(...prices)),
      pct_vs_avg: (((price - avg) / avg) * 100).toFixed(1),
      is_lowest_30d: price <= Math.min(...prices),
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
      best_store_name: `${best.city} Smith's`,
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
    for (const h of sampleHistory(p.product_id)) rows.push([p.name, p.size, `${h.city} Smith's`, h.price, h.observed_at]);
  }
  return rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",")).join("\n");
}
