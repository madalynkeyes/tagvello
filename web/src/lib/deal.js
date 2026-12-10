// "Is this a good price?" for one product at one store.
// The API's /products/{id}/stats decides `recommendation` in SQL. If an older
// API doesn't send it yet, the same rules run here so the UI still works.
import { money, storeName } from "./format";

const MIN_OBS = 3;
const MIN_DAYS = 7;

export function recommendationOf(stat) {
  if (!stat) return null;
  if (stat.recommendation) return stat.recommendation;
  const pct = Number(stat.pct_vs_avg);
  const days = stat.first_seen ? (Date.now() - new Date(stat.first_seen).getTime()) / 864e5 : Infinity;
  if ((stat.n_obs != null && stat.n_obs < MIN_OBS) || days < MIN_DAYS) return "not_enough_data";
  if (stat.is_lowest_30d || pct <= -5) return "buy";
  if (stat.on_sale && pct > -2) return "fake_sale";
  if (pct >= 5) return "wait";
  return "fair";
}

// "since Nov 25" when tracking started inside the 30-day window, else "30-day".
export function windowLabel(stat) {
  const first = stat?.first_seen ? new Date(stat.first_seen) : null;
  if (first && Date.now() - first.getTime() < 30 * 864e5) {
    return { short: `since ${first.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, isPartial: true };
  }
  return { short: "30-day", isPartial: false };
}

const COPY = {
  buy: { kind: "good", label: "Good price", advice: "Buy now" },
  fair: { kind: "watch", label: "Normal price", advice: "Buy if you need it" },
  wait: { kind: "stale", label: "Above usual", advice: "Wait if you can" },
  fake_sale: { kind: "target", label: "Sale, not a deal", advice: "Wait for a real drop" },
  not_enough_data: { kind: "info", label: "Still learning", advice: "Check back in a few days" },
};

// Everything the UI needs: pill kind, short label, advice, and a one-line reason.
export function dealOf(stat) {
  const rec = recommendationOf(stat);
  if (!rec) return null;
  const c = COPY[rec] || COPY.fair;
  const price = money(stat.price);
  const avg = money(stat.avg_30d);
  const where = storeName(stat.city);
  const pct = Math.abs(Number(stat.pct_vs_avg)).toFixed(0);
  const w = windowLabel(stat);
  const since = w.isPartial ? ` ${w.short}` : " in 30 days";

  let reason;
  switch (rec) {
    case "buy":
      reason = stat.is_lowest_30d
        ? `${price} is the lowest Tagvello has recorded at ${where}${since}.`
        : `${price} is ${pct}% below its usual ${avg} at ${where}.`;
      break;
    case "fake_sale":
      reason = `Marked down from ${money(stat.regular_price)}, but ${price} is about what it usually costs at ${where} (average ${avg}).`;
      break;
    case "wait":
      reason = `${price} is ${pct}% above its usual ${avg} at ${where}. It has been as low as ${money(stat.low_30d)}.`;
      break;
    case "not_enough_data":
      reason = `Tagvello has only checked this ${stat.n_obs ?? "a few"} ${stat.n_obs === 1 ? "time" : "times"} at ${where}. A verdict needs about a week of prices.`;
      break;
    default:
      reason = `${price} is close to its usual ${avg} at ${where}.`;
  }
  return { rec, ...c, reason };
}
