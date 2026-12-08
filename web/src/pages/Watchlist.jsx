import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import Thumb from "../components/Thumb";
import { PlusIcon, SearchIcon } from "../components/Icons";
import { api } from "../lib/api";
import { checkedLabel, isStale, money, storeName } from "../lib/format";
import useLoad from "../lib/useLoad";

const PENDING_KEY = "tagvello.pendingTrack";

function statusOf(item, target) {
  if (item.best_price == null) return { kind: "stale", text: "No price yet" };
  if (isStale(item.last_checked_at)) return { kind: "stale", text: "Price may be out of date" };
  if (target == null) return { kind: "watch", text: "No target set" };
  const gap = Number(item.best_price) - Number(target);
  if (gap <= 0) return { kind: "good", text: "At your target" };
  return { kind: "watch", text: `${money(gap)} above target` };
}

function AddProduct({ demo, onAdded, inputRef }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState({ status: "idle", results: [], error: "" });
  const [adding, setAdding] = useState(null);

  async function search(e) {
    e.preventDefault();
    if (q.trim().length < 2) {
      setState({ status: "error", results: [], error: "Type at least two letters, like “eggs”." });
      return;
    }
    setState({ status: "loading", results: [], error: "" });
    try {
      setState({ status: "done", results: (await api.search(q.trim(), demo)).slice(0, 6), error: "" });
    } catch (err) {
      setState({ status: "error", results: [], error: err.message });
    }
  }

  async function add(r) {
    setAdding(r.kroger_product_id);
    try {
      await api.track(r.kroger_product_id, demo);
      setState({ status: "idle", results: [], error: "" });
      setQ("");
      onAdded(r.name);
    } catch (err) {
      setState((s) => ({ ...s, status: "error", error: err.message }));
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className="add">
      <form className="add-form" role="search" onSubmit={search}>
        <SearchIcon className="add-icon" />
        <label htmlFor="add-q" className="sr-only">Search Smith's products to add</label>
        <input
          id="add-q"
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Add a product, like eggs"
          autoComplete="off"
        />
        <button className="btn btn-primary btn-sm" disabled={state.status === "loading"}>
          {state.status === "loading" ? "Searching…" : "Search"}
        </button>
      </form>
      {state.status === "error" && <p className="add-msg" role="alert">{state.error}</p>}
      {state.status === "done" && state.results.length === 0 && (
        <p className="add-msg">Smith's has nothing matching “{q}”. Try the product type, like “detergent”.</p>
      )}
      {state.status === "done" && state.results.length > 0 && (
        <ul className="add-results">
          {state.results.map((r) => (
            <li key={r.kroger_product_id}>
              <Thumb src={r.image_url} size={44} />
              <div className="add-name">
                <strong>{r.name}</strong>
                <span>{[r.brand, r.size].filter(Boolean).join(", ")}</span>
              </div>
              <span className="num add-price">{money(r.price)}</span>
              <button className="btn btn-quiet btn-sm" onClick={() => add(r)} disabled={adding === r.kroger_product_id}>
                <PlusIcon width={15} height={15} />
                {adding === r.kroger_product_id ? "Adding…" : "Track"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Watchlist() {
  const demo = useDemo();
  const base = useBase();
  const [filter, setFilter] = useState("all");
  const [toast, setToast] = useState("");
  const addRef = useRef(null);

  const list = useLoad(async () => {
    const [items, alerts] = await Promise.all([api.watchlist(demo), api.alerts(demo)]);
    const targets = Object.fromEntries(alerts.filter((a) => a.enabled).map((a) => [a.product_id, a.target_price]));
    return items.map((it) => ({ ...it, target: targets[it.product_id] ?? null }));
  }, [demo]);

  // Finish a "Track" click that started on the landing page before sign-in.
  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING_KEY);
    if (!pending || demo) return;
    sessionStorage.removeItem(PENDING_KEY);
    api
      .track(pending, false)
      .then(() => {
        setToast("Added to your watchlist. Set a target to get an email.");
        list.reload();
      })
      .catch((e) => setToast(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const items = list.data || [];
  const rows = items
    .map((it) => ({ ...it, status: statusOf(it, it.target) }))
    .filter((it) => filter === "all" || it.status.kind === "good");
  const atTarget = items.filter((it) => statusOf(it, it.target).kind === "good").length;
  const lastChecked = items.map((i) => i.last_checked_at).filter(Boolean).sort().at(-1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Your watchlist</h1>
          <p className="page-sub">
            {list.status === "loading"
              ? "Loading your items…"
              : `${items.length} ${items.length === 1 ? "item" : "items"}, ${atTarget} at your target. ${checkedLabel(lastChecked)}.`}
          </p>
        </div>
      </div>

      <AddProduct
        demo={demo}
        inputRef={addRef}
        onAdded={(name) => {
          setToast(`${name} added. Its first prices are in.`);
          if (!demo) list.reload();
        }}
      />

      {list.status === "error" && (
        <div className="notice notice-error" role="alert">
          {list.error}
          <button className="btn btn-sm btn-ghost" onClick={list.reload}>Try again</button>
        </div>
      )}

      <section className="tray" aria-labelledby="items-title">
        <div className="tray-head">
          <h2 id="items-title">Tracked items</h2>
          <div className="segmented" role="group" aria-label="Filter items">
            <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button>
            <button aria-pressed={filter === "good"} onClick={() => setFilter("good")}>At target</button>
          </div>
        </div>

        <div className="sheet item-list">
          {list.status === "loading" &&
            [0, 1, 2].map((i) => <div key={i} className="item-skeleton" style={{ animationDelay: `${i * 90}ms` }} />)}

          {list.status !== "loading" && items.length === 0 && (
            <div className="empty">
              <h3>Start with one thing you buy every week.</h3>
              <p>Search above to add it. Tagvello records its price at every nearby Smith's from tomorrow morning on.</p>
              <button className="btn btn-primary" onClick={() => addRef.current?.focus()}>Search Smith's</button>
            </div>
          )}

          {list.status !== "loading" && items.length > 0 && rows.length === 0 && (
            <div className="empty">
              <h3>Nothing is at your target yet.</h3>
              <p>You'll get an email the morning one gets there.</p>
            </div>
          )}

          {rows.map((it) => (
            <Link key={it.product_id} to={`${base}/product/${it.product_id}`} className="item">
              <Thumb src={it.image_url} size={56} />
              <div className="item-name">
                <strong>{it.name}</strong>
                <span>{[it.brand, it.size].filter(Boolean).join(", ")}</span>
              </div>
              <div className="item-price">
                <strong className="num">{money(it.best_price)}</strong>
                <span>{it.best_store ? `at ${storeName(it.best_store)}` : "No store yet"}</span>
              </div>
              <div className="item-target">
                <span className="item-label">Target</span>
                <span className="num">{it.target ? money(it.target) : "None"}</span>
              </div>
              <div className="item-status">
                <span className={`pill pill-${it.status.kind}`}>
                  {it.status.kind === "good" && <span className="pill-dot" />}
                  {it.status.text}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className={`toast ${toast ? "is-on" : ""}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
