import { buildBoard } from "./board.js";
import { CATEGORIES, CATEGORY_NB, CURRENCIES, isLabour } from "./classify.js";
import { formatMaybe, scoreLabel } from "./score.js";
import { readJson } from "./store.js";
import {
  currentWeekRange,
  formatOslo,
  inRange,
  osloParts,
  rankingWindow,
  rollingWeeks,
  weekLabelNb,
} from "./time.js";

const CB_ORDER = ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD"];

export function buildDashboard(store, now = new Date()) {
  const weeks = rollingWeeks(now);
  const current = currentWeekRange(now);
  const window = rankingWindow(now);
  const config = readJson("config/central-banks.json");

  const rankingWindowBounds = {
    start: window.start,
    end: window.end,
  };

  const ranking = CURRENCIES.map((ccy) => currencyStats(store, ccy, rankingWindowBounds.start, rankingWindowBounds.end))
    .sort((a, b) => b.net - a.net || a.currency.localeCompare(b.currency))
    .map((row, i) => ({ ...row, rank: i + 1 }));

  const pairs = pairIdeas(ranking);

  const currencies = {};
  for (const ccy of CURRENCIES) {
    currencies[ccy] = {
      weeks: weeks.map((w) => weekView(store, ccy, w)),
      all: currencyStats(store, ccy, rankingWindowBounds.start, rankingWindowBounds.end),
      latest: latestSnapshot(store, ccy),
      current: weekView(store, ccy, current),
      upcoming: (store.upcoming || []).filter((u) => u.currency === ccy).slice(0, 12),
      summary: currencySummary(ccy, currencyStats(store, ccy, rankingWindowBounds.start, rankingWindowBounds.end), store, config),
    };
  }

  const labour = labourView(store, weeks, current);
  const indices = indicesView(store, ranking, config, now);
  const banks = banksView(store, config);
  const stats = Object.fromEntries(CURRENCIES.map((ccy) => [ccy, currencyStats(store, ccy, rankingWindowBounds.start, rankingWindowBounds.end)]));
  const board = buildBoard({
    store,
    config,
    ranking,
    banks,
    indices,
    weeks: weeks.map((w) => ({ ...w, labelNb: weekLabelNb(w) })),
    window: rankingWindowBounds,
    stats,
    weekNet: (ccy, week) => currencyStats(store, ccy, week.start, week.end).net,
  });

  return {
    generatedAt: now.toISOString(),
    lastUpdated: store.lastUpdated,
    lastUpdatedOslo: store.lastUpdated ? formatOslo(store.lastUpdated) : "–",
    lastUpdateOk: store.lastUpdateOk,
    timezone: "Europe/Oslo",
    sources: store.sources || {},
    weeks: weeks.map((w) => ({ ...w, labelNb: weekLabelNb(w) })),
    currentWeek: { ...current, labelNb: weekLabelNb(current) },
    ranking,
    rankingWindow: rankingWindowBounds,
    pairs,
    currencies,
    labour,
    indices,
    banks,
    earnings: earningsView(store),
    logs: (store.publicRuns || []).slice(-12).map((entry) => ({
      ...entry,
      finishedOslo: entry.finishedAt ? formatOslo(entry.finishedAt) : "–",
      startedOslo: entry.startedAt ? formatOslo(entry.startedAt) : "–",
    })),
    automation: automationDoc(config),
    board,
  };
}

function releaseDay(r) {
  if (r.timeOslo && /^\d{4}-\d{2}-\d{2}/.test(r.timeOslo)) return r.timeOslo.slice(0, 10);
  return r.date;
}

function releasesIn(store, ccy, start, end) {
  return store.releases
    .filter((r) => r.currency === ccy && inRange(releaseDay(r), start, end))
    .sort((a, b) => (releaseDay(a) + (a.timeOslo || "")).localeCompare(releaseDay(b) + (b.timeOslo || "")));
}

function currencyStats(store, ccy, start, end) {
  const rows = releasesIn(store, ccy, start, end);
  const scored = rows.filter((r) => r.score != null);
  const sum = (side) => scored.filter((r) => r.side === side).reduce((a, r) => a + r.score, 0);
  const demand = sum("Demand");
  const supply = sum("Supply");
  const both = sum("Both");
  const net = demand + supply + both;
  const categories = {};
  for (const cat of CATEGORIES) {
    categories[cat] = scored.filter((r) => r.category === cat).reduce((a, r) => a + r.score, 0);
  }
  return {
    currency: ccy,
    releases: rows.length,
    scored: scored.length,
    demand,
    supply,
    both,
    net,
    demandMinusSupply: demand - supply,
    inflationSignal: inflationSignal(demand, supply),
    categories,
  };
}

function inflationSignal(demand, supply) {
  if (demand > supply) return "Etterspørsel sterkere enn tilbud → inflasjonspress OPP";
  if (supply > demand) return "Tilbud sterkere enn etterspørsel → inflasjonspress NED";
  return "Etterspørsel og tilbud i balanse";
}

function weekView(store, ccy, week) {
  const rows = releasesIn(store, ccy, week.start, week.end);
  const stats = currencyStats(store, ccy, week.start, week.end);
  const groups = { Demand: [], Supply: [], Both: [] };
  for (const r of rows) {
    const side = groups[r.side] ? r.side : "Both";
    groups[side].push(publicRelease(r));
  }
  for (const side of Object.keys(groups)) {
    groups[side].sort((a, b) => impactRank(b.impact) - impactRank(a.impact) || a.date.localeCompare(b.date));
  }
  return { ...week, labelNb: weekLabelNb(week), stats, groups };
}

function publicRelease(r) {
  return {
    date: r.date,
    timeOslo: r.timeOslo || "–",
    title: r.title,
    impact: r.impact,
    side: r.side,
    category: r.category,
    categoryNb: CATEGORY_NB[r.category] || r.category,
    actual: formatMaybe(r.actual),
    forecast: formatMaybe(r.forecast),
    previous: formatMaybe(r.previous),
    score: r.score,
    scoreLabel: r.score == null ? "–" : scoreLabel(r.score),
    rule: r.rule,
    source: r.source,
    note: r.note || "",
  };
}

function impactRank(impact) {
  if (impact === "High") return 3;
  if (impact === "Medium") return 2;
  return 1;
}

function latestSnapshot(store, ccy) {
  const rows = store.releases.filter((r) => r.currency === ccy && r.actual);
  const byTitle = new Map();
  for (const r of rows) {
    const prev = byTitle.get(r.title);
    if (!prev || r.date > prev.date) byTitle.set(r.title, r);
  }
  return [...byTitle.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 40)
    .map(publicRelease);
}

function pairIdeas(ranking) {
  if (ranking.length < 2) return [];
  const strong = ranking[0];
  const weak = ranking[ranking.length - 1];
  const ideas = [];
  const add = (a, b, reason) => {
    // Quote the stronger currency as the one to be long, using conventional pair order.
    const pair = conventionalPair(a.currency, b.currency);
    const longBase = pair.startsWith(a.currency);
    ideas.push({
      pair,
      direction: longBase ? "LONG" : "SHORT",
      long: a.currency,
      short: b.currency,
      reason,
    });
  };
  add(
    strong,
    weak,
    `${strong.currency} er sterkest (${fmtScore(strong.net)}) og ${weak.currency} er svakest (${fmtScore(weak.net)}) i vinduet.`,
  );
  if (ranking[1] && ranking[ranking.length - 2]) {
    add(
      ranking[1],
      ranking[ranking.length - 1],
      `${ranking[1].currency} er nest sterkest mot svakeste ${weak.currency}.`,
    );
    add(
      strong,
      ranking[ranking.length - 2],
      `${strong.currency} mot nest svakeste ${ranking[ranking.length - 2].currency}.`,
    );
  }
  if (ranking[2] && ranking.length > 3) {
    add(
      ranking[2],
      weak,
      `${ranking[2].currency} er tredje sterkest mot svakeste ${weak.currency}.`,
    );
  }
  if (strong && ranking[ranking.length - 3]) {
    add(
      strong,
      ranking[ranking.length - 3],
      `${strong.currency} mot ${ranking[ranking.length - 3].currency}, som ligger blant de svakeste.`,
    );
  }
  return ideas.slice(0, 5);
}

function conventionalPair(longCcy, shortCcy) {
  const order = ["EUR", "GBP", "AUD", "NZD", "USD", "CAD", "JPY"];
  const iLong = order.indexOf(longCcy);
  const iShort = order.indexOf(shortCcy);
  // Base is the currency that comes first in market convention.
  if (iLong < iShort) return `${longCcy}/${shortCcy}`;
  return `${shortCcy}/${longCcy}`;
}

function fmtScore(n) {
  return n > 0 ? `+${n}` : String(n);
}

function currencySummary(ccy, stats, store, config) {
  const bank = config.banks[ccy];
  const live = store.policy?.banks?.[ccy];
  const rate = live?.rate || bank?.rateManual || "–";
  const bias =
    stats.net >= 8 ? "bullish" : stats.net <= -8 ? "bearish" : stats.net > 0 ? "svakt bullish" : stats.net < 0 ? "svakt bearish" : "nøytral";
  return `${ccy}: netto ${fmtScore(stats.net)} på ${stats.scored} scorede slipp. Etterspørsel ${fmtScore(stats.demand)}, tilbud ${fmtScore(stats.supply)}, begge ${fmtScore(stats.both)}. ${stats.inflationSignal}. Bias ut fra data: ${bias}. Rente nå: ${rate}. Stance i konfig: ${bank?.stance || "–"}.`;
}

function labourView(store, weeks, current) {
  const rows = store.releases.filter((r) => isLabour(r.title, r.category));
  const labourWeeks = [...weeks, current];
  const byCurrency = {};
  for (const ccy of CURRENCIES) {
    byCurrency[ccy] = labourWeeks.map((w) => {
      const items = rows
        .filter((r) => r.currency === ccy && inRange(releaseDay(r), w.start, w.end))
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(publicRelease);
      const score = items.reduce((a, r) => a + (r.score || 0), 0);
      return { week: w.id, label: w.label, score, items };
    });
  }
  const comparison = CURRENCIES.map((ccy) => {
    const weekScores = labourWeeks.map((w) => {
      const items = rows.filter((r) => r.currency === ccy && inRange(releaseDay(r), w.start, w.end) && r.score != null);
      return items.reduce((a, r) => a + r.score, 0);
    });
    return {
      currency: ccy,
      weeks: weekScores,
      total: weekScores.reduce((a, b) => a + b, 0),
      latest: rows
        .filter((r) => r.currency === ccy && r.actual)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6)
        .map(publicRelease),
    };
  }).sort((a, b) => b.total - a.total);

  const upcoming = (store.upcoming || []).filter((u) => isLabour(u.title, null)).slice(0, 20);
  return { weeks: labourWeeks.map((w) => ({ id: w.id, label: w.label, labelNb: weekLabelNb(w) })), comparison, byCurrency, upcoming, currentWeek: current };
}

function indicesView(store, ranking, config, now) {
  const usd = ranking.find((r) => r.currency === "USD");
  const emp = usd?.categories?.Employment ?? 0;
  const infl = usd?.categories?.Inflation ?? 0;
  const growth = usd?.categories?.["Productivity/Growth"] ?? 0;
  const consumer = usd?.categories?.Consumer ?? 0;
  const fed = config.banks.USD;
  const liveRate = store.policy?.banks?.USD?.rate || fed.rateManual;
  const earnings = recentEarningsBias(store, now);

  // Transparent rules, no invented prices.
  const nasdaq = biasFrom([
    usd.net <= -8 ? -1 : usd.net >= 8 ? 1 : 0,
    infl > 0 ? -1 : infl < 0 ? 1 : 0, // higher inflation score = inflation up = hawkish pressure
    earnings.score,
    consumer < 0 ? -1 : consumer > 0 ? 1 : 0,
  ]);
  const spx = biasFrom([
    usd.net <= -12 ? -1 : usd.net >= 8 ? 1 : 0,
    infl > 2 ? -1 : 0,
    growth >= 0 ? 1 : -1,
    earnings.score,
  ]);
  const dow = biasFrom([
    growth >= 0 ? 1 : -1,
    consumer < -3 ? -1 : 0,
    infl > 4 ? -1 : 0,
    earnings.dow,
  ]);
  const gold = biasFrom([
    emp < 0 ? 1 : emp > 2 ? -1 : 0,
    infl < 0 ? 1 : infl > 0 ? -1 : 0,
    /hawk/i.test(fed.stance || "") ? -1 : 0,
  ]);

  const summary = [
    `USD-netto i vinduet er ${fmtScore(usd.net)}. Arbeid ${fmtScore(emp)}, inflasjon ${fmtScore(infl)}, vekst ${fmtScore(growth)}, forbruk ${fmtScore(consumer)}.`,
    `Fed-rente ${liveRate}. Stance i konfig: ${fed.stance}. Markedsprising er manuelt felt per ${config.fedwatch.asOf}.`,
    earnings.text,
    `Nasdaq 100: ${nasdaq.label}. S&P 500: ${spx.label}. Dow 30: ${dow.label}. Gull: ${gold.label}.`,
    "Dette er en nyhetsbasert lesning av score og earnings, ikke et handelssignal.",
  ].join(" ");

  return {
    usd,
    liveRate,
    cards: [
      { name: "Nasdaq 100", bias: nasdaq.label, score: nasdaq.score, why: "Mest følsom for renter, inflasjon og megacap-earnings." },
      { name: "S&P 500", bias: spx.label, score: spx.score, why: "Blanding av vekst, inflasjon og brede earnings." },
      { name: "Dow 30", bias: dow.label, score: dow.score, why: "Mer styrt av vekst, industri og forbruk." },
      { name: "Gull", bias: gold.label, score: gold.score, why: "Svakt arbeidsmarked og fallende inflasjon støtter gull. Hawkisk Fed trekker ned." },
    ],
    summary,
    fedwatch: config.fedwatch,
    fedProjection: config.fedProjection || null,
    earningsNote: earnings.text,
  };
}

function biasFrom(parts) {
  const score = parts.reduce((a, b) => a + b, 0);
  let label = "Nøytral";
  if (score >= 2) label = "Bullish";
  else if (score === 1) label = "Svakt bullish";
  else if (score === -1) label = "Svakt bearish";
  else if (score <= -2) label = "Bearish";
  return { score, label };
}

function recentEarningsBias(store, now) {
  const today = osloParts(now).date;
  const events = store.earnings?.events || [];
  const recent = events.filter((e) => e.date && e.date <= today && e.date >= shift(today, -21) && e.epsResult);
  const mega = recent.filter((e) => e.mega);
  const beats = recent.filter((e) => e.epsResult === "beat").length;
  const misses = recent.filter((e) => e.epsResult === "miss").length;
  const megaBeats = mega.filter((e) => e.epsResult === "beat").length;
  const megaMisses = mega.filter((e) => e.epsResult === "miss").length;
  let score = 0;
  if (megaBeats > megaMisses) score += 1;
  if (megaMisses > megaBeats) score -= 1;
  let dow = 0;
  if (beats > misses + 1) dow += 1;
  if (misses > beats + 1) dow -= 1;
  const text = recent.length
    ? `Siste 21 dager: ${beats} EPS-beat og ${misses} EPS-miss blant fulgte indekstunge selskaper. Megacap: ${megaBeats} beat, ${megaMisses} miss.`
    : "Ingen ferdige megacap- eller indekstunge earnings med både faktisk EPS og estimat i siste 21 dager. Kommende rapporter vises i Earnings-fanen.";
  return { score, dow, text, beats, misses };
}

function shift(dateStr, n) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + n));
  return utc.toISOString().slice(0, 10);
}

function banksView(store, config) {
  return CB_ORDER.map((ccy) => {
    const manual = config.banks[ccy];
    const live = store.policy?.banks?.[ccy] || null;
    const nextLive = store.policy?.nextMeetings?.[ccy] || null;
    return {
      currency: ccy,
      bank: manual.bank,
      rate: live?.rate || manual.rateManual,
      rateSource: live ? live.source : "Manuell konfig (live kilde svarte ikke)",
      rateAsOf: formatRateAsOf(live?.asOf || config.asOf),
      rateAutomatic: !!live,
      lastDecision: manual.lastDecisionManual,
      lastChangeLive: live?.lastChange || null,
      nextMeeting: nextLive?.time ? formatOslo(nextLive.time) : manual.nextMeetingManual,
      nextMeetingSource: nextLive ? "InterestRateDecision (automatisk)" : "Manuell konfig",
      marketPricing: manual.marketPricing,
      stance: manual.stance,
      quotes: manual.quotes || [],
      sources: manual.sources || [],
      configAsOf: config.asOf,
      inflation: latestInflation(store, ccy),
    };
  });
}

function latestInflation(store, ccy) {
  const rows = (store.releases || [])
    .filter((r) => r.currency === ccy && r.category === "Inflation" && r.actual)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const hit = rows.find((r) => /cpi|kpi|inflation|pce|hicp/i.test(r.title)) || rows[0];
  if (!hit) return null;
  return { title: hit.title, actual: hit.actual, previous: hit.previous, date: hit.date };
}

function formatRateAsOf(value) {
  if (!value) return "–";
  const text = String(value).trim();
  if (text.includes("T")) return formatOslo(text);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return formatOslo(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00Z`, false);
  const months = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", mai: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", okt: "10", nov: "11", dec: "12", des: "12" };
  const named = text.match(/^(\d{1,2})[ -]([A-Za-z]{3})[ -](\d{4})$/);
  if (named) {
    const month = months[named[2].toLowerCase()];
    if (month) return formatOslo(`${named[3]}-${month}-${named[1].padStart(2, "0")}T12:00:00Z`, false);
  }
  return text;
}

function earningsView(store) {
  const events = store.earnings?.events || [];
  return {
    updatedAt: store.earnings?.updatedAt || null,
    updatedOslo: store.earnings?.updatedAt ? formatOslo(store.earnings.updatedAt) : "–",
    source: store.earnings?.source || "Yahoo Finance",
    note: store.earnings?.note || "",
    events: events.map((e) => ({
      ...e,
      epsActual: e.epsActual == null ? "–" : String(e.epsActual),
      epsEstimate: e.epsEstimate == null ? "–" : String(round2(e.epsEstimate)),
      revenueActual: e.revenueActual == null ? "–" : fmtMoney(e.revenueActual),
      revenueEstimate: e.revenueEstimate == null ? "–" : fmtMoney(e.revenueEstimate),
      surprisePct: e.surprisePct == null ? "–" : `${round2(e.surprisePct)} %`,
      epsResultNb: resultNb(e.epsResult),
      revenueResultNb: resultNb(e.revenueResult),
      timeOslo: e.timeOslo || "–",
      guidance: e.guidance || "–",
      reaction: e.reactionPct == null ? "–" : `${e.reactionPct > 0 ? "+" : ""}${String(e.reactionPct).replace(".", ",")} %`,
      verdict: earningsVerdict(e),
    })),
  };
}

function earningsVerdict(e) {
  if (!e.epsResult && !e.revenueResult) return "–";
  if (e.epsResult === "beat" && e.revenueResult !== "miss") return "Positiv";
  if (e.epsResult === "miss" && e.revenueResult !== "beat") return "Negativ";
  if (e.epsResult === "beat" || e.revenueResult === "beat") return "Blandet positiv";
  if (e.epsResult === "miss" || e.revenueResult === "miss") return "Blandet negativ";
  return "Nøytral";
}

function resultNb(r) {
  if (r === "beat") return "Bedre enn ventet";
  if (r === "miss") return "Svakere enn ventet";
  if (r === "inline") return "Som ventet";
  return "–";
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function fmtMoney(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "–";
  const abs = Math.abs(x);
  if (abs >= 1e9) return `${(x / 1e9).toFixed(2)} mrd`;
  if (abs >= 1e6) return `${(x / 1e6).toFixed(1)} mill`;
  return String(x);
}

function automationDoc(config) {
  return {
    automatic: [
      "Økonomisk kalender for USD, EUR, GBP, JPY, CAD, AUD, NZD: ForexFactory ukentlig JSON, ShowMyTrades og biquote.",
      "Actual-tall: ShowMyTrades, biquote og PipAtlas. Mangler actual, vises –.",
      "Arbeidsmarked for alle 7 valutaer hentes fra samme kalender og scores automatisk.",
      "USA-arbeidstall som mangler actual fylles fra FRED (ICSA, CCSA, UNRATE, PAYEMS, JTSJOL, CES0500000003 for timelønn) når serien har et tall.",
      "Earnings-kalender, EPS faktisk mot estimat og tidspunkt: Yahoo Finance. Nylige resultater beholdes sammen med neste rapportdato.",
      "Omsetning faktisk mot estimat: Yahoo Finance, bare når begge tall finnes.",
      "Styringsrente: New York Fed, ECB, Bank of England, Bank of Canada, RBA. BoJ og RBNZ fra InterestRateDecision når egen feed ikke er åpen.",
      "Neste rentemøte: InterestRateDecision, med manuell dato som reserve.",
      "Oppdatering hvert 15. minutt på serveren. Historikk lagres, så gamle uker blir liggende.",
      "COT fra CFTC, ukentlig rapport. Priser, VIX, olje og 10-årsrente fra Yahoo Finance, også alle 21 valutapar.",
      "Par-retning regnes ut hvert 15. minutt fra netto score, arbeid, rente, prising, stance og kurstrend.",
      "Retail long/short fra FXSSI current ratio.",
      "Sentralbankprat fra Fed-, ECB- og BoE-feeder. BoJ, BoC, RBA og RBNZ har ingen stabil gratis feed her.",
      "Sannsynlighet, par, makrokjede, AI-utsikt og TradingView-kode regnes ut fra score, renter, COT, priser og earnings.",
    ],
    manual: [
      `Markedsprising for neste rentemøte (config/central-banks.json), sist satt ${config.asOf}. CME og lignende sider svarte ikke automatisk.`,
      "Stance og sitater fra siste rentemøte.",
      "FedWatch-tabellen, fordi CME-siden ikke kunne hentes automatisk.",
      "Verifiserte seed-tall for 23. nov–28. des 2026 overskrives ikke av live-feeden.",
    ],
  };
}
