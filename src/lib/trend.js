// Average change per month across a dated series.
//
// Last-minus-first is cheaper, but one unusually heavy or light session swings it,
// and the load cards already show that number. This is a least-squares slope, so
// every session has a say and a single odd day barely moves it.

export const MONTH_MS = 30.44 * 86400000; // average calendar month
export const MIN_TREND_POINTS = 3;        // 2 points IS last-minus-first
export const MIN_TREND_DAYS = 21;         // under 3 weeks, "per month" is extrapolation

export function monthlyTrend(points, key = "load") {
  const pts = (points || [])
    .filter((p) => p && Number.isFinite(p.t) && Number.isFinite(Number(p[key])))
    .map((p) => ({ t: p.t, v: Number(p[key]) }))
    .sort((a, b) => a.t - b.t);
  if (pts.length < MIN_TREND_POINTS) return null;

  const spanDays = (pts[pts.length - 1].t - pts[0].t) / 86400000;
  if (spanDays < MIN_TREND_DAYS) return null;

  const t0 = pts[0].t;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const p of pts) {
    const x = (p.t - t0) / MONTH_MS;
    sx += x; sy += p.v; sxx += x * x; sxy += x * p.v;
  }
  const n = pts.length;
  const denom = n * sxx - sx * sx;
  if (!denom) return null; // every session on the same day

  const perMonth = (n * sxy - sx * sy) / denom;
  const mean = sy / n;
  return {
    perMonth,
    pct: mean > 0 ? (perMonth / mean) * 100 : null,
    months: spanDays / 30.44,
    points: n,
  };
}

// "+1,240 lb/mo" / "-12 lb/mo", or null when there is not enough history.
export function trendLabel(trend, unit = "lb") {
  if (!trend) return null;
  const v = Math.round(trend.perMonth);
  if (v === 0) return `flat · 0 ${unit}/mo`;
  return `${v > 0 ? "+" : "-"}${Math.abs(v).toLocaleString()} ${unit}/mo`;
}
