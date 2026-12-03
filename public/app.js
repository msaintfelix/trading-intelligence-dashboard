const grid = document.getElementById("grid");
const statusEl = document.getElementById("status");
const modal = document.getElementById("modal");
const modalBody = document.getElementById("modal-body");
const chatLog = document.getElementById("chat-log");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");

const chatHistory = [];

function fmtMoney(v) {
  return typeof v === "number" ? "$" + v.toFixed(2) : "—";
}

function fmtPct(v) {
  return typeof v === "number" ? (v >= 0 ? "+" : "") + v.toFixed(2) + "%" : "—";
}

function drawSpark(canvas, data) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 200;
  const h = 44;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const up = data[data.length - 1] >= data[0];
  ctx.strokeStyle = up ? "#2ea043" : "#f85149";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = (i / (data.length - 1)) * (w - 4) + 2;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function renderDashboard(tickers) {
  grid.innerHTML = "";
  statusEl.textContent = "Updated " + new Date().toLocaleTimeString();
  for (const t of tickers) {
    const tile = document.createElement("div");
    tile.className = "tile" + (t.ok ? "" : " error");
    if (!t.ok) {
      tile.innerHTML = `<div class="sym">${t.symbol}</div><div class="pred down">${t.error}</div>`;
    } else {
      const up = t.predictedReturnPct >= 0;
      tile.innerHTML = `
        <div class="sym">${t.symbol}</div>
        <div class="price">Last ${fmtMoney(t.lastClose)} <span style="color:var(--muted);font-size:11px">${t.lastDate}</span></div>
        <div class="pred">Next-day est. ${fmtMoney(t.predictedClose)}
          <span class="${up ? "up" : "down"}">${fmtPct(t.predictedReturnPct)}</span>
        </div>
        <canvas></canvas>
        <div class="meta">
          <span class="chip ${t.sentimentLabel}">${t.sentimentLabel} ${(t.sentimentScore ?? 0).toFixed(2)}</span>
          <span>R² ${(t.r2 ?? 0).toFixed(3)}</span>
        </div>`;
      drawSpark(tile.querySelector("canvas"), t.spark);
    }
    tile.addEventListener("dblclick", () => openDetail(t.symbol));
    grid.appendChild(tile);
  }
}

async function loadDashboard() {
  try {
    const res = await fetch("/api/dashboard");
    const data = await res.json();
    renderDashboard(data.tickers);
  } catch (err) {
    statusEl.textContent = "Failed to load dashboard: " + err.message;
  }
}

function renderChartSVG(dates, closes) {
  const w = 800;
  const h = 220;
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;
  const pts = closes.map((v, i) => {
    const x = (i / (closes.length - 1)) * (w - 8) + 4;
    const y = h - 12 - ((v - min) / span) * (h - 24);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <polyline points="${pts}" fill="none" stroke="#7c5cff" stroke-width="2"/>
  </svg>
  <div style="display:flex;justify-content:space-between;color:var(--muted);font-size:11px;margin-top:4px">
    <span>${dates[0]}</span><span>${dates[dates.length - 1]}</span>
  </div>`;
}

function contributionBars(contributions) {
  const maxAbs = Math.max(...contributions.map((c) => Math.abs(c.contribution)), 1e-9);
  return contributions.map((c) => {
    const pct = Math.abs(c.contribution) / maxAbs * 50;
    const cls = c.contribution >= 0 ? "pos" : "neg";
    const sign = c.contribution >= 0 ? "+" : "";
    return `<div class="bar-row">
      <span>${c.name}</span>
      <span class="bar-track"><span class="bar-fill ${cls}" style="width:${pct.toFixed(1)}%"></span></span>
      <span class="bar-val">${sign}${(c.contribution * 100).toFixed(2)}%</span>
    </div>`;
  }).join("");
}

async function openDetail(symbol) {
  modal.classList.remove("hidden");
  modalBody.innerHTML = `<p>Loading ${symbol}…</p>`;
  try {
    const res = await fetch("/api/ticker/" + encodeURIComponent(symbol));
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "failed");
    const up = d.predictedReturnPct >= 0;
    modalBody.innerHTML = `
      <div class="detail-head">
        <h2>${d.symbol}</h2>
        <span class="big ${up ? "up" : "down"}">${fmtMoney(d.predictedClose)}</span>
        <span class="${up ? "up" : "down"}" style="color:${up ? "var(--up)" : "var(--down)"}">${fmtPct(d.predictedReturnPct)} next-day est.</span>
      </div>
      <div class="stat-row">
        <span>Last close <b>${fmtMoney(d.lastClose)}</b> (${d.lastDate})</span>
        <span>Sentiment <b class="chip ${d.sentimentLabel}">${d.sentimentLabel} ${(d.sentimentScore ?? 0).toFixed(2)}</b></span>
        <span>News (7d) <b>${d.newsCount}</b></span>
        <span>Train R² <b>${(d.r2 ?? 0).toFixed(3)}</b> (${d.samples} samples)</span>
      </div>
      ${renderChartSVG(d.dates, d.closes)}
      <div class="detail-section">
        <h3>Why this estimate — feature contributions</h3>
        ${contributionBars(d.contributions)}
        <p style="color:var(--muted);font-size:12px;margin-top:6px">Selected features (by |correlation| with next-day return):
          ${(d.selectedFeatures ?? []).map((f) => `${f.name} (${f.corr.toFixed(3)})`).join(", ")}</p>
      </div>
      <div class="detail-section">
        <h3>Mistral explanation</h3>
        <button id="explain-btn">Generate explanation</button>
        <div id="explain-out" class="explain-box" style="display:none"></div>
      </div>
      <div class="detail-section">
        <h3>Recent news &amp; sentiment</h3>
        ${(d.news ?? []).map((n) => `<div class="news-item">
          <a href="${n.url}" target="_blank" rel="noopener noreferrer">${n.title}</a>
          <span class="src">${n.source} · ${n.date} · ${n.sentiment >= 0 ? "+" : ""}${n.sentiment.toFixed(2)}</span>
        </div>`).join("")}
      </div>
      <p class="disclaimer-line">Next-day estimates from a simple model are illustrative and frequently wrong — not financial advice.</p>`;
    document.getElementById("explain-btn").addEventListener("click", () => explain(symbol));
  } catch (err) {
    modalBody.innerHTML = `<p style="color:var(--down)">${err.message}</p>`;
  }
}

async function explain(symbol) {
  const out = document.getElementById("explain-out");
  out.style.display = "block";
  out.textContent = "Asking Mistral…";
  try {
    const res = await fetch("/api/explain/" + encodeURIComponent(symbol));
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "failed");
    out.textContent = data.explanation;
  } catch (err) {
    out.textContent = "Explanation failed: " + err.message;
  }
}

document.getElementById("modal-close").addEventListener("click", () => modal.classList.add("hidden"));
modal.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.add("hidden");
});

function addChatMsg(role, text) {
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.textContent = text;
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
}

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = "";
  addChatMsg("user", text);
  chatHistory.push({ role: "user", content: text });
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, history: chatHistory.slice(-10) })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "request failed");
    addChatMsg("bot", data.reply);
    chatHistory.push({ role: "assistant", content: data.reply });
  } catch (err) {
    addChatMsg("err", err.message);
  }
});

loadDashboard();
