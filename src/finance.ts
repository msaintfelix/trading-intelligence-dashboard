import { fetchWithRetry } from "./util.js";

export interface PriceBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
}

// Yahoo Finance has no official free REST API; this uses the public chart
// endpoint that the website itself calls. It is unofficial, rate-limited,
// and may change or return plain-text errors.
export async function fetchDailyBars(symbol: string, range = "2y"): Promise<PriceBar[]> {
  // Some share classes (e.g. BRK.B) 404 on the chart endpoint; retry with '-'.
  const candidates = symbol.includes(".") ? [symbol, symbol.replace(/\./g, "-")] : [symbol];
  let lastError = "";
  for (const candidate of candidates) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(candidate)}?range=${range}&interval=1d`;
    const res = await fetchWithRetry(url);
    const text = await res.text();
    if (!res.ok) {
      lastError = `Yahoo Finance request failed for ${candidate}: HTTP ${res.status} ${text.slice(0, 120)}`;
      continue;
    }
    return parseChartJson(candidate, text);
  }
  throw new Error(lastError);
}

function parseChartJson(symbol: string, text: string): PriceBar[] {
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Yahoo Finance returned non-JSON for ${symbol} (likely rate-limited): ${text.slice(0, 120)}`);
  }
  const result = json?.chart?.result?.[0];
  if (!result) {
    const desc = json?.chart?.error?.description ?? "no chart data";
    throw new Error(`Yahoo Finance returned no data for ${symbol}: ${desc}`);
  }
  const timestamps: number[] = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const adjclose: (number | null)[] = result.indicators?.adjclose?.[0]?.adjclose ?? [];
  const bars: PriceBar[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const close = quote.close?.[i];
    if (typeof close !== "number") continue;
    bars.push({
      date: new Date(timestamps[i] * 1000).toISOString().slice(0, 10),
      open: quote.open?.[i] ?? close,
      high: quote.high?.[i] ?? close,
      low: quote.low?.[i] ?? close,
      close,
      adjClose: adjclose[i] ?? close,
      volume: quote.volume?.[i] ?? 0
    });
  }
  if (bars.length < 60) {
    throw new Error(`Not enough history for ${symbol} (${bars.length} bars)`);
  }
  return bars;
}
