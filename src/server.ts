import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MISTRAL_MODEL, contentToText, mistral, mistralConfigured } from "./mistral.js";
import { computeDashboard, computeTicker } from "./pipeline.js";
import { COMPANY_NAMES } from "./news.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT ?? 3000);

function mistralErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("401") || msg.toLowerCase().includes("invalid api key")) {
    return "Mistral rejected the key (401 Invalid API Key). Create a fresh key at https://console.mistral.ai, set MISTRAL_API_KEY in .env, and restart the server.";
  }
  return msg;
}

app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

const SYSTEM_PROMPT = `You are the assistant inside an educational trading-intelligence dashboard demo.
You help the user interpret next-day price estimates, feature contributions, and news sentiment for 10 S&P 500 tickers.
The estimates come from a simple ridge-regression model trained on historical prices plus lexicon-based news sentiment; they are illustrative only and frequently wrong.
Whenever you discuss a prediction, remind the user that this is not financial advice.`;

app.get("/api/dashboard", async (_req, res) => {
  try {
    res.json({ model: MISTRAL_MODEL, tickers: await computeDashboard() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/api/ticker/:symbol", async (req, res) => {
  const detail = await computeTicker(req.params.symbol.toUpperCase());
  if (!detail.ok) {
    res.status(502).json({ error: detail.error });
    return;
  }
  const { model: _model, ...rest } = detail;
  res.json(rest);
});

app.get("/api/explain/:symbol", async (req, res) => {
  if (!mistralConfigured()) {
    res.status(503).json({ error: "MISTRAL_API_KEY is not set on the server." });
    return;
  }
  const symbol = req.params.symbol.toUpperCase();
  const detail = await computeTicker(symbol);
  if (!detail.ok) {
    res.status(502).json({ error: detail.error });
    return;
  }
  const featureLines = (detail.selectedFeatures ?? [])
    .map((f) => `- ${f.name}: |corr| with next-day return = ${Math.abs(f.corr).toFixed(3)}`)
    .join("\n");
  const contributionLines = (detail.contributions ?? [])
    .map((c) => `- ${c.name} (value ${c.featureValue.toFixed(4)}): contribution ${c.contribution >= 0 ? "+" : ""}${(c.contribution * 100).toFixed(2)}%`)
    .join("\n");
  const headlines = (detail.news ?? [])
    .slice(0, 5)
    .map((n) => `- [${n.sentiment >= 0 ? "+" : ""}${n.sentiment.toFixed(2)}] ${n.title}`)
    .join("\n");

  const prompt = `Explain an educational stock-forecast demo output (this is NOT financial advice).
Ticker: ${symbol} (${COMPANY_NAMES[symbol] ?? symbol}).
Last close: $${detail.lastClose?.toFixed(2)} on ${detail.lastDate}.
Model's next-day estimate: ${detail.predictedReturnPct?.toFixed(2)}% (implied close $${detail.predictedClose?.toFixed(2)}).
Model quality: train R^2 = ${detail.r2?.toFixed(3)} over ${detail.samples} samples (low R^2 means the estimate is mostly noise).
Features selected by |correlation| with next-day return:
${featureLines}
Latest feature contributions (weight x standardized value):
${contributionLines}
News sentiment over the last 7 days: ${detail.sentimentLabel} (score ${detail.sentimentScore?.toFixed(3)}, ${detail.newsCount} articles).
Top headlines with per-headline sentiment:
${headlines}
Write 3-4 short plain-language sentences on what drove this estimate, then one line reminding the user this is an educational illustration, not a reliable prediction or financial advice.`;

  try {
    const completion = await mistral.chat.complete({
      model: MISTRAL_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt }
      ],
      temperature: 0.3,
      maxTokens: 350
    });
    const explanation = contentToText(completion.choices?.[0]?.message?.content);
    res.json({ symbol, explanation });
  } catch (err) {
    res.status(502).json({ error: mistralErrorMessage(err) });
  }
});

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

app.post("/api/chat", async (req, res) => {
  if (!mistralConfigured()) {
    res.status(503).json({ error: "MISTRAL_API_KEY is not set on the server." });
    return;
  }
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 2000) : "";
  const history = Array.isArray(req.body?.history) ? (req.body.history as ChatMessage[]).slice(-12) : [];
  if (!message) {
    res.status(400).json({ error: "Request body must include a non-empty 'message' string." });
    return;
  }
  const safeHistory = history
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  try {
    const completion = await mistral.chat.complete({
      model: MISTRAL_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...safeHistory,
        { role: "user", content: message }
      ],
      temperature: 0.5,
      maxTokens: 500
    });
    const reply = contentToText(completion.choices?.[0]?.message?.content);
    res.json({ reply });
  } catch (err) {
    res.status(502).json({ error: mistralErrorMessage(err) });
  }
});

app.listen(port, () => {
  console.log(`Trading intelligence dashboard running at http://localhost:${port}`);
});
