import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import Photo from "../components/Photo";
import PriceLine from "../components/PriceLine";
import { ArrowLeft, CheckIcon, TrashIcon } from "../components/Icons";
import { api } from "../lib/api";
import { checkedLabel, isStale, money, storeName, storeParts, storesSummary } from "../lib/format";
import { tintFor } from "../lib/sample";
import useLoad from "../lib/useLoad";
import NotifyToggle from "../components/NotifyToggle";
import { dealOf, windowLabel } from "../lib/deal";

function Range({ stat }) {
  const low = Number(stat.low_30d);
  const high = Number(stat.high_30d);
  const span = high - low || 1;
  const pos = (v) => `${Math.min(100, Math.max(0, ((Number(v) - low) / span) * 100))}%`;
  const pct = Number(stat.pct_vs_avg);
  const w = windowLabel(stat);
  const avgLabel = w.isPartial ? `average ${w.short}` : "30-day average";
  return (
    <div className="range-block">
      <p className="range-sentence">
        {Math.abs(pct) < 0.5 ? (
          <>Right at its {avgLabel} at {storeName(stat)}.</>
        ) : (
          <>
            <span className="num">{Math.abs(pct).toFixed(1)}%</span> {pct < 0 ? "below" : "above"} its {avgLabel} at {storeName(stat)}.
          </>
        )}
      </p>
      <div className="range" aria-hidden="true">
        <div className="range-track" />
        <span className="range-mark" style={{ left: pos(stat.avg_30d) }} />
        <span className={`range-now ${pct > 0 ? "is-high" : ""}`} style={{ left: pos(stat.price) }} />
      </div>
      <dl className="range-labels num">
        <div><dt>{w.isPartial ? "Low" : "30-day low"}</dt><dd>{money(stat.low_30d)}</dd></div>
        <div><dt>Average</dt><dd>{money(stat.avg_30d)}</dd></div>
        <div><dt>High</dt><dd>{money(stat.high_30d)}</dd></div>
      </dl>
    </div>
  );
}

function AlertForm({ productId, alert, best, demo, onSaved }) {
  const [value, setValue] = useState(alert ? Number(alert.target_price).toFixed(2) : "");
  const [state, setState] = useState({ status: "idle", error: "" });

  async function save(e) {
    e.preventDefault();
    const n = Number(value);
    if (!value || Number.isNaN(n) || n <= 0) {
      setState({ status: "error", error: "Enter a price above $0, like 3.49." });
      return;
    }
    setState({ status: "saving", error: "" });
    try {
      onSaved(await api.setAlert(productId, n, demo));
      setState({ status: "saved", error: "" });
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  async function toggle() {
    const next = !alert.enabled;
    onSaved({ ...alert, enabled: next });
    try {
      await api.setNotify(alert.id, next, demo);
    } catch (err) {
      onSaved({ ...alert, enabled: !next });
      setState({ status: "error", error: err.message });
    }
  }

  return (
    <form className="target-form" onSubmit={save} noValidate>
      <label htmlFor="target" className="detail-label">Email me when any store drops to</label>
      <div className="target-row">
        <div className="money-input">
          <span aria-hidden="true">$</span>
          <input
            id="target"
            inputMode="decimal"
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/[^0-9.]/g, ""));
              if (state.status !== "saving") setState({ status: "idle", error: "" });
            }}
            placeholder={best ? (Number(best) * 0.9).toFixed(2) : "3.49"}
            aria-invalid={state.status === "error"}
            aria-describedby={state.error ? "target-error" : "target-help"}
          />
        </div>
        <button className="btn btn-accent btn-lg" disabled={state.status === "saving"}>
          {state.status === "saving" ? "Saving…" : alert ? "Update target" : "Set target"}
        </button>
      </div>
      {state.status === "error" && <p id="target-error" className="field-error" role="alert">{state.error}</p>}
      {state.status === "saved" && <p className="field-ok" role="status"><CheckIcon width={16} height={16} /> Target saved. Tagvello checks every morning.</p>}
      {state.status !== "error" && state.status !== "saved" && (
        <p id="target-help" className="muted small">One email when it gets there, then again only if it rises and drops back.</p>
      )}
      {alert && (
        <div className="notify-row">
          <NotifyToggle on={alert.enabled} onToggle={toggle} />
          <span>{alert.enabled ? "Email notifications are on" : "Email notifications are off. Your target is kept."}</span>
        </div>
      )}
    </form>
  );
}

// "Should I buy it?" The answer to the question every sale tag raises.
function DealVerdict({ deal }) {
  return (
    <section className={`verdict verdict-${deal.kind}`} aria-labelledby="verdict-title">
      <p className="verdict-eyebrow">Should I buy it?</p>
      <h2 id="verdict-title" className="verdict-head">
        <span>{deal.label}.</span> {deal.advice}.
      </h2>
      <p className="verdict-reason">{deal.reason}</p>
    </section>
  );
}

// "Price facts": a nutrition-label style summary of what Tagvello has recorded.
function PriceFacts({ best, bestStat, checkedStores, target }) {
  if (!best) return null;
  const regular = Number(best.regular_price);
  const price = Number(best.price);
  const save = regular - price;
  const rows = [
    ["Regular price", money(regular)],
    ["Best price today", `${money(price)} at ${storeName(best)}`],
    ["You'd save", save > 0 ? `${money(save)} (${Math.round((save / regular) * 100)}%)` : "Not on sale"],
    bestStat && [windowLabel(bestStat).isPartial ? `Low ${windowLabel(bestStat).short}` : "30-day low", money(bestStat.low_30d)],
    bestStat && [windowLabel(bestStat).isPartial ? `Average ${windowLabel(bestStat).short}` : "30-day average", money(bestStat.avg_30d)],
    target && ["Your target", money(target)],
    ["Stores checked daily", storesSummary(checkedStores)],
  ].filter(Boolean);
  return (
    <section className="facts-label" aria-labelledby="facts-title">
      <h2 id="facts-title">Price facts</h2>
      <p className="facts-sub">Recorded by Tagvello at {storeName(best)}</p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="num">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function Product() {
  const { id } = useParams();
  const productId = Number(id);
  const demo = useDemo();
  const base = useBase();
  const home = base || "/dashboard";
  const navigate = useNavigate();
  const [focus, setFocus] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");

  const data = useLoad(async () => {
    const [items, alerts, stores, history, stats, allStores, links] = await Promise.all([
      api.watchlist(demo),
      api.alerts(demo),
      api.stores(productId, demo),
      api.history(productId, demo),
      api.stats(productId, demo),
      api.allStores(demo).catch(() => []), // older API without the route: show priced stores only
      api.links(productId, demo).catch(() => []),
    ]);
    return {
      item: items.find((i) => i.product_id === productId),
      alert: alerts.find((a) => a.product_id === productId) || null,
      stores,
      history,
      stats,
      allStores,
      links,
    };
  }, [productId, demo]);

  const d = data.data;
  const best = d?.stores?.[0];
  const focusId = focus ?? best?.store_id;

  const series = useMemo(() => {
    if (!d) return [];
    const byStore = new Map();
    for (const p of d.history) {
      if (!byStore.has(p.store_id)) byStore.set(p.store_id, { key: p.store_id, label: storeParts(p).place, points: [] });
      byStore.get(p.store_id).points.push({ t: p.observed_at, price: p.price });
    }
    // Only the selected store: the store buttons above switch between them.
    return [...byStore.values()].filter((s) => s.key === focusId).map((s) => ({ ...s, emphasis: true }));
  }, [d, focusId]);

  // One box per store: stores with a price (cheapest first), then the rest, so every
  // store Tagvello checks has a box even before it has a price for this product.
  const boxes = useMemo(() => {
    if (!d) return [];
    const priced = new Set(d.stores.map((s) => s.store_id));
    const unpriced = (d.allStores || [])
      .filter((s) => !priced.has(s.store_id))
      .map((s) => ({
        ...s,
        store_name: s.name,
        price: null,
        url: (d.links || []).find((l) => l.store_id === s.store_id)?.url,
      }));
    return [...d.stores, ...unpriced];
  }, [d]);

  if (data.status === "loading") {
    return (
      <div className="pdp">
        <div className="pdp-top">
          <div className="skeleton" style={{ height: 480 }} />
          <div className="skeleton" style={{ height: 480 }} />
        </div>
      </div>
    );
  }

  if (data.status === "error" && !d) {
    return (
      <div className="pdp">
        <Link to={home} className="back"><ArrowLeft width={16} height={16} /> Dashboard</Link>
        <div className="notice notice-error" role="alert">
          {data.error}
          <button className="btn btn-sm btn-ghost" onClick={data.reload}>Try again</button>
        </div>
      </div>
    );
  }

  const item = d.item;
  const store = d.stores.find((s) => s.store_id === focusId) || best;
  const stat = d.stats.find((s) => s.store_id === focusId);
  const deal = dealOf(stat);
  const target = d.alert?.target_price;
  const onSale = store?.promo_price && Number(store.promo_price) < Number(store.regular_price);
  const stale = isStale(store?.observed_at);

  async function removeItem() {
    setRemoving(true);
    try {
      await api.untrack(productId, demo);
      navigate(home);
    } catch (e) {
      setRemoveError(e.message);
      setRemoving(false);
    }
  }

  return (
    <div className="pdp">
      <Link to={home} className="back"><ArrowLeft width={16} height={16} /> Dashboard</Link>

      <div className="pdp-top">
        <div className="pdp-left">
          <section className="pdp-media" style={{ "--photo-bg": tintFor(productId) }} aria-label="Product photo">
            <Photo src={item?.image_url} alt={item?.name || ""} tint={tintFor(productId)} className="pdp-photo" iconSize={72} />
            {deal && (
              <span className={`pill pill-${deal.kind} pdp-badge`}>
                {deal.kind === "good" && <span className="pill-dot" />}
                {deal.label}
              </span>
            )}
            {target && d.alert?.enabled && (
              <div className="pdp-target-chip">
                <span className="muted">Your target</span>
                <strong className="num">{money(target)}</strong>
              </div>
            )}
          </section>
          <PriceFacts
            best={best}
            bestStat={d.stats.find((x) => x.store_id === best?.store_id)}
            checkedStores={d.allStores?.length ? d.allStores : d.stores}
            target={target}
          />
        </div>

        <section className="pdp-details" aria-labelledby="pdp-title">
          <p className="pdp-brand">{[item?.brand, item?.size].filter(Boolean).join(", ")}</p>
          <h1 id="pdp-title">{item?.name || "Product"}</h1>

          <div className="pdp-price">
            <strong className="num">{money(store?.price)}</strong>
            {onSale && <s className="num">{money(store.regular_price)}</s>}
          </div>
          <p className="muted">
            {store ? storeName(store) : "No prices yet"}
            {store && <>, {stale ? "price may be out of date" : checkedLabel(store.observed_at).toLowerCase()}</>}
            {store?.url && (
              <>
                {" · "}
                <a className="store-link" href={store.url} target="_blank" rel="noopener noreferrer">
                  {store.is_online ? `View on ${storeName(store)}` : `View at ${store.retailer || "Smith's"}`}
                  <span aria-hidden="true"> ↗</span>
                </a>
              </>
            )}
          </p>
          {store?.is_online && (
            <p className="muted small online-note">
              Walmart's own online price. Prices at your local Walmart can be different.
            </p>
          )}

          {deal && <DealVerdict deal={deal} />}

          <div className="detail-group">
            <span className="detail-label" id="store-label">Store</span>
            <div className="store-pills" role="radiogroup" aria-labelledby="store-label">
              {boxes.map((s, i) => {
                const { place, brand } = storeParts(s);
                const noPrice = s.price == null;
                if (noPrice && s.url) {
                  // No price Tagvello can trust (e.g. an outside seller has the Walmart listing),
                  // but the store's own page shows one: link to it instead of a dead box.
                  return (
                    <a
                      key={s.store_id}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="store-pill store-pill-out"
                      aria-label={`See today's price at ${storeName(s)} (opens ${storeName(s)})`}
                    >
                      <span className="store-pill-place">{place}</span>
                      <span className="store-pill-brand">{brand}</span>
                      <span className="store-pill-price">
                        <span className="store-pill-see">See price<span aria-hidden="true"> ↗</span></span>
                      </span>
                    </a>
                  );
                }
                return (
                  <button
                    key={s.store_id}
                    role="radio"
                    aria-checked={s.store_id === focusId}
                    aria-label={noPrice ? `${storeName(s)}, no price yet` : `${storeName(s)}, ${money(s.price)}`}
                    className="store-pill"
                    disabled={noPrice}
                    onClick={() => setFocus(s.store_id)}
                  >
                    <span className="store-pill-place">{place}</span>
                    <span className="store-pill-brand">{brand}</span>
                    <span className="store-pill-price">
                      {noPrice ? (
                        <span className="store-pill-none">No price</span>
                      ) : (
                        <>
                          <span className="num">{money(s.price)}</span>
                          {i === 0 && <span className="store-pill-best">Lowest</span>}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="detail-group">
            <AlertForm
              key={d.alert?.id ?? "none"}
              productId={productId}
              alert={d.alert}
              best={best?.price}
              demo={demo}
              onSaved={(a) => data.setData((x) => ({ ...x, alert: a }))}
            />
          </div>

          <button className="btn btn-ghost remove-btn" onClick={removeItem} disabled={removing}>
            <TrashIcon width={16} height={16} /> {removing ? "Removing…" : "Remove from my list"}
          </button>
          {removeError && <p className="field-error" role="alert">{removeError}</p>}
        </section>
      </div>

      <section className="panel pdp-history" aria-labelledby="history-title">
        <div className="panel-head">
          <h2 id="history-title">Price history</h2>
          <span className="muted">{storeName(store)}, last 8 weeks. Pick another store above to compare.</span>
        </div>
        <div className="pdp-history-grid">
          {series.length ? (
            <PriceLine
              series={series}
              target={target}
              height={280}
              endLabel
              area
              label={`Price history at ${storeName(store)}${target ? `, with your ${money(target)} target` : ""}`}
            />
          ) : (
            <p className="empty-inline muted">The first price check runs tomorrow morning. The chart fills in from there.</p>
          )}
          {stat && <Range stat={stat} />}
        </div>
      </section>
    </div>
  );
}
