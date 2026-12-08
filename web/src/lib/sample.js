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

// Weekly steps; each array is one store's price, oldest first (8 weeks).
const series = {
  1: {
    1: [15.49, 15.49, 14.99, 14.99, 15.49, 13.99, 12.49, 11.49],
    2: [15.49, 14.99, 14.99, 13.49, 13.49, 12.99, 11.99, 10.99],
    3: [15.99, 15.99, 15.49, 15.49, 14.99, 14.99, 13.49, 12.99],
    4: [15.49, 15.49, 15.49, 14.49, 14.49, 13.99, 13.99, 12.49],
    5: [15.99, 15.49, 15.49, 15.49, 14.99, 14.49, 13.99, 13.49],
  },
  2: {
    1: [4.29, 4.29, 3.99, 3.99, 4.49, 4.49, 3.79, 3.79],
    2: [4.29, 4.29, 4.29, 3.99, 3.99, 4.29, 3.99, 3.49],
    3: [4.49, 4.49, 4.29, 4.29, 4.29, 3.99, 3.99, 3.99],
    4: [4.29, 3.99, 3.99, 3.99, 4.29, 4.29, 3.79, 3.79],
    5: [4.49, 4.49, 4.49, 4.29, 4.29, 4.29, 4.29, 3.99],
  },
  3: {
    1: [8.99, 8.99, 8.49, 8.49, 8.99, 8.99, 8.99, 8.99],
    2: [8.99, 8.99, 8.99, 8.49, 8.49, 8.99, 9.29, 9.29],
    3: [9.29, 9.29, 8.99, 8.99, 8.99, 8.99, 9.29, 9.29],
    4: [8.99, 8.49, 8.49, 8.99, 8.99, 8.99, 8.99, 9.49],
    5: [9.29, 9.29, 9.29, 8.99, 8.99, 8.99, 9.29, 9.29],
  },
  4: {
    1: [6.49, 6.49, 5.99, 5.99, 5.49, 5.49, 4.99, 4.99],
    2: [6.49, 6.49, 6.49, 5.99, 5.99, 5.49, 5.49, 5.29],
    3: [6.79, 6.79, 6.49, 6.49, 5.99, 5.99, 5.49, 5.49],
    4: [6.49, 6.49, 5.99, 5.99, 5.99, 5.49, 5.49, 5.49],
    5: [6.79, 6.49, 6.49, 6.49, 5.99, 5.99, 5.79, 5.79],
  },
};

export const sampleProducts = [
  { product_id: 1, name: "Tide PODS Original Laundry Detergent Pacs", brand: "Tide", size: "42 ct", target: 11.99, regular: 15.49 },
  { product_id: 2, name: "Kroger Grade A Large White Eggs", brand: "Kroger", size: "18 ct", target: 3.5, regular: 4.29 },
  { product_id: 3, name: "Tillamook Medium Cheddar Cheese Block", brand: "Tillamook", size: "2 lb", target: 7.99, regular: 8.99 },
  { product_id: 4, name: "fairlife 2% Reduced Fat Ultra-Filtered Milk", brand: "fairlife", size: "52 fl oz", target: 4.99, regular: 6.49 },
];

export function sampleHistory(productId) {
  const s = series[productId] || series[1];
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
  const s = series[p.product_id] || series[1];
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
  const s = series[productId] || series[1];
  return sampleStores.map((store) => {
    const prices = s[store.store_id];
    const price = prices.at(-1);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return {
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
      image_url: null,
      best_price: best.price,
      best_store: best.city,
      last_checked_at: daysAgo(0),
    };
  });
}

export function sampleAlerts() {
  return sampleProducts.map((p, i) => ({
    id: i + 1,
    product_id: p.product_id,
    target_price: String(p.target),
    enabled: true,
    created_at: daysAgo(40 - i * 6),
  }));
}

export const sampleSearch = [
  { kroger_product_id: "s1", name: "Tide PODS Original Laundry Detergent Pacs", brand: "Tide", size: "42 ct", image_url: null, regular_price: "15.49", promo_price: "10.99", price: "10.99" },
  { kroger_product_id: "s2", name: "Kroger Grade A Large White Eggs", brand: "Kroger", size: "18 ct", image_url: null, regular_price: "4.29", promo_price: null, price: "4.29" },
  { kroger_product_id: "s3", name: "Tillamook Medium Cheddar Cheese Block", brand: "Tillamook", size: "2 lb", image_url: null, regular_price: "8.99", promo_price: null, price: "8.99" },
];
