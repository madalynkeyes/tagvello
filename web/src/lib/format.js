const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const money = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? "—" : usd.format(Number(v)));

export function checkedLabel(iso) {
  if (!iso) return "Not checked yet";
  const d = new Date(iso);
  const hours = (Date.now() - d.getTime()) / 36e5;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  if (hours < 24 && d.getDate() === new Date().getDate()) return `Checked today, ${time}`;
  if (hours < 48) return `Checked yesterday, ${time}`;
  return `Checked ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

// Daily checks: older than ~36 hours means the worker missed a run.
export const isStale = (iso) => !iso || Date.now() - new Date(iso).getTime() > 36 * 36e5;

// Stores come from the API with city, store_name, retailer and is_online. Older data
// (and the landing-page samples) only has a city, which always meant a Smith's.

// Full name for sentences: "Provo Smith's", "Walmart.com".
// Accepts a store-like object, or a bare city string from older data.
export function storeName(s) {
  if (s == null || s === "") return "Smith's";
  if (typeof s === "string") return `${s} Smith's`;
  if (s.store_name || s.name) return s.store_name || s.name;
  return s.city ? `${s.city} ${s.retailer || "Smith's"}` : s.retailer || "Smith's";
}

// Two-line label for store boxes: where (city, or "Online"), then whose store.
export function storeParts(s) {
  if (!s) return { place: "", brand: "" };
  if (s.is_online) return { place: "Online", brand: s.store_name || s.name || s.retailer || "" };
  return { place: s.city || storeName(s), brand: s.retailer || "Smith's" };
}

// The watchlist's best store, as a full name ("Walmart.com" has no city).
export const bestStoreName = (item) => item?.best_store_name || (item?.best_store ? storeName(item.best_store) : null);

// "5 Smith's + Walmart.com"
export function storesSummary(stores) {
  const physical = new Map();
  const online = [];
  for (const s of stores || []) {
    if (s.is_online) online.push(storeName(s));
    else physical.set(s.retailer || "Smith's", (physical.get(s.retailer || "Smith's") || 0) + 1);
  }
  const parts = [...physical].map(([r, n]) => `${n} ${r}`).concat(online);
  return parts.join(" + ") || "No stores yet";
}
