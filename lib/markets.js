const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const COT_MARKETS = [
  { id: "USD", group: "fx", name: "USD INDEX - ICE FUTURES U.S.", label: "USD-indeks" },
  { id: "EUR", group: "fx", name: "EURO FX - CHICAGO MERCANTILE EXCHANGE", label: "Euro" },
  { id: "GBP", group: "fx", name: "BRITISH POUND - CHICAGO MERCANTILE EXCHANGE", label: "Britisk pund" },
  { id: "JPY", group: "fx", name: "JAPANESE YEN - CHICAGO MERCANTILE EXCHANGE", label: "Japansk yen" },
  { id: "CAD", group: "fx", name: "CANADIAN DOLLAR - CHICAGO MERCANTILE EXCHANGE", label: "Canadisk dollar" },
  { id: "AUD", group: "fx", name: "AUSTRALIAN DOLLAR - CHICAGO MERCANTILE EXCHANGE", label: "Australsk dollar" },
  { id: "NZD", group: "fx", name: "NZ DOLLAR - CHICAGO MERCANTILE EXCHANGE", label: "Newzealandsk dollar" },
  { id: "ES", group: "index", name: "E-MINI S&P 500 - CHICAGO MERCANTILE EXCHANGE", label: "S&P 500 E-mini" },
  { id: "NQ", group: "index", name: "NASDAQ MINI - CHICAGO MERCANTILE EXCHANGE", label: "Nasdaq-100 mini" },
  { id: "YM", group: "index", name: "DJIA x $5 - CHICAGO BOARD OF TRADE", label: "Dow Jones" },
  { id: "GC", group: "index", name: "GOLD - COMMODITY EXCHANGE INC.", label: "Gull" },
];

export const PRICE_SYMBOLS = {
  EURUSD: "EURUSD=X",
  GBPUSD: "GBPUSD=X",
  USDJPY: "USDJPY=X",
  AUDUSD: "AUDUSD=X",
  NZDUSD: "NZDUSD=X",
  USDCAD: "USDCAD=X",
  EURGBP: "EURGBP=X",
  EURJPY: "EURJPY=X",
  EURAUD: "EURAUD=X",
  EURNZD: "EURNZD=X",
  EURCAD: "EURCAD=X",
  GBPJPY: "GBPJPY=X",
  GBPAUD: "GBPAUD=X",
  GBPNZD: "GBPNZD=X",
  GBPCAD: "GBPCAD=X",
  AUDJPY: "AUDJPY=X",
  AUDNZD: "AUDNZD=X",
  AUDCAD: "AUDCAD=X",
  NZDJPY: "NZDJPY=X",
  NZDCAD: "NZDCAD=X",
  CADJPY: "CADJPY=X",
  DXY: "DX-Y.NYB",
  NQ: "NQ=F",
  ES: "ES=F",
  YM: "YM=F",
  GOLD: "GC=F",
  VIX: "^VIX",
  WTI: "CL=F",
  US10Y: "^TNX",
  UK100: "^FTSE",
};

const RETAIL_KEYS = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "NZDUSD", "USDCAD", "NAS100", "SP500", "US30", "XAUUSD", "USDX"];

async function getText(url, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": UA, Accept: "*/*" } });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCot() {
  const names = COT_MARKETS.map((m) => `'${m.name.replace(/'/g, "''")}'`).join(",");
  const where = `market_and_exchange_names in(${names}) AND report_date_as_yyyy_mm_dd >= '2026-10-01'`;
  const url =
    "https://publicreporting.cftc.gov/resource/6dca-aqww.json?" +
    new URLSearchParams({
      $where: where,
      $order: "report_date_as_yyyy_mm_dd DESC",
      $limit: "200",
    });
  const rows = JSON.parse(await getText(url, 25000));
  const byName = new Map();
  for (const row of rows) {
    const name = row.market_and_exchange_names;
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(row);
  }
  const markets = COT_MARKETS.map((meta) => {
    const hist = (byName.get(meta.name) || []).slice(0, 6).map((row) => {
      const long = num(row.noncomm_positions_long_all);
      const short = num(row.noncomm_positions_short_all);
      return {
        date: String(row.report_date_as_yyyy_mm_dd || "").slice(0, 10),
        long,
        short,
        net: long == null || short == null ? null : long - short,
        openInterest: num(row.open_interest_all),
      };
    });
    const latest = hist[0] || null;
    const prior = hist[1] || null;
    return {
      ...meta,
      date: latest?.date || null,
      long: latest?.long ?? null,
      short: latest?.short ?? null,
      net: latest?.net ?? null,
      priorNet: prior?.net ?? null,
      change: latest?.net != null && prior?.net != null ? latest.net - prior.net : null,
      openInterest: latest?.openInterest ?? null,
      history: hist,
    };
  });
  return {
    source: "CFTC Legacy COT, futures only",
    fetchedAt: new Date().toISOString(),
    reportDate: markets.find((m) => m.date)?.date || null,
    markets,
  };
}

export async function fetchPrices() {
  const out = { source: "Yahoo Finance", fetchedAt: new Date().toISOString(), symbols: {} };
  const entries = Object.entries(PRICE_SYMBOLS);
  for (let i = 0; i < entries.length; i += 5) {
    const chunk = entries.slice(i, i + 5);
    const rows = await Promise.all(chunk.map(([id, symbol]) => fetchOnePrice(id, symbol)));
    for (const row of rows) out.symbols[row.id] = row.value;
  }
  return out;
}

async function fetchOnePrice(id, symbol) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=3mo`;
    const data = JSON.parse(await getText(url, 15000));
    const result = data?.chart?.result?.[0];
    const quote = result?.indicators?.quote?.[0] || {};
    const stamps = result?.timestamp || [];
    const rawCloses = quote.close || [];
    const rawOpen = quote.open || [];
    const rawHigh = quote.high || [];
    const rawLow = quote.low || [];
    const series = stamps.map((ts, i) => ({
      date: new Date(ts * 1000).toISOString().slice(0, 10),
      open: num(rawOpen[i]),
      high: num(rawHigh[i]),
      low: num(rawLow[i]),
      close: num(rawCloses[i]),
    })).filter((p) => p.close != null);
    const closes = series.map((p) => p.close);
    const highs = (quote.high || []).map(num).filter((v) => v != null);
    const lows = (quote.low || []).map(num).filter((v) => v != null);
    const last = num(result?.meta?.regularMarketPrice) ?? closes.at(-1) ?? null;
    const prev = closes.length >= 2 ? closes.at(-2) : null;
    const weekAgo = closes.length >= 6 ? closes.at(-6) : closes[0] ?? null;
    return {
      id,
      value: {
        symbol,
        last,
        prev,
        changePct: last != null && prev ? ((last - prev) / prev) * 100 : null,
        weekChangePct: last != null && weekAgo ? ((last - weekAgo) / weekAgo) * 100 : null,
        high10: highs.length ? Math.max(...highs.slice(-10)) : null,
        low10: lows.length ? Math.min(...lows.slice(-10)) : null,
        series,
        time: result?.meta?.regularMarketTime ? new Date(result.meta.regularMarketTime * 1000).toISOString() : null,
      },
    };
  } catch (err) {
    return { id, value: { symbol, error: String(err.message || err), last: null } };
  }
}

export async function fetchRetail() {
  const data = JSON.parse(await getText("https://c.fxssi.com/api/current-ratio", 20000));
  const pairs = {};
  for (const key of RETAIL_KEYS) {
    const row = data.pairs?.[key];
    const long = row ? num(row.average) : null;
    pairs[key] = {
      long,
      short: long == null ? null : Math.round((100 - long) * 100) / 100,
      brokers: row || null,
    };
  }
  return {
    source: "FXSSI current ratio, gjennomsnitt av megleres long-andel",
    fetchedAt: new Date().toISOString(),
    formed: data.formed ? new Date(Number(data.formed) * 1000).toISOString() : null,
    serverTime: data.server_time_text || null,
    pairs,
  };
}

export async function fetchTalks() {
  const feeds = [
    { bank: "Fed", url: "https://www.federalreserve.gov/feeds/speeches.xml" },
    { bank: "ECB", url: "https://www.ecb.europa.eu/rss/press.html" },
    { bank: "BoE", url: "https://www.bankofengland.co.uk/rss/speeches" },
    { bank: "BoJ", url: "https://www.boj.or.jp/en/rss/whatsnew.xml" },
    { bank: "BoC", url: "https://www.bankofcanada.ca/content_type/speeches/feed/" },
    { bank: "RBA", url: "https://www.rba.gov.au/rss/rss-cb-speeches.xml" },
    { bank: "RBNZ", url: "https://www.rbnz.govt.nz/hub/news/rss" },
  ];
  const items = [];
  const errors = [];
  for (const feed of feeds) {
    try {
      const xml = await getText(feed.url, 20000);
      for (const item of parseRss(xml).filter((row) => isTalkItem(feed.bank, row.title)).slice(0, 8)) {
        items.push({ bank: feed.bank, ...decorateTalk(feed.bank, item) });
      }
    } catch (err) {
      errors.push(`${feed.bank}: ${err.message || err}`);
    }
  }
  items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { fetchedAt: new Date().toISOString(), items: items.slice(0, 48), errors };
}

export async function fetchFearGreed() {
  const start = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);
  const url = `https://production.dataviz.cnn.io/index/fearandgreed/graphdata/${start}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        Referer: "https://edition.cnn.com/markets/fear-and-greed",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const now = data.fear_and_greed || {};
    const history = (data.fear_and_greed_historical?.data || []).map((p) => ({
      date: new Date(Number(p.x)).toISOString().slice(0, 10),
      score: num(p.y),
      rating: p.rating || "",
    })).filter((p) => p.score != null);
    return {
      source: "CNN Fear & Greed",
      fetchedAt: new Date().toISOString(),
      score: num(now.score),
      rating: now.rating || "",
      previousClose: num(now.previous_close),
      weekAgo: num(now.previous_1_week),
      monthAgo: num(now.previous_1_month),
      history,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchEarningsReactions(events) {
  const today = new Date().toISOString().slice(0, 10);
  const wanted = (events || []).filter((e) => e.date && e.date <= today && e.epsActual != null).slice(0, 24);
  const out = {};
  for (let i = 0; i < wanted.length; i += 4) {
    const chunk = wanted.slice(i, i + 4);
    const rows = await Promise.all(chunk.map(async (ev) => {
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ev.symbol)}?interval=1d&range=1mo`;
        const data = JSON.parse(await getText(url, 15000));
        const result = data?.chart?.result?.[0];
        const stamps = result?.timestamp || [];
        const closes = result?.indicators?.quote?.[0]?.close || [];
        const series = stamps.map((ts, idx) => ({ date: new Date(ts * 1000).toISOString().slice(0, 10), close: num(closes[idx]) })).filter((p) => p.close != null);
        const idx = series.findIndex((p) => p.date >= ev.date);
        if (idx <= 0) return [ev.symbol + "|" + ev.date, null];
        const prev = series[idx - 1].close;
        const next = series[Math.min(series.length - 1, idx + (series[idx].date === ev.date ? 1 : 0))] || series[idx];
        const base = series[idx].date === ev.date ? prev : series[idx - 1].close;
        const after = series[idx].date === ev.date && series[idx + 1] ? series[idx + 1].close : series[idx].close;
        if (!base || !after) return [ev.symbol + "|" + ev.date, null];
        return [ev.symbol + "|" + ev.date, Math.round(((after - base) / base) * 10000) / 100];
      } catch {
        return [ev.symbol + "|" + ev.date, null];
      }
    }));
    for (const [key, value] of rows) out[key] = value;
  }
  return out;
}

function isTalkItem(bank, title) {
  const text = String(title || "");
  if (bank === "BoJ") return /speech|remarks|governor|minutes|opinion|statement|press conference/i.test(text);
  if (bank === "ECB") return /speech|interview|hearing|statement|account|monetary policy|lane|lagarde|schnabel|cipollone/i.test(text);
  if (bank === "BoC") return /speech|remarks|statement|press conference|opening statement/i.test(text);
  if (bank === "RBNZ") return /speech|statement|governor|ocr|monetary/i.test(text);
  return true;
}

function parseRss(xml) {
  const blocks = xml.split(/<item[\s>]/i).slice(1);
  return blocks.map((block) => {
    const title = decodeXml(textOf(block, "title"));
    const link = decodeXml(textOf(block, "link"));
    const summary = decodeXml(textOf(block, "description")).replace(/\s+/g, " ").slice(0, 280);
    const date = textOf(block, "pubDate") || textOf(block, "dc:date");
    const parsed = date ? new Date(date) : null;
    return {
      title,
      link,
      summary,
      date: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : date || "",
    };
  }).filter((item) => item.title);
}

function decorateTalk(bank, item) {
  const title = item.title || "";
  const speaker = title.includes(":") ? title.split(":")[0].trim() : bank;
  const blob = `${title} ${item.summary || ""}`;
  let tone = "Nøytral";
  if (/hawk|hike|heving|tighten|inflation remains|price stability/i.test(blob)) tone = "Hawkisk";
  else if (/dov|cut|kutt|ease|slowdown|weak/i.test(blob)) tone = "Dueaktig";
  return {
    ...item,
    title,
    who: speaker.length > 42 ? bank : speaker,
    tone,
    summary: item.summary || title,
  };
}

function textOf(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  if (!match) return "";
  return match[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").trim();
}

function decodeXml(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function num(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
