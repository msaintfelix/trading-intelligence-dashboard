const POSITIVE = new Set([
  "gain", "gains", "surge", "surged", "rally", "rallied", "soar", "soars", "jump", "jumps", "rose", "rise",
  "profit", "profits", "beat", "beats", "growth", "grow", "record", "strong", "bullish", "outperform",
  "upgrade", "upgraded", "boost", "boosted", "win", "wins", "optimistic", "exceed", "exceeded", "top",
  "tops", "high", "higher", "recover", "recovery", "rebound", "buy", "opportunity", "exceeding", "robust",
  "climb", "climbed", "advance", "advanced", "upbeat", "confidence", "demand", "expansion", "deal"
]);

const NEGATIVE = new Set([
  "loss", "losses", "fall", "falls", "fell", "drop", "drops", "plunged", "plunge", "decline", "declined",
  "miss", "misses", "weak", "bearish", "slump", "slumped", "cut", "cuts", "downgrade", "downgraded",
  "risk", "risks", "fear", "crash", "selloff", "sell-off", "underperform", "warn", "warned", "warning",
  "pessimistic", "low", "lower", "concern", "concerns", "worry", "debt", "lawsuit", "layoffs", "slowdown",
  "drop", "tumble", "tumbles", "sink", "sinks", "sank", "recession", "inflation", "rate", "hike", "sell"
]);

export function scoreText(text: string): number {
  const tokens = text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
  let pos = 0;
  let neg = 0;
  for (const token of tokens) {
    if (POSITIVE.has(token)) pos++;
    else if (NEGATIVE.has(token)) neg++;
  }
  const total = pos + neg;
  if (total === 0) return 0;
  return (pos - neg) / total;
}

export function sentimentLabel(score: number): string {
  if (score > 0.15) return "positive";
  if (score < -0.15) return "negative";
  return "neutral";
}
