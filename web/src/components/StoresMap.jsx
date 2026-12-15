import { useState } from "react";
import { money, storeName } from "../lib/format";

// A simplified map of the Wasatch Front: the lakes, I-15 and the five Smith's
// stores Tagvello checks (online stores are only in the list beside it). Positions come from each city's rough latitude and
// longitude; it's a diagram, not a street map.
const W = 400;
const H = 490;
const xy = (lng, lat) => [(lng + 112.4) * 400, (41.42 - lat) * 375];

const STORES = {
  "North Ogden": xy(-111.96, 41.31),
  "Salt Lake City": xy(-111.88, 40.75),
  "Saratoga Springs": xy(-111.9, 40.36),
  Orem: xy(-111.7, 40.3),
  Provo: xy(-111.66, 40.234),
};

function smooth(points) {
  // closed path through midpoints with quadratic curves
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${mid(points.at(-1), points[0]).join(" ")}`;
  points.forEach((p, i) => {
    const m = mid(p, points[(i + 1) % points.length]);
    d += ` Q${p[0]} ${p[1]} ${m[0]} ${m[1]}`;
  });
  return `${d} Z`;
}

const LAKE = smooth(
  [
    [-111.8, 40.36], [-111.745, 40.33], [-111.742, 40.27], [-111.722, 40.22], [-111.74, 40.16],
    [-111.78, 40.1], [-111.84, 40.06], [-111.9, 40.1], [-111.925, 40.18], [-111.9, 40.27], [-111.86, 40.34],
  ].map(([a, b]) => xy(a, b))
);
const SALT_LAKE = smooth(
  [
    [-112.62, 41.5], [-112.3, 41.36], [-112.22, 41.22], [-112.1, 41.1], [-112.0, 40.98], [-112.06, 40.86],
    [-112.2, 40.75], [-112.35, 40.68], [-112.62, 40.7], [-112.75, 41.1],
  ].map(([a, b]) => xy(a, b))
);
const I15 = [
  [-112.05, 41.44], [-112.01, 41.22], [-111.96, 41.06], [-111.89, 40.94], [-111.915, 40.76], [-111.895, 40.55],
  [-111.91, 40.46], [-111.85, 40.39], [-111.79, 40.36], [-111.725, 40.3], [-111.675, 40.22], [-111.625, 40.1],
].map(([a, b]) => xy(a, b));

// Labels sit left or right of the pin so they don't collide.
const LABEL_SIDE = { "Saratoga Springs": "left" };
const LABEL_DY = { Orem: -14, Provo: 12 };

export default function StoresMap({ stores, productLabel }) {
  const [active, setActive] = useState(stores[0]?.store_id);
  const bestId = stores[0]?.store_id;

  return (
    <div className="stores">
      <div className="stores-map card" aria-hidden="true">
        <svg viewBox={`-60 0 ${W + 120} ${H}`} className="map-svg">
          <path d={LAKE} className="map-lake" />
          <path d={SALT_LAKE} className="map-lake" />
          <text x="-44" y="150" className="map-label">Great Salt Lake</text>
          <text x="150" y="470" textAnchor="middle" className="map-label">Utah Lake</text>
          <polyline points={I15.map((p) => p.join(",")).join(" ")} className="map-road" />
          <g transform={`translate(${I15[5][0] - 40} ${I15[5][1] - 30})`}>
            <rect width="30" height="18" rx="5" className="map-shield" />
            <text x="15" y="13" textAnchor="middle" className="map-shield-text">I-15</text>
          </g>
          {stores.map((s) => {
            const p = STORES[s.city];
            if (!p) return null;
            const on = s.store_id === active;
            const best = s.store_id === bestId;
            const left = LABEL_SIDE[s.city] === "left";
            const wide = 82 + s.city.length * 6.4; // room for the city name and its price on one line
            return (
              <g key={s.store_id} transform={`translate(${p[0]} ${p[1]})`} className={`map-pin ${on ? "is-on" : ""} ${best ? "is-best" : ""}`} onMouseEnter={() => setActive(s.store_id)}>
                <circle r="16" className="map-pin-halo" />
                <circle r="7" className="map-pin-dot" />
                <g transform={`translate(${left ? -14 : 14} ${LABEL_DY[s.city] || 0})`}>
                  <rect x={left ? -wide : 0} y="-16" width={wide} height="32" rx="16" className="map-bubble" />
                  <text x={left ? 14 - wide : 14} y="5" className="map-bubble-city">{s.city}</text>
                  <text x={left ? -14 : wide - 14} y="5" textAnchor="end" className="map-bubble-text">{money(s.price)}</text>
                </g>
              </g>
            );
          })}
        </svg>
        <span className="map-caption">Wasatch Front, simplified</span>
      </div>

      <div className="stores-side">
        <p className="stores-product">
          <strong>{productLabel}</strong>
          <span>This morning at each store. <span className="pill pill-info">Sample prices</span></span>
        </p>
        <ol className="store-cards">
          {stores.map((s, i) => (
            <li
              key={s.store_id}
              className={`store-card ${s.store_id === active ? "is-on" : ""} ${i === 0 ? "is-best" : ""}`}
              onMouseEnter={() => setActive(s.store_id)}
              onFocus={() => setActive(s.store_id)}
              tabIndex={0}
            >
              <span className="store-rank num">{i + 1}</span>
              <span className="store-card-name">
                <strong>{storeName(s)}</strong>
                <span>{i === 0 ? "Lowest price today" : `${money(Number(s.price) - Number(stores[0].price))} more than ${stores[0].city || storeName(stores[0])}`}</span>
              </span>
              <span className="store-card-price num">{money(s.price)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
