import express from "express";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));

// Kleiner In-Memory-Cache, damit Free-Tier-Limits geschont werden.
const cache = new Map();
function cached(key, ttlMs, producer) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return Promise.resolve(hit.v);
  return Promise.resolve(producer()).then((v) => {
    cache.set(key, { v, t: Date.now() });
    return v;
  });
}

// Hilfsfunktion: fetch mit Timeout
async function getJSON(url, opts = {}) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} bei ${url}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}
async function getText(url, opts = {}) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} bei ${url}`);
    return await res.text();
  } finally {
    clearTimeout(id);
  }
}

// ====================================================================
//  WETTER  – Open-Meteo (kostenlos, kein Key)
// ====================================================================
const WEATHER_CODES = {
  0: ["Klar", "sun"], 1: ["Überwiegend klar", "sun"], 2: ["Teils bewölkt", "cloud"],
  3: ["Bewölkt", "cloud"], 45: ["Nebel", "cloud"], 48: ["Reifnebel", "cloud"],
  51: ["Leichter Niesel", "rain"], 53: ["Niesel", "rain"], 55: ["Starker Niesel", "rain"],
  61: ["Leichter Regen", "rain"], 63: ["Regen", "rain"], 65: ["Starker Regen", "rain"],
  71: ["Leichter Schnee", "rain"], 73: ["Schnee", "rain"], 75: ["Starker Schnee", "rain"],
  80: ["Schauer", "rain"], 81: ["Schauer", "rain"], 82: ["Heftige Schauer", "rain"],
  95: ["Gewitter", "rain"], 96: ["Gewitter mit Hagel", "rain"], 99: ["Gewitter mit Hagel", "rain"]
};

async function geocode(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=de&format=json`;
  const d = await getJSON(url);
  if (!d.results || !d.results.length) return null;
  const r = d.results[0];
  return { lat: r.latitude, lon: r.longitude, name: r.name + (r.admin1 ? ", " + r.admin1 : "") };
}

app.get("/api/weather", async (req, res) => {
  try {
    const city = req.query.city || process.env.CITY || "Eschborn";
    const data = await cached("weather:" + city.toLowerCase(), 10 * 60 * 1000, async () => {
      let lat = parseFloat(process.env.LATITUDE);
      let lon = parseFloat(process.env.LONGITUDE);
      let name = city;
      const geo = await geocode(city);
      if (geo) { lat = geo.lat; lon = geo.lon; name = geo.name; }

      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=1`;
      const w = await getJSON(url);
      const code = w.daily.weather_code[0];
      const [condition, icon] = WEATHER_CODES[code] || ["Unbekannt", "cloud"];
      const high = Math.round(w.daily.temperature_2m_max[0]);
      const low = Math.round(w.daily.temperature_2m_min[0]);
      const rain = w.daily.precipitation_probability_max[0] ?? 0;

      let summary;
      if (rain >= 60) summary = "Regenschirm einpacken – hohe Regenwahrscheinlichkeit.";
      else if (rain >= 30) summary = "Schauer möglich, leichte Jacke schadet nicht.";
      else if (high <= 5) summary = "Kalt – warm anziehen.";
      else if (high >= 26) summary = "Warm – leichte Kleidung reicht.";
      else summary = "Angenehmes Wetter, keine Extras nötig.";

      return { location: name, condition, icon, temp_high: high, temp_low: low, rain_chance: rain, summary };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ====================================================================
//  NEWS  – GNews (mit Key) ODER Tagesschau-RSS (keylos, Fallback)
// ====================================================================
function parseRSS(xml, max = 4) {
  const items = [];
  const blocks = xml.split(/<item>/i).slice(1);
  for (const b of blocks.slice(0, max)) {
    const title = (b.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1] || "";
    let desc = (b.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i) || [])[1] || "";
    desc = desc.replace(/<[^>]+>/g, "").trim();
    items.push({
      headline: decodeEntities(title.trim()),
      detail: decodeEntities(desc).slice(0, 160),
      category: "Aktuell"
    });
  }
  return items;
}
function decodeEntities(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'");
}

app.get("/api/news", async (req, res) => {
  try {
    const data = await cached("news", 15 * 60 * 1000, async () => {
      const key = process.env.GNEWS_API_KEY;
      if (key) {
        const url = `https://gnews.io/api/v4/top-headlines?category=world&lang=de&max=4&apikey=${key}`;
        const d = await getJSON(url);
        return {
          items: (d.articles || []).slice(0, 4).map((a) => ({
            headline: a.title,
            detail: (a.description || "").slice(0, 160),
            category: a.source?.name || "Welt"
          }))
        };
      }
      // Fallback: keylose RSS-Feeds
      const xml = await getText("https://www.tagesschau.de/index~rss2.xml");
      return { items: parseRSS(xml, 4) };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ====================================================================
//  FINANZEN  – Yahoo Finance Chart API (keylos)
// ====================================================================
const INDICES = [
  { name: "DAX", symbol: "^GDAXI" },
  { name: "S&P 500", symbol: "^GSPC" },
  { name: "Nasdaq", symbol: "^IXIC" }
];

async function getIndexQuote(index) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(index.symbol)}?range=2d&interval=1d`;
  const d = await getJSON(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const meta = d.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  const previousClose = meta?.chartPreviousClose;

  if (typeof price !== "number" || typeof previousClose !== "number" || previousClose === 0) {
    throw new Error(`Keine Marktdaten fuer ${index.symbol}`);
  }

  const change = Math.round(((price - previousClose) / previousClose) * 10000) / 100;
  const value = price.toLocaleString("de-DE", { maximumFractionDigits: 0 });
  return { name: index.name, value, change_pct: change };
}

app.get("/api/markets", async (req, res) => {
  try {
    const data = await cached("markets", 5 * 60 * 1000, async () => {
      const indices = await Promise.all(INDICES.map(getIndexQuote));

      const avg = indices.reduce((s, i) => s + i.change_pct, 0) / indices.length;
      let mood, note;
      if (avg >= 0.5) { mood = "Risk-on"; note = "Märkte überwiegend im Plus."; }
      else if (avg <= -0.5) { mood = "Risk-off"; note = "Märkte unter Druck, breite Verluste."; }
      else { mood = "Abwartend"; note = "Wenig Bewegung, gemischtes Bild."; }

      return { mood, mood_note: note, indices };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ====================================================================
//  KRYPTO  – CoinGecko (keylos)
// ====================================================================
app.get("/api/crypto", async (req, res) => {
  try {
    const data = await cached("crypto", 5 * 60 * 1000, async () => {
      const url = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=eur&include_24hr_change=true";
      const d = await getJSON(url);
      const fmt = (o) => ({
        value: o.eur.toLocaleString("de-DE", { maximumFractionDigits: 0 }) + " €",
        change_pct: Math.round((o.eur_24h_change || 0) * 100) / 100
      });
      return {
        coins: [
          { name: "Bitcoin", ...fmt(d.bitcoin) },
          { name: "Ethereum", ...fmt(d.ethereum) }
        ]
      };
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ====================================================================
//  IMPULS  – statische, rotierende Tipps (keine API noetig)
// ====================================================================
const SPARKS = [
  { kind: "Idee", text: "Plane heute die wichtigste Aufgabe als Erstes ein, bevor E-Mails den Tag kapern. 'Eat the frog' – das Schwierigste zuerst sorgt für den größten Hebel." },
  { kind: "Fakt", text: "Das menschliche Gehirn trifft Routine-Entscheidungen morgens mit mehr 'Willenskraft-Budget'. Wichtige Entscheidungen früh am Tag fallen oft besser aus." },
  { kind: "Idee", text: "Time-Boxing: Reserviere im Kalender feste Blöcke für Fokusarbeit. Was einen Termin hat, passiert eher als eine offene To-do." },
  { kind: "Trend", text: "Agentische KI-Tools (Claude Code, Cursor, Copilot) verschieben Entwickler-Arbeit von 'Code schreiben' zu 'Code reviewen & dirigieren'. Wer das Reviewen beherrscht, gewinnt." },
  { kind: "Fakt", text: "Zwei Minuten Regel: Wenn eine Aufgabe weniger als zwei Minuten dauert, erledige sie sofort, statt sie auf eine Liste zu setzen." },
  { kind: "Idee", text: "Ein kurzer Tages-Review am Abend (3 Zeilen: erledigt / gelernt / morgen) macht den nächsten Morgen messbar produktiver." }
];

app.get("/api/spark", (req, res) => {
  const day = new Date().getDate();
  res.json(SPARKS[day % SPARKS.length]);
});

app.listen(PORT, () => {
  console.log(`\n  KI-Morgendashboard laeuft auf  http://localhost:${PORT}\n`);
});
