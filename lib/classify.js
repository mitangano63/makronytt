import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const CURRENCIES = ["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD"];
export const CATEGORIES = [
  "Employment",
  "Inflation",
  "Productivity/Growth",
  "Manufacturing",
  "Housing",
  "Consumer",
  "Sentiment",
];

export const CATEGORY_NB = {
  Employment: "Arbeid",
  Inflation: "Inflasjon",
  "Productivity/Growth": "Vekst",
  Manufacturing: "Industri",
  Housing: "Bolig",
  Consumer: "Forbruk",
  Sentiment: "Stemning",
};

export function normTitle(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(m m|mom|mm)\b/g, "mm")
    .replace(/\b(y y|yoy|yy)\b/g, "yy")
    .replace(/\b(q q|qoq|qq)\b/g, "qq")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIASES = [
  ["non farm employment change", "nonfarm payrolls"],
  ["non farm payrolls", "nonfarm payrolls"],
  ["nonfarm employment change", "nonfarm payrolls"],
  ["adp non farm employment change", "adp employment change"],
  ["adp nonfarm employment change", "adp employment change"],
  ["average hourly earnings m m", "average hourly earnings mm"],
  ["unemployment claims", "initial jobless claims"],
  ["initial jobless claims", "initial jobless claims"],
  ["jolts job openings", "jolts job openings"],
  ["cb consumer confidence", "cb consumer confidence"],
  ["goods trade balance", "goods trade balance"],
  ["us goods trade balance advance", "goods trade balance"],
];

export function canonicalTitle(title) {
  let n = normTitle(title);
  for (const [from, to] of ALIASES) {
    if (n === from || n.startsWith(from + " ")) n = n.replace(from, to);
  }
  return n;
}

function loadSeedIndex() {
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, "data/seed/fx_5weeks_data.json"), "utf8"));
  const macro = JSON.parse(fs.readFileSync(path.join(ROOT, "data/seed/macro_5weeks_data.json"), "utf8"));
  const index = new Map();

  const add = (currency, indicator, meta) => {
    const key = `${currency}|${canonicalTitle(indicator)}`;
    if (!index.has(key)) index.set(key, meta);
  };

  for (const ccy of CURRENCIES) {
    const block = fx.currencies[ccy];
    for (const week of block.weeks || []) {
      for (const rel of week.releases || []) {
        add(ccy, rel.indicator, {
          side: rel.side || "Both",
          impact: rel.impact || "Low",
          category: rel.category || categoryFromMacro(rel.indicator) || guessCategory(rel.indicator),
          rule: rel.rule || guessRule(rel.indicator),
        });
      }
    }
  }

  // USD category membership from the G24 seed.
  const cats = macro.category_summaries?.categories || {};
  for (const [category, names] of Object.entries(cats)) {
    for (const name of names) {
      const key = `USD|${canonicalTitle(name)}`;
      const prev = index.get(key) || {};
      index.set(key, {
        side: prev.side || "Both",
        impact: prev.impact || "Low",
        category,
        rule: prev.rule || guessRule(name),
      });
    }
  }
  return index;
}

function categoryFromMacro(indicator) {
  return null;
}

let SEED_INDEX = null;
function seedIndex() {
  if (!SEED_INDEX) SEED_INDEX = loadSeedIndex();
  return SEED_INDEX;
}

export function guessRule(title) {
  const t = normTitle(title);
  if (
    /(unemployment rate|jobless claims|claimant count|unemployment change|initial claims|continuing claims)/.test(t) &&
    !/(earnings|wage|employment change|payroll)/.test(t)
  ) {
    return "inverse";
  }
  if (/public sector net borrowing|budget deficit/.test(t)) return "inverse";
  return "normal";
}

export function guessCategory(title) {
  const t = normTitle(title);
  if (/(employ|unemploy|jobless|claimant|payroll|jolts|adp|wage|earnings|labour|labor|nonfarm|non farm)/.test(t)) {
    return "Employment";
  }
  if (/(cpi|ppi|pce|inflation|price index|prices paid|wpi|sppi|rpi|trimmed)/.test(t)) return "Inflation";
  if (/(pmi|industrial production|factory|manufactur|capacity|empire|philly|philadelphia|richmond|chicago pmi|ism manufacturing)/.test(t)) {
    return "Manufacturing";
  }
  if (/(home|housing|house price|hpi|building permit|mortgage|construction|nahb)/.test(t)) return "Housing";
  if (/(retail|consumer spending|personal spending|personal income|household spending|credit card)/.test(t)) {
    return "Consumer";
  }
  if (/(confidence|sentiment|zew|ifo|tankan|climate|optimism|nfib)/.test(t)) return "Sentiment";
  if (/(gdp|rate|fomc|trade|production|orders|profit|investment)/.test(t)) return "Productivity/Growth";
  return "Productivity/Growth";
}

export function guessSide(title) {
  const t = normTitle(title);
  if (/(retail|consumer confidence|consumer sentiment|personal spending|personal income|durable goods|home sales|pending home|household spending|gfk|westpac consumer)/.test(t)) {
    return "Demand";
  }
  if (/(cpi|pce|gdp|cash rate|bank rate|policy rate|overnight rate|federal funds|official cash|services pmi|flash services|inflation expectation)/.test(t)) {
    return "Both";
  }
  if (/(employ|unemploy|jobless|claim|wage|earnings|payroll|jolts|ppi|industrial|housing start|building permit|trade balance|manufacturing)/.test(t)) {
    return "Supply";
  }
  return "Both";
}

export function isLabour(title, category) {
  const t = normTitle(title);
  if (/productivity/.test(t)) return false;
  if (category === "Employment") return true;
  return /(employ|unemploy|jobless|claimant|payroll|jolts|adp|wage|hourly earnings|cash earnings|average earnings|labour|labor|nonfarm|non farm|job advertisement|payrolls)/.test(t);
}

export function isNoise(title, impact) {
  const t = normTitle(title);
  if (normalizeHoliday(impact)) return true;
  if (/(bank holiday|holiday)/.test(t)) return true;
  if (/(speaks|speech|testimony|auction|cftc|bond auction|note auction|bill auction)/.test(t)) return true;
  return false;
}

function normalizeHoliday(impact) {
  return String(impact || "").toLowerCase() === "holiday";
}

/**
 * Classify a live or seed indicator.
 * Seed mapping wins when the title matches a verified indicator.
 */
export function classify(currency, title, feedImpact) {
  const key = `${currency}|${canonicalTitle(title)}`;
  const hit = seedIndex().get(key);
  if (hit) {
    return {
      side: hit.side,
      impact: hit.impact,
      category: hit.category || guessCategory(title),
      rule: hit.rule || guessRule(title),
      mapped: true,
    };
  }
  // Fuzzy: seed title contained in live title or vice versa, same currency.
  const live = canonicalTitle(title);
  for (const [k, meta] of seedIndex()) {
    if (!k.startsWith(currency + "|")) continue;
    const seedTitle = k.slice(currency.length + 1);
    if (seedTitle.length >= 8 && (live.includes(seedTitle) || seedTitle.includes(live))) {
      return { ...meta, category: meta.category || guessCategory(title), mapped: true };
    }
  }
  const impact = feedImpact === "High" || feedImpact === "Medium" || feedImpact === "Low"
    ? feedImpact
    : "Low";
  return {
    side: guessSide(title),
    impact,
    category: guessCategory(title),
    rule: guessRule(title),
    mapped: false,
  };
}

export function lookupSeedMeta(currency, title) {
  return seedIndex().get(`${currency}|${canonicalTitle(title)}`) || null;
}
