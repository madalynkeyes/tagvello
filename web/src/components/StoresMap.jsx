import { useState } from "react";
import { money } from "../lib/format";

// A simplified map of Utah County: Utah Lake, I-15 and the five Smith's
// stores Tagvello checks. Positions come from each city's rough latitude and
// longitude; it's a diagram, not a street map.
const W = 400;
const H = 460;
const xy = (lng, lat) => [(lng + 111.95) * 1000, (40.45 - lat) * 1150];

const STORES = {
  Lehi: xy(-111.85, 40.39),
  "American Fork": xy(-111.8, 40.38),
  Orem: xy(-111.7, 40.3),
  Provo: xy(-111.66, 40.234),
  "Spanish Fork": xy(-111.65, 40.11),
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
const I15 = [
  [-111.9, 40.45], [-111.88, 40.42], [-111.8, 40.365], [-111.725, 40.3], [-111.675, 40.22], [-111.635, 40.1], [-111.62, 40.05],
].map(([a, b]) => xy(a, b));

// Labels sit left or right of the pin so they don't collide.
const LABEL_SIDE = { Lehi: "left", "American Fork": "right", Orem: "right", Provo: "right", "Spanish Fork": "right" };
const LABEL_DY = { Lehi: -6, "American Fork": -16, Orem: 0, Provo: 4, "Spanish Fork": 0 };

export default function StoresMap({ stores, productLabel }) {
  const [active, setActive] = useState(stores[0]?.store_id);
  const bestId = stores[0]?.store_id;

  return (
    <div className="stores">
      <div className="stores-map card" aria-hidden="true">
        <svg viewBox={`-60 0 ${W + 120} ${H}`} className="map-svg">
          <path d={LAKE} className="map-lake" />
          <text x="92" y="300" className="map-label">Utah Lake</text>
          <polyline points={I15.map((p) => p.join(",")).join(" ")} className="map-road" />
          <g transform={`translate(${I15[4][0] - 44} ${I15[4][1] - 70})`}>
            <rect width="30" height="18" rx="5" className="map-shield" />
            <text x="15" y="13" textAnchor="middle" className="map-shield-text">I-15</text>
          </g>
          {stores.map((s) => {
            const p = STORES[s.city];
            if (!p) return null;
            const on = s.store_id === active;
            const best = s.store_id === bestId;
            const left = LABEL_SIDE[s.city] === "left";
            return (
              <g key={s.store_id} transform={`translate(${p[0]} ${p[1]})`} className={`map-pin ${on ? "is-on" : ""} ${best ? "is-best" : ""}`} onMouseEnter={() => setActive(s.store_id)}>
                <circle r="16" className="map-pin-halo" />
                <circle r="7" className="map-pin-dot" />
                <g transform={`translate(${left ? -14 : 14} ${LABEL_DY[s.city] || 0})`}>
                  <rect x={left ? -132 : 0} y="-17" width="132" height="34" rx="17" className="map-bubble" />
                  <text x={left ? -118 : 14} y="-1" className="map-bubble-city">{s.city}</text>
                  <text x={left ? -14 : 118} y="11" textAnchor="end" className="map-bubble-text">{money(s.price)}</text>
                </g>
              </g>
            );
          })}
        </svg>
        <span className="map-caption">Utah County, simplified</span>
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
                <strong>{s.city} Smith's</strong>
                <span>{i === 0 ? "Lowest price today" : `${money(Number(s.price) - Number(stores[0].price))} more than ${stores[0].city}`}</span>
              </span>
              <span className="store-card-price num">{money(s.price)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
