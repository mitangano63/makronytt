import { CURRENCIES } from "./classify.js";

const FX_FACTORS = [
  { id: "pricing", name: "Sentralbankprising", weight: 2 },
  { id: "tone", name: "Sentralbanktone", weight: 1.5 },
  { id: "gap", name: "Rentegap og renter", weight: 1.5 },
  { id: "inflation", name: "Inflasjon", weight: 1 },
  { id: "growth", name: "Vekst og jobber", weight: 1 },
  { id: "surprise", name: "Dataoverraskelser", weight: 1 },
  { id: "risk", name: "Risikomodus", weight: 1 },
  { id: "oil", name: "Olje", weight: 0.5 },
  { id: "cot", name: "Posisjonering (COT)", weight: 0.5 },
  { id: "momentum", name: "Prismomentum", weight: 1.5 },
];

const INDEX_FACTORS = [
  { id: "pricing", name: "Fed-prising", weight: 2 },
  { id: "tone", name: "Fed-tone", weight: 1.5 },
  { id: "data", name: "Økonomiske data", weight: 1 },
  { id: "inflation", name: "Inflasjonspress", weight: 1 },
  { id: "surprise", name: "Dataoverraskelser", weight: 1 },
  { id: "yields", name: "Renter", weight: 1.5 },
  { id: "oil", name: "Olje", weight: 0.5 },
  { id: "risk", name: "Risikosentiment", weight: 1 },
  { id: "earnings", name: "Earnings", weight: 1 },
  { id: "cot", name: "COT-posisjonering", weight: 0.5 },
  { id: "momentum", name: "Prismomentum", weight: 1.5 },
];

const PAIRS = [
  ["EUR", "USD"], ["GBP", "USD"], ["USD", "JPY"], ["AUD", "USD"], ["NZD", "USD"], ["USD", "CAD"],
  ["EUR", "JPY"], ["GBP", "JPY"], ["AUD", "JPY"], ["EUR", "GBP"], ["EUR", "AUD"], ["GBP", "AUD"],
  ["EUR", "CAD"], ["GBP", "CAD"], ["AUD", "CAD"], ["NZD", "JPY"], ["CAD", "JPY"], ["AUD", "NZD"],
  ["EUR", "NZD"], ["GBP", "NZD"], ["NZD", "CAD"],
];

export function buildBoard(ctx) {
  const fx = fxProbability(ctx);
  const indices = indexProbability(ctx);
  const pairs = pairBoard(fx, ctx);
  return {
    fxProbability: fx,
    indexProbability: indices,
    pairs,
    pairDirection: pairDirection(ctx),
    cot: cotView(ctx.store.cot),
    retail: retailView(ctx.store.retail),
    prices: priceView(ctx.store.prices),
    talks: talksView(ctx.store.talks, ctx.banks),
    calendar: calendarView(ctx.store),
    fearGreed: ctx.store.fearGreed || null,
    moodHistory: moodHistory(ctx.store.prices),
    levels: levelMap(ctx.store.prices),
    zones: zoneMap(ctx.store.prices),
    history: historyView(ctx),
    weeklyCloses: weeklyCloses(ctx),
    macroFx: macroFx(ctx, fx),
    macroIndex: macroIndex(ctx, indices),
    bigMovesFx: bigMovesFx(ctx, fx, pairs),
    bigMovesIndex: bigMovesIndex(ctx, indices),
    updates: updatesView(ctx.store),
    outlookFx: outlookFx(fx, pairs),
    outlookIndex: outlookIndex(indices),
    tradingView: tradingView(fx, indices, ctx.store),
    mood: moodView(ctx.store.prices),
  };
}

function fxProbability(ctx) {
  return CURRENCIES.map((ccy) => {
    const stats = ctx.stats[ccy];
    const bank = ctx.banks.find((b) => b.currency === ccy);
    const factors = FX_FACTORS.map((factor) => scoreFxFactor(factor, ccy, stats, bank, ctx));
    if (ccy === "JPY") factors.push(scoreIntervention(ctx));
    return finishProb(ccy, factors);
  });
}

function indexProbability(ctx) {
  const markets = [
    { id: "NQ", name: "Nasdaq 100", cot: "NQ", price: "NQ", earn: "nasdaq" },
    { id: "ES", name: "S&P 500", cot: "ES", price: "ES", earn: "spx" },
    { id: "YM", name: "Dow 30", cot: "YM", price: "YM", earn: "dow" },
    { id: "GOLD", name: "Gull", cot: "GC", price: "GOLD", earn: null },
    { id: "UK100", name: "UK100", cot: null, price: "UK100", earn: null },
  ];
  return markets.map((market) => {
    const factors = INDEX_FACTORS.map((factor) => scoreIndexFactor(factor, market, ctx));
    return { ...finishProb(market.id, factors), name: market.name };
  });
}

function scoreFxFactor(factor, ccy, stats, bank, ctx) {
  if (factor.id === "pricing") {
    const text = bank?.marketPricing || "";
    const hike = pct(text, /([\d.,]+)\s*%[^.]{0,40}(hike|heving|HIKE)/i) ?? pct(text, /(hike|heving)[^%]{0,20}([\d.,]+)\s*%/i);
    const cut = pct(text, /([\d.,]+)\s*%[^.]{0,30}(cut|kutt)/i);
    const hold = pct(text, /([\d.,]+)\s*%[^.]{0,20}(hold|pause)/i);
    let score = 0;
    let why = text || "Ingen markedsprising i konfig.";
    if (hike != null && hike >= 60) score = hike >= 80 ? 2 : 1.5;
    else if (cut != null && cut >= 60) score = cut >= 80 ? -2 : -1.5;
    else if (hold != null && hold >= 60) score = 0;
    else if (/hike|heving/i.test(text) && !/hold/i.test(text)) score = 1;
    else if (/cut|kutt/i.test(text) && !/hold/i.test(text)) score = -1;
    return row(factor, score, why);
  }
  if (factor.id === "tone") {
    const stance = bank?.stance || "";
    let score = 0;
    if (/svært hawk|very hawk/i.test(stance)) score = 2;
    else if (/hawk/i.test(stance)) score = 1.5;
    else if (/dov|dueaktig/i.test(stance)) score = -1.5;
    return row(factor, score, stance || "Stance mangler.");
  }
  if (factor.id === "gap") {
    const own = rateNumber(bank?.rate);
    const fed = rateNumber(ctx.banks.find((b) => b.currency === "USD")?.rate);
    if (own == null || fed == null) return row(factor, 0, "Rente mangler.");
    const gap = ccy === "USD" ? own - averageRate(ctx.banks) : own - fed;
    const score = clamp(gap / 1.2, -2, 2);
    return row(factor, score, `Rente ${fmt(own)} mot Fed ${fmt(fed)}. Gap ${fmt(ccy === "USD" ? own - averageRate(ctx.banks) : own - fed)}.`);
  }
  if (factor.id === "inflation") {
    const score = clamp((stats?.categories?.Inflation || 0) / 4, -2, 2);
    return row(factor, score, `Inflasjonskategori ${signed(stats?.categories?.Inflation || 0)} i vinduet.`);
  }
  if (factor.id === "growth") {
    const jobs = stats?.categories?.Employment || 0;
    const growth = stats?.categories?.["Productivity/Growth"] || 0;
    const score = clamp((jobs + growth) / 6, -2, 2);
    return row(factor, score, `Arbeid ${signed(jobs)}, vekst ${signed(growth)}.`);
  }
  if (factor.id === "surprise") {
    const surprise = surpriseScore(ctx.store, ccy, ctx.window);
    return row(factor, surprise.score, surprise.why);
  }
  if (factor.id === "risk") {
    const vix = ctx.store.prices?.symbols?.VIX?.last;
    if (vix == null) return row(factor, 0, "VIX mangler.");
    const riskOff = vix >= 22;
    let score = 0;
    if (riskOff && (ccy === "USD" || ccy === "JPY")) score = 1;
    if (riskOff && (ccy === "AUD" || ccy === "NZD")) score = -1.5;
    if (!riskOff && (ccy === "AUD" || ccy === "NZD")) score = 0.5;
    if (vix >= 30 && (ccy === "AUD" || ccy === "NZD")) score = -2;
    return row(factor, score, `VIX ${fmt(vix)}. ${riskOff ? "Risikoaversjon" : "Roligere risikobilde"}.`);
  }
  if (factor.id === "oil") {
    const ch = ctx.store.prices?.symbols?.WTI?.weekChangePct;
    if (ch == null) return row(factor, 0, "Oljepris mangler.");
    let score = 0;
    if (ccy === "CAD") score = clamp(ch / 4, -2, 2);
    if (ccy === "JPY") score = clamp(-ch / 5, -2, 2);
    return row(factor, score, `WTI uke ${fmt(ch)} %.`);
  }
  if (factor.id === "cot") {
    const cot = ctx.store.cot?.markets?.find((m) => m.id === ccy);
    if (!cot || cot.net == null) return row(factor, 0, "COT mangler.");
    let score = clamp((cot.change || 0) / 15000, -1.5, 1.5);
    const crowded = cot.openInterest && Math.abs(cot.net) / cot.openInterest > 0.25;
    if (crowded) score = clamp(score - Math.sign(cot.net) * 0.5, -2, 2);
    return row(factor, score, `Netto ${cot.net}, endring ${cot.change ?? "–"}${crowded ? ", tett posisjon" : ""}.`);
  }
  if (factor.id === "momentum") {
    const mom = fxMomentum(ccy, ctx.store.prices);
    if (mom == null) return row(factor, 0, "Pris mangler.");
    return row(factor, clamp(mom / 1.2, -2, 2), `Ukeendring mot USD ${fmt(mom)} %.`);
  }
  return row(factor, 0, "–");
}

function scoreIntervention(ctx) {
  const px = ctx.store.prices?.symbols?.USDJPY?.last;
  const factor = { id: "intervention", name: "Intervensjonsrisiko", weight: 1 };
  if (px == null) return row(factor, 0, "USD/JPY mangler.");
  if (px >= 158) return row(factor, 1, `USD/JPY ${fmt(px)}. Nær nivåer der intervensjon har vært tema.`);
  return row(factor, 0, `USD/JPY ${fmt(px)}.`);
}

function scoreIndexFactor(factor, market, ctx) {
  const usd = ctx.stats.USD;
  if (factor.id === "pricing") {
    const hikeRow = (ctx.config.fedwatch?.rows || []).find((r) => /heving|hike/i.test(r.range));
    const hike = hikeRow ? Number(String(hikeRow.now).replace(",", ".").replace("%", "").trim()) : null;
    const score = hike == null ? 0 : hike >= 70 ? -1.5 : hike >= 55 ? -1 : 0;
    return row(factor, score, hike == null ? "FedWatch mangler." : `Manuell FedWatch per ${ctx.config.fedwatch?.asOf || "–"}: heving ${hike} %.`);
  }
  if (factor.id === "tone") {
    const stance = ctx.config.banks?.USD?.stance || "";
    const score = /hawk/i.test(stance) ? -1.5 : 0;
    return row(factor, market.id === "GOLD" && score < 0 ? -1 : score, stance || "–");
  }
  if (factor.id === "data") {
    const score = clamp((usd?.net || 0) / 15, -2, 2);
    return row(factor, market.id === "GOLD" ? -score / 2 : score, `USD-netto ${signed(usd?.net || 0)}.`);
  }
  if (factor.id === "inflation") {
    const infl = usd?.categories?.Inflation || 0;
    const score = clamp(-infl / 5, -2, 2);
    return row(factor, score, `USD inflasjonsscore ${signed(infl)}. Høyere inflasjon er motvind for indekser og gull når Fed hever.`);
  }
  if (factor.id === "surprise") {
    const surprise = surpriseScore(ctx.store, "USD", ctx.window);
    return row(factor, market.id === "GOLD" ? -surprise.score / 2 : surprise.score, surprise.why);
  }
  if (factor.id === "yields") {
    const y = ctx.store.prices?.symbols?.US10Y;
    if (y?.last == null) return row(factor, 0, "10-årsrente mangler.");
    const score = clamp(-(y.weekChangePct || 0) / 2, -2, 2);
    return row(factor, score, `US 10Y ${fmt(y.last)}, uke ${fmt(y.weekChangePct)} %.`);
  }
  if (factor.id === "oil") {
    const ch = ctx.store.prices?.symbols?.WTI?.weekChangePct;
    if (ch == null) return row(factor, 0, "Olje mangler.");
    const score = market.id === "GOLD" ? clamp(ch / 6, -1, 1) : clamp(-ch / 6, -1, 1);
    return row(factor, score, `WTI uke ${fmt(ch)} %.`);
  }
  if (factor.id === "risk") {
    const vix = ctx.store.prices?.symbols?.VIX?.last;
    if (vix == null) return row(factor, 0, "VIX mangler.");
    const score = vix >= 25 ? (market.id === "GOLD" ? 1 : -1.5) : vix <= 16 ? (market.id === "GOLD" ? -0.5 : 0.5) : 0;
    return row(factor, score, `VIX ${fmt(vix)}.`);
  }
  if (factor.id === "earnings") {
    if (!market.earn) return row(factor, 0, "Earnings styrer ikke gull direkte.");
    const note = ctx.indices?.earningsNote || "";
    const beats = (note.match(/(\d+) EPS-beat/) || [])[1];
    const misses = (note.match(/(\d+) EPS-miss/) || [])[1];
    let score = 0;
    if (beats != null && misses != null) score = clamp((Number(beats) - Number(misses)) / 3, -2, 2);
    return row(factor, score, note || "Ingen earnings-lesning.");
  }
  if (factor.id === "cot") {
    const cot = ctx.store.cot?.markets?.find((m) => m.id === market.cot);
    if (!cot || cot.change == null) return row(factor, 0, "COT mangler.");
    return row(factor, clamp(cot.change / 20000, -2, 2), `Netto ${cot.net}, endring ${cot.change}.`);
  }
  if (factor.id === "momentum") {
    const ch = ctx.store.prices?.symbols?.[market.price]?.weekChangePct;
    if (ch == null) return row(factor, 0, "Pris mangler.");
    return row(factor, clamp(ch / 1.5, -2, 2), `Ukeendring ${fmt(ch)} %.`);
  }
  return row(factor, 0, "–");
}

function finishProb(id, factors) {
  const weight = factors.reduce((a, f) => a + f.weight, 0);
  const avg = weight ? factors.reduce((a, f) => a + f.score * f.weight, 0) / weight : 0;
  const bull = Math.round(50 + (avg / 2) * 50);
  return {
    id,
    factors,
    average: Math.round(avg * 100) / 100,
    bull,
    bear: 100 - bull,
    label: biasLabel(bull),
    strength: Math.abs(bull - 50) >= 20 ? "Sterk" : Math.abs(bull - 50) >= 8 ? "Moderat" : "Svak",
  };
}

function pairBoard(fx, ctx) {
  const by = Object.fromEntries(fx.map((row) => [row.id, row]));
  const pairs = PAIRS.map(([base, quote]) => {
    const gap = by[base].bull - by[quote].bull;
    const bullBase = Math.round(50 + gap / 2);
    const direction = gap >= 0 ? "LONG" : "SHORT";
    const probability = gap >= 0 ? bullBase : 100 - bullBase;
    return {
      pair: `${base}/${quote}`,
      base,
      quote,
      direction,
      probability,
      gap,
      note: `${base} ${by[base].bull} % mot ${quote} ${by[quote].bull} %`,
      agree: weeksAgree(ctx, base, quote, direction),
    };
  }).sort((a, b) => b.probability - a.probability);
  return pairs.map((row, i) => ({ ...row, rank: i + 1 }));
}

function weeksAgree(ctx, base, quote, direction) {
  const weeks = ctx.weeks || [];
  const last = weeks.slice(-3);
  if (last.length < 3) return false;
  return last.every((week) => {
    const b = ctx.weekNet(base, week);
    const q = ctx.weekNet(quote, week);
    return direction === "LONG" ? b >= q : b <= q;
  });
}

const DIRECTION_PAIRS = [
  ["EUR", "USD"], ["GBP", "USD"], ["AUD", "USD"], ["NZD", "USD"], ["USD", "JPY"], ["USD", "CAD"],
  ["EUR", "GBP"], ["EUR", "JPY"], ["EUR", "AUD"], ["EUR", "NZD"], ["EUR", "CAD"],
  ["GBP", "JPY"], ["GBP", "AUD"], ["GBP", "NZD"], ["GBP", "CAD"],
  ["AUD", "JPY"], ["AUD", "NZD"], ["AUD", "CAD"],
  ["NZD", "JPY"], ["NZD", "CAD"],
  ["CAD", "JPY"],
];

function pairDirection(ctx) {
  const rows = DIRECTION_PAIRS.map(([base, quote]) => scorePairDirection(base, quote, ctx));
  rows.sort((a, b) => b.combinedPct - a.combinedPct || b.strength - a.strength || a.pair.localeCompare(b.pair));
  return rows.map((row, i) => ({
    ...row,
    rank: i + 1,
    highlight: i < 3 ? "bull" : i >= rows.length - 3 ? "bear" : "",
  }));
}

function scorePairDirection(base, quote, ctx) {
  const pair = `${base}/${quote}`;
  const baseStats = ctx.stats[base] || {};
  const quoteStats = ctx.stats[quote] || {};
  const baseBank = ctx.banks.find((b) => b.currency === base) || {};
  const quoteBank = ctx.banks.find((b) => b.currency === quote) || {};
  const macroGap = (baseStats.net || 0) - (quoteStats.net || 0);
  const labourGap = (baseStats.categories?.Employment || 0) - (quoteStats.categories?.Employment || 0);
  const baseRate = rateNumber(baseBank.rate);
  const quoteRate = rateNumber(quoteBank.rate);
  const rateGap = baseRate == null || quoteRate == null ? null : baseRate - quoteRate;
  const pricingGap = pricingLean(baseBank.marketPricing) - pricingLean(quoteBank.marketPricing);
  const stanceGap = stanceLean(baseBank.stance) - stanceLean(quoteBank.stance);
  const macro = clamp(macroGap / 40, -1, 1);
  const labour = clamp(labourGap / 12, -1, 1);
  const rate = rateGap == null ? 0 : clamp(rateGap / 3, -1, 1);
  const pricing = clamp(pricingGap / 2, -1, 1);
  const stance = clamp(stanceGap / 2, -1, 1);
  const fundSigned = 0.35 * macro + 0.2 * labour + 0.15 * rate + 0.15 * pricing + 0.15 * stance;
  const price = priceTrend(ctx.store.prices?.symbols?.[`${base}${quote}`]);
  const combinedSigned = price.signed == null ? fundSigned : 0.55 * fundSigned + 0.45 * price.signed;
  const fundamentalPct = toPct(fundSigned);
  const pricePct = price.signed == null ? null : toPct(price.signed);
  const combinedPct = toPct(combinedSigned);
  const strength = Math.round(Math.abs(combinedSigned) * 100);
  const direction = combinedPct > 50 ? "Bullish" : combinedPct < 50 ? "Bearish" : "Nøytral";
  const agree = pricePct == null ? null : (fundamentalPct - 50) * (pricePct - 50) > 0;
  const agreeText = agree == null ? "Pris mangler, så bare fundamentalen teller." : agree ? "Fundamental og pris peker samme vei." : "Fundamental og pris peker hver sin vei.";
  const why = `${pair}: fundamental ${fundamentalPct} % fordi netto ${base} ${signed(baseStats.net || 0)} mot ${quote} ${signed(quoteStats.net || 0)}, arbeid ${signed(baseStats.categories?.Employment || 0)} mot ${signed(quoteStats.categories?.Employment || 0)}, rente ${fmt(baseRate)} mot ${fmt(quoteRate)}, prising ${fmt(pricingLean(baseBank.marketPricing))} mot ${fmt(pricingLean(quoteBank.marketPricing))}, stance ${baseBank.stance || "–"} mot ${quoteBank.stance || "–"}. Pristrend ${pricePct == null ? "–" : `${pricePct} %`}: ${price.why}. ${agreeText} Kombinert ${combinedPct} %, styrke ${strength} %.`;
  return {
    pair,
    base,
    quote,
    direction,
    strength,
    fundamentalPct,
    pricePct,
    combinedPct,
    agree,
    agreeText,
    why,
    macroGap,
    labourGap,
    rateGap,
    change4w: price.change4w,
    vsSma20: price.vsSma20,
    vsSma50: price.vsSma50,
    last: price.last,
  };
}

function priceTrend(row) {
  const series = row?.series || [];
  const closes = series.map((p) => p.close).filter((n) => n != null);
  const last = row?.last ?? closes.at(-1) ?? null;
  if (last == null || closes.length < 21) {
    return { signed: null, change4w: null, vsSma20: null, vsSma50: null, last, why: "kursrekke mangler" };
  }
  const ago = closes.length >= 21 ? closes.at(-21) : closes[0];
  const change4w = ago ? ((last - ago) / ago) * 100 : null;
  const sma20 = average(closes.slice(-20));
  const sma50 = closes.length >= 50 ? average(closes.slice(-50)) : average(closes);
  const vsSma20 = sma20 ? ((last / sma20) - 1) * 100 : null;
  const vsSma50 = sma50 ? ((last / sma50) - 1) * 100 : null;
  const chg = change4w == null ? 0 : clamp(change4w / 4, -1, 1);
  const a20 = vsSma20 == null ? 0 : clamp(vsSma20 / 1.5, -1, 1);
  const a50 = vsSma50 == null ? 0 : clamp(vsSma50 / 2.5, -1, 1);
  const signedTrend = 0.5 * chg + 0.25 * a20 + 0.25 * a50;
  return {
    signed: signedTrend,
    change4w,
    vsSma20,
    vsSma50,
    last,
    why: `4 uker ${fmt(change4w)} %, mot snitt 20 ${fmt(vsSma20)} %, mot snitt 50 ${fmt(vsSma50)} %`,
  };
}

function pricingLean(text) {
  const hike = pct(text, /([\d.,]+)\s*%[^.]{0,40}(hike|heving|HIKE)/i) ?? pct(text, /(hike|heving)[^%]{0,20}([\d.,]+)\s*%/i);
  const cut = pct(text, /([\d.,]+)\s*%[^.]{0,30}(cut|kutt)/i);
  const hold = pct(text, /([\d.,]+)\s*%[^.]{0,20}(hold|pause)/i);
  if (hike != null && (hold == null || hike >= hold) && (cut == null || hike >= cut)) return clamp(hike / 100, 0, 1);
  if (cut != null && (hold == null || cut >= hold)) return -clamp(cut / 100, 0, 1);
  if (hold != null) return 0;
  if (/hike|heving/i.test(text || "") && !/hold|pause/i.test(text || "")) return 0.4;
  if (/cut|kutt/i.test(text || "")) return -0.4;
  return 0;
}

function stanceLean(text) {
  const value = String(text || "");
  if (/svært hawk|very hawk/i.test(value)) return 1;
  if (/hawk/i.test(value)) return 0.6;
  if (/dov|dueaktig/i.test(value)) return -0.6;
  return 0;
}

function toPct(signedValue) {
  return Math.round(50 + clamp(signedValue, -1, 1) * 50);
}

function average(values) {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function cotView(cot) {
  if (!cot) return { source: "CFTC", reportDate: null, markets: [] };
  return {
    source: cot.source,
    reportDate: cot.reportDate,
    fetchedAt: cot.fetchedAt,
    markets: (cot.markets || []).map((m) => ({
      ...m,
      read: cotRead(m),
    })),
  };
}

function cotRead(m) {
  if (m.net == null) return "–";
  const side = m.net > 0 ? "Netto long" : m.net < 0 ? "Netto short" : "Flat";
  const prev = (m.history || [])[1];
  const bits = [side];
  if (prev && m.long != null && prev.long != null) {
    const longMove = m.long - prev.long;
    const shortMove = m.short - prev.short;
    bits.push(longMove > 0 ? "longene øker" : longMove < 0 ? "longene minker" : "longene er uendret");
    bits.push(shortMove > 0 ? "shortene øker" : shortMove < 0 ? "shortene minker" : "shortene er uendret");
  } else if (m.change != null) {
    bits.push(m.change > 0 ? "netto long øker" : m.change < 0 ? "netto long minker" : "netto uendret");
  }
  if (m.change != null) bits.push(`netto ${m.change > 0 ? "+" : ""}${m.change}`);
  const crowded = m.openInterest && Math.abs(m.net) / m.openInterest > 0.25;
  if (crowded) bits.push(m.net > 0 ? "tett long-posisjon" : "tett short-posisjon");
  return bits.join(", ");
}

function retailView(retail) {
  if (!retail) return { source: "FXSSI", pairs: {} };
  const reads = {};
  for (const [key, row] of Object.entries(retail.pairs || {})) {
    reads[key] = { ...row, read: retailRead(row.long) };
  }
  return { ...retail, pairs: reads };
}

function retailRead(long) {
  if (long == null) return "–";
  if (long >= 75) return "Ekstrem long";
  if (long >= 65) return "Tett long";
  if (long <= 25) return "Ekstrem short";
  if (long <= 35) return "Tett short";
  return "Balansert";
}

function priceView(prices) {
  return prices || { source: "Yahoo Finance", symbols: {} };
}

function talksView(talks, banks) {
  const items = [...(talks?.items || [])].map((item) => ({
    ...item,
    title: decodeText(item.title),
    summary: decodeText(item.summary || item.title),
    who: speakerFrom(item),
    tone: item.tone || "Nøytral",
  }));
  const have = new Set(items.map((i) => bankCode(i.bank)));
  for (const bank of banks || []) {
    const code = bank.bank?.includes("Japan") ? "BoJ" : bank.bank?.includes("Canada") ? "BoC" : bank.bank?.includes("Australia") ? "RBA" : bank.bank?.includes("New Zealand") ? "RBNZ" : bank.currency === "USD" ? "Fed" : bank.currency === "EUR" ? "ECB" : bank.currency === "GBP" ? "BoE" : bank.currency;
    if (have.has(code) || have.has(bank.currency)) continue;
    const quote = (bank.quotes || [])[0];
    if (!quote) continue;
    items.push({
      bank: code,
      who: bank.bank,
      tone: /hawk/i.test(bank.stance || "") ? "Hawkisk" : /dov/i.test(bank.stance || "") ? "Dueaktig" : "Nøytral",
      title: `Siste vedtak ${bank.lastDecision?.date || ""}`.trim(),
      summary: quote,
      date: bank.lastDecision?.date || "",
      link: (bank.sources || [])[0] || "",
      sourceNote: "Ingen stabil talefeed. Viser siste vedtak og sitat fra konfig.",
    });
  }
  items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { ...(talks || {}), items, errors: talks?.errors || [] };
}

function bankCode(bank) {
  return bank || "";
}

function speakerFrom(item) {
  const title = decodeText(item.title || "");
  const by = title.match(/speech by ([A-Z][^,]+?)(?:\s+at\b|$)/i) || title.match(/remarks by ([A-Z][^,]+)/i);
  if (by) return by[1].trim();
  const named = title.match(/^([A-Z][A-Za-z.'’\-]+(?:\s+[A-Z][A-Za-z.'’\-]+){0,3}),\s/);
  if (named) return named[1];
  if (title.includes(":")) {
    const left = title.split(":")[0].trim();
    if (!/^(speech|remarks|interview|statement|minutes|press conference)$/i.test(left) && left.length < 42) return left;
  }
  const stored = decodeText(item.who || "");
  if (stored && !/^(speech|remarks|press conference|media availability)$/i.test(stored)) return stored;
  return item.bank || "–";
}

function decodeText(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function calendarView(store) {
  const groups = new Map();
  const rows = [...(store.upcoming || [])].sort((a, b) => String(a.timeOslo || a.date).localeCompare(String(b.timeOslo || b.date)) || String(a.currency).localeCompare(String(b.currency)));
  for (const ev of rows) {
    const day = ev.date || "ukjent";
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push({ ...ev, why: impactWhy(ev), timeEt: osloToEt(ev.timeOslo) });
  }
  return [...groups.entries()].map(([date, dayRows]) => ({ date, rows: dayRows }));
}

function impactWhy(ev) {
  const ccy = ev.currency || "valutaen";
  const inverse = ev.rule === "inverse" || /unemployment|ledig|claim|jobless/i.test(ev.title || "");
  const level = ev.impact === "High" ? "Høy påvirkning" : ev.impact === "Medium" ? "Middels påvirkning" : "Lav påvirkning";
  const rule = inverse
    ? `Lavere tall enn forrige er bullish for ${ccy}, høyere tall er bearish.`
    : `Høyere tall enn forrige er vanligvis bullish for ${ccy}, lavere tall er bearish.`;
  return `${level}. ${rule} Ventet tall viser overraskelsen, men ukesscoren bruker faktisk mot forrige.`;
}

function osloToEt(stamp) {
  const m = String(stamp || "").match(/^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/);
  if (!m) return "–";
  let minutes = Number(m[2]) * 60 + Number(m[3]) - 6 * 60;
  let day = m[1];
  if (minutes < 0) {
    minutes += 24 * 60;
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    day = d.toISOString().slice(0, 10);
  }
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${day} ${hh}:${mm} ET`;
}

function historyView(ctx) {
  return {
    weeks: ctx.weeks.map((w) => ({ id: w.id, label: w.label, labelNb: w.labelNb, start: w.start, end: w.end })),
    currencies: CURRENCIES.map((ccy) => ({
      currency: ccy,
      weeks: ctx.weeks.map((w) => ctx.weekNet(ccy, w)),
    })),
  };
}

function weeklyCloses(ctx) {
  const ids = [
    ["DXY", "DXY"], ["EURUSD", "EUR/USD"], ["GBPUSD", "GBP/USD"], ["USDJPY", "USD/JPY"],
    ["AUDUSD", "AUD/USD"], ["NZDUSD", "NZD/USD"], ["USDCAD", "USD/CAD"],
    ["NQ", "Nasdaq"], ["ES", "S&P 500"], ["YM", "Dow"], ["GOLD", "Gull"], ["UK100", "UK100"],
  ];
  return ids.map(([id, label]) => ({
    id,
    label,
    weeks: ctx.weeks.map((w) => fridayClose(ctx.store.prices?.symbols?.[id]?.series, w.end)),
  }));
}

function fridayClose(series, end) {
  if (!series?.length) return null;
  const hit = [...series].reverse().find((p) => p.date <= end);
  return hit ? hit.close : null;
}

function macroFx(ctx, fx) {
  const ranked = [...fx].sort((a, b) => b.bull - a.bull);
  const lines = ctx.ranking.map((r) => `${r.currency} netto ${signed(r.net)}, arbeid ${signed(r.categories?.Employment || 0)}, inflasjon ${signed(r.categories?.Inflation || 0)}`).join(". ");
  return [
    { step: "01", title: "Data", text: `${lines}. Sterkest er ${ctx.ranking[0]?.currency || "–"} med netto ${signed(ctx.ranking[0]?.net || 0)}, svakest er ${ctx.ranking.at(-1)?.currency || "–"} med netto ${signed(ctx.ranking.at(-1)?.net || 0)}. Etterspørsel over tilbud gir inflasjon opp. Tilbud over etterspørsel gir inflasjon ned. Arbeid telles for alle sju valutaene.`, links: ["https://nfs.faireconomy.media/ff_calendar_thisweek.json", "Kalender", "Arbeidsmarked"] },
    { step: "02", title: "Forventning", text: `Overraskelse måles som faktisk mot ventet der begge tall finnes. Ukesscoren bruker faktisk mot forrige. ${ctx.ranking.map((r) => `${r.currency}: ${r.releases ?? "–"} slipp, signal ${r.inflationSignal || "–"}`).join(". ")}. Store avvik flytter forventningen til neste rentevedtak.`, links: ["Nyheter", "Sannsynlighet"] },
    { step: "03", title: "Renting", text: ctx.banks.map((b) => `${b.currency} ${b.bank}: rente ${b.rate}, siste vedtak ${b.lastDecision?.date || "–"} ${b.lastDecision?.move || ""}, neste ${b.nextMeeting}, prising ${b.marketPricing}`).join(". ") + ".", links: ["Sentralbanker", "Fed"] },
    { step: "04", title: "Rentegap", text: ctx.banks.map((b) => `${b.currency} ${b.rate}, ${b.stance}`).join(". ") + ". Høyere rente og hawkisk stance støtter valutaen når dataene ikke sier noe annet. Gapet mot dollaren står i rentegap-tabellen.", links: ["Sentralbanker"] },
    { step: "05", title: "Kapital", text: `${moodView(ctx.store.prices).text} Risk-off støtter USD og JPY. Risk-on støtter AUD og NZD. COT: ${(ctx.store.cot?.markets || []).filter((m) => m.group === "fx").map((m) => `${m.id} netto ${m.net ?? "–"}`).join(", ") || "mangler"}.`, links: ["https://publicreporting.cftc.gov/", "COT", "I dag"] },
    { step: "06", title: "Marked", text: ranked.map((r) => `${r.id} ${r.bull} % ${r.label}`).join(". ") + `. Par-retning viser om fundamental og kurs peker samme vei.`, links: ["Sannsynlighet", "Par-retning"] },
  ];
}

function macroIndex(ctx, indices) {
  const nq = indices.find((m) => m.id === "NQ");
  const gold = indices.find((m) => m.id === "GOLD");
  return [
    { step: "01", title: "Data", text: `USD-netto ${signed(ctx.stats.USD?.net || 0)}. Arbeid ${signed(ctx.stats.USD?.categories?.Employment || 0)}, inflasjon ${signed(ctx.stats.USD?.categories?.Inflation || 0)}, vekst ${signed(ctx.stats.USD?.categories?.["Productivity/Growth"] || 0)}, industri ${signed(ctx.stats.USD?.categories?.Manufacturing || 0)}, bolig ${signed(ctx.stats.USD?.categories?.Housing || 0)}, forbruk ${signed(ctx.stats.USD?.categories?.Consumer || 0)}, stemning ${signed(ctx.stats.USD?.categories?.Sentiment || 0)}. Etterspørsel ${signed(ctx.stats.USD?.demand || 0)}, tilbud ${signed(ctx.stats.USD?.supply || 0)}. ${ctx.stats.USD?.inflationSignal || ""} Svakt arbeidsmarked kan lette rentepresset. Høy inflasjon gjør det motsatte.`, links: ["https://www.bls.gov/", "https://fred.stlouisfed.org/", "https://www.bea.gov/"] },
    { step: "02", title: "Forventning", text: `${ctx.indices?.earningsNote || "Earnings mangler."} Neste FOMC er ${ctx.banks.find((b) => b.currency === "USD")?.nextMeeting || "–"}. Overraskelser i arbeid og inflasjon flytter forventningen før møtet.`, links: ["Earnings", "Kalender"] },
    { step: "03", title: "Renting", text: `Fed-rente ${ctx.banks.find((b) => b.currency === "USD")?.rate || "–"}. Stance: ${ctx.banks.find((b) => b.currency === "USD")?.stance || "–"}. ${ctx.config.fedwatch?.readNo || ""}`, links: ["https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm", "Fed"] },
    { step: "04", title: "Renter", text: `${priceLine(ctx.store.prices, "US10Y", "US 10Y")}. ${priceLine(ctx.store.prices, "DXY", "DXY")}. Høyere lange renter er motvind for vekstaksjer og gull.`, links: ["https://fred.stlouisfed.org/series/DGS10"] },
    { step: "05", title: "Kapital", text: `${moodView(ctx.store.prices).text} Fear & Greed: ${ctx.store.fearGreed?.score == null ? "–" : Math.round(ctx.store.fearGreed.score)} ${ctx.store.fearGreed?.rating || ""}. ${priceLine(ctx.store.prices, "VIX", "VIX")}. ${priceLine(ctx.store.prices, "WTI", "WTI")}. COT og retail viser om posisjonene er tette.`, links: ["https://edition.cnn.com/markets/fear-and-greed", "COT", "Retail-sentiment"] },
    { step: "06", title: "Marked", text: indices.map((m) => `${m.name} ${m.label} ${m.bull} % bull`).join(". ") + `. Frykt og fundamental kan peke hver sin vei. Begge vises.`, links: ["Sannsynlighet", "AI-utsikt"] },
  ];
}

function bigMovesFx(ctx, fx, pairs) {
  const top = pairs[0];
  const nextBank = ctx.banks.find((b) => b.currency === "USD");
  return [
    { title: "Neste Fed-møte", text: `${nextBank?.nextMeeting || "–"}. Prising: ${nextBank?.marketPricing || "–"}.` },
    { title: "Tydeligste valutapar", text: top ? `${top.pair} ${top.direction === "LONG" ? "long" : "short"} ${top.probability} %. ${top.note}.` : "–" },
    { title: "Kommende høye slipp", text: (ctx.store.upcoming || []).filter((u) => u.impact === "High").slice(0, 4).map((u) => `${u.timeOslo} ${u.currency} ${u.title}`).join(" · ") || "Ingen høye slipp i feeden." },
    { title: "Risikomodus", text: moodView(ctx.store.prices).text },
    { title: "Sterkest mot svakest", text: `${ctx.ranking[0]?.currency || "–"} mot ${ctx.ranking.at(-1)?.currency || "–"} på netto score.` },
  ];
}

function bigMovesIndex(ctx, indices) {
  return indices.map((m) => ({
    title: m.name,
    text: `${m.label} · ${m.bull} % bull / ${m.bear} % bear. ${priceLine(ctx.store.prices, m.id === "GOLD" ? "GOLD" : m.id, m.name)}`,
  }));
}

function updatesView(store) {
  return (store.releases || [])
    .filter((r) => r.score != null && r.actual)
    .sort((a, b) => String(b.timeOslo || b.date).localeCompare(String(a.timeOslo || a.date)))
    .slice(0, 18)
    .map((r) => ({
      when: r.timeOslo || r.date,
      currency: r.currency,
      title: r.title,
      actual: r.actual,
      previous: r.previous,
      score: r.score,
    }));
}

function outlookFx(fx, pairs) {
  return {
    note: "Regelbasert lesning av sannsynlighet, score og priser. Ikke en kursmål-analyse.",
    ranked: [...fx].sort((a, b) => b.bull - a.bull).map((row) => ({ id: row.id, bull: row.bull, label: row.label })),
    pairs: pairs.slice(0, 6).map((p) => ({
      pair: p.pair,
      text: `${p.direction === "LONG" ? "Long" : "Short"} ${p.pair}, ${p.probability} %. ${p.agree ? "De tre siste ukene peker samme vei." : "De tre siste ukene er ikke enige."}`,
    })),
  };
}

function outlookIndex(indices) {
  return {
    note: "Regelbasert lesning av faktorene. Ikke et handelssignal.",
    markets: indices.map((m) => ({
      id: m.id,
      name: m.name,
      text: `${m.label}. Bull ${m.bull} % / bear ${m.bear} %. Sterkeste faktor: ${strongest(m.factors)}.`,
    })),
  };
}

function tradingView(fx, indices, store) {
  const date = (store.lastUpdated || "").slice(0, 10).replace(/-/g, "");
  const high = (store.upcoming || []).filter((e) => e.impact === "High").slice(0, 12);
  const fxEvents = high.map((e) => `${(e.date || "").replace(/-/g, "")},${e.currency},${shortEvent(e.title)}`).join(";");
  const fxCode = `FX|V=1|D=${date}|` + fx.map((r) => `${r.id}=${r.bull}`).join("|") + `|EV=${fxEvents}`;
  const signed = (bull) => Math.round(((Number(bull) - 50) / 25) * 100) / 100;
  const marketBits = indices.map((m) => {
    const key = m.id === "GOLD" ? "GK" : m.id === "UK100" ? "UK" : m.id;
    const fund = signed(m.bull);
    const econ = m.factors.find((f) => f.id === "data")?.score ?? 0;
    const comb = fund > 0.15 ? 1 : fund < -0.15 ? -1 : 0;
    return `F${key}=${fund}|E${key}=${econ}|C${key}=${comb}`;
  }).join("|");
  const cats = storeCat(store);
  const prev = storeCatPrev(store);
  const hist = weeklyHistToken(store);
  const gEvents = high.map((e) => {
    const stamp = String(e.timeOslo || e.date || "").replace(/[-: ]/g, "").slice(0, 12);
    const who = e.currency === "USD" ? "ALL" : e.currency;
    return `${stamp},${e.impact === "High" ? "H" : "M"},${cleanToken(e.title)},${who}`;
  }).join(";");
  const g24 = `PR|V=3|D=${date}|${marketBits}|RT=${signed(indices.find((m) => m.id === "NQ")?.bull || 50)}|CAT=${cats}|CATP=${prev}|W=${hist}|EV=${gEvents}`;
  const valid = store.lastUpdated ? new Date(new Date(store.lastUpdated).getTime() + 15 * 60 * 1000).toISOString() : null;
  return { fxCode, g24Code: g24, date, validUntil: valid };
}

function shortEvent(title) {
  const text = String(title || "");
  if (/jobless|claim/i.test(text)) return "Jobless";
  if (/fomc|fed /i.test(text)) return "Fed";
  if (/cpi|inflation/i.test(text)) return "CPI";
  if (/rba/i.test(text)) return "RBA";
  if (/rbnz/i.test(text)) return "RBNZ";
  if (/ecb/i.test(text)) return "ECB";
  if (/boe|bank of england/i.test(text)) return "Bank";
  if (/boc|bank of canada/i.test(text)) return "Canada";
  return cleanToken(text).slice(0, 12) || "Event";
}

function storeCat(store) {
  const cats = latestUsdCats(store, 0);
  return `EMP:${cats.Employment}|INF:${cats.Inflation}|GRD:${cats["Productivity/Growth"]}|MAN:${cats.Manufacturing}|HOU:${cats.Housing}|CON:${cats.Consumer}|SEN:${cats.Sentiment}|RAT:0`;
}
function storeCatPrev(store) {
  const cats = latestUsdCats(store, 1);
  return `EMP:${cats.Employment}|INF:${cats.Inflation}|GRD:${cats["Productivity/Growth"]}|MAN:${cats.Manufacturing}|HOU:${cats.Housing}|CON:${cats.Consumer}|SEN:${cats.Sentiment}|RAT:0`;
}
function latestUsdCats(store, back) {
  const empty = { Employment: 0, Inflation: 0, "Productivity/Growth": 0, Manufacturing: 0, Housing: 0, Consumer: 0, Sentiment: 0 };
  const rows = (store.releases || []).filter((r) => r.currency === "USD" && r.score != null && r.date);
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  if (!dates.length) return empty;
  const end = dates.at(-1);
  const start = new Date(`${end}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 7 * (back + 1) + 1);
  const from = start.toISOString().slice(0, 10);
  const untilDate = new Date(`${end}T12:00:00Z`);
  untilDate.setUTCDate(untilDate.getUTCDate() - 7 * back);
  const until = untilDate.toISOString().slice(0, 10);
  const out = { ...empty };
  for (const row of rows) {
    if (row.date < from || row.date > until) continue;
    if (out[row.category] == null) continue;
    out[row.category] += Number(row.score) || 0;
  }
  return out;
}
function weeklyHistToken(store) {
  const series = store.prices?.symbols?.NQ?.series || [];
  const points = [];
  for (let i = 1; i < series.length; i += 1) {
    const prev = series[i - 1]?.close;
    const close = series[i]?.close;
    if (!prev || close == null) continue;
    points.push(`${String(series[i].date || "").replace(/-/g, "")}|${Math.round(((close - prev) / prev) * 10000) / 100}`);
  }
  return points.slice(-5).join(",");
}

function cleanToken(text) {
  return String(text || "").replace(/[^A-Za-z0-9]+/g, "").slice(0, 18);
}

function moodView(prices) {
  const vix = prices?.symbols?.VIX?.last;
  const nq = prices?.symbols?.NQ?.weekChangePct;
  if (vix == null) return { score: null, label: "–", text: "VIX mangler, så risikomodus vises ikke." };
  let score = Math.round(clamp((18 - vix) * 4, -100, 100));
  if (nq != null) score = Math.round(clamp(score + nq * 4, -100, 100));
  const label = score <= -20 ? "Risk-off" : score >= 20 ? "Risk-on" : "Nøytral";
  return { score, label, text: `${label}. VIX ${fmt(vix)}${nq == null ? "" : `, Nasdaq uke ${fmt(nq)} %`}.` };
}

function moodHistory(prices) {
  const vix = prices?.symbols?.VIX?.series || [];
  const nq = prices?.symbols?.NQ?.series || [];
  const nqByDate = new Map(nq.map((p) => [p.date, p.close]));
  const out = [];
  for (let i = 1; i < vix.length; i++) {
    const prevNq = nqByDate.get(vix[i - 1].date);
    const nowNq = nqByDate.get(vix[i].date);
    const day = prevNq && nowNq ? ((nowNq - prevNq) / prevNq) * 100 : 0;
    const score = Math.round(clamp((18 - vix[i].close) * 4 + day * 8, -100, 100));
    out.push({ date: vix[i].date, score });
  }
  return out.slice(-20);
}

function levelMap(prices) {
  const ids = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "NZDUSD", "USDCAD", "NQ", "ES", "YM", "GOLD", "UK100"];
  const out = {};
  for (const id of ids) {
    const row = prices?.symbols?.[id];
    const closes = (row?.series || []).map((p) => p.close).filter((n) => n != null);
    if (!row || row.last == null || closes.length < 5) {
      out[id] = null;
      continue;
    }
    const window = closes.slice(-20);
    out[id] = {
      last: row.last,
      support: Math.min(...window),
      resistance: Math.max(...window),
      low10: row.low10,
      high10: row.high10,
    };
  }
  return out;
}

function zoneMap(prices) {
  const out = {};
  for (const id of ["NQ", "ES", "YM", "GOLD", "UK100"]) {
    const series = prices?.symbols?.[id]?.series || [];
    out[id] = zonesFrom(series);
  }
  return out;
}

function zonesFrom(series) {
  const rows = series.filter((p) => p.close != null).slice(-40);
  if (rows.length < 8) return [];
  const zones = [];
  for (let i = 2; i < rows.length - 2; i++) {
    const low = rows[i].low ?? rows[i].close;
    const high = rows[i].high ?? rows[i].close;
    const prevLow = Math.min(rows[i - 1].low ?? rows[i - 1].close, rows[i - 2].low ?? rows[i - 2].close);
    const nextLow = Math.min(rows[i + 1].low ?? rows[i + 1].close, rows[i + 2].low ?? rows[i + 2].close);
    const prevHigh = Math.max(rows[i - 1].high ?? rows[i - 1].close, rows[i - 2].high ?? rows[i - 2].close);
    const nextHigh = Math.max(rows[i + 1].high ?? rows[i + 1].close, rows[i + 2].high ?? rows[i + 2].close);
    if (low <= prevLow && low <= nextLow) {
      zones.push({ kind: "Etterspørsel", low, high: low * 1.004, strength: "Middels", invalid: `Under ${fmt(low)}`, date: rows[i].date });
    }
    if (high >= prevHigh && high >= nextHigh) {
      zones.push({ kind: "Tilbud", low: high * 0.996, high, strength: "Middels", invalid: `Over ${fmt(high)}`, date: rows[i].date });
    }
  }
  return zones.slice(-6);
}

function surpriseScore(store, ccy, window) {
  const rows = (store.releases || []).filter((r) => r.currency === ccy && r.actual && r.forecast && r.date >= window.start && r.date <= window.end);
  if (!rows.length) return { score: 0, why: "Ingen slipp med både faktisk og ventet i vinduet." };
  let beat = 0;
  let miss = 0;
  for (const r of rows) {
    const a = firstNum(r.actual);
    const f = firstNum(r.forecast);
    if (a == null || f == null || a === f) continue;
    const better = r.rule === "inverse" ? a < f : a > f;
    if (better) beat += 1;
    else miss += 1;
  }
  const score = clamp((beat - miss) / 3, -2, 2);
  return { score, why: `${beat} bedre enn ventet, ${miss} svakere enn ventet.` };
}

function fxMomentum(ccy, prices) {
  const map = { EUR: "EURUSD", GBP: "GBPUSD", AUD: "AUDUSD", NZD: "NZDUSD" };
  if (ccy === "USD") {
    const ch = prices?.symbols?.DXY?.weekChangePct;
    return ch == null ? null : ch;
  }
  if (ccy === "JPY") {
    const ch = prices?.symbols?.USDJPY?.weekChangePct;
    return ch == null ? null : -ch;
  }
  if (ccy === "CAD") {
    const ch = prices?.symbols?.USDCAD?.weekChangePct;
    return ch == null ? null : -ch;
  }
  const ch = prices?.symbols?.[map[ccy]]?.weekChangePct;
  return ch == null ? null : ch;
}

function priceLine(prices, id, name) {
  const row = prices?.symbols?.[id];
  if (!row || row.last == null) return `${name}: –`;
  return `${name} ${fmt(row.last)}${row.weekChangePct == null ? "" : `, uke ${fmt(row.weekChangePct)} %`}`;
}

function strongest(factors) {
  const top = [...factors].sort((a, b) => Math.abs(b.score * b.weight) - Math.abs(a.score * a.weight))[0];
  return top ? `${top.name} ${signed(top.score)}` : "–";
}

function row(factor, score, why) {
  return { ...factor, score: Math.round(clamp(score, -2, 2) * 100) / 100, why };
}

function biasLabel(bull) {
  if (bull >= 70) return "Sterkt bullish";
  if (bull >= 58) return "Bullish";
  if (bull <= 30) return "Sterkt bearish";
  if (bull <= 42) return "Bearish";
  return "Nøytral";
}

function rateNumber(text) {
  if (!text) return null;
  const nums = String(text).replace(/,/g, ".").match(/\d+(?:\.\d+)?/g);
  if (!nums?.length) return null;
  return Number(nums[nums.length - 1]);
}

function averageRate(banks) {
  const vals = banks.map((b) => rateNumber(b.rate)).filter((n) => n != null);
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function pct(text, re) {
  const m = String(text).match(re);
  if (!m) return null;
  const raw = m[1] && /\d/.test(m[1]) ? m[1] : m[2];
  const n = Number(String(raw).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function firstNum(text) {
  const m = String(text).replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function fmt(n) {
  if (n == null || !Number.isFinite(Number(n))) return "–";
  return String(Math.round(Number(n) * 100) / 100).replace(".", ",");
}

function signed(n) {
  const v = Number(n) || 0;
  return `${v > 0 ? "+" : ""}${v}`;
}
