import { getSession, signIn } from "./auth";
import { sampleMe, sampleExportCsv } from "./sample";
import {
  sampleAlerts,
  sampleHistory,
  sampleSearch,
  sampleStats,
  sampleStorePrices,
  sampleStores,
  sampleWatchlist,
} from "./sample";

const API = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
export const apiConfigured = Boolean(API);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Run fn over items with at most `limit` in flight, keeping the order.
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function send(path, { method = "GET", body, auth = true, raw = false, repeatable = method === "GET" } = {}) {
  if (!API) throw new ApiError("The API address isn't set. Add VITE_API_URL to web/.env.local.", 0);
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  const session = auth ? getSession() : null;
  if (session) headers.Authorization = session.idToken;

  let res;
  // AWS returns 503/429 when too many Lambdas run at once (new accounts allow ~10).
  // Reads are safe to repeat (and so is tracking: adding twice changes nothing), so those
  // retry a few times with a growing, jittered wait.
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError("Tagvello's server didn't respond. Check your connection and try again.", 0);
    }
    const busy = res.status === 503 || res.status === 429;
    if (!busy || !repeatable || attempt >= 3) break;
    await wait(300 * 2 ** attempt + Math.random() * 250);
  }
  if (res.status === 401) {
    signIn(window.location.pathname);
    throw new ApiError("Your sign-in expired. Taking you to Google sign-in.", 401);
  }
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json()).detail;
    } catch {
      /* no JSON body */
    }
    throw new ApiError(typeof detail === "string" && detail ? detail : `Request failed (${res.status}).`, res.status);
  }
  if (res.status === 204) return null;
  return raw ? res.text() : res.json();
}


// Every call takes `demo`: true serves labeled sample data instead of the API.
// Short-lived cache for reads. Prices change once a day (6 AM worker), so going
// back to a page you just saw shouldn't refetch it. Any write (POST/DELETE)
// clears the cache, so your own changes always show up right away.
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map(); // path -> { at, promise }

function request(path, opts = {}) {
  const method = opts.method || "GET";
  if (method !== "GET" || opts.raw) {
    const p = send(path, opts);
    if (method !== "GET") p.then(() => cache.clear(), () => cache.clear());
    return p;
  }
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;
  const promise = send(path, opts);
  cache.set(path, { at: Date.now(), promise });
  promise.catch(() => cache.delete(path)); // never cache a failure
  return promise;
}

export const clearApiCache = () => cache.clear();

// The batch routes are new; until they're deployed, fall back to one call per product.
const notDeployed = (e) => e instanceof ApiError && (e.status === 404 || e.status === 405);

async function perProduct(fetchOne, demo) {
  const items = await api.watchlist(demo);
  const lists = await mapLimit(items, 4, (it) =>
    fetchOne(it.product_id, demo).then((rows) => rows.map((r) => ({ ...r, product_id: it.product_id }))).catch(() => [])
  );
  return lists.flat();
}

export const api = {
  // Search is a public route, so demo mode shows real Smith's and Walmart results too.
  // Live results are marked `live` (demo can't track them without signing in).
  // Without an API (local dev), or if it fails, demo falls back to sample products.
  search: (q, demo) => {
    const live = () =>
      request(`/products/search?q=${encodeURIComponent(q)}`, { auth: false }).then((r) => r.map((x) => ({ ...x, live: true })));
    const sample = () =>
      wait(450).then(() => {
        const hits = sampleSearch.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
        return hits.length ? hits : sampleSearch;
      });
    if (!demo) return live();
    return apiConfigured ? live().catch(sample) : sample();
  },
  // Live prices for one search result, tracked or not (public route).
  lookup: ({ kroger, walmart }) => {
    const params = new URLSearchParams();
    if (kroger) params.set("kroger_product_id", kroger);
    if (walmart) params.set("walmart_item_id", walmart);
    return request(`/products/lookup?${params}`, { auth: false });
  },
  // Every store Tagvello checks, for a box per store even before it has a price.
  allStores: (demo) =>
    demo
      ? wait(150).then(() => sampleStores.map((s) => ({ ...s, name: s.store_name })))
      : request("/products/stores", { auth: false }),
  // Product page links per store, including stores without a price (older API: none).
  links: (id, demo) => (demo ? wait(150).then(() => []) : request(`/products/${id}/links`, { auth: false })),
  stores: (id, demo) => (demo ? wait(200).then(() => sampleStorePrices(id)) : request(`/products/${id}/stores`, { auth: false })),
  history: (id, demo) => (demo ? wait(200).then(() => sampleHistory(id)) : request(`/products/${id}/history`, { auth: false })),
  stats: (id, demo) => (demo ? wait(200).then(() => sampleStats(id)) : request(`/products/${id}/stats`, { auth: false })),
  // Batch: every watched product's verdicts / store prices in one call each.
  watchlistStats: (demo) =>
    demo
      ? perProduct(api.stats, true)
      : request("/watchlist/stats").catch((e) => (notDeployed(e) ? perProduct(api.stats, false) : Promise.reject(e))),
  watchlistStores: (demo) =>
    demo
      ? perProduct(api.stores, true)
      : request("/watchlist/stores").catch((e) => (notDeployed(e) ? perProduct(api.stores, false) : Promise.reject(e))),
  watchlist: (demo) => (demo ? wait(250).then(sampleWatchlist) : request("/watchlist")),
  track: (krogerId, demo) =>
    demo ? wait(400).then(() => null) : request("/watchlist", { method: "POST", body: { kroger_product_id: krogerId }, repeatable: true }),
  untrack: (id, demo) => (demo ? wait(300).then(() => null) : request(`/watchlist/${id}`, { method: "DELETE" })),
  alerts: (demo) => (demo ? wait(250).then(sampleAlerts) : request("/alerts")),
  setAlert: (id, target, demo) =>
    demo
      ? wait(350).then(() => ({ id: 99, product_id: id, target_price: String(target), enabled: true, created_at: new Date().toISOString() }))
      : request(`/watchlist/${id}/alerts`, { method: "POST", body: { target_price: Number(target).toFixed(2) } }),
  setNotify: (alertId, enabled, demo) =>
    demo
      ? wait(250).then(() => ({ id: alertId, enabled }))
      : request(`/alerts/${alertId}/enabled`, { method: "POST", body: { enabled } }),
  // Profile (backend: GET /me, POST /me/settings, GET /me/export, DELETE /me)
  me: (demo) => (demo ? wait(250).then(sampleMe) : request("/me")),
  saveSettings: (settings, demo) =>
    demo ? wait(300).then(() => ({ ...sampleMe(), ...settings })) : request("/me/settings", { method: "POST", body: settings }),
  exportCsv: (demo) => (demo ? wait(400).then(sampleExportCsv) : request("/me/export", { raw: true })),
  deleteAccount: (demo) => (demo ? wait(500).then(() => null) : request("/me", { method: "DELETE" })),
  deleteAlert: (alertId, demo) => (demo ? wait(250).then(() => null) : request(`/alerts/${alertId}`, { method: "DELETE" })),
};
