import { useState } from "react";
import { CheckIcon, PlusIcon } from "./Icons";
import Photo from "./Photo";
import { api } from "../lib/api";

// Everyday items Tagvello has checked since November, so a brand-new list shows
// real price history and verdicts right away instead of "still learning".
const img = (id) => `https://www.kroger.com/product/images/large/front/${id}`;
const STARTERS = [
  { id: "0007870001624", name: "Grandma Sycamore's White Bread", tint: "#f6ead3" },
  { id: "0001111089301", name: "Kroger Salted Butter Sticks", tint: "#f8ecc6" },
  { id: "0001111085428", name: "Kroger Large White Eggs", tint: "#e3ecf8" },
  { id: "0001111040138", name: "Smith's Whole Milk, Gallon", tint: "#f6ded6" },
  { id: "0001111050158", name: "Kroger Shredded Sharp Cheddar", tint: "#f9ddd0" },
  { id: "0001600012254", name: "Cinnamon Toast Crunch", tint: "#f4dbe3" },
];

// First visit: one-click items for an empty list. It stays open while items are being
// added (onDone loads the dashboard), so someone can pick several.
export default function StarterItems({ onDone }) {
  const [added, setAdded] = useState(() => new Set());
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const left = STARTERS.filter((s) => !added.has(s.id));

  // One at a time: each add checks live prices, and the API has few workers.
  async function add(list) {
    setError("");
    for (const s of list) {
      setBusy(s.id);
      try {
        await api.track(s.id, false);
        setAdded((prev) => new Set(prev).add(s.id));
      } catch (e) {
        setError(`Couldn't add ${s.name}. ${e.message}`);
        break;
      }
    }
    setBusy(null);
  }

  return (
    <section className="panel starter" aria-labelledby="starter-title">
      <div className="starter-head">
        <h2 id="starter-title">Start your list.</h2>
        <p className="muted">
          Pick a few everyday items. Tagvello has tracked these for weeks, so you'll see real price history right away. Or
          search for anything in the bar at the top.
        </p>
      </div>
      <ul className="starter-grid">
        {STARTERS.map((s) => {
          const done = added.has(s.id);
          return (
            <li key={s.id} className="search-card">
              <Photo src={img(s.id)} tint={s.tint} className="search-photo" />
              <strong>{s.name}</strong>
              <button
                className={`btn btn-sm ${done ? "btn-white starter-done" : "btn-primary"}`}
                onClick={() => add([s])}
                disabled={done || busy !== null}
                aria-label={done ? `${s.name} added` : `Add ${s.name}`}
              >
                {done ? <CheckIcon width={15} height={15} /> : <PlusIcon width={15} height={15} />}
                {done ? "Added" : busy === s.id ? "Adding…" : "Add"}
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="starter-actions">
        {left.length > 0 && (
          <button className={`btn ${added.size ? "btn-ghost" : "btn-accent"}`} onClick={() => add(left)} disabled={busy !== null}>
            {busy ? "Adding…" : added.size ? `Add the other ${left.length}` : `Add all ${left.length}`}
          </button>
        )}
        {added.size > 0 && (
          <button className="btn btn-accent" onClick={onDone} disabled={busy !== null}>See my dashboard</button>
        )}
        <span className="sr-only" role="status">{added.size ? `${added.size} of ${STARTERS.length} added` : ""}</span>
      </div>
    </section>
  );
}
