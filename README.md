# Trading Intelligence Dashboard

A minimal web app that combines market data, free news sentiment, a small
machine-learning pipeline, and a Mistral chat assistant. It shows, for 10
large S&P 500 tickers, an estimated next-day price with basic explainability
(feature contributions + a Mistral-generated explanation) and a chat panel.

**This is an educational demo. Next-day price estimates from a simple model
are frequently wrong. Nothing here is financial advice.**

## Stack

- Node.js + TypeScript, Express server (holds `MISTRAL_API_KEY`, never sent to the browser)
- Official Mistral TypeScript SDK (`@mistralai/mistralai`), model `mistral-small-latest`
- Market data: Yahoo Finance public chart endpoint (unofficial, may change)
- News: GDELT DOC 2.0 API (free, no API key) + lexicon-based sentiment scoring
- Model: per-ticker feature selection (top 5 candidate features by |correlation|
  with next-day return) + ridge regression implemented in plain TypeScript
- Frontend: static HTML/CSS/vanilla JS, no build step

## Install & run locally

```bash
npm install
npm run setup               # prompts for your key (hidden input) and writes .env safely
npm run dev                 # http://localhost:3000 (auto-reload via tsx)
```

Alternative without a prompt: `open -e .env` (TextEdit) or `code .env` (VS Code), paste `MISTRAL_API_KEY=mstrl-...`, save.
Or skip the file entirely: `MISTRAL_API_KEY=mstrl-... npm run dev`.

Production-style run:

```bash
npm run build
npm start                   # serves dist/server.js on http://localhost:3000
```

Get a key at https://console.mistral.ai/ (the chat and per-ticker
explanations return a clear error if the key is missing; the dashboard itself
still works without it).

## How it works

1. `GET /api/dashboard` fetches 2 years of daily bars per ticker and the last
   7 days of news, computes candidate features (returns, moving-average gaps,
   volatility, RSI, momentum, volume z-score, news sentiment), ranks them by
   |Pearson correlation| with the next-day return, keeps the top 5, trains a
   ridge regression, and produces a clipped next-day return estimate.
2. Tiles show last close, estimated next-day close, sentiment chip and a
   sparkline. **Double-click a tile** for the full chart, feature
   contributions, top news headlines with per-headline sentiment, and a
   "Generate explanation" button.
3. `GET /api/explain/:symbol` asks `mistral-small-latest` to explain the
   estimate in plain language from the features, contributions and headlines.
4. `POST /api/chat` is the chat interface (`{ "message": "...", "history": [...] }`).

## Notes & limitations

- "Top 10 tickers" is a representative list of 10 mega-cap S&P 500 names in
  `src/pipeline.ts` (`TOP_TICKERS`); edit it to use the current ranking.
- Yahoo Finance's chart endpoint is unofficial; if it changes, tickers show an
  error tile instead of crashing the app.
- Sentiment is a small hand-written lexicon, not a trained NLP model.
- Predictions are clipped to ±10% daily moves and in-sample R² is displayed so
  users can see how weak the signal is.
