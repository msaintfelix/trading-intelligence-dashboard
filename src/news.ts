import { scoreText } from "./sentiment.js";
import { fetchWithRetry } from "./util.js";

export interface NewsItem {
  title: string;
  url: string;
  source: string;
  date: string;
  sentiment: number;
}

export const COMPANY_NAMES: Record<string, string> = {
  AAPL: "Apple",
  MSFT: "Microsoft",
  NVDA: "Nvidia",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta Platforms",
  TSLA: "Tesla",
  JPM: "JPMorgan Chase",
  "BRK.B": "Berkshire Hathaway",
  XOM: "Exxon Mobil"
};

// GDELT DOC 2.0 API: free, no API key required. News is best-effort:
// on any failure we return an empty list so the ticker still renders
// (with neutral sentiment) instead of erroring out.
export async function fetchNews(symbol: string): Promise<NewsItem[]> {
  const company = COMPANY_NAMES[symbol] ?? symbol;
  const params = new URLSearchParams({
    query: `${symbol} OR "${company}" stock market`,
    mode: "artlist",
    maxrecords: "25",
    format: "json",
    sort: "DateDesc",
    timespan: "7d"
  });
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?${params.toString()}`;
  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) return [];
    const json: any = await res.json();
  const articles: any[] = json?.articles ?? [];
    return articles.map((a) => {
      const rawDate: string = a.seendate ?? "";
      const date = rawDate.length >= 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : "";
      const title = String(a.title ?? "");
      return {
        title,
        url: String(a.url ?? ""),
        source: String(a.domain ?? "unknown"),
        date,
        sentiment: scoreText(title)
      };
    });
  } catch {
    return [];
  }
}

export function sentimentByDate(news: NewsItem[]): Map<string, number> {
  const buckets = new Map<string, { sum: number; count: number }>();
  for (const item of news) {
    if (!item.date) continue;
    const b = buckets.get(item.date) ?? { sum: 0, count: 0 };
    b.sum += item.sentiment;
    b.count += 1;
    buckets.set(item.date, b);
  }
  const result = new Map<string, number>();
  for (const [date, b] of buckets) {
    result.set(date, b.sum / b.count);
  }
  return result;
}

export function averageSentiment(news: NewsItem[]): number {
  if (news.length === 0) return 0;
  return news.reduce((acc, item) => acc + item.sentiment, 0) / news.length;
}
