// Helpers for search results. A result can come from Smith's, Walmart, or both
// (the API merges them by UPC), so either store's id can be missing.

export const resultKey = (r) => (r.kroger_product_id ? `k${r.kroger_product_id}` : `w${r.walmart_item_id}`);

export const atSmiths = (r) => Boolean(r.kroger_product_id);
export const atWalmart = (r) => Boolean(r.walmart_item_id);

// The lowest price we can show for a result, or null.
export function lowestPrice(r) {
  const prices = [r.price, r.walmart_price].filter((p) => p != null).map(Number);
  return prices.length ? Math.min(...prices) : null;
}

// Where a result's details live. Sample results (demo without an API) are already full
// demo products; everything else gets the live lookup page.
export function detailPath(base, r) {
  const sample = /^s(\d+)$/.exec(r.kroger_product_id || "");
  if (sample) return `${base}/product/${sample[1]}`;
  const params = new URLSearchParams();
  if (r.kroger_product_id) params.set("kroger", r.kroger_product_id);
  if (r.walmart_item_id) params.set("walmart", r.walmart_item_id);
  return `${base}/find?${params}`;
}

// The API lists every Smith's result and then the Walmart-only ones. Show products both
// stores carry first (there's a price to compare), then take turns, so Walmart isn't
// buried below 20 Smith's results. Each store's own relevance order is kept.
export function mixStores(results) {
  const both = results.filter((r) => atSmiths(r) && atWalmart(r));
  const smiths = results.filter((r) => atSmiths(r) && !atWalmart(r));
  const walmart = results.filter((r) => !atSmiths(r));
  const mixed = [...both];
  for (let i = 0; i < Math.max(smiths.length, walmart.length); i++) {
    if (smiths[i]) mixed.push(smiths[i]);
    if (walmart[i]) mixed.push(walmart[i]);
  }
  return mixed;
}

// What the search result alone tells us, in the shape of GET /products/lookup. Shown while
// the lookup runs, and instead of it if the lookup fails. Search prices Smith's at the first store.
export function lookupFromResult(r, stores = []) {
  const first = stores.find((s) => !s.is_online) || { store_id: 0, city: "Provo", name: "Provo Smith's", retailer: "Smith's" };
  const online = stores.find((s) => s.is_online) || { store_id: -1, city: null, name: "Walmart.com", retailer: "Walmart" };
  const rows = [];
  if (atSmiths(r)) {
    rows.push({
      store_id: first.store_id, city: first.city, store_name: first.name, retailer: first.retailer, is_online: false,
      url: null, price: r.price, regular_price: r.regular_price, promo_price: r.promo_price,
    });
  }
  if (atWalmart(r)) {
    rows.push({
      store_id: online.store_id, city: null, store_name: online.name, retailer: online.retailer, is_online: true,
      url: r.walmart_url, price: r.walmart_price, regular_price: r.walmart_price, promo_price: null,
    });
  }
  rows.sort((a, b) => (a.price == null) - (b.price == null) || a.price - b.price);
  return { product_id: null, ...r, stores: rows };
}
