import { fetchDailyBars } from "./finance.js";
import { averageSentiment, fetchNews, sentimentByDate, type NewsItem } from "./news.js";
import { sentimentLabel } from "./sentiment.js";
import {
  buildTrainingRows,
  computeFeatureSets,
  selectFeatures,
  type FeatureName
} from "./features.js";
import { contributions, predictReturn, trainRidge, type Contribution, type RidgeModel } from "./model.js";
import { sleep } from "./util.js";

// Representative 10 largest S&P 500 constituents. Swap in the current
// top-10-by-market-cap list if you want the exact ranking.
export const TOP_TICKERS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "JPM", "BRK.B", "XOM"];

export interface TickerSummary {
  symbol: string;
  ok: boolean;
  error?: string;
  lastDate?: string;
  lastClose?: number;
  prevClose?: number;
  predictedClose?: number;
  predictedReturnPct?: number;
  sentimentScore?: number;
  sentimentLabel?: string;
  newsCount?: number;
  r2?: number;
  samples?: number;
  selectedFeatures?: { name: FeatureName; corr: number }[];
  contributions?: Contribution[];
  spark?: number[];
}

export interface TickerDetail extends TickerSummary {
  dates?: string[];
  closes?: number[];
  news?: NewsItem[];
  model?: RidgeModel;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; detail: TickerDetail }>();

export async function computeTicker(symbol: string): Promise<TickerDetail> {
  const cached = cache.get(symbol);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.detail;

  try {
    // Sequential with a small delay: Yahoo/GDELT rate-limit bursts of parallel calls.
    const bars = await fetchDailyBars(symbol);
    await sleep(400);
    const news = await fetchNews(symbol);
    const sets = computeFeatureSets(bars, sentimentByDate(news));
    const rows = buildTrainingRows(bars, sets);
    const selected = selectFeatures(rows, 5);
    const model = trainRidge(rows, selected.map((s) => s.name));

    const latest = sets[sets.length - 1];
    const lastBar = bars[bars.length - 1];
    const prevBar = bars[bars.length - 2];
    const predictedReturn = predictReturn(model, latest.values);
    const predictedClose = lastBar.close * (1 + predictedReturn);
    const score = averageSentiment(news);

    const detail: TickerDetail = {
      symbol,
      ok: true,
      lastDate: lastBar.date,
      lastClose: lastBar.close,
      prevClose: prevBar.close,
      predictedClose,
      predictedReturnPct: predictedReturn * 100,
      sentimentScore: score,
      sentimentLabel: sentimentLabel(score),
      newsCount: news.length,
      r2: model.r2,
      samples: model.samples,
      selectedFeatures: selected,
      contributions: contributions(model, latest.values),
      spark: bars.slice(-60).map((b) => b.close),
      dates: bars.slice(-250).map((b) => b.date),
      closes: bars.slice(-250).map((b) => b.close),
      news: news.slice(0, 12),
      model
    };
    cache.set(symbol, { at: Date.now(), detail });
    return detail;
  } catch (err) {
    const detail: TickerDetail = {
      symbol,
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    };
    cache.set(symbol, { at: Date.now(), detail });
    return detail;
  }
}

export async function computeDashboard(): Promise<TickerSummary[]> {
  return Promise.all(TOP_TICKERS.map((symbol) => computeTicker(symbol)));
}
