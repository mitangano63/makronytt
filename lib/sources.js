import { CURRENCIES } from "./classify.js";
import { addDays, osloDateOf, osloParts } from "./time.js";
import { normalizeImpact } from "./score.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchText(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 25000);
  try {
    const res = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: {
        "User-Agent": UA,
        Accept: opts.accept || "application/json,text/plain,*/*",
        ...(opts.headers || {}),
      },
    });
    const text = await res.text();
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} for ${url}`);
      err.status = res.status;
      err.body = text.slice(0, 200);
      throw err;
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, opts = {}) {
  const text = await fetchText(url, opts);
  return JSON.parse(text);
}

function emptyToNull(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s : null;
}

/** ForexFactory / FairEconomy weekly JSON. Forecast, previous, impact. No actuals. */
export async function fetchForexFactoryWeek() {
  const url = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
  const rows = await fetchJson(url);
  return {
    source: "ForexFactory ukentlig JSON",
    url,
    events: (rows || [])
      .filter((r) => CURRENCIES.includes(r.country))
      .map((r) => ({
        currency: r.country,
        title: r.title,
        time: r.date,
        impact: normalizeImpact(r.impact),
        forecast: emptyToNull(r.forecast),
        previous: emptyToNull(r.previous),
        actual: emptyToNull(r.actual),
        source: "forexfactory",
      })),
  };
}

/** ShowMyTrades public calendar: actual/forecast/previous, about 6h back to 30 days ahead. */
export async function fetchShowMyTrades() {
  const url =
    "https://showmytrades.com/api/public/calendar/v1?currency=USD,EUR,GBP,JPY,CAD,AUD,NZD&impact=all&days=30&format=json";
  const data = await fetchJson(url);
  return {
    source: "ShowMyTrades kalender",
    url,
    generatedAt: data.generated_at || null,
    events: (data.events || [])
      .filter((r) => CURRENCIES.includes(r.currency))
      .map((r) => ({
        currency: r.currency,
        title: r.title,
        time: r.time,
        impact: normalizeImpact(r.impact),
        forecast: emptyToNull(r.forecast),
        previous: emptyToNull(r.previous),
        actual: emptyToNull(r.actual),
        period: emptyToNull(r.period),
        source: "showmytrades",
      })),
  };
}

function formatBiquoteValue(row, field) {
  const v = row[field];
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const unit = row.unit || "";
  const mult = row.multiplier || "none";
  if (unit === "percent") return `${trimNum(n)}%`;
  if (mult === "thousands") return `${trimNum(n)}K`;
  if (mult === "millions") return `${trimNum(n)}M`;
  if (mult === "billions") return `${trimNum(n)}B`;
  if (unit === "currency" && mult === "none") return trimNum(n);
  return trimNum(n);
}

function trimNum(n) {
  const s = String(n);
  if (!s.includes(".")) return s;
  return s.replace(/\.?0+$/, "");
}

/**
 * biquote calendar. actual/forecast/previous.
 * The API caps a response at 500 rows and offset does not page,
 * so the range is fetched in short date windows.
 */
export async function fetchBiquoteRange(fromDate, toDate) {
  const events = [];
  let cursor = fromDate;
  while (cursor <= toDate) {
    const chunkEnd = addDays(cursor, 2) < toDate ? addDays(cursor, 2) : toDate;
    const url = `https://biquote.io/api/calendar?from=${cursor}&to=${chunkEnd}&countries=US,EU,GB,JP,CA,AU,NZ&limit=500`;
    const rows = await fetchJson(url);
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (!CURRENCIES.includes(r.currency)) continue;
        if (r.type === "holiday") continue;
        events.push({
          currency: r.currency,
          title: r.name,
          time: r.time,
          impact: normalizeImpact(r.importance),
          forecast: formatBiquoteValue(r, "forecast"),
          previous: formatBiquoteValue(r, "previous"),
          actual: formatBiquoteValue(r, "actual"),
          revisedPrevious: formatBiquoteValue(r, "revisedPrevious"),
          source: "biquote",
        });
      }
    }
    cursor = addDays(chunkEnd, 1);
  }
  return { source: "biquote kalender", events };
}

export async function fetchPipAtlasActuals() {
  const url = "https://pipatlas.com/api/actuals";
  const data = await fetchJson(url);
  const actuals = [];
  const v2 = data.actualsV2 || {};
  for (const [key, actual] of Object.entries(v2)) {
    const [ts, currency, ...rest] = key.split("|");
    actuals.push({
      ts: Number(ts),
      currency,
      titleKey: rest.join("|"),
      actual: emptyToNull(actual),
    });
  }
  return { source: "PipAtlas actuals", updated: data.updated || null, actuals };
}

async function fredLast(seriesId) {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}`;
  // FRED hangs on a browser User-Agent from this host. A plain client UA returns the CSV.
  const text = await fetchText(url, {
    accept: "text/csv",
    timeoutMs: 20000,
    headers: { "User-Agent": "curl/8.5.0", Accept: "text/csv" },
  });
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  const rows = [];
  for (const line of lines.slice(1)) {
    const [date, value] = line.split(",");
    if (!date || value == null || value === "." || value === "") continue;
    rows.push({ date, value });
  }
  return { seriesId, url, rows };
}

/** Official US labour actuals from FRED, used only to fill a missing calendar actual. */
export async function fetchFredLabour() {
  const ids = {
    ICSA: "Initial Jobless Claims",
    CCSA: "Continuing Jobless Claims",
    UNRATE: "Unemployment Rate",
    PAYEMS: "Nonfarm Payrolls",
    JTSJOL: "JOLTS Job Openings",
    CES0500000003: "Average Hourly Earnings",
  };
  const out = {};
  for (const id of Object.keys(ids)) {
    try {
      out[id] = await fredLast(id);
    } catch (err) {
      out[id] = { seriesId: id, error: String(err.message || err), rows: [] };
    }
  }
  return out;
}

export async function fetchPolicyRates() {
  const result = { fetchedAt: new Date().toISOString(), banks: {}, errors: [] };

  // Fed target range, New York Fed.
  try {
    const data = await fetchJson("https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json");
    const row = data.refRates?.[0];
    if (row && row.targetRateFrom != null && row.targetRateTo != null) {
      result.banks.USD = {
        rate: `${fmtRate(row.targetRateFrom)}–${fmtRate(row.targetRateTo)} %`,
        rateValue: row.targetRateTo,
        asOf: row.effectiveDate,
        source: "Federal Reserve Bank of New York",
        sourceUrl: "https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json",
      };
    }
  } catch (err) {
    result.errors.push(`Fed: ${err.message}`);
  }

  // ECB deposit facility.
  try {
    const text = await fetchText(
      "https://data-api.ecb.europa.eu/service/data/FM/B.U2.EUR.4F.KR.DFR.LEV?lastNObservations=1&format=csvdata",
      { accept: "text/csv" },
    );
    const lines = text.trim().split(/\r?\n/);
    const header = lines[0].split(",");
    const last = lines[lines.length - 1].split(",");
    const iVal = header.indexOf("OBS_VALUE");
    const iPer = header.indexOf("TIME_PERIOD");
    if (iVal >= 0 && last[iVal]) {
      result.banks.EUR = {
        rate: `${fmtRate(last[iVal])} % innskuddsrente`,
        rateValue: Number(last[iVal]),
        asOf: last[iPer],
        source: "Den europeiske sentralbanken",
        sourceUrl: "https://data-api.ecb.europa.eu/service/data/FM/B.U2.EUR.4F.KR.DFR.LEV",
      };
    }
  } catch (err) {
    result.errors.push(`ECB: ${err.message}`);
  }

  // Bank of England Bank Rate.
  try {
    const text = await fetchText(
      "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Dec/2025&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N",
      { accept: "text/csv" },
    );
    const lines = text.trim().split(/\r?\n/).filter((l) => l.includes(","));
    const last = lines[lines.length - 1].split(",");
    if (last[1]) {
      result.banks.GBP = {
        rate: `${fmtRate(last[1])} %`,
        rateValue: Number(last[1]),
        asOf: last[0],
        source: "Bank of England",
        sourceUrl: "https://www.bankofengland.co.uk/boeapps/database/",
      };
    }
  } catch (err) {
    result.errors.push(`BoE: ${err.message}`);
  }

  // Bank of Canada overnight target.
  try {
    const data = await fetchJson("https://www.bankofcanada.ca/valet/observations/V39079/json?recent=1");
    const obs = data.observations?.[data.observations.length - 1];
    const val = obs?.V39079?.v;
    if (val != null) {
      result.banks.CAD = {
        rate: `${fmtRate(val)} %`,
        rateValue: Number(val),
        asOf: obs.d,
        source: "Bank of Canada",
        sourceUrl: "https://www.bankofcanada.ca/valet/observations/V39079/json",
      };
    }
  } catch (err) {
    result.errors.push(`BoC: ${err.message}`);
  }

  // RBA cash rate target.
  try {
    const text = await fetchText("https://www.rba.gov.au/statistics/tables/csv/f1-data.csv", { accept: "text/csv" });
    const lines = text.trim().split(/\r?\n/);
    let last = null;
    for (const line of lines) {
      const cols = line.split(",");
      if (/^\d{2}-[A-Za-z]{3}-\d{4}$/.test(cols[0]) && cols[1]) last = cols;
    }
    if (last) {
      result.banks.AUD = {
        rate: `${fmtRate(last[1])} %`,
        rateValue: Number(last[1]),
        asOf: last[0],
        source: "Reserve Bank of Australia",
        sourceUrl: "https://www.rba.gov.au/statistics/tables/csv/f1-data.csv",
      };
    }
  } catch (err) {
    result.errors.push(`RBA: ${err.message}`);
  }

  // BoJ and RBNZ: official pages are often blocked. Use the free IRD JSON as automatic fallback,
  // and label it clearly. Official confirmation stays in the manual config if IRD is stale.
  try {
    const data = await fetchJson("https://interestratedecision.com/data/rates.json");
    for (const row of data.rates || []) {
      const map = { boj: "JPY", rbnz: "NZD", fed: "USD", ecb: "EUR", boe: "GBP", boc: "CAD", rba: "AUD" };
      const ccy = map[row.bank];
      if (!ccy) continue;
      if (!result.banks[ccy]) {
        result.banks[ccy] = {
          rate: `${fmtRate(row.rate)} %`,
          rateValue: row.rate,
          asOf: data.asOf,
          source: "InterestRateDecision (automatisk, ikke sentralbankens egen feed)",
          sourceUrl: row.page || "https://interestratedecision.com/data/rates.json",
          nextDecision: row.nextDecision || null,
          lastChange: row.lastChange || null,
        };
      } else {
        result.banks[ccy].nextDecision = row.nextDecision || result.banks[ccy].nextDecision || null;
        result.banks[ccy].lastChange = row.lastChange || result.banks[ccy].lastChange || null;
      }
    }
    result.irdAsOf = data.asOf || null;
  } catch (err) {
    result.errors.push(`IRD: ${err.message}`);
  }

  try {
    const next = await fetchJson("https://interestratedecision.com/data/next.json");
    result.nextMeetings = {};
    for (const row of next.decisions || []) {
      const map = { boj: "JPY", rbnz: "NZD", fed: "USD", ecb: "EUR", boe: "GBP", boc: "CAD", rba: "AUD" };
      const ccy = map[row.bank];
      if (ccy && !result.nextMeetings[ccy]) {
        result.nextMeetings[ccy] = { time: row.t, tentative: !!row.tentative, source: "InterestRateDecision" };
      }
    }
    result.nextAsOf = next.asOf || null;
  } catch (err) {
    result.errors.push(`IRD next: ${err.message}`);
  }

  return result;
}

function fmtRate(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return n.toFixed(2).replace(".", ",");
}

/** Yahoo Finance earnings calendar + per-symbol revenue when a report is out or imminent. */
export async function fetchEarnings(symbols) {
  const session = await yahooSession();
  const today = osloParts().date;
  const from = addDays(today, -21);
  const to = addDays(today, 70);
  const rows = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const page = await yahooEarningsPage(session, from, to, offset);
    rows.push(...page);
    if (page.length < 100) break;
  }

  const wanted = new Set(symbols);
  const picked = rows.filter((r) => wanted.has(r.symbol));
  const seen = new Set(picked.map((r) => `${r.symbol}|${r.time || ""}`));
  // The broad calendar is capped, so each followed symbol is also read on its own.
  // That keeps a just-reported result even when the next date is already listed.
  for (const symbol of symbols) {
    try {
      const extra = await yahooSymbolEarnings(session, symbol, from, to);
      for (const row of extra) {
        const key = `${row.symbol}|${row.time || ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        picked.push(row);
      }
    } catch {
      // Leave the symbol for the detail fallback below.
    }
  }
  const have = new Set(picked.map((r) => r.symbol));
  const details = {};
  const needDetail = symbols;

  for (const symbol of needDetail.slice(0, symbols.length)) {
    try {
      details[symbol] = await yahooQuoteSummary(session, symbol);
    } catch (err) {
      details[symbol] = { error: String(err.message || err) };
    }
  }

  return {
    source: "Yahoo Finance",
    from,
    to,
    calendarCount: rows.length,
    events: picked,
    details,
    missingFromCalendar: symbols.filter((s) => !have.has(s)),
  };
}

async function yahooSession() {
  const res = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  const cookie = res.headers.getSetCookie?.().join("; ") || res.headers.get("set-cookie") || "";
  const crumbRes = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
  });
  const crumb = (await crumbRes.text()).trim();
  if (!crumb || crumb.includes("<")) throw new Error("Yahoo crumb mangler");
  return { cookie, crumb };
}

async function yahooEarningsPage(session, from, to, offset) {
  const body = {
    size: 100,
    offset,
    sortField: "intradaymarketcap",
    sortType: "DESC",
    entityIdType: "sp_earnings",
    includeFields: [
      "ticker",
      "companyshortname",
      "startdatetime",
      "startdatetimetype",
      "epsestimate",
      "epsactual",
      "epssurprisepct",
      "intradaymarketcap",
    ],
    query: {
      operator: "and",
      operands: [
        { operator: "eq", operands: ["region", "us"] },
        {
          operator: "or",
          operands: [
            { operator: "eq", operands: ["eventtype", "EAD"] },
            { operator: "eq", operands: ["eventtype", "ERA"] },
          ],
        },
        { operator: "gte", operands: ["startdatetime", from] },
        { operator: "lte", operands: ["startdatetime", to] },
      ],
    },
  };
  const url = `https://query1.finance.yahoo.com/v1/finance/visualization?lang=en-US&region=US&crumb=${encodeURIComponent(session.crumb)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/json",
      Cookie: session.cookie,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Yahoo calendar HTTP ${res.status}`);
  const data = await res.json();
  const docs = data?.finance?.result?.[0]?.documents?.[0];
  const rawRows = docs?.rows || [];
  return rawRows.map((r) => ({
    symbol: r[0],
    name: r[1],
    time: r[2],
    session: r[3] || null,
    epsEstimate: numOrNull(r[4]),
    epsActual: numOrNull(r[5]),
    surprisePct: numOrNull(r[6]),
    marketCap: numOrNull(r[7]),
  }));
}

async function yahooSymbolEarnings(session, symbol, from, to) {
  const body = {
    size: 8,
    offset: 0,
    sortField: "startdatetime",
    sortType: "DESC",
    entityIdType: "sp_earnings",
    includeFields: [
      "ticker",
      "companyshortname",
      "startdatetime",
      "startdatetimetype",
      "epsestimate",
      "epsactual",
      "epssurprisepct",
      "intradaymarketcap",
    ],
    query: {
      operator: "and",
      operands: [
        { operator: "eq", operands: ["ticker", symbol] },
        { operator: "gte", operands: ["startdatetime", from] },
        { operator: "lte", operands: ["startdatetime", to] },
      ],
    },
  };
  const url = `https://query1.finance.yahoo.com/v1/finance/visualization?lang=en-US&region=US&crumb=${encodeURIComponent(session.crumb)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/json",
      Cookie: session.cookie,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Yahoo symbol ${symbol} HTTP ${res.status}`);
  const data = await res.json();
  const rawRows = data?.finance?.result?.[0]?.documents?.[0]?.rows || [];
  return rawRows
    .filter((row) => row[0] === symbol)
    .map((r) => ({
      symbol: r[0],
      name: r[1],
      time: r[2],
      session: r[3] || null,
      epsEstimate: numOrNull(r[4]),
      epsActual: numOrNull(r[5]),
      surprisePct: numOrNull(r[6]),
      marketCap: numOrNull(r[7]),
    }));
}

async function yahooQuoteSummary(session, symbol) {
  const modules = "earningsHistory,earningsTrend,incomeStatementHistoryQuarterly,calendarEvents";
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=${modules}&crumb=${encodeURIComponent(session.crumb)}`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Yahoo quote ${symbol} HTTP ${res.status}`);
  const data = await res.json();
  const r = data?.quoteSummary?.result?.[0] || {};
  const hist = r.earningsHistory?.history || [];
  const last = hist[hist.length - 1] || null;
  const trend0 = (r.earningsTrend?.trend || []).find((t) => t.period === "0q") || null;
  const income = r.incomeStatementHistoryQuarterly?.incomeStatementHistory?.[0] || null;
  const cal = r.calendarEvents?.earnings || {};
  return {
    epsActual: last?.epsActual?.raw ?? null,
    epsEstimate: last?.epsEstimate?.raw ?? null,
    quarterEnd: last?.quarter?.fmt ?? null,
    revenueActual: income?.totalRevenue?.raw ?? null,
    revenueEstimate: trend0?.revenueEstimate?.avg?.raw ?? cal.revenueAverage?.raw ?? null,
    revenueQuarterEnd: income?.endDate?.fmt ?? null,
    nextDate: cal.earningsDate?.[0]?.fmt ?? null,
    estimateEpsNow: cal.earningsAverage?.raw ?? null,
    estimateRevenueNow: cal.revenueAverage?.raw ?? null,
  };
}

function numOrNull(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const INDEX_SYMBOLS = [
  "NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "BRK-B",
  "JPM", "V", "MA", "UNH", "XOM", "JNJ", "WMT", "PG", "HD", "COST", "ABBV",
  "BAC", "KO", "CRM", "NFLX", "AMD", "ORCL", "CVX", "MRK", "PEP", "ADBE",
  "CSCO", "ACN", "LIN", "MCD", "TMO", "ABT", "WFC", "IBM", "GE", "CAT",
  "INTU", "QCOM", "TXN", "AMAT", "ISRG", "NOW", "UBER", "DIS", "PM", "GS",
];

export const MEGA = ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA"];
