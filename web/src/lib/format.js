const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const money = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? "—" : usd.format(Number(v)));

export function checkedLabel(iso) {
  if (!iso) return "Not checked yet";
  const d = new Date(iso);
  const hours = (Date.now() - d.getTime()) / 36e5;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  if (hours < 24 && d.getDate() === new Date().getDate()) return `Checked today, ${time}`;
  if (hours < 48) return `Checked yesterday, ${time}`;
  return `Checked ${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

// Daily checks: older than ~36 hours means the worker missed a run.
export const isStale = (iso) => !iso || Date.now() - new Date(iso).getTime() > 36 * 36e5;

export const storeName = (city) => (city ? `${city} Smith's` : "Smith's");
