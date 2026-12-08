import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import PriceLine from "../components/PriceLine";
import Thumb from "../components/Thumb";
import { ArrowLeft, BellIcon, CheckIcon, TrashIcon } from "../components/Icons";
import { api } from "../lib/api";
import { checkedLabel, isStale, money, storeName } from "../lib/format";
import useLoad from "../lib/useLoad";

function Verdict({ stat }) {
  if (!stat) return null;
  const pct = Number(stat.pct_vs_avg);
  const low = Number(stat.low_30d);
  const high = Number(stat.high_30d);
  const span = high - low || 1;
  const pos = (v) => `${Math.min(100, Math.max(0, ((Number(v) - low) / span) * 100))}%`;
  let call = { kind: "watch", text: "About its usual price" };
  if (stat.is_lowest_30d) call = { kind: "good", text: "Lowest price recorded. Good time to buy" };
  else if (pct <= -5) call = { kind: "good", text: "Below its usual price" };
  else if (pct >= 5) call = { kind: "stale", text: "Above its usual price. Consider waiting" };

  return (
    <div className="verdict-block">
      <p className="verdict-sentence">
        {Math.abs(pct) < 0.5 ? (
          <>Right at its 30-day average at {storeName(stat.city)}.</>
        ) : (
          <>
            <span className="num">{Math.abs(pct).toFixed(1)}%</span> {pct < 0 ? "below" : "above"} its 30-day average
            at {storeName(stat.city)}.
          </>
        )}
      </p>
      <div className="range" aria-hidden="true">
        <div className="range-track" />
        <span className="range-mark" style={{ left: pos(stat.avg_30d) }} />
        <span className={`range-now ${pct > 0 ? "is-high" : ""}`} style={{ left: pos(stat.price) }} />
      </div>
      <dl className="range-labels num">
        <div><dt>30-day low</dt><dd>{money(stat.low_30d)}</dd></div>
        <div><dt>Average</dt><dd>{money(stat.avg_30d)}</dd></div>
        <div><dt>High</dt><dd>{money(stat.high_30d)}</dd></div>
      </dl>
      <span className={`pill pill-${call.kind}`}>{call.kind === "good" && <span className="pill-dot" />}{call.text}</span>
    </div>
  );
}

function AlertForm({ productId, alert, best, demo, onSaved, onDeleted }) {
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
      const saved = await api.setAlert(productId, n, demo);
      onSaved(saved);
      setState({ status: "saved", error: "" });
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  async function remove() {
    setState({ status: "saving", error: "" });
    try {
      await api.deleteAlert(alert.id, demo);
      onDeleted();
      setValue("");
      setState({ status: "idle", error: "" });
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  return (
    <form className="alert-form" onSubmit={save} noValidate>
      <div className="alert-form-head">
        <BellIcon />
        <h2>Price alert</h2>
      </div>
      <p className="alert-form-help">
        Email me when any Smith's drops to this price or lower. You'll hear once, then again only if it rises and
        drops back.
      </p>
      <div className="alert-form-row">
        <label htmlFor="target" className="sr-only">Target price in dollars</label>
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
            aria-describedby={state.error ? "target-error" : undefined}
          />
        </div>
        <button className="btn btn-primary" disabled={state.status === "saving"}>
          {state.status === "saving" ? "Saving…" : alert ? "Update target" : "Set target"}
        </button>
      </div>
      {state.status === "error" && <p id="target-error" className="field-error" role="alert">{state.error}</p>}
      {state.status === "saved" && (
        <p className="field-ok" role="status"><CheckIcon width={16} height={16} /> Target saved. Tagvello checks every morning.</p>
      )}
      {alert && state.status !== "saving" && (
        <button type="button" className="link-button" onClick={remove}>Turn off this alert</button>
      )}
    </form>
  );
}

export default function Product() {
  const { id } = useParams();
  const productId = Number(id);
  const demo = useDemo();
  const base = useBase();
  const navigate = useNavigate();
  const [focus, setFocus] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");

  const data = useLoad(async () => {
    const [items, alerts, stores, history, stats] = await Promise.all([
      api.watchlist(demo),
      api.alerts(demo),
      api.stores(productId, demo),
      api.history(productId, demo),
      api.stats(productId, demo),
    ]);
    return {
      item: items.find((i) => i.product_id === productId),
      alert: alerts.find((a) => a.product_id === productId && a.enabled) || null,
      stores,
      history,
      stats,
    };
  }, [productId, demo]);

  const d = data.data;
  const best = d?.stores?.[0];
  const focusId = focus ?? best?.store_id;

  const series = useMemo(() => {
    if (!d) return [];
    const byStore = new Map();
    for (const p of d.history) {
      if (!byStore.has(p.store_id)) byStore.set(p.store_id, { key: p.store_id, label: p.city, points: [] });
      byStore.get(p.store_id).points.push({ t: p.observed_at, price: p.price });
    }
    return [...byStore.values()].map((s) => ({ ...s, emphasis: s.key === focusId }));
  }, [d, focusId]);

  if (data.status === "loading") {
    return (
      <div className="page">
        <div className="product-skeleton" />
      </div>
    );
  }

  if (data.status === "error" && !d) {
    return (
      <div className="page">
        <Link to={base || "/watchlist"} className="back"><ArrowLeft width={16} height={16} /> Watchlist</Link>
        <div className="notice notice-error" role="alert">
          {data.error}
          <button className="btn btn-sm btn-ghost" onClick={data.reload}>Try again</button>
        </div>
      </div>
    );
  }

  const item = d.item;
  const stat = d.stats.find((s) => s.store_id === focusId);
  const target = d.alert?.target_price;
  const atTarget = target && best && Number(best.price) <= Number(target);

  async function removeItem() {
    setRemoving(true);
    try {
      await api.untrack(productId, demo);
      navigate(base || "/watchlist");
    } catch (e) {
      setRemoveError(e.message);
      setRemoving(false);
    }
  }

  return (
    <div className="page">
      <Link to={base || "/watchlist"} className="back"><ArrowLeft width={16} height={16} /> Watchlist</Link>

      <section className="product-hero">
        <Thumb src={item?.image_url} size={132} className="product-thumb" />
        <div className="product-title">
          <h1>{item?.name || "Product"}</h1>
          <p>{[item?.brand, item?.size].filter(Boolean).join(", ")}</p>
        </div>
        <div className="product-best">
          <span className="product-best-label">Best price today</span>
          <strong className="num">{money(best?.price)}</strong>
          <span>
            {best ? storeName(best.city) : "No prices yet"}
            {best?.promo_price && Number(best.promo_price) < Number(best.regular_price) && (
              <>, on sale from <span className="num">{money(best.regular_price)}</span></>
            )}
          </span>
          <span className={`pill ${isStale(best?.observed_at) ? "pill-stale" : atTarget ? "pill-good" : "pill-watch"}`}>
            {atTarget && <span className="pill-dot" />}
            {isStale(best?.observed_at) ? "Price may be out of date" : atTarget ? "At your target" : checkedLabel(best?.observed_at)}
          </span>
        </div>
      </section>

      <div className="product-grid">
        <section className="tray product-chart" aria-labelledby="history-title">
          <div className="tray-head">
            <h2 id="history-title">Price history</h2>
            <div className="segmented store-switch" role="group" aria-label="Highlight a store">
              {d.stores.map((s) => (
                <button key={s.store_id} aria-pressed={s.store_id === focusId} onClick={() => setFocus(s.store_id)}>
                  {s.city}
                </button>
              ))}
            </div>
          </div>
          <div className="sheet product-chart-sheet">
            {series.length ? (
              <PriceLine
                series={series}
                target={target}
                height={280}
                label={`Price history at ${storeName(stat?.city)}${target ? `, with your ${money(target)} target` : ""}`}
              />
            ) : (
              <p className="empty-inline">The first price check runs tomorrow morning. The chart fills in from there.</p>
            )}
            <Verdict stat={stat} />
          </div>
        </section>

        <div className="product-side">
          <section className="tray">
            <div className="sheet">
              <AlertForm
                key={d.alert?.id ?? "none"}
                productId={productId}
                alert={d.alert}
                best={best?.price}
                demo={demo}
                onSaved={(a) => data.setData((x) => ({ ...x, alert: a }))}
                onDeleted={() => data.setData((x) => ({ ...x, alert: null }))}
              />
            </div>
          </section>

          <section className="tray" aria-labelledby="stores-title">
            <div className="tray-head">
              <h2 id="stores-title">Every store, cheapest first</h2>
            </div>
            <ol className="sheet store-list">
              {d.stores.map((s, i) => (
                <li key={s.store_id} className={i === 0 ? "is-best" : ""}>
                  <span>{storeName(s.city)}</span>
                  {s.promo_price && Number(s.promo_price) < Number(s.regular_price) && <span className="pill pill-target">Sale</span>}
                  <span className="num store-list-price">{money(s.price)}</span>
                </li>
              ))}
            </ol>
          </section>

          <button className="btn btn-ghost remove-btn" onClick={removeItem} disabled={removing}>
            <TrashIcon width={16} height={16} /> {removing ? "Removing…" : "Remove from watchlist"}
          </button>
          {removeError && <p className="field-error" role="alert">{removeError}</p>}
        </div>
      </div>
    </div>
  );
}
