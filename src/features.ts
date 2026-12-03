import type { PriceBar } from "./finance.js";

export const CANDIDATE_FEATURES = [
  "ret1",
  "maGap5",
  "maGap20",
  "maGap50",
  "vol20",
  "rsi14",
  "mom10",
  "volZ20",
  "sentiment"
] as const;

export type FeatureName = (typeof CANDIDATE_FEATURES)[number];

export interface FeatureSet {
  date: string;
  values: Record<FeatureName, number>;
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function std(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) * (x - m))));
}

function rsi(closes: number[], i: number, period = 14): number {
  let gains = 0;
  let losses = 0;
  for (let k = i - period + 1; k <= i; k++) {
    const diff = closes[k] - closes[k - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

export function computeFeatureSets(
  bars: PriceBar[],
  sentimentByDate: Map<string, number>
): FeatureSet[] {
  const closes = bars.map((b) => b.close);
  const volumes = bars.map((b) => b.volume);
  const rets = bars.map((b, i) => (i === 0 ? 0 : b.close / bars[i - 1].close - 1));

  const sortedSentiment = [...sentimentByDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const sentimentAt = (date: string): number => {
    let value = 0;
    for (const [d, s] of sortedSentiment) {
      if (d <= date) value = s;
      else break;
    }
    return value;
  };

  const minIndex = 50;
  const sets: FeatureSet[] = [];
  for (let i = minIndex; i < bars.length; i++) {
    const ma = (p: number) => mean(closes.slice(i - p + 1, i + 1));
    const volWindow = rets.slice(i - 20, i);
    const volWindowVol = volumes.slice(i - 20, i);
    const values: Record<FeatureName, number> = {
      ret1: rets[i],
      maGap5: closes[i] / ma(5) - 1,
      maGap20: closes[i] / ma(20) - 1,
      maGap50: closes[i] / ma(50) - 1,
      vol20: std(volWindow),
      rsi14: rsi(closes, i) / 100,
      mom10: closes[i] / closes[i - 10] - 1,
      volZ20: (() => {
        const m = mean(volWindowVol);
        const s = std(volWindowVol);
        return s === 0 ? 0 : (volumes[i] - m) / s;
      })(),
      sentiment: sentimentAt(bars[i].date)
    };
    sets.push({ date: bars[i].date, values });
  }
  return sets;
}

export function pearson(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  if (dx === 0 || dy === 0) return 0;
  return num / Math.sqrt(dx * dy);
}

export interface TrainingRow {
  features: Record<FeatureName, number>;
  target: number;
}

export function buildTrainingRows(bars: PriceBar[], sets: FeatureSet[]): TrainingRow[] {
  // A feature set at index i pairs with the next bar's return as target.
  const rows: TrainingRow[] = [];
  for (let i = 0; i < sets.length; i++) {
    const barIndex = i + 50;
    if (barIndex + 1 >= bars.length) break;
    rows.push({
      features: sets[i].values,
      target: bars[barIndex + 1].close / bars[barIndex].close - 1
    });
  }
  return rows;
}

export function selectFeatures(rows: TrainingRow[], k = 5): { name: FeatureName; corr: number }[] {
  const scored = CANDIDATE_FEATURES.map((name) => {
    const xs = rows.map((r) => r.features[name]);
    const ys = rows.map((r) => r.target);
    return { name, corr: pearson(xs, ys) };
  });
  return scored.sort((a, b) => Math.abs(b.corr) - Math.abs(a.corr)).slice(0, k);
}
