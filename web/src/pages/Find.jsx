import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import DealVerdict from "../components/DealVerdict";
import { ArrowLeft, PlusIcon } from "../components/Icons";
import Photo from "../components/Photo";
import PriceLine from "../components/PriceLine";
import StorePills from "../components/StorePills";
import TargetPrompt from "../components/TargetPrompt";
import { api } from "../lib/api";
import { authConfigured } from "../lib/auth";
import { dealOf } from "../lib/deal";
import { money, storeName } from "../lib/format";
import { startTracking } from "../lib/pending";
import { lookupFromResult } from "../lib/search";
import useLoad from "../lib/useLoad";

// Details for a search result that isn't on the visitor's list yet: live prices at every
// store, plus the price history when Tagvello already tracks it for someone.
export default function Find() {
  const [params] = useSearchParams();
  const kroger = params.get("kroger");
  const walmart = params.get("walmart");
  // A new product starts with a clean page (selected store, tracking state).
  return <FindProduct key={`${kroger}-${walmart}`} kroger={kroger} walmart={walmart} />;
}

function FindProduct({ kroger, walmart }) {
  const { state } = useLocation();
  const demo = useDemo();
  const base = useBase();
  const navigate = useNavigate();
  const result = state?.result;
  const home = demo ? "/demo" : "/dashboard";
  const back = state?.q ? `${home}?q=${encodeURIComponent(state.q)}` : home;

  const [focus, setFocus] = useState(null);
  const [tracked, setTracked] = useState(null);
  const [tracking, setTracking] = useState({ busy: false, error: "" });

  const data = useLoad(async () => {
    const stores = await api.allStores(false).catch(() => []);
    let found;
    let partial = false;
    try {
      found = await api.lookup({ kroger, walmart });
    } catch (e) {
      if (!result) throw e;
      found = lookupFromResult(result, stores); // still useful: the prices search already found
      partial = true;
    }
    const id = found.product_id;
    const [history, stats, mine] = await Promise.all([
      id ? api.history(id, false).catch(() => []) : [],
      id ? api.stats(id, false).catch(() => []) : [],
      id && !demo ? api.watchlist(false).catch(() => []) : [],
    ]);
    return { ...found, partial, history, stats, onList: mine.some((i) => i.product_id === id) };
  }, [kroger, walmart, demo]);

  // Show what the search card already knew right away, then fill in the other stores.
  const d = data.data || (result ? { ...lookupFromResult(result), history: [], stats: [] } : null);
  const checking = data.status === "loading";
  const priced = (d?.stores || []).filter((s) => s.price != null);
  const store = priced.find((s) => s.store_id === focus) || priced[0];
  const stat = d?.stats.find((s) => s.store_id === store?.store_id);
  const deal = dealOf(stat);
  const onSale = store?.promo_price && Number(store.promo_price) < Number(store.regular_price);
  const walmartUrl = d?.stores.find((s) => s.is_online)?.url;

  const series = useMemo(() => {
    const points = (data.data?.history || [])
      .filter((p) => p.store_id === store?.store_id)
      .map((p) => ({ t: p.observed_at, price: p.price }));
    return points.length > 1 ? [{ key: store.store_id, points, emphasis: true }] : [];
  }, [data.data, store]);

  const backLink = (
    <Link to={back} className="back">
      <ArrowLeft width={16} height={16} /> {state?.q ? "Back to results" : "Dashboard"}
    </Link>
  );

  if (!d) {
    return (
      <div className="pdp">
        {backLink}
        {checking ? (
          <div className="pdp-top">
            <div className="skeleton" style={{ height: 480 }} />
            <div className="skeleton" style={{ height: 480 }} />
          </div>
        ) : (
          <div className="notice notice-error" role="alert">
            {data.error || "We couldn't find that product."}
            <button className="btn btn-sm btn-ghost" onClick={data.reload}>Try again</button>
          </div>
        )}
      </div>
    );
  }

  async function track() {
    setTracking({ busy: true, error: "" });
    try {
      const item = await api.track(d.kroger_product_id, false);
      setTracked({ productId: item.product_id, name: d.name, best: item.best_price ?? store?.price });
      setTracking({ busy: false, error: "" });
    } catch (e) {
      setTracking({ busy: false, error: e.message });
    }
  }

  let action;
  if (tracked) {
    action = <TargetPrompt item={tracked} demo={false} onDone={() => navigate(`/product/${tracked.productId}`)} />;
  } else if (d.onList) {
    action = <Link className="btn btn-primary btn-lg" to={`${base}/product/${d.product_id}`}>On your list. View it</Link>;
  } else if (!d.kroger_product_id) {
    action = (
      <>
        {walmartUrl && (
          <a className="btn btn-primary btn-lg" href={walmartUrl} target="_blank" rel="noopener noreferrer">
            <span>View at Walmart<span aria-hidden="true"> ↗</span></span>
          </a>
        )}
        <p className="muted small">Tagvello can track items that Smith's carries. This one is only at Walmart.</p>
      </>
    );
  } else if (demo) {
    action = authConfigured ? (
      <button className="btn btn-accent btn-lg" onClick={() => startTracking(navigate, d.kroger_product_id)}>Sign in to track</button>
    ) : (
      <p className="muted small">Sign-in isn't set up here.</p>
    );
  } else {
    action = (
      <button className="btn btn-accent btn-lg" onClick={track} disabled={tracking.busy}>
        <PlusIcon width={18} height={18} /> {tracking.busy ? "Adding to your list…" : "Track this price"}
      </button>
    );
  }

  return (
    <div className="pdp">
      {backLink}
      <div className="pdp-top">
        <section className="pdp-media find-media" aria-label="Product photo">
          <Photo src={d.image_url} alt={d.name} className="pdp-photo" iconSize={72} />
        </section>

        <section className="pdp-details" aria-labelledby="find-title">
          <p className="pdp-brand">{[d.brand, d.size].filter(Boolean).join(", ")}</p>
          <h1 id="find-title">{d.name}</h1>

          <div className="pdp-price">
            <strong className="num">{store ? money(store.price) : "No price"}</strong>
            {onSale && <s className="num">{money(store.regular_price)}</s>}
          </div>
          <p className="muted">
            {store ? `${storeName(store)}, live price` : checking ? "Checking prices…" : "No store has a price for this right now."}
            {store?.url && (
              <>
                {" · "}
                <a className="store-link" href={store.url} target="_blank" rel="noopener noreferrer">
                  {store.is_online ? `View on ${storeName(store)}` : `View at ${store.retailer}`}
                  <span aria-hidden="true"> ↗</span>
                </a>
              </>
            )}
          </p>
          {store?.is_online && (
            <p className="muted small online-note">Walmart's own online price. Prices at your local Walmart can be different.</p>
          )}

          {deal && <DealVerdict deal={deal} />}

          <div className="detail-group">
            <span className="detail-label" id="find-store-label">Store</span>
            <StorePills stores={d.stores} selected={store?.store_id} onSelect={setFocus} labelId="find-store-label" />
            {checking && <p className="muted small" role="status">Checking every store…</p>}
            {d.partial && (
              <p className="muted small">
                Couldn't check every store just now.{" "}
                <button className="link-btn" onClick={data.reload}>Try again</button>
              </p>
            )}
          </div>

          <div className="detail-group find-action">
            {action}
            {tracking.error && <p className="field-error" role="alert">{tracking.error}</p>}
            {d.kroger_product_id && !tracked && !d.onList && (
              <p className="muted small">Tagvello will check every store each morning and can email you when the price drops.</p>
            )}
          </div>
        </section>
      </div>

      {series.length > 0 && (
        <section className="panel pdp-history" aria-labelledby="find-history-title">
          <div className="panel-head">
            <h2 id="find-history-title">Price history</h2>
            <span className="muted">{storeName(store)}. Pick another store above to compare.</span>
          </div>
          <PriceLine series={series} height={260} endLabel area label={`Price history at ${storeName(store)}`} />
        </section>
      )}
    </div>
  );
}
