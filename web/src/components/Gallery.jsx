import { useMemo, useState } from "react";
import Photo from "./Photo";

// Kroger keeps one photo per side of the package at the same address with a
// different "perspective" (front, back, left, right). The back usually holds
// the Nutrition Facts label. Sides that don't exist simply fail to load and
// are dropped from the strip.
const VIEWS = [
  ["front", "Front"],
  ["back", "Back, often nutrition facts"],
  ["left", "Left side"],
  ["right", "Right side"],
];

function viewsFor(src) {
  if (!src || !/\/product\/images\/[^/]+\/front\//.test(src)) return src ? [["front", "Front", src]] : [];
  return VIEWS.map(([key, label]) => [key, label, src.replace("/front/", `/${key}/`).replace(/\/images\/(small|medium|thumbnail)\//, "/images/large/")]);
}

export default function Gallery({ src, alt, tint }) {
  const views = useMemo(() => viewsFor(src), [src]);
  const [active, setActive] = useState("front");
  const [missing, setMissing] = useState({});
  const shown = views.filter(([key]) => !missing[key]);
  const current = shown.find(([key]) => key === active) || shown[0];

  return (
    <div className="gallery">
      <Photo
        key={current?.[2] || "none"}
        src={current?.[2]}
        alt={current ? `${alt}, ${current[1].toLowerCase()}` : alt}
        tint={tint}
        className="pdp-photo"
        iconSize={72}
      />
      {shown.length > 1 && (
        <div className="gallery-strip" role="group" aria-label="Product photos">
          {shown.map(([key, label, url]) => (
            <button
              key={key}
              type="button"
              className={`gallery-thumb ${current?.[0] === key ? "is-on" : ""}`}
              aria-pressed={current?.[0] === key}
              aria-label={label}
              title={label}
              onClick={() => setActive(key)}
            >
              <img src={url} alt="" loading="lazy" onError={() => setMissing((m) => ({ ...m, [key]: true }))} />
              <span>{key === "back" ? "Back" : label.replace(" side", "")}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
