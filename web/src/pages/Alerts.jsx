import { useState } from "react";
import { Link } from "react-router-dom";
import { useBase, useDemo } from "../components/AppShell";
import Photo from "../components/Photo";
import { tintFor } from "../lib/sample";
import { api } from "../lib/api";
import { money, storeName } from "../lib/format";
import useLoad from "../lib/useLoad";

export default function Alerts() {
  const demo = useDemo();
  const base = useBase();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  const data = useLoad(async () => {
    const [alerts, items] = await Promise.all([api.alerts(demo), api.watchlist(demo)]);
    const byId = Object.fromEntries(items.map((i) => [i.product_id, i]));
    return alerts.filter((a) => a.enabled).map((a) => ({ ...a, item: byId[a.product_id] }));
  }, [demo]);

  async function turnOff(alert) {
    setBusy(alert.id);
    setError("");
    try {
      await api.deleteAlert(alert.id, demo);
      data.setData((list) => list.filter((a) => a.id !== alert.id));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const list = data.data || [];

  return (
    <div className="dash">
      <div className="dash-title">
        <div>
          <h1>Price alerts</h1>
          <p className="muted">
            One email when any Smith's reaches your target, and another only if it rises and drops back.
          </p>
        </div>
      </div>

      {(data.status === "error" || error) && (
        <div className="notice notice-error" role="alert">
          {error || data.error}
          {data.status === "error" && <button className="btn btn-sm btn-ghost" onClick={data.reload}>Try again</button>}
        </div>
      )}

      <section className="panel" aria-label="Your alerts">
        <div className="item-list">
          {data.status === "loading" &&
            [0, 1].map((i) => <div key={i} className="item-skeleton" style={{ animationDelay: `${i * 90}ms` }} />)}

          {data.status !== "loading" && list.length === 0 && (
            <div className="empty">
              <h3>No alerts yet.</h3>
              <p>Open an item on your watchlist and set the price you'd happily pay.</p>
              <Link className="btn btn-primary" to={base || "/dashboard"}>Go to your dashboard</Link>
            </div>
          )}

          {list.map((a) => {
            const best = a.item?.best_price;
            const reached = best != null && Number(best) <= Number(a.target_price);
            return (
              <div className="item alert-row" key={a.id}>
                <Photo src={a.item?.image_url} tint={tintFor(a.product_id)} className="row-photo" iconSize={20} />
                <Link to={`${base}/product/${a.product_id}`} className="item-name">
                  <strong>{a.item?.name || `Product ${a.product_id}`}</strong>
                  <span>{a.item?.best_store ? `Best now: ${money(best)} at ${storeName(a.item.best_store)}` : "Waiting for the first price check"}</span>
                </Link>
                <div className="item-target">
                  <span className="item-label">Target</span>
                  <span className="num">{money(a.target_price)}</span>
                </div>
                <div className="item-status">
                  <span className={`pill ${reached ? "pill-good" : "pill-watch"}`}>
                    {reached && <span className="pill-dot" />}
                    {best == null ? "Waiting for prices" : reached ? "Reached, email sent" : `${money(Number(best) - Number(a.target_price))} to go`}
                  </span>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => turnOff(a)} disabled={busy === a.id}>
                  {busy === a.id ? "Turning off…" : "Turn off"}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
