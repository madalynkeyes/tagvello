import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import Photo from "../components/Photo";
import { api, mapLimit } from "../lib/api";
import { money, storeName } from "../lib/format";
import { tintFor } from "../lib/sample";
import useLoad from "../lib/useLoad";

const short = (name) => name.replace(/^Kroger /, "");

function downloadCsv(groups, total) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Store", "Item", "Size", "Price", "On sale"]];
  for (const g of groups) {
    for (const r of g.rows) rows.push([storeName(g.city), r.name, r.size || "", Number(r.price).toFixed(2), r.onSale ? "yes" : ""]);
  }
  rows.push(["", "Total", "", total.toFixed(2), ""]);
  const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tagvello-shopping-list-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ShoppingList() {
  const demo = useDemo();
  const base = useBase();
  const [mode, setMode] = useState("split"); // "split" = cheapest store per item, "one" = one store
  const [storeId, setStoreId] = useState(null);
  const [skip, setSkip] = useState(() => new Set()); // product ids left off this trip

  const data = useLoad(async () => {
    const [items, alerts] = await Promise.all([api.watchlist(demo), api.alerts(demo)]);
    const targets = Object.fromEntries(alerts.filter((a) => a.enabled).map((a) => [a.product_id, Number(a.target_price)]));
    // A few at a time to stay under the AWS concurrency limit.
    const prices = await mapLimit(items, 4, (it) => api.stores(it.product_id, demo).catch(() => []));
    return items.map((it, i) => ({ ...it, target: targets[it.product_id] ?? null, prices: prices[i] }));
  }, [demo]);

  const items = data.data || [];
  const chosen = items.filter((it) => !skip.has(it.product_id) && it.prices.length);

  // Every store's total for the chosen items it carries.
  const stores = useMemo(() => {
    const byStore = new Map();
    for (const it of chosen) {
      for (const p of it.prices) {
        if (!byStore.has(p.store_id)) byStore.set(p.store_id, { store_id: p.store_id, city: p.city, total: 0, carried: 0, atTarget: 0 });
        const s = byStore.get(p.store_id);
        s.total += Number(p.price);
        s.carried += 1;
        if (it.target != null && Number(p.price) <= it.target) s.atTarget += 1;
      }
    }
    // Stores that carry everything first, then cheapest.
    return [...byStore.values()].sort((a, b) => b.carried - a.carried || a.total - b.total);
  }, [chosen]);

  const bestStore = stores[0];
  const activeStore = stores.find((s) => s.store_id === storeId) || bestStore;

  // The list itself, grouped by store.
  const groups = useMemo(() => {
    const out = new Map();
    for (const it of chosen) {
      const p = mode === "one" ? it.prices.find((x) => x.store_id === activeStore?.store_id) : it.prices[0]; // prices come cheapest first
      if (!p) continue;
      if (!out.has(p.store_id)) out.set(p.store_id, { store_id: p.store_id, city: p.city, rows: [] });
      out.get(p.store_id).rows.push({
        product_id: it.product_id,
        name: short(it.name),
        size: it.size,
        image_url: it.image_url,
        price: Number(p.price),
        onSale: p.promo_price != null && Number(p.promo_price) < Number(p.regular_price),
        atTarget: it.target != null && Number(p.price) <= it.target,
      });
    }
    return [...out.values()].sort((a, b) => b.rows.length - a.rows.length);
  }, [chosen, mode, activeStore]);

  const total = groups.reduce((sum, g) => sum + g.rows.reduce((s, r) => s + r.price, 0), 0);
  const missing = mode === "one" && activeStore ? chosen.length - activeStore.carried : 0;
  const splitSaves = mode === "split" && bestStore && bestStore.carried === chosen.length ? bestStore.total - total : 0;

  function toggle(id) {
    setSkip((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (data.status === "loading") {
    return (
      <div className="dash">
        <div className="skeleton" style={{ height: 120 }} />
        <div className="skeleton" style={{ height: 420 }} />
      </div>
    );
  }

  return (
    <div className="dash shop">
      <div className="dash-title">
        <div>
          <h1>Shopping list</h1>
          <p className="muted">Today's prices for your list, ready to print or take on your phone.</p>
        </div>
        <div className="shop-actions no-print">
          <button className="btn btn-ghost" onClick={() => downloadCsv(groups, total)} disabled={!groups.length}>Download CSV</button>
          <button className="btn btn-primary" onClick={() => window.print()} disabled={!groups.length}>Print list</button>
        </div>
      </div>

      {data.status === "error" && (
        <div className="notice notice-error" role="alert">
          {data.error}
          <button className="btn btn-sm btn-ghost" onClick={data.reload}>Try again</button>
        </div>
      )}

      {items.length === 0 && data.status !== "error" ? (
        <section className="panel empty-hero">
          <h2>Your list is empty.</h2>
          <p className="muted">Track a few products from the search bar, and their prices show up here as a list.</p>
        </section>
      ) : (
        <div className="shop-grid">
          <section className="panel shop-stores no-print" aria-labelledby="where-title">
            <div className="panel-head">
              <h2 id="where-title">Where to shop</h2>
              <span className="muted">{chosen.length} items</span>
            </div>
            <ol className="where-rank">
              {stores.map((s, i) => (
                <li key={s.store_id}>
                  <button
                    className={`where-rank-row ${mode === "one" && activeStore?.store_id === s.store_id ? "is-on" : ""}`}
                    onClick={() => {
                      setMode("one");
                      setStoreId(s.store_id);
                    }}
                  >
                    <span className="where-rank-name">
                      <strong>{storeName(s.city)}</strong>
                      <span className="muted">
                        {s.carried === chosen.length ? "Has everything" : `Has ${s.carried} of ${chosen.length}`}
                        {s.atTarget > 0 && <>, {s.atTarget} at your target</>}
                      </span>
                    </span>
                    <span className="where-rank-total num">{money(s.total)}</span>
                    {i === 0 && <span className="pill pill-good where-rank-pill"><span className="pill-dot" />Best one-stop</span>}
                  </button>
                </li>
              ))}
            </ol>
            <div className="segmented shop-mode" role="group" aria-label="How to build the list">
              <button aria-pressed={mode === "split"} onClick={() => setMode("split")}>Cheapest for each item</button>
              <button aria-pressed={mode === "one"} onClick={() => setMode("one")}>One store</button>
            </div>
            <p className="muted small shop-hint">
              {mode === "split"
                ? splitSaves > 0.005
                  ? <>Splitting the trip saves <strong className="num">{money(splitSaves)}</strong> over shopping only at {storeName(bestStore.city)}.</>
                  : "Each item is listed at the store where it's cheapest today."
                : `Everything at ${storeName(activeStore?.city)}. Pick another store above to compare.`}
            </p>
          </section>

          <section className="panel shop-list" aria-labelledby="list-title">
            <div className="panel-head">
              <h2 id="list-title">
                {mode === "one" ? storeName(activeStore?.city) : `${groups.length} ${groups.length === 1 ? "store" : "stores"}`}
              </h2>
              <span className="print-only muted">Tagvello, prices checked {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
            </div>

            {groups.map((g) => (
              <div key={g.store_id} className="shop-group">
                {(mode === "split" || groups.length > 1) && (
                  <h3 className="shop-group-head">
                    {storeName(g.city)}
                    <span className="num">{money(g.rows.reduce((s, r) => s + r.price, 0))}</span>
                  </h3>
                )}
                <ul className="shop-rows">
                  {g.rows.map((r) => (
                    <li key={r.product_id} className="shop-row">
                      <span className="shop-box" aria-hidden="true" />
                      <Photo src={r.image_url} alt="" tint={tintFor(r.product_id)} className="shop-thumb no-print" iconSize={14} />
                      <span className="shop-name">
                        <Link to={`${base}/product/${r.product_id}`}>{r.name}</Link>
                        <span className="muted">
                          {[r.size, r.onSale && "on sale", r.atTarget && "at your target"].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="shop-price num">{money(r.price)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {missing > 0 && (
              <p className="muted small shop-missing">{missing} {missing === 1 ? "item isn't" : "items aren't"} carried at this store.</p>
            )}

            <div className="shop-total">
              <span>Estimated total</span>
              <strong className="num">{money(total)}</strong>
            </div>
            <p className="muted small">Shelf prices before tax, from this morning's check.</p>

            <details className="shop-pick no-print">
              <summary>Choose items for this trip ({chosen.length} of {items.length})</summary>
              <ul>
                {items.map((it) => (
                  <li key={it.product_id}>
                    <label>
                      <input type="checkbox" checked={!skip.has(it.product_id)} onChange={() => toggle(it.product_id)} disabled={!it.prices.length} />
                      {short(it.name)}
                      {!it.prices.length && <span className="muted"> (no prices yet)</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </div>
      )}
    </div>
  );
}
