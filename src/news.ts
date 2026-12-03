import { scoreText } from "./sentiment.js";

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

// GDELT DOC 2.0 API: free, no API key required.
export async function fetchNews(symbol: string): Promise<NewsItem[]> {
  const company = COMPANY_NAMES[symbol] ?? symbol;
  const params = new URLSearchParams({
    query: `${symbol} OR "${company}" stock market`,
    mode: "artlist",
    maxrecords: "30",
    format: "json",
    sort: "DateDesc",
    timespan: "7d"
  });
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?${params.toString()}`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) {
    throw new Error(`GDELT news request failed for ${symbol}: HTTP ${res.status}`);
  }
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
