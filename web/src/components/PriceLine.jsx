import { useEffect, useId, useMemo, useRef, useState } from "react";
import { money } from "../lib/format";

// A step chart: prices change when a store re-tags, so the line holds flat
// between observations and drops or rises in a step.
//
// series: [{ key, label, points: [{ t: Date|string, price: number }], emphasis: bool }]
export default function PriceLine({
  series,
  target,
  height = 260,
  animate = false,
  duration = 2400,
  showAxis = true,
  label,
  endLabel = false,
  area = false,
  className = "",
}) {
  const id = useId().replace(/:/g, "");
  const wrap = useRef(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const padL = showAxis ? 52 : 8;
  const padR = 16;
  const padT = 22;
  const padB = showAxis ? 30 : 10;

  const geo = useMemo(() => {
    const all = series.flatMap((s) => s.points.map((p) => ({ t: new Date(p.t).getTime(), v: Number(p.price) })));
    if (!all.length) return null;
    const values = all.map((p) => p.v).concat(target ? [Number(target)] : []);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const span = hi - lo || hi * 0.1 || 1;
    lo -= span * 0.18;
    hi += span * 0.14;
    const t0 = Math.min(...all.map((p) => p.t));
    const t1 = Math.max(...all.map((p) => p.t));
    const x = (t) => padL + ((t - t0) / (t1 - t0 || 1)) * (width - padL - padR);
    const y = (v) => padT + (1 - (v - lo) / (hi - lo)) * (height - padT - padB);

    const lines = series.map((s) => {
      const pts = s.points
        .map((p) => ({ t: new Date(p.t).getTime(), v: Number(p.price) }))
        .sort((a, b) => a.t - b.t);
      let d = "";
      pts.forEach((p, i) => {
        if (i === 0) d = `M${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`;
        else d += ` H${x(p.t).toFixed(1)} V${y(p.v).toFixed(1)}`;
      });
      const last = pts.at(-1);
      const first = pts[0];
      const areaD = first ? `${d} V${(height - padB).toFixed(1)} H${x(first.t).toFixed(1)} Z` : "";
      return { ...s, d, areaD, end: last ? { x: x(last.t), y: y(last.v), v: last.v } : null };
    });

    // 3–4 gridlines at round values
    const raw = (hi - lo) / 3;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
    const ticks = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);

    const ty = target ? y(Number(target)) : null;
    const clearTicks = ticks.filter((v) => ty == null || Math.abs(y(v) - ty) > 18);
    return { lines, ticks: clearTicks, y, t0, t1, ty };
  }, [series, target, width, height, padL, padT, padB]);

  if (!geo) return <div ref={wrap} className={className} />;
  const fmtDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const emph = geo.lines.find((l) => l.emphasis) || geo.lines[0];
  const below = target && emph.end && emph.end.v <= Number(target);

  return (
    <div ref={wrap} className={className}>
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={`priceline ${animate ? "is-animated" : ""}`}
      role="img"
      aria-label={label}
      style={{ "--draw": `${duration}ms` }}
    >
      <defs>
        <clipPath id={`clip-${id}`}>
          <rect x="0" y="0" width={width} height={height} className="priceline-reveal" />
        </clipPath>
      </defs>

      {showAxis &&
        geo.ticks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={width - padR} y1={geo.y(v)} y2={geo.y(v)} className="priceline-grid" />
            <text x={padL - 10} y={geo.y(v) + 4} textAnchor="end" className="priceline-tick">
              {money(v).replace(".00", "")}
            </text>
          </g>
        ))}
      {showAxis && (
        <>
          <text x={padL} y={height - 8} className="priceline-tick">{fmtDate(geo.t0)}</text>
          <text x={width - padR} y={height - 8} textAnchor="end" className="priceline-tick">Today</text>
        </>
      )}

      {geo.ty != null && (
        <g className="priceline-target">
          <line x1={padL} x2={width - padR} y1={geo.ty} y2={geo.ty} />
          <text x={padL + 6} y={geo.ty - 8}>Your target {money(target)}</text>
        </g>
      )}

      <g clipPath={animate ? `url(#clip-${id})` : undefined}>
        {geo.lines
          .filter((l) => l !== emph)
          .map((l) => (
            <path key={l.key} d={l.d} className="priceline-other" />
          ))}
        {area && <path d={emph.areaD} className="priceline-area" />}
        <path d={emph.d} className="priceline-main" />
      </g>

      {emph.end && (
        <g className="priceline-end">
          <circle cx={emph.end.x} cy={emph.end.y} r="9" className={below ? "halo good" : "halo"} />
          <circle cx={emph.end.x} cy={emph.end.y} r="4.5" className={below ? "dot good" : "dot"} />
          {endLabel && (
            <text x={emph.end.x - 14} y={emph.end.y + 5} textAnchor="end" className={below ? "end-label good" : "end-label"}>
              {money(emph.end.v)}
            </text>
          )}
        </g>
      )}
    </svg>
    </div>
  );
}
