import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Photo from "./Photo";
import TargetPrompt from "./TargetPrompt";
import { PlusIcon } from "./Icons";
import { useBase } from "./AppShell";
import { api } from "../lib/api";
import { authConfigured } from "../lib/auth";
import { money } from "../lib/format";
import { startTracking } from "../lib/pending";
import { atSmiths, atWalmart, detailPath, lowestPrice, mixStores, resultKey } from "../lib/search";

const PAGE = 12;
const FILTERS = [
  ["all", "All", () => true],
  ["smiths", "Smith's", atSmiths],
  ["walmart", "Walmart", atWalmart],
];

// One line per store that sells it, with the cheaper one standing out.
function Prices({ r }) {
  const lowest = lowestPrice(r);
  const rows = [];
  if (atSmiths(r)) rows.push(["Smith's", r.price, r.promo_price && Number(r.promo_price) < Number(r.regular_price) ? r.regular_price : null]);
  if (atWalmart(r)) rows.push(["Walmart", r.walmart_price, null]);
  const compare = rows.filter(([, price]) => price != null).length > 1;
  return (
    <dl className="search-prices">
      {rows.map(([store, price, was]) => (
        <div key={store} className={compare && Number(price) === lowest ? "is-low" : ""}>
          <dt>{store}</dt>
          <dd className="num">
            {was && <s>{money(was)}</s>}
            {price != null ? (
              money(price)
            ) : store === "Walmart" && r.walmart_url ? (
              // An outside seller has the listing, so there's no price to trust. Same wording as the store boxes.
              <a href={r.walmart_url} target="_blank" rel="noopener noreferrer" aria-label={`See the price of ${r.name} on Walmart.com`}>
                See price<span aria-hidden="true"> ↗</span>
              </a>
            ) : (
              <span className="search-noprice">No price</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function SearchResults({ q, demo, onAdded, onClose }) {
  const base = useBase();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", results: [], error: "" });
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState(null);
  const [prompt, setPrompt] = useState(null); // the result just tracked, asking for a target

  useEffect(() => {
    let live = true;
    setState({ status: "loading", results: [], error: "" });
    setPrompt(null);
    setFilter("all");
    setLimit(PAGE);
    api
      .search(q, demo)
      .then((r) => live && setState({ status: "done", results: mixStores(r), error: "" }))
      .catch((e) => live && setState({ status: "error", results: [], error: e.message }));
    return () => {
      live = false;
    };
  }, [q, demo]);

  async function add(r) {
    setAdding(r.kroger_product_id);
    setState((s) => ({ ...s, error: "" }));
    try {
      const item = await api.track(r.kroger_product_id, demo);
      setPrompt({
        krogerId: r.kroger_product_id,
        name: r.name,
        productId: item?.product_id ?? Number(String(r.kroger_product_id).replace(/^s/, "")),
        best: item?.best_price ?? r.price,
      });
    } catch (e) {
      setState((s) => ({ ...s, error: e.message }));
    } finally {
      setAdding(null);
    }
  }

  const { results } = state;
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([key, , test]) => [key, results.filter(test).length])), [results]);
  const matching = results.filter(FILTERS.find(([key]) => key === filter)[2]);
  const shown = matching.slice(0, limit);
  const liveInDemo = demo && results.some((r) => r.live);

  function action(r) {
    if (prompt && prompt.krogerId === r.kroger_product_id) {
      return <TargetPrompt item={prompt} demo={demo} onDone={(target) => onAdded(prompt.name, target)} />;
    }
    // Tracking starts from a Smith's product, so Walmart-only finds link to Walmart for now.
    if (!atSmiths(r)) {
      return (
        <a className="btn btn-white btn-sm" href={r.walmart_url} target="_blank" rel="noopener noreferrer">
          <span>View at Walmart<span aria-hidden="true"> ↗</span></span>
        </a>
      );
    }
    if (demo && r.live) {
      return authConfigured ? (
        <button className="btn btn-primary btn-sm" onClick={() => startTracking(navigate, r.kroger_product_id)}>Sign in to track</button>
      ) : (
        <span className="muted small search-note">Sign-in isn't set up here</span>
      );
    }
    return (
      <button
        className="btn btn-primary btn-sm"
        onClick={() => add(r)}
        disabled={adding === r.kroger_product_id || Boolean(prompt)}
        aria-label={`Track ${r.name}`}
      >
        <PlusIcon width={15} height={15} /> {adding === r.kroger_product_id ? "Adding…" : "Track"}
      </button>
    );
  }

  return (
    <section className="panel search-panel" aria-labelledby="search-title">
      <div className="panel-head search-head">
        <h2 id="search-title">Results for “{q}”</h2>
        <div className="search-head-right">
          {liveInDemo && <span className="pill pill-good"><span className="pill-dot" />Live prices</span>}
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
      </div>

      {state.status === "loading" && (
        <div className="search-row" role="status" aria-label="Searching Smith's and Walmart">
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton search-skel" />)}
        </div>
      )}
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      {state.status === "done" && results.length === 0 && (
        <p className="muted">Nothing at Smith's or Walmart matches “{q}”. Try the product type, like “chips”.</p>
      )}

      {results.length > 0 && (
        <>
          {counts.walmart > 0 && counts.smiths > 0 && (
            <div className="segmented search-filter" role="group" aria-label="Filter results by store">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={filter === key}
                  onClick={() => {
                    setFilter(key);
                    setLimit(PAGE);
                  }}
                >
                  {label} {counts[key]}
                </button>
              ))}
            </div>
          )}
          <div className="search-row">
            {shown.map((r) => (
              <article key={resultKey(r)} className="search-card">
                <Link to={detailPath(base, r)} state={{ result: r, q }} className="search-card-link">
                  <Photo src={r.image_url} className="search-photo" />
                  <strong>{r.name}</strong>
                </Link>
                {r.size && <span className="muted">{r.size}</span>}
                <Prices r={r} />
                {action(r)}
              </article>
            ))}
          </div>
          {matching.length > limit && (
            <button className="btn btn-ghost search-more" onClick={() => setLimit(matching.length)}>
              Show {matching.length - limit} more
            </button>
          )}
          {results.some((r) => !r.kroger_product_id?.startsWith("s")) && (
            <p className="muted small search-foot">Smith's prices are from the Provo store. Open an item to see every store.</p>
          )}
        </>
      )}
    </section>
  );
}
