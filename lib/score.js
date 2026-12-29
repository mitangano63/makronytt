/** Scoring used by the trader: Actual vs Previous, not vs forecast. */

const IMPACT_POINTS = { High: 3, Medium: 2, Low: 1, high: 3, medium: 2, low: 1 };

export function impactPoints(impact) {
  return IMPACT_POINTS[impact] || 0;
}

export function normalizeImpact(impact) {
  const s = String(impact || "").trim().toLowerCase();
  if (s === "high" || s === "høy" || s === "hoy") return "High";
  if (s === "medium" || s === "middels") return "Medium";
  if (s === "low" || s === "lav") return "Low";
  if (s === "holiday") return "Holiday";
  return "";
}

/**
 * Parse a calendar value into a comparable number.
 * Returns null when the value is missing. Never invents a number.
 */
export function parseValue(raw) {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = String(raw).trim();
  if (!s) return null;
  if (/^(n\/?a|na|–|-|—|null|none)$/i.test(s)) return null;

  // Prefer the first published figure; notes after it are ignored.
  s = s.replace(/\u2212/g, "-");
  const m = s.match(/-?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  let n = Number(m[0].replace(",", "."));
  if (!Number.isFinite(n)) return null;

  const tail = s.slice(m.index + m[0].length);
  const unitChunk = `${m[0]}${tail.slice(0, 8)}`;
  if (/[0-9]\s*K\b/i.test(unitChunk) || /K\b/.test(tail.slice(0, 3))) n *= 1e3;
  else if (/[0-9]\s*M\b/i.test(unitChunk) || /^M\b/.test(tail.trim())) n *= 1e6;
  else if (/[0-9]\s*B\b/i.test(unitChunk) || /^B\b/.test(tail.trim())) n *= 1e9;
  else if (/[0-9]\s*T\b/i.test(unitChunk)) n *= 1e12;
  return n;
}

export function valuesEqual(a, b) {
  if (a == null || b == null) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= 1e-9 * scale;
}

/**
 * @returns {number|null} signed points, 0 if unchanged, null if it cannot be scored
 */
export function scoreRelease({ actual, previous, impact, rule }) {
  const pts = impactPoints(normalizeImpact(impact) || impact);
  if (!pts) return null;
  const a = parseValue(actual);
  const p = parseValue(previous);
  if (a == null || p == null) return null;
  if (valuesEqual(a, p)) return 0;
  const inverse = rule === "inverse";
  const bullish = inverse ? a < p : a > p;
  return bullish ? pts : -pts;
}

export function scoreLabel(score) {
  if (score == null || Number.isNaN(score)) return "–";
  if (score > 0) return `+${score}`;
  return String(score);
}

export function formatMaybe(value) {
  if (value == null) return "–";
  const s = String(value).trim();
  if (!s || /^(n\/?a|na|null|none)$/i.test(s)) return "–";
  return s;
}
