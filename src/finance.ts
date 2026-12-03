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
// endpoint that the website itself calls. It is unofficial and may change.
export async function fetchDailyBars(symbol: string, range = "2y"): Promise<PriceBar[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    throw new Error(`Yahoo Finance request failed for ${symbol}: HTTP ${res.status}`);
  }
  const json: any = await res.json();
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
