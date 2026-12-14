import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import Photo from "../components/Photo";
import { CheckIcon, PlusIcon } from "../components/Icons";
import NotifyToggle from "../components/NotifyToggle";
import { api } from "../lib/api";
import { authConfigured, signIn } from "../lib/auth";
import { bestStoreName, checkedLabel, isStale, money } from "../lib/format";
import { tintFor } from "../lib/sample";
import { dealOf, windowLabel } from "../lib/deal";
import useLoad from "../lib/useLoad";

const PENDING_KEY = "tagvello.pendingTrack";

function statusOf(item) {
  if (item.best_price == null) return { kind: "stale", text: "No price yet" };
  if (isStale(item.last_checked_at)) return { kind: "stale", text: "May be out of date" };
  if (item.target == null) return { kind: "watch", text: "No target" };
  const gap = Number(item.best_price) - Number(item.target);
  if (gap <= 0) return { kind: "target", text: "At your target" };
  return { kind: "watch", text: `${money(gap)} to go` };
}

// After Track: offer to set a target right away, so it isn't forgotten. Skip is fine.
function TargetPrompt({ item, demo, onDone }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState({ status: "idle", error: "" });
  const suggested = item.best ? (Number(item.best) * 0.9).toFixed(2) : "";

  async function save(e) {
    e.preventDefault();
    const n = Number(value || suggested);
    if (!n || Number.isNaN(n) || n <= 0) {
      setState({ status: "error", error: "Enter a price above $0." });
      return;
    }
    setState({ status: "saving", error: "" });
    try {
      await api.setAlert(item.productId, n, demo);
      onDone(n);
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  return (
    <form className="target-prompt" onSubmit={save} noValidate>
      <span className="target-prompt-added"><CheckIcon width={14} height={14} /> Tracking</span>
      <label htmlFor={`tp-${item.productId}`}>Email me when it drops to</label>
      <div className="money-input money-input-sm">
        <span aria-hidden="true">$</span>
        <input
          id={`tp-${item.productId}`}
          inputMode="decimal"
          autoFocus
          value={value}
          placeholder={suggested || "3.49"}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
          aria-invalid={state.status === "error"}
        />
      </div>
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      <div className="target-prompt-actions">
        <button className="btn btn-accent btn-sm" disabled={state.status === "saving"}>
          {state.status === "saving" ? "Saving…" : "Set target"}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDone(null)} disabled={state.status === "saving"}>
          Skip
        </button>
      </div>
    </form>
  );
}

function SearchResults({ q, demo, onAdded, onClose }) {
  const [state, setState] = useState({ status: "loading", results: [], error: "" });
  const [adding, setAdding] = useState(null);
  const [prompt, setPrompt] = useState(null); // the result just tracked, asking for a target

  useEffect(() => {
    let live = true;
    setState({ status: "loading", results: [], error: "" });
    setPrompt(null);
    api
      .search(q, demo)
      .then((r) => live && setState({ status: "done", results: r.slice(0, 6), error: "" }))
      .catch((e) => live && setState({ status: "error", results: [], error: e.message }));
    return () => {
      live = false;
    };
  }, [q, demo]);

  async function add(r) {
    setAdding(r.kroger_product_id);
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

  // Demo visitors can search live prices; tracking one means signing in first.
  function signInToTrack(r) {
    sessionStorage.setItem(PENDING_KEY, r.kroger_product_id);
    signIn("/dashboard");
  }

  const liveInDemo = demo && state.results.some((r) => r.live);

  return (
    <section className="panel search-panel" aria-labelledby="search-title">
      <div className="panel-head">
        <h2 id="search-title">Results for “{q}”</h2>
        <div className="search-head-right">
          {liveInDemo && <span className="pill pill-good"><span className="pill-dot" />Live Smith's prices</span>}
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
      </div>
      {state.status === "loading" && <div className="search-row">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton search-skel" />)}</div>}
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      {state.status === "done" && state.results.length === 0 && <p className="muted">Smith's has nothing matching “{q}”. Try the product type, like “chips”.</p>}
      {state.status === "done" && state.results.length > 0 && (
        <div className="search-row">
          {state.results.map((r) => (
            <div key={r.kroger_product_id} className="search-card">
              <Photo src={r.image_url} className="search-photo" />
              <strong>{r.name}</strong>
              <span className="muted num">{[r.size, money(r.price)].filter(Boolean).join(", ")}</span>
              {prompt?.krogerId === r.kroger_product_id ? (
                <TargetPrompt item={prompt} demo={demo} onDone={(target) => onAdded(prompt.name, target)} />
              ) : demo && r.live ? (
                authConfigured ? (
                  <button className="btn btn-primary btn-sm" onClick={() => signInToTrack(r)}>
                    Sign in to track
                  </button>
                ) : (
                  <span className="muted small search-note">Sign-in isn't set up here</span>
                )
              ) : (
                <button className="btn btn-primary btn-sm" onClick={() => add(r)} disabled={adding === r.kroger_product_id || Boolean(prompt)}>
                  <PlusIcon width={15} height={15} /> {adding === r.kroger_product_id ? "Adding…" : "Track"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// Column chart: how far today's best price is below each item's usual price.
// The 5 biggest drops below usual. A ranked list stays readable at any list size,
// unlike one column per product.
function TopDeals({ items, base }) {
  const ranked = items
    .filter((i) => i.pct != null && i.pct < 0 && !["not_enough_data", "fake_sale"].includes(i.deal?.rec))
    .sort((a, b) => a.pct - b.pct);
  const top = ranked.slice(0, 5);
  const learning = items.filter((i) => i.deal?.rec === "not_enough_data").length;
  const max = Math.max(...top.map((i) => -i.pct), 1);

  if (!top.length) {
    return (
      <p className="deals-empty muted">
        Nothing is below its usual price right now.
        {learning > 0 && <> {learning} {learning === 1 ? "item is" : "items are"} still building a price history.</>}
      </p>
    );
  }
  return (
    <div className="deals">
      <ol className="deals-list">
        {top.map((it, i) => (
          <li key={it.product_id}>
            <Link to={`${base}/product/${it.product_id}`} className="deal-row">
              <span className="deal-rank num" aria-hidden="true">{i + 1}</span>
              <Photo src={it.image_url} alt="" tint={tintFor(it.product_id)} className="deal-thumb" iconSize={14} />
              <span className="deal-main">
                <span className="deal-name">{it.name.replace(/^Kroger /, "")}</span>
                <span className="deal-bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(8, (-it.pct / max) * 100)}%` }} />
                </span>
              </span>
              <span className="deal-nums">
                <strong className="num">{money(it.best_price)}</strong>
                <span className="num">{Math.abs(it.pct).toFixed(0)}% below</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {(ranked.length > 5 || learning > 0) && (
        <p className="deals-foot muted">
          {ranked.length > 5 && <>{ranked.length - 5} more below usual. </>}
          {learning > 0 && <>{learning} still building a price history.</>}
        </p>
      )}
    </div>
  );
}

export default function Dashboard() {
  const demo = useDemo();
  const base = useBase();
  const [params, setParams] = useSearchParams();
  const q = params.get("q");
  const [filter, setFilter] = useState("all");
  const [toast, setToast] = useState("");

  const data = useLoad(async () => {
    // 3 calls total, however long the list is: watchlist, alerts, and every verdict in one batch.
    const [items, alerts, allStats] = await Promise.all([api.watchlist(demo), api.alerts(demo), api.watchlistStats(demo)]);
    const byProduct = Object.fromEntries(alerts.map((a) => [a.product_id, a]));
    const statsFor = (id) => allStats.filter((x) => x.product_id === id);
    return items.map((it) => {
      const rows = statsFor(it.product_id);
      const s =
        rows.find((x) => (it.best_store_name ? x.store_name === it.best_store_name : x.city === it.best_store)) || rows[0];
      return {
        ...it,
        target: byProduct[it.product_id]?.target_price ?? null,
        alertId: byProduct[it.product_id]?.id ?? null,
        notify: byProduct[it.product_id]?.enabled ?? false,
        pct: s ? Number(s.pct_vs_avg) : null,
        avg: s ? Number(s.avg_30d) : null,
        lowest: s?.is_lowest_30d ?? false,
        deal: dealOf(s),
        window: windowLabel(s),
      };
    });
  }, [demo]);

  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING_KEY);
    if (!pending || demo) return;
    sessionStorage.removeItem(PENDING_KEY);
    api.track(pending, false).then(() => {
      setToast("Added to your list. Set a target to get an email.");
      data.reload();
    }).catch((e) => setToast(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const items = useMemo(() => (data.data || []).map((it) => ({ ...it, status: statusOf(it) })), [data.data]);
  const featured = items.filter((i) => i.pct != null).sort((a, b) => a.pct - b.pct)[0];
  const atTarget = items.filter((i) => i.status.kind === "target");
  const watching = items.filter((i) => i.status.kind === "watch" && i.target != null);
  const noTarget = items.filter((i) => i.target == null);
  const savings = items.reduce((sum, i) => sum + (i.avg && i.best_price ? Math.max(0, i.avg - Number(i.best_price)) : 0), 0);
  const lastChecked = items.map((i) => i.last_checked_at).filter(Boolean).sort().at(-1);
  const shown = { all: items, good: atTarget, watch: watching, none: noTarget }[filter] || items;
  const [busyAlert, setBusyAlert] = useState(null);

  async function toggleNotify(it) {
    const next = !it.notify;
    setBusyAlert(it.alertId);
    data.setData((list) => list.map((x) => (x.product_id === it.product_id ? { ...x, notify: next } : x)));
    try {
      await api.setNotify(it.alertId, next, demo);
      setToast(next ? `Emails on for ${it.name.replace(/^Kroger /, "")}.` : `Emails off for ${it.name.replace(/^Kroger /, "")}. Your target is kept.`);
    } catch (e) {
      data.setData((list) => list.map((x) => (x.product_id === it.product_id ? { ...x, notify: !next } : x)));
      setToast(e.message);
    } finally {
      setBusyAlert(null);
    }
  }

  if (data.status === "loading") {
    return (
      <div className="dash">
        <div className="dash-top">
          <div className="skeleton" style={{ height: 340 }} />
          <div className="skeleton" style={{ height: 340 }} />
        </div>
        <div className="skeleton" style={{ height: 300 }} />
      </div>
    );
  }

  return (
    <div className="dash">
      <div className="dash-title">
        <h1>Your groceries</h1>
        <p className="muted">{checkedLabel(lastChecked)} at every store you follow.</p>
      </div>

      {q && (
        <SearchResults
          q={q}
          demo={demo}
          onClose={() => setParams({})}
          onAdded={(name, target) => {
            const short = name.replace(/^Kroger /, "");
            setToast(target ? `${short} added. You'll get an email at ${money(target)}.` : `${short} added. You can set a target on its page anytime.`);
            setParams({});
            if (!demo) data.reload();
          }}
        />
      )}

      {data.status === "error" && (
        <div className="notice notice-error" role="alert">
          {data.error}
          <button className="btn btn-sm btn-ghost" onClick={data.reload}>Try again</button>
        </div>
      )}

      {items.length === 0 && data.status !== "error" ? (
        <section className="panel empty-hero">
          <h2>Start with one thing you buy every week.</h2>
          <p className="muted">Search Smith's in the bar at the top. Tagvello records its price at every nearby store from tomorrow morning on.</p>
        </section>
      ) : (
        <>
          <div className="dash-top">
            {featured && (
              <section className="feature" aria-labelledby="feature-title">
                <div className="feature-copy">
                  <span className="pill pill-dark">Best deal on your list</span>
                  <h2 id="feature-title">{featured.name.replace(/^Kroger /, "")}</h2>
                  <div className="feature-price">
                    <strong className="num">{money(featured.best_price)}</strong>
                    <span>
                      at {bestStoreName(featured)}
                      {featured.pct < 0 && <>, <span className="num">{Math.abs(featured.pct).toFixed(0)}%</span> below usual</>}
                    </span>
                  </div>
                  <div className="feature-actions">
                    <Link className="btn btn-primary" to={`${base}/product/${featured.product_id}`}>View details</Link>
                    {featured.lowest && <span className="pill pill-good"><span className="pill-dot" />Lowest {featured.window.isPartial ? featured.window.short : "in 30 days"}</span>}
                  </div>
                </div>
                <div className="feature-art">
                  <span className="feature-ring" aria-hidden="true" />
                  <Photo src={featured.image_url} alt={featured.name} tint="#fff" className="feature-photo" iconSize={56} />
                </div>
              </section>
            )}

            <section className="panel tracker" aria-labelledby="tracker-title">
              <div className="panel-head">
                <h2 id="tracker-title">Top deals on your list</h2>
                <span className="muted">vs. usual price</span>
              </div>
              <div className="tracker-body">
                <div className="tracker-big">
                  <strong className="num">{money(savings)}</strong>
                  <p className="muted">less than usual if you bought your whole list at today's best prices.</p>
                </div>
                <TopDeals items={items} base={base} />
              </div>
            </section>
          </div>

          <div className="dash-main">
            <section aria-labelledby="products-title">
              <div className="section-head">
                <h2 id="products-title">Your products</h2>
                <div className="segmented" role="group" aria-label="Filter products">
                  <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All {items.length}</button>
                  <button aria-pressed={filter === "good"} onClick={() => setFilter("good")}>At target {atTarget.length}</button>
                  {(filter === "watch" || filter === "none") && (
                    <button aria-pressed="true" onClick={() => setFilter("all")}>
                      {filter === "watch" ? "Above target" : "No target"} {shown.length} ×
                    </button>
                  )}
                </div>
              </div>
              {shown.length === 0 ? (
                <p className="panel muted empty-inline">{filter === "none" ? "Every item has a target." : "Nothing here yet. You'll get an email the morning an item reaches your target."}</p>
              ) : (
                <div className="product-grid-cards">
                  {shown.map((it) => (
                    <article key={it.product_id} className="pcard">
                      <div className="pcard-media">
                        <Photo src={it.image_url} alt={it.name} tint={tintFor(it.product_id)} className="pcard-photo" iconSize={40} />
                        <span className={`pill pill-${it.status.kind} pcard-status`}>
                          {it.status.kind === "target" && <span className="pill-dot" />}
                          {it.status.text}
                        </span>
                        <Link to={`${base}/product/${it.product_id}`} className="btn btn-white pcard-cta">
                          View details
                        </Link>
                      </div>
                      <div className="pcard-body">
                        <Link to={`${base}/product/${it.product_id}`} className="pcard-name">{it.name}</Link>
                        <div className="pcard-row">
                          <strong className="num">{money(it.best_price)}</strong>
                          <span className="muted" title={bestStoreName(it) || undefined}>{it.best_store || bestStoreName(it) || "No store yet"}</span>
                        </div>
                        {it.deal && (
                          <span className={`pcard-deal deal-${it.deal.kind}`} title={`${it.deal.advice}. ${it.deal.reason}`}>
                            {it.deal.label}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <aside className="dash-side">
              <section className="panel glance" aria-labelledby="glance-title">
                <h2 id="glance-title" className="sr-only">Your list at a glance</h2>
                <p className="glance-big">
                  <strong className="num">{atTarget.length}</strong>
                  <span>of {items.length} items are at your target price</span>
                </p>
                <div className="glance-bar" aria-hidden="true">
                  {atTarget.length > 0 && <span className="seg-good" style={{ flex: atTarget.length }} />}
                  {watching.length > 0 && <span className="seg-watch" style={{ flex: watching.length }} />}
                  {noTarget.length > 0 && <span className="seg-none" style={{ flex: noTarget.length }} />}
                </div>
                <ul className="glance-legend">
                  {[
                    ["good", "At target", "Good time to buy", atTarget.length],
                    ["watch", "Above target", "Waiting for a drop", watching.length],
                    ["none", "No target set", "Set one to get emails", noTarget.length],
                  ].map(([key, label, hint, n]) => (
                    <li key={key}>
                      <button className={`glance-row ${filter === key ? "is-on" : ""}`} onClick={() => setFilter(filter === key ? "all" : key)} aria-pressed={filter === key}>
                        <span className={`glance-dot dot-${key}`} />
                        <span className="glance-text">
                          <strong>{label}</strong>
                          <span>{hint}</span>
                        </span>
                        <span className="num glance-n">{n}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="panel" aria-labelledby="alerts-title">
                <div className="panel-head">
                  <h2 id="alerts-title">Price alerts</h2>
                  <Link to={`${base}/alerts`} className="see-all">See all</Link>
                </div>
                <ul className="mini-alerts">
                  {items.filter((i) => i.alertId).slice(0, 5).map((it) => (
                    <li key={it.product_id} className={it.notify ? "" : "is-off"}>
                      <NotifyToggle on={it.notify} busy={busyAlert === it.alertId} onToggle={() => toggleNotify(it)} label={it.name} />
                      <Link to={`${base}/product/${it.product_id}`}>{it.name.replace(/^Kroger /, "")}</Link>
                      <span className="num muted">{money(it.target)}</span>
                    </li>
                  ))}
                </ul>
                {noTarget.length > 0 && (
                  <p className="mini-hint muted">{noTarget.length} {noTarget.length === 1 ? "item has" : "items have"} no target yet.</p>
                )}
              </section>
            </aside>
          </div>
        </>
      )}

      <div className={`toast ${toast ? "is-on" : ""}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
