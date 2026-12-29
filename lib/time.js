const OSLO = "Europe/Oslo";

export function osloParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: OSLO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    weekday: parts.weekday,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

export function formatOslo(isoOrDate, withTime = true) {
  if (!isoOrDate) return "–";
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "–";
  const p = osloParts(d);
  const months = ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"];
  const day = String(Number(p.day));
  const mon = months[Number(p.month) - 1];
  if (!withTime) return `${day}. ${mon} ${p.year}`;
  return `${day}. ${mon} ${p.year} ${p.time}`;
}

export function osloDateOf(iso) {
  if (!iso) return "";
  // Date-only strings are treated as that calendar date, not shifted.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return osloParts(d).date;
}

/** Monday-start week containing the Oslo date. Returns YYYY-MM-DD Monday. */
export function mondayOf(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dow = utc.getUTCDay(); // 0 Sun
  const delta = dow === 0 ? -6 : 1 - dow;
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + n));
  return utc.toISOString().slice(0, 10);
}

export function compareDate(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The five Monday–Sunday weeks before the current week.
 * Current week is exposed separately, so the site always has
 * last 5 weeks rolling + current week.
 */
export function rollingWeeks(now = new Date()) {
  const today = osloParts(now).date;
  const currentMonday = mondayOf(today);
  const weeks = [];
  for (let i = 5; i >= 1; i--) {
    const start = addDays(currentMonday, -7 * i);
    const end = addDays(start, 6);
    const n = 6 - i;
    weeks.push({
      id: `w${n}`,
      label: `Uke ${n}`,
      start,
      end,
    });
  }
  return weeks;
}

/** Ranking and 5-week totals include the five previous weeks plus the current week so far. */
export function rankingWindow(now = new Date()) {
  const weeks = rollingWeeks(now);
  const current = currentWeekRange(now);
  const today = osloParts(now).date;
  return { start: weeks[0].start, end: today < current.end ? today : current.end, weeks, current };
}

export function currentWeekRange(now = new Date()) {
  const today = osloParts(now).date;
  const start = mondayOf(today);
  return { id: "current", label: "Denne uken", start, end: addDays(start, 6) };
}

export function inRange(dateStr, start, end) {
  return dateStr >= start && dateStr <= end;
}

export function weekLabelNb(week) {
  const a = formatOslo(week.start, false).replace(/ \d{4}$/, "");
  const b = formatOslo(week.end, false);
  return `${week.label}: ${a}–${b}`;
}
