import { classify, canonicalTitle, isNoise, CURRENCIES } from "./classify.js";
import { formatMaybe, normalizeImpact, scoreRelease } from "./score.js";
import {
  fetchBiquoteRange,
  fetchEarnings,
  fetchForexFactoryWeek,
  fetchFredLabour,
  fetchPipAtlasActuals,
  fetchPolicyRates,
  fetchShowMyTrades,
  INDEX_SYMBOLS,
} from "./sources.js";
import { fetchCot, fetchEarningsReactions, fetchFearGreed, fetchPrices, fetchRetail, fetchTalks } from "./markets.js";
import { appendLog, readJson, readStore, writeStore } from "./store.js";
import { addDays, osloDateOf, osloParts } from "./time.js";

const SEED_LOCK_UNTIL = "2026-12-28";

export function importSeed() {
  const fx = readJson("data/seed/fx_5weeks_data.json");
  const releases = [];
  for (const ccy of CURRENCIES) {
    const block = fx.currencies[ccy];
    for (const week of block.weeks || []) {
      for (const rel of week.releases || []) {
        const meta = classify(ccy, rel.indicator, rel.impact);
        releases.push({
          id: `seed|${ccy}|${rel.release_date}|${canonicalTitle(rel.indicator)}`,
          currency: ccy,
          title: rel.indicator,
          date: rel.release_date,
          timeOslo: seedTimeOslo(rel),
          impact: rel.impact,
          side: rel.side || meta.side,
          category: rel.category || meta.category,
          rule: rel.rule || meta.rule,
          actual: cleanSeed(rel.actual),
          forecast: cleanSeed(rel.forecast),
          previous: cleanSeed(rel.previous),
          score: typeof rel.score === "number" ? rel.score : null,
          scoreLocked: true,
          source: "seed",
          note: rel.note || "",
          period: rel.reference_period || "",
        });
      }
    }
  }
  return {
    version: 1,
    seededAt: new Date().toISOString(),
    lastUpdated: null,
    lastUpdateOk: false,
    sources: {},
    releases,
    earnings: { events: [], updatedAt: null, source: null },
    policy: { banks: {}, errors: [], fetchedAt: null },
    upcoming: [],
  };
}

function cleanSeed(v) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s || /^n\/?a$/i.test(s)) return null;
  return s;
}

function seedTimeOslo(rel) {
  // USD seed times are ET. Other currencies used UTC when present.
  if (rel.time_et) return etToOsloLabel(rel.release_date, rel.time_et);
  if (rel.time_utc) return utcToOsloLabel(rel.release_date, rel.time_utc);
  return null;
}

function etToOsloLabel(date, hhmm) {
  // December 2026: Oslo is UTC+1, New York is UTC-5, so Oslo = ET + 6h.
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h)) return null;
  let minutes = h * 60 + m + 6 * 60;
  let dayShift = 0;
  if (minutes >= 24 * 60) {
    minutes -= 24 * 60;
    dayShift = 1;
  }
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${addDays(date, dayShift)} ${hh}:${mm}`;
}

function utcToOsloLabel(date, hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  if (!Number.isFinite(h)) return null;
  let minutes = h * 60 + (m || 0) + 60; // CET in December
  let dayShift = 0;
  if (minutes >= 24 * 60) {
    minutes -= 24 * 60;
    dayShift = 1;
  }
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${addDays(date, dayShift)} ${hh}:${mm}`;
}

function eventKey(currency, date, title) {
  return `${currency}|${date}|${canonicalTitle(title)}`;
}

function findRelease(releases, currency, date, title) {
  const key = eventKey(currency, date, title);
  let hit = releases.find((r) => eventKey(r.currency, r.date, r.title) === key);
  if (hit) return hit;
  const live = canonicalTitle(title);
  return releases.find((r) => {
    if (r.currency !== currency || r.date !== date) return false;
    const other = canonicalTitle(r.title);
    return other.length >= 8 && live.length >= 8 && (other.includes(live) || live.includes(other));
  });
}

function mergeField(current, incoming, locked) {
  if (locked) return current;
  if (incoming == null || incoming === "") return current;
  return incoming;
}

export async function runUpdate({ reason = "scheduled" } = {}) {
  const started = new Date();
  let store = readStore();
  if (!store) store = importSeed();

  const status = {
    reason,
    startedAt: started.toISOString(),
    ok: false,
    sources: {},
    added: 0,
    updated: 0,
    errors: [],
  };

  const today = osloParts(started).date;
  const from = addDays(today, -10);
  const to = addDays(today, 40);

  const jobs = await Promise.allSettled([
    fetchForexFactoryWeek(),
    fetchShowMyTrades(),
    fetchBiquoteRange(from, to),
    fetchPipAtlasActuals(),
    fetchFredLabour(),
    fetchPolicyRates(),
    fetchEarnings(INDEX_SYMBOLS),
  ]);

  const [ff, smt, bq, pip, fred, policy, earnings] = jobs.map((j, i) => {
    const names = ["forexfactory", "showmytrades", "biquote", "pipatlas", "fred", "policy", "earnings"];
    if (j.status === "fulfilled") {
      status.sources[names[i]] = { ok: true };
      if (names[i] === "fred") {
        const series = Object.values(j.value || {});
        const failed = series.filter((s) => s?.error || !s?.rows?.length);
        status.sources.fred = {
          ok: failed.length === 0,
          series: series.length,
          failed: failed.map((s) => s.seriesId),
        };
        if (failed.length) status.errors.push(`fred: ${failed.map((s) => s.seriesId).join(", ")}`);
      }
      return j.value;
    }
    status.sources[names[i]] = { ok: false, error: String(j.reason?.message || j.reason) };
    status.errors.push(`${names[i]}: ${j.reason?.message || j.reason}`);
    return null;
  });

  const incoming = [];
  if (ff?.events) incoming.push(...ff.events);
  if (smt?.events) incoming.push(...smt.events);
  if (bq?.events) incoming.push(...bq.events);

  // Apply PipAtlas actuals onto matching incoming rows by currency + normalized title + nearby time.
  if (pip?.actuals?.length) {
    for (const ev of incoming) {
      if (ev.actual) continue;
      const ts = Math.floor(new Date(ev.time).getTime() / 1000);
      const keyTitle = canonicalTitle(ev.title).replace(/\s+/g, " ");
      const hit = pip.actuals.find((a) => {
        if (a.currency !== ev.currency || !a.actual) return false;
        if (Math.abs(a.ts - ts) > 3600) return false;
        const ak = canonicalTitle(a.titleKey);
        return ak && (keyTitle.includes(ak) || ak.includes(keyTitle) || similar(keyTitle, ak));
      });
      if (hit) ev.actual = hit.actual;
    }
  }

  const byKey = new Map();
  for (const ev of incoming) {
    if (!ev?.currency || !ev?.title || !ev?.time) continue;
    if (isNoise(ev.title, ev.impact)) continue;
    const date = osloDateOf(ev.time);
    if (!date) continue;
    const key = eventKey(ev.currency, date, ev.title);
    const prev = byKey.get(key) || {
      currency: ev.currency,
      title: ev.title,
      time: ev.time,
      date,
      impact: ev.impact,
      forecast: null,
      previous: null,
      actual: null,
      sources: [],
    };
    // Prefer a more specific title from ForexFactory / ShowMyTrades over biquote when both exist.
    if (ev.source === "forexfactory" || ev.source === "showmytrades") prev.title = ev.title;
    if (ev.impact && (!prev.impact || rankImpact(ev.impact) > rankImpact(prev.impact))) {
      // Keep the feed impact only as fallback; classification may override.
      prev.feedImpact = ev.impact;
    }
    if (!prev.forecast && ev.forecast) prev.forecast = ev.forecast;
    if (!prev.previous && ev.previous) prev.previous = ev.previous;
    if (!prev.actual && ev.actual) prev.actual = ev.actual;
    // If a later source has an actual and the stored one is empty, take it.
    if (ev.actual) prev.actual = prev.actual || ev.actual;
    if (ev.forecast && ev.source !== "biquote") prev.forecast = ev.forecast;
    if (ev.previous && ev.source !== "biquote") prev.previous = ev.previous;
    prev.sources.push(ev.source);
    if (new Date(ev.time) < new Date(prev.time)) prev.time = ev.time;
    byKey.set(key, prev);
  }

  fillLabourFromFred(byKey, fred, started);

  for (const ev of byKey.values()) {
    const meta = classify(ev.currency, ev.title, ev.feedImpact || ev.impact);
    const existing = findRelease(store.releases, ev.currency, ev.date, ev.title);
    const locked = existing?.source === "seed" && existing.date <= SEED_LOCK_UNTIL;

    if (existing) {
      if (!locked) {
        const before = existing.actual;
        existing.forecast = mergeField(existing.forecast, ev.forecast, false);
        existing.previous = mergeField(existing.previous, ev.previous, false);
        existing.actual = mergeField(existing.actual, ev.actual, false);
        existing.timeOslo = osloStamp(ev.time) || existing.timeOslo;
        if (!existing.scoreLocked) {
          existing.score = scoreRelease(existing);
        }
        existing.liveSources = [...new Set([...(existing.liveSources || []), ...ev.sources])];
        if (before !== existing.actual) status.updated += 1;
      } else if (!existing.actual && ev.actual) {
        // Seed row missing an actual: fill it, but keep the verified score.
        existing.actual = ev.actual;
        status.updated += 1;
      }
      continue;
    }

    // Seed window is the verified history. Live feed appends from the next day.
    if (ev.date <= SEED_LOCK_UNTIL) continue;

    const row = {
      id: `live|${ev.currency}|${ev.date}|${canonicalTitle(ev.title)}`,
      currency: ev.currency,
      title: ev.title,
      date: ev.date,
      timeOslo: osloStamp(ev.time),
      impact: meta.impact,
      side: meta.side,
      category: meta.category,
      rule: meta.rule,
      actual: ev.actual || null,
      forecast: ev.forecast || null,
      previous: ev.previous || null,
      score: null,
      scoreLocked: false,
      source: "live",
      liveSources: [...new Set(ev.sources)],
      note: "",
      period: "",
    };
    row.score = scoreRelease(row);
    store.releases.push(row);
    status.added += 1;
  }

  // Upcoming: events from today forward that are not noise.
  // If every calendar feed failed, keep the previous calendar instead of publishing an empty one.
  const calendarOk = Boolean(ff?.events || smt?.events || bq?.events);
  if (calendarOk) store.upcoming = [...byKey.values()]
    .filter((ev) => ev.date >= today && ev.date <= to)
    .sort((a, b) => String(a.time || a.date).localeCompare(String(b.time || b.date)) || String(a.currency).localeCompare(String(b.currency)))
    .slice(0, 1200)
    .map((ev) => {
      const meta = classify(ev.currency, ev.title, ev.feedImpact || ev.impact);
      return {
        currency: ev.currency,
        title: ev.title,
        date: ev.date,
        time: ev.time || null,
        timeOslo: osloStamp(ev.time),
        impact: meta.impact,
        forecast: ev.forecast,
        previous: ev.previous,
        actual: ev.actual,
        rule: meta.rule,
      };
    });

  if (policy) {
    const previousBanks = store.policy?.banks || {};
    store.policy = {
      ...policy,
      banks: { ...previousBanks, ...(policy.banks || {}) },
    };
    status.sources.policy = { ok: true, banks: Object.keys(store.policy.banks || {}), errors: policy.errors || [] };
  }

  if (earnings) {
    const nextEarnings = buildEarningsStore(earnings, started);
    if ((nextEarnings.events || []).length) {
      const previousReactions = new Map((store.earnings?.events || []).map((row) => [`${row.symbol}|${row.date}`, row.reactionPct]));
      for (const row of nextEarnings.events) {
        const prev = previousReactions.get(`${row.symbol}|${row.date}`);
        if (row.reactionPct == null && prev != null) row.reactionPct = prev;
      }
      store.earnings = nextEarnings;
    }
    status.sources.earnings = {
      ok: true,
      calendarCount: earnings.calendarCount,
      kept: store.earnings?.events?.length || 0,
    };
  }

  if (store.earnings?.events?.length) {
    try {
      const reactions = await fetchEarningsReactions(store.earnings.events);
      for (const row of store.earnings.events) {
        const key = `${row.symbol}|${row.date}`;
        if (reactions[key] != null) row.reactionPct = reactions[key];
      }
      status.sources.earningsReaction = { ok: true };
    } catch (err) {
      status.sources.earningsReaction = { ok: false, error: String(err.message || err) };
    }
  }

  const extras = await Promise.allSettled([fetchCot(), fetchPrices(), fetchRetail(), fetchTalks(), fetchFearGreed()]);
  const extraNames = ["cot", "prices", "retail", "talks", "fearGreed"];
  extras.forEach((job, i) => {
    const name = extraNames[i];
    if (job.status === "fulfilled") {
      store[name] = keepLastGood(name, store[name], job.value);
      const failed = name === "prices"
        ? Object.values(job.value.symbols || {}).filter((s) => s.last == null).length
        : name === "talks"
          ? (job.value.errors || []).length
          : name === "cot"
            ? (job.value.markets || []).filter((m) => m.net == null).length
            : 0;
      const talksPartial = name === "talks" && (job.value.items || []).length > 0;
      status.sources[name] = { ok: failed === 0 || talksPartial, failed, errors: name === "talks" ? job.value.errors || [] : undefined };
      if (failed && !talksPartial) status.errors.push(`${name}: ${failed} mangler`);
      if (talksPartial && failed) status.sources[name].note = (job.value.errors || []).join("; ");
    } else {
      status.sources[name] = { ok: false, error: String(job.reason?.message || job.reason) };
      status.errors.push(`${name}: ${job.reason?.message || job.reason}`);
    }
  });

  const refreshed = Object.values(status.sources).some((source) => source && source.ok);
  if (!refreshed) {
    status.finishedAt = new Date().toISOString();
    status.ok = false;
    status.releaseCount = store.releases.length;
    status.durationMs = Date.now() - started.getTime();
    status.errors.push("ingen kilde svarte");
    return { store, status, unchanged: true };
  }

  store.lastUpdated = new Date().toISOString();
  store.lastUpdateOk = status.errors.length === 0;
  store.sources = status.sources;
  status.finishedAt = store.lastUpdated;
  status.ok = status.errors.length < 4; // partial success still counts if most sources answered
  status.releaseCount = store.releases.length;
  status.durationMs = Date.now() - started.getTime();
  store.publicRuns = [...(store.publicRuns || []), {
    reason: status.reason,
    startedAt: status.startedAt,
    finishedAt: status.finishedAt,
    ok: status.ok,
  }].slice(-12);
  writeStore(store);

  appendLog(status);
  return { store, status };
}

function keepLastGood(name, previous, next) {
  if (!previous) return next;
  if (name === "prices") {
    const symbols = { ...(previous.symbols || {}) };
    for (const [id, row] of Object.entries(next.symbols || {})) {
      if (row?.last != null && Array.isArray(row.series) && row.series.length) symbols[id] = row;
      else if (!symbols[id]) symbols[id] = row;
    }
    return { ...next, symbols };
  }
  if (name === "cot") {
    const prevById = new Map((previous.markets || []).map((market) => [market.id, market]));
    const markets = (next.markets || []).map((market) => {
      const prev = prevById.get(market.id);
      if (market.net == null && prev?.net != null) return prev;
      return market;
    });
    return { ...next, markets, reportDate: next.reportDate || previous.reportDate || null };
  }
  if (name === "talks") {
    if (!(next.items || []).length && (previous.items || []).length) {
      return { ...previous, fetchedAt: next.fetchedAt, errors: next.errors || [] };
    }
    const failedBanks = new Set((next.errors || []).map((line) => String(line).split(":")[0]));
    if (!failedBanks.size) return next;
    const kept = (previous.items || []).filter((item) => failedBanks.has(item.bank));
    const items = [...(next.items || []), ...kept]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 48);
    return { ...next, items };
  }
  if (name === "retail" && !Object.values(next.pairs || {}).some((pair) => pair?.long != null) && previous.pairs) {
    return previous;
  }
  if (name === "fearGreed" && next.score == null && previous.score != null) return previous;
  return next;
}

function rankImpact(impact) {
  const n = normalizeImpact(impact);
  if (n === "High") return 3;
  if (n === "Medium") return 2;
  if (n === "Low") return 1;
  return 0;
}

function similar(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const as = new Set(a.split(" ").filter((w) => w.length > 2));
  const bs = new Set(b.split(" ").filter((w) => w.length > 2));
  if (!as.size || !bs.size) return false;
  let hit = 0;
  for (const w of as) if (bs.has(w)) hit += 1;
  return hit >= Math.min(2, as.size, bs.size) && hit / Math.max(as.size, bs.size) >= 0.5;
}

function osloStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = osloParts(d);
  return `${p.date} ${p.time}`;
}

function fillLabourFromFred(byKey, fred, now) {
  if (!fred) return;
  const nowMs = now.getTime();
  for (const ev of byKey.values()) {
    if (ev.currency !== "USD" || ev.actual) continue;
    const t = new Date(ev.time).getTime();
    if (!Number.isFinite(t) || t > nowMs) continue;
    const title = canonicalTitle(ev.title);

    if (title.includes("initial jobless claims") && !title.includes("average")) {
      const filled = fredClaims(fred.ICSA, ev.date);
      if (filled) {
        ev.actual = filled.actual;
        if (!ev.previous && filled.previous) ev.previous = filled.previous;
        ev.sources.push("fred:ICSA");
      }
    } else if (title.includes("continuing jobless claims")) {
      const filled = fredClaims(fred.CCSA, ev.date);
      if (filled) {
        ev.actual = filled.actual;
        ev.sources.push("fred:CCSA");
      }
    } else if (title === "unemployment rate" || title.startsWith("unemployment rate")) {
      const filled = fredMonthly(fred.UNRATE, ev.date, (v) => `${trim(v)}%`);
      if (filled) {
        ev.actual = filled.actual;
        ev.sources.push("fred:UNRATE");
      }
    } else if (title.includes("jolts")) {
      const filled = fredMonthly(fred.JTSJOL, ev.date, (v) => `${trim(Number(v) / 1000)}M`);
      if (filled) {
        ev.actual = filled.actual;
        ev.sources.push("fred:JTSJOL");
      }
    } else if (title.includes("nonfarm payroll") || title.includes("non farm employment")) {
      const filled = fredPayrollChange(fred.PAYEMS, ev.date);
      if (filled) {
        ev.actual = filled;
        ev.sources.push("fred:PAYEMS");
      }
    } else if (title.includes("average hourly earnings") && title.includes("yy")) {
      const filled = fredAheChange(fred.CES0500000003, ev.date, 12);
      if (filled) {
        ev.actual = filled;
        ev.sources.push("fred:CES0500000003");
      }
    } else if (title.includes("average hourly earnings")) {
      const filled = fredAheChange(fred.CES0500000003, ev.date, 1);
      if (filled) {
        ev.actual = filled;
        ev.sources.push("fred:CES0500000003");
      }
    }
  }
}

function fredClaims(series, releaseDate) {
  if (!series?.rows?.length) return null;
  // Claims released on Thursday cover the week ending the previous Saturday.
  // Use the latest FRED observation whose week-ending date is before the release date.
  const rows = series.rows.filter((r) => r.date < releaseDate);
  if (!rows.length) return null;
  const last = rows[rows.length - 1];
  const prev = rows[rows.length - 2];
  // Only accept if the observation is within 10 days of the release.
  if (daysBetween(last.date, releaseDate) > 10) return null;
  return {
    actual: `${Math.round(Number(last.value) / 1000)}K`,
    previous: prev ? `${Math.round(Number(prev.value) / 1000)}K` : null,
  };
}

function fredMonthly(series, releaseDate, fmt) {
  if (!series?.rows?.length) return null;
  // Monthly prints are released in the following month. Use the latest observation
  // dated before the release month.
  const releaseMonth = releaseDate.slice(0, 7);
  const rows = series.rows.filter((r) => r.date.slice(0, 7) < releaseMonth);
  if (!rows.length) return null;
  const last = rows[rows.length - 1];
  return { actual: fmt(last.value) };
}

function fredAheChange(series, releaseDate, monthsBack) {
  if (!series?.rows?.length) return null;
  const releaseMonth = releaseDate.slice(0, 7);
  const rows = series.rows.filter((r) => r.date.slice(0, 7) < releaseMonth);
  if (rows.length <= monthsBack) return null;
  const last = Number(rows[rows.length - 1].value);
  const base = Number(rows[rows.length - 1 - monthsBack].value);
  if (!Number.isFinite(last) || !Number.isFinite(base) || base === 0) return null;
  const pct = ((last - base) / base) * 100;
  return `${(Math.round(pct * 10) / 10).toFixed(1)}%`;
}

function fredPayrollChange(series, releaseDate) {
  if (!series?.rows?.length) return null;
  const releaseMonth = releaseDate.slice(0, 7);
  const rows = series.rows.filter((r) => r.date.slice(0, 7) < releaseMonth);
  if (rows.length < 2) return null;
  const last = Number(rows[rows.length - 1].value);
  const prev = Number(rows[rows.length - 2].value);
  if (!Number.isFinite(last) || !Number.isFinite(prev)) return null;
  const changeK = Math.round(last - prev); // PAYEMS is already in thousands
  return `${changeK}K`;
}

function daysBetween(a, b) {
  return Math.abs((new Date(a) - new Date(b)) / 86400000);
}

function trim(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return String(n);
  return String(Math.round(x * 1000) / 1000);
}

function buildEarningsStore(earnings, now) {
  const today = osloParts(now).date;
  const events = [];
  const seen = new Set();
  const latestReported = new Map();

  for (const ev of earnings.events || []) {
    if (!INDEX_SYMBOLS.includes(ev.symbol)) continue;
    const key = `${ev.symbol}|${ev.time || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const eventDate = ev.time ? osloDateOf(ev.time) : null;
    if (eventDate && eventDate <= today) {
      const prev = latestReported.get(ev.symbol);
      if (!prev || eventDate >= prev) latestReported.set(ev.symbol, eventDate);
    }
    events.push(earningsRow(ev, earnings.details?.[ev.symbol], today, false));
  }

  for (const symbol of INDEX_SYMBOLS) {
    if (events.some((e) => e.symbol === symbol)) continue;
    const detail = earnings.details?.[symbol];
    if (!detail?.nextDate) continue;
    events.push(earningsRow({ symbol, time: null, name: COMPANY_NAMES[symbol] || symbol }, detail, today, false));
  }

  // Revenue from the latest income statement belongs only on the latest reported date.
  for (const row of events) {
    const detail = earnings.details?.[row.symbol];
    const reported = !!(row.date && row.date <= today);
    if (!reported || latestReported.get(row.symbol) !== row.date) continue;
    if (detail?.revenueActual != null && detail?.quarterEnd && detail?.revenueQuarterEnd === detail.quarterEnd) {
      row.revenueActual = detail.revenueActual;
      if (detail.revenueEstimate != null) row.revenueEstimate = detail.revenueEstimate;
      row.revenueResult = beatMiss(row.revenueActual, row.revenueEstimate);
    }
  }

  events.sort((a, b) => String(a.time || a.date || "").localeCompare(String(b.time || b.date || "")));
  return {
    updatedAt: now.toISOString(),
    source: "Yahoo Finance (gratis, uten nøkkel)",
    events,
    note: "Både nylige resultater og kommende datoer vises. EPS kommer fra Yahoo-kalenderen. Omsetning vises bare når både faktisk tall og estimat finnes. Mangler tall vises som –.",
  };
}

function earningsRow(ev, detail, today, attachRevenue) {
  const time = ev?.time || null;
  const eventDate = time ? osloDateOf(time) : detail?.nextDate || null;
  const reported = !!(eventDate && eventDate <= today);
  // Upcoming reports must not inherit last quarter's actuals.
  const epsActual = reported ? (ev?.epsActual ?? null) : null;
  const epsEstimate = ev?.epsEstimate ?? (reported ? null : detail?.estimateEpsNow) ?? null;
  let revenueActual = null;
  let revenueEstimate = detail?.estimateRevenueNow ?? null;
  if (attachRevenue && reported && detail?.revenueActual != null && detail?.quarterEnd && detail?.revenueQuarterEnd === detail.quarterEnd) {
    revenueActual = detail.revenueActual;
    if (detail.revenueEstimate != null) revenueEstimate = detail.revenueEstimate;
  }
  const symbol = ev.symbol;
  return {
    symbol,
    name: ev?.name || COMPANY_NAMES[symbol] || symbol,
    time,
    date: eventDate,
    timeOslo: time ? osloStamp(time) : detail?.nextDate || null,
    session: sessionNb(ev?.session),
    epsActual,
    epsEstimate,
    surprisePct: reported ? (ev?.surprisePct ?? surprise(epsActual, epsEstimate)) : null,
    epsResult: beatMiss(epsActual, epsEstimate),
    revenueActual,
    revenueEstimate,
    revenueResult: beatMiss(revenueActual, revenueEstimate),
    marketCap: ev?.marketCap ?? null,
    mega: ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA"].includes(symbol),
    source: "Yahoo Finance",
  };
}

const COMPANY_NAMES = {
  NVDA: "NVIDIA",
  AAPL: "Apple",
  MSFT: "Microsoft",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta",
  TSLA: "Tesla",
};

function sessionNb(code) {
  if (!code) return "–";
  const c = String(code).toUpperCase();
  if (c === "BMO") return "Før åpning";
  if (c === "AMC") return "Etter stengetid";
  if (c === "TAS") return "Tidspunkt meldt";
  return code;
}

function beatMiss(actual, estimate) {
  if (actual == null || estimate == null) return null;
  if (actual > estimate) return "beat";
  if (actual < estimate) return "miss";
  return "inline";
}

function surprise(actual, estimate) {
  if (actual == null || estimate == null || estimate === 0) return null;
  return ((actual - estimate) / Math.abs(estimate)) * 100;
}

export function ensureSeeded() {
  let store = readStore();
  if (!store) {
    store = importSeed();
    writeStore(store);
  }
  return store;
}

export { formatMaybe };
