const GROUPS = [
  { id: "fx", label: "Valuta", tabs: [
    ["news", "Nyheter"], ["today", "I dag"], ["pdir", "Par-retning"], ["moves", "Store bevegelser"], ["updates", "Store bevegelser · oppdatering"],
    ["overview", "Oversikt"], ["prob", "Sannsynlighet"], ["outlook", "AI-utsikt"], ["summary", "Sammendrag"],
    ["macro", "Makrokjede"], ["banks", "Sentralbanker"], ["cats", "Kategorier"], ["history", "Historikk"],
    ["talk", "Sentralbankprat"], ["cot", "COT"], ["retail", "Retail-sentiment"], ["tv", "TradingView"],
  ]},
  { id: "idx", label: "Indekser og gull", tabs: [
    ["gnews", "Nyheter"], ["gtoday", "I dag"], ["gmoves", "Store bevegelser"], ["gupdates", "Store bevegelser · oppdatering"], ["goverview", "Oversikt"],
    ["gprob", "Sannsynlighet"], ["goutlook", "AI-utsikt"], ["gsummary", "Sammendrag"], ["gmacro", "Makrokjede"],
    ["earnings", "Earnings"], ["gcats", "Kategorier"], ["ghistory", "Historikk"], ["fed", "Fed"],
    ["gcot", "COT"], ["gretail", "Retail-sentiment"], ["gtv", "TradingView"],
  ]},
  { id: "data", label: "Kalender og data", tabs: [
    ["calendar", "Kalender"], ["labour", "Arbeidsmarked"], ["earnings", "Earnings"],
  ]},
  { id: "cb", label: "Sentralbanker", tabs: [
    ["banks", "Sentralbanker"], ["talk", "Sentralbankprat"], ["fed", "Fed"],
  ]},
  { id: "guide", label: "Guide", tabs: [["guide", "Guide"], ["sources", "Kilder"]] },
];

const state = { group: "fx", tab: "news", currency: "ALL", week: "w5", data: null, histWeek: null, instrument: "NQ", catMode: "cat", modal: null, more: {}, prices: {}, copied: false, open: {}, day: null, lab: null, fxcat: null, pairWhy: null, ready: false };
const groupsEl = document.getElementById("groups");
const tabsEl = document.getElementById("tabs");
const app = document.getElementById("app");
const meta = document.getElementById("meta");

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.modal) { state.modal = null; render(); }
});

document.getElementById("theme").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
};

groupsEl.onclick = (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  state.group = btn.dataset.group;
  state.tab = GROUPS.find((g) => g.id === state.group).tabs[0][0];
  drawNav();
  render();
};
tabsEl.onclick = (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  state.tab = btn.dataset.tab;
  drawNav();
  render();
};
app.onclick = (e) => {
  if (e.target.classList?.contains("modal") || e.target.closest("[data-close]")) { state.modal = null; render(); return; }
  const btn = e.target.closest("button, .rank[data-open], [data-jump], [data-hw], [data-inst], [data-cat], [data-more], [data-mode], [data-day], [data-lab], [data-fxcat], [data-pair]");
  if (!btn) return;
  if (btn.dataset.ccy) state.currency = btn.dataset.ccy;
  if (btn.dataset.week) state.week = btn.dataset.week;
  if (btn.dataset.open) { state.currency = btn.dataset.open; state.week = state.data.weeks.at(-1).id; }
  if (btn.dataset.jump) { state.group = btn.dataset.group || state.group; state.tab = btn.dataset.jump; state.modal = null; drawNav(); }
  if (btn.dataset.hw) state.histWeek = btn.dataset.hw;
  if (btn.dataset.inst) state.instrument = btn.dataset.inst;
  if (btn.dataset.cat) state.modal = btn.dataset.cat;
  if (btn.dataset.more) state.more[btn.dataset.more] = !state.more[btn.dataset.more];
  if (btn.dataset.mode) state.catMode = btn.dataset.mode;
  if (btn.dataset.day) state.day = btn.dataset.day;
  if (btn.dataset.lab) state.lab = state.lab === btn.dataset.lab ? null : btn.dataset.lab;
  if (btn.dataset.fxcat) state.fxcat = state.fxcat === btn.dataset.fxcat ? null : btn.dataset.fxcat;
  if (btn.dataset.pair) state.pairWhy = state.pairWhy === btn.dataset.pair ? null : btn.dataset.pair;
  if (btn.dataset.copy) {
    state.copied = true;
    navigator.clipboard?.writeText(btn.dataset.copy)?.catch(() => {});
  }
  render();
};
app.onchange = (e) => {
  const input = e.target.closest("input[data-price]");
  if (!input) return;
  state.prices[input.dataset.price] = input.value;
  render();
  const again = app.querySelector(`input[data-price="${input.dataset.price}"]`);
  if (again) { again.focus(); again.value = input.value; }
};
app.addEventListener("toggle", (e) => {
  const box = e.target;
  if (box?.matches?.("details[data-key]")) state.open[box.dataset.key] = box.open;
}, true);

function siteBase() {
  let path = location.pathname || "/";
  if (path.endsWith(".html")) path = path.slice(0, path.lastIndexOf("/") + 1);
  else if (!path.endsWith("/")) path += "/";
  return path;
}

async function load() {
  try {
    const url = new URL("dashboard.json", location.origin + siteBase());
    url.searchParams.set("t", String(Date.now()));
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Kunne ikke hente dashboard");
    state.data = await res.json();
    if (!state.ready && state.data.weeks?.length) state.week = state.data.weeks.at(-1).id;
    state.ready = true;
    meta.textContent = `Sist oppdatert: ${state.data.lastUpdatedOslo || "–"} · Oslo · hvert 15. minutt`;
    drawNav();
    render();
  } catch (err) {
    if (!state.data) meta.textContent = "Kunne ikke hente data";
  }
}

function drawNav() {
  groupsEl.innerHTML = GROUPS.map((g) => `<button data-group="${g.id}" aria-selected="${g.id === state.group}">${g.label}</button>`).join("");
  const group = GROUPS.find((g) => g.id === state.group);
  tabsEl.innerHTML = group.tabs.map(([id, label]) => `<button data-tab="${id}" aria-selected="${id === state.tab}">${label}</button>`).join("");
}

function render() {
  const d = state.data;
  if (!d) return;
  const views = {
    news: viewFxNews, today: viewFxToday, pdir: viewPairDirection, moves: () => cards("Store bevegelser", d.board.bigMovesFx),
    updates: () => viewMoveUpdates("fx"), overview: viewFxOverview, prob: () => viewProb(d.board.fxProbability, d.board.pairs, true),
    outlook: () => outlook(d.board.outlookFx), summary: viewFxSummary, macro: () => macro(d.board.macroFx),
    banks: viewBanks, cats: viewFxCats, history: viewFxHistory, talk: viewTalk, cot: () => viewCot(d, "fx"),
    retail: () => viewRetail(d, "fx"), tv: () => viewTv(d.board.tradingView.fxCode, d.board.fxProbability),
    gnews: viewGNews, gtoday: viewGToday, gmoves: () => cards("Store bevegelser", d.board.bigMovesIndex), gupdates: () => viewMoveUpdates("idx"),
    goverview: viewGOverview, gprob: () => viewProb(d.board.indexProbability, null, false),
    goutlook: () => outlook(d.board.outlookIndex), gsummary: viewGSummary, gmacro: () => macro(d.board.macroIndex),
    earnings: viewEarnings, gcats: viewGCats, ghistory: viewGHistory, fed: viewFed,
    gcot: () => viewCot(d, "index"), gretail: () => viewRetail(d, "index"),
    gtv: () => viewTv(d.board.tradingView.g24Code, d.board.indexProbability),
    calendar: viewCalendar, labour: viewLabour, guide: viewGuide, sources: viewSources,
  };
  app.innerHTML = (views[state.tab] || viewFxNews)();
}

function viewFxNews() {
  const d = state.data;
  const ccyBtns = ["ALL", "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD"].map((c) =>
    `<button class="pill ${state.currency === c ? "on" : ""}" data-ccy="${c}">${c === "ALL" ? "Alle 7" : c}</button>`).join("");
  if (state.currency === "ALL") {
    const ranks = d.ranking.map((r) => `<div class="rank ${r.net >= 0 ? "up" : "down"}" data-open="${r.currency}"><b>#${r.rank} ${r.currency}</b> · netto ${fmtScore(r.net)} · ${esc(bankOf(r.currency).rate)}<div>${esc(d.currencies[r.currency].summary)}</div><div class="small">Klikk for uker, sentralbank og slipp.</div></div>`).join("");
    const cmp = d.ranking.map((r) => `<tr><td>${r.currency}</td><td>${fmtScore(r.demand)}</td><td>${fmtScore(r.supply)}</td><td>${fmtScore(r.both)}</td><td>${fmtScore(r.net)}</td>${d.weeks.map((w) => `<td>${fmtScore(weekNet(r.currency, w.id))}</td>`).join("")}<td>${fmtScore(r.demandMinusSupply)}</td><td>${esc(r.inflationSignal)}</td><td>${r.releases ?? "–"}</td></tr>`).join("");
    const cats = d.ranking.map((r) => `<tr><td>${r.currency}</td>${["Employment","Inflation","Productivity/Growth","Manufacturing","Housing","Consumer","Sentiment"].map((c) => `<td class="${cls(r.categories[c])}">${fmtScore(r.categories[c])}</td>`).join("")}</tr>`).join("");
    const pairs = d.pairs.slice(0, 5).map((p, i) => `<div class="tile"><b>${i + 1}. ${esc(p.pair)} ${p.direction === "LONG" ? "Long" : "Short"}</b><div class="small">${esc(p.reason)}</div></div>`).join("");
    return `${panel("Velg valuta", "23. nov og framover", `<div class="pills">${ccyBtns}</div><p class="small">High ±3, Medium ±2, Low ±1. Pluss er bullish for valutaen. Faktisk mot forrige.</p>`)}
      ${panel("Styrkerangering", "Sterkest til svakest", ranks)}
      ${pairDirectionPanel(true)}
      ${panel("Sammenligning", "Etterspørsel, tilbud, begge og netto", table(["Valuta","Ettersp.","Tilbud","Begge","Netto",...d.weeks.map((w) => w.label),"E−T","Signal","Slipp"], cmp))}
      ${panel("Sju kategorier", "Sum i vinduet", table(["Valuta","Arbeid","Inflasjon","Vekst","Industri","Bolig","Forbruk","Stemning"], cats))}
      ${panel("Sentralbanker", d.lastUpdatedOslo, bankTable())}
      ${panel("Beste par", "Sterkest mot svakest", `<div class="grid">${pairs}</div>`)}
      ${scoringNotes()}`;
  }
  return `${panel("Velg valuta", "", `<div class="pills">${ccyBtns}</div>${weekPills()}`)}${currencyWeek(state.currency)}`;
}

function currencyWeek(ccy) {
  const block = state.data.currencies[ccy];
  const bank = bankOf(ccy);
  const week = state.week === "all" ? null : state.week === "latest" ? null : (state.week === "current" ? block.current : block.weeks.find((w) => w.id === state.week));
  const head = `<div class="tile"><b>${esc(bank.bank)}</b><div>Rente ${esc(bank.rate)}</div><div class="small">Siste vedtak: ${esc(bank.lastDecision?.date || "–")} · ${esc(bank.lastDecision?.move || "–")} · ${esc(bank.lastDecision?.vote || "")}</div><div class="small">Neste: ${esc(bank.nextMeeting)} · ${esc(bank.stance)}</div><div class="small">${esc(bank.marketPricing)}</div><h3>Fra uttalelsen</h3><ul>${(bank.quotes || []).map((q) => `<li>${esc(q)}</li>`).join("")}</ul><div class="small">${(bank.sources || []).map((s) => esc(s)).join(" · ")}</div></div>`;
  if (state.week === "all") {
    const rows = block.weeks.map((w) => `<tr><td>${esc(w.labelNb || w.label)}</td><td>${fmtScore(w.stats.demand)}</td><td>${fmtScore(w.stats.supply)}</td><td>${fmtScore(w.stats.both)}</td><td>${fmtScore(w.stats.net)}</td><td>${esc(w.stats.inflationSignal)}</td><td>${w.stats.releases}</td></tr>`).join("");
    const cats = ["Employment","Inflation","Productivity/Growth","Manufacturing","Housing","Consumer","Sentiment"];
    const catRows = cats.map((cat) => `<tr><td>${esc(cat)}</td>${block.weeks.map((w) => `<td class="${cls(w.stats.categories[cat])}">${fmtScore(w.stats.categories[cat])}</td>`).join("")}</tr>`).join("");
    return `${panel(ccy, "Alle 5 uker", head + table(["Uke","Ettersp.","Tilbud","Begge","Netto","Signal","Slipp"], rows) + `<h3>Kategorier uke for uke</h3>` + table(["Kategori", ...block.weeks.map((w) => w.label)], catRows) + `<p>${esc(block.summary)}</p>${coming(ccy)}${dataNotes(ccy)}${scoringNotes()}`)}`;
  }
  if (state.week === "latest") {
    const latest = block.latest || [];
    return `${panel(ccy, "Siste bilde", head + `<p>${esc(block.summary)}</p>` + sideTable("Etterspørsel", latest.filter((r) => r.side === "Demand")) + sideTable("Tilbud", latest.filter((r) => r.side === "Supply")) + sideTable("Begge", latest.filter((r) => r.side === "Both")) + coming(ccy) + dataNotes(ccy) + scoringNotes())}`;
  }
  const w = week || block.weeks.at(-1);
  const stats = w.stats;
  const tiles = [["Etterspørsel", stats.demand], ["Tilbud", stats.supply], ["Begge", stats.both], ["Netto", stats.net]].map(([k, v]) => `<div class="tile"><span class="small">${k}</span><b class="${cls(v)}">${fmtScore(v)}</b></div>`).join("");
  const quotes = (bank.quotes || []).map((q) => `<li>${esc(q)}</li>`).join("");
  const cats = Object.entries(stats.categories || {}).map(([k, v]) => `<div class="tile"><span class="small">${esc(k)}</span><b class="${cls(v)}">${fmtScore(v)}</b></div>`).join("");
  const fedwatch = ccy === "USD" ? fedwatchTable() : "";
  return `${panel(`${ccy} · ${w.labelNb || w.label}`, `${stats.releases} slipp`, `${head}${fedwatch}<div class="grid">${tiles}</div><div class="tile"><span class="small">Etterspørsel − tilbud</span><b class="${cls(stats.demand - stats.supply)}">${fmtScore(stats.demand - stats.supply)}</b></div><div class="banner">${esc(stats.inflationSignal)}</div>${sideTable("Etterspørsel", w.groups.Demand)}${sideTable("Tilbud", w.groups.Supply)}${sideTable("Begge", w.groups.Both)}<h3>Kategorisammendrag</h3><div class="grid">${categoryCompare(ccy, w)}</div><h3>Oppsummering og bias: ${ccy}</h3><p>${esc(block.summary)}</p><p class="small">Sentralbank: ${esc(bank.stance)}. Dette er en nyhetsbasert vurdering.</p>${coming(ccy)}${dataNotes(ccy)}${scoringNotes()}`)}`;
}

function viewGNews() {
  const d = state.data;
  const fw = d.indices.fedwatch;
  return `${panel("Fed og renteforventning", "Manuell FedWatch", `<div class="grid3"><div class="tile"><span class="small">Fed funds</span><b>${esc(d.indices.liveRate)}</b></div><div class="tile"><span class="small">Neste</span><b>FOMC-referat</b></div><div class="tile"><span class="small">Neste vedtak</span><b>27. jan 2027</b></div></div>${fedwatchTable()}`)}
    ${panel("Velg uke", "", weekPills())}
    ${currencyWeek("USD")}
    ${panel("Trend for indeksene", "", `<p>${esc(d.indices.summary)}</p>`)}
    ${panel("Gull", "Rammeverk", goldTable())}
    ${panel("Hva som har endret seg over fem uker", "", fiveWeekChange("USD"))}
    ${panel("Kommer denne uken", "Oslo-tid", upcoming(8))}
    ${sortingNotes()}
    ${scoringNotes()}`;
}

function viewFxToday() {
  const d = state.data;
  const mood = d.board.mood;
  const gauges = d.board.fxProbability.map((r) => `<div class="tile"><b>${r.id}</b><div class="${r.bull >= 58 ? "pos" : r.bull <= 42 ? "neg" : ""}">${r.bull} %</div><div class="small">${esc(r.label)}</div><div class="bar"><span style="width:${r.bull}%"></span></div></div>`).join("");
  const pairs = pairTable(d.board.pairs.slice(0, 5));
  const rates = d.banks.map((b) => `<div class="tile"><span class="small">${b.currency}</span><b>${esc(b.rate)}</b></div>`).join("");
  const gaugesClick = d.board.fxProbability.map((r) => `<button class="tile click" data-open="${r.id}"><b>${r.id}</b>${Charts.gauge(r.bull, r.label)}<div class="small">Neste ${esc(bankOf(r.id).nextMeeting)}</div></button>`).join("");
  return `${panel("Markedshumør", mood.label, `<div class="tile"><b>${mood.score ?? "–"}</b><div>${esc(mood.text)}</div>${Charts.moodMeter(mood.score)}${Charts.bars(d.board.moodHistory || [])}</div><div class="call ok">Snur til risk-on hvis aksjene roer seg, VIX faller og amerikanske jobbtall blir svake.</div><div class="call bad">Dypere risk-off hvis VIX stiger og risikoaversjonen øker. Da går penger mot USD og JPY.</div><details data-key="fx-risk" ${state.open["fx-risk"] ? "open" : ""}><summary>Hva risk-on og risk-off betyr for markedene</summary>${riskTable()}</details>`)}
    ${panel("Beste par i dag", "Høyest sannsynlighet", pairs)}
    ${panel("Valutaretning", "Nyhetssannsynlighet · klikk en valuta", `<div class="grid7">${gaugesClick}</div>`)}
    ${panel("Renter nå", "", `<div class="grid7">${rates}</div>`)}
    ${panel("Hovedpar", "Nyhetsretning, nivå og oppsett", pairCards())}
    ${panel("Neste store hendelser", "Oslo-tid", upcoming(8))}`;
}

function viewGToday() {
  const d = state.data;
  const px = d.board.prices.symbols || {};
  const cardsHtml = [["NQ","Nasdaq"],["ES","S&P 500"],["YM","Dow"],["GOLD","Gull"]].map(([id, name]) => {
    const p = px[id] || {};
    const prob = d.board.indexProbability.find((m) => m.id === id);
    return `<div class="tile"><b>${name}</b><div>${num(p.last)}</div><div class="small">Uke ${num(p.weekChangePct)} % · 10d ${num(p.low10)}–${num(p.high10)}</div><div>${prob ? prob.bull + " % bull" : "–"}</div></div>`;
  }).join("");
  const fg = d.board.fearGreed;
  const markets = [["NQ","Nasdaq 100"],["ES","S&P 500"],["YM","Dow"],["GOLD","Gull"],["UK100","UK100"]];
  const charts = markets.map(([id, name]) => {
    const p = px[id] || {};
    const prob = d.board.indexProbability.find((m) => m.id === id);
    const zones = d.board.zones?.[id] || [];
    const level = d.board.levels?.[id];
    return `<div class="tile"><b>${name}</b><div>${num(p.last)}</div><div class="small">${prob ? `${prob.bull} % bull · ${esc(prob.label)}` : "–"}</div>${Charts.candles(p.series, zones)}<p class="small">Kortsiktig: ${esc(prob?.label || "–")}. Lengre: ${esc(indexLong(id))}.</p><p><b>Hvorfor</b> ${esc(supportText(id))}</p><p><b>Taler imot</b> ${esc(againstText(id))}</p><p><b>Endres hvis</b> ${esc(changeText(id))}</p><h3>Soner</h3>${zones.length ? zones.map((z) => `<div class="small">${esc(z.kind)} ${num(z.low)}–${num(z.high)} · ${esc(z.strength)} · ugyldig ${esc(z.invalid)} · ${esc(z.date)}</div>`).join("") : "<p class='muted'>Soner kommer når kursrekken har svingpunkter.</p>"}<p class="small">Støtte ${num(level?.support)} · motstand ${num(level?.resistance)}</p></div>`;
  }).join("");
  return `${panel("Markedshumør", d.board.mood.label, `<p>${esc(d.board.mood.text)}</p>${Charts.moodMeter(d.board.mood.score)}${Charts.bars(d.board.moodHistory || [])}<div class="call ok">Snur til risk-on hvis VIX faller og indeksene holder seg over ukens nivå.</div><div class="call bad">Dypere risk-off hvis VIX stiger og indeksene faller under 10-dagers lav.</div><details data-key="g-risk" ${state.open["g-risk"] ? "open" : ""}><summary>Hva risk-on og risk-off betyr for markedene</summary>${riskTable()}</details><p><button class="pill" data-jump="gcats" data-group="idx">Data</button> <button class="pill" data-jump="goutlook" data-group="idx">AI-utsikt</button></p>`)}
    ${panel("Retning og nivå", "Daglige lysestaker, soner og egen kurs", `<div class="grid">${charts}</div>${priceBoxes()}<p class="small">10-dagers høy og lav er siste handlede intervall. Skriver du inn din egen kurs, flyttes intervallet med differansen.</p>`)}
    ${panel("Frykt", fg?.source || "VIX", `<div class="grid3"><div class="tile"><span class="small">Fear & Greed</span>${Charts.gauge(fg?.score, fg?.rating || "CNN")}<div class="small">Forrige ${num(fg?.previousClose)} · uke ${num(fg?.weekAgo)} · måned ${num(fg?.monthAgo)}</div></div><div class="tile"><span class="small">VIX</span>${Charts.gauge(vixFear(px.VIX?.last), "VIX")}<b>${num(px.VIX?.last)}</b></div><div class="tile"><span class="small">WTI</span><b>${num(px.WTI?.last)}</b></div><div class="tile"><span class="small">US 10Y</span><b>${num(px.US10Y?.last)}</b></div></div>${Charts.bars((fg?.history || []).map((p) => ({ date: p.date, score: p.score - 50 })))}<p class="small">Fear & Greed kommer fra CNN. Per marked: Nasdaq følger VIX og egen uke, gull stiger ofte når frykten øker.</p>`)}
    ${panel("Geopolitikk", "", `<p>Risikomodus ${esc(d.board.mood.label)}. VIX ${num(px.VIX?.last)}, WTI ${num(px.WTI?.last)}, gull uke ${num(px.GOLD?.weekChangePct)} %. Når olje og gull stiger samtidig med VIX, leses det som geopolitisk uro. Ingen egen konfliktliste ligger i feeden, så bare disse markedstallene vises.</p>`)}
    ${panel("Etterspørsel mot tilbud", "", `<p>${esc(d.currencies.USD.all.inflationSignal)}. Etterspørsel ${fmtScore(d.currencies.USD.all.demand)}, tilbud ${fmtScore(d.currencies.USD.all.supply)}. Etterspørsel over tilbud gir inflasjon opp. Tilbud over etterspørsel gir inflasjon ned.</p>`)}
    ${panel("Utsikt for aksjer", "", `<p>${esc(d.indices.summary)}</p>`)}`;
}

function viewFxOverview() {
  const d = state.data;
  const usd = d.board.fxProbability.find((r) => r.id === "USD");
  const strip = d.weeks.map((w) => weekNet("USD", w.id));
  return `${panel("Dollar · bias", usd.label, `${Charts.gauge(usd.bull, usd.label)}<b>${usd.bull} % bull</b>${Charts.biasStrip(strip)}<p><button class="pill" data-jump="prob">Faktorer</button></p>`)}
    ${pairDirectionPanel(true)}
    ${panel("Beste par", "", pairTable(d.board.pairs.slice(0, 5)))}
    ${panel("Sannsynlighet", "", probCards(d.board.fxProbability))}
    ${panel("Styrke", "Sterkest til svakest", strengthBars(d.board.fxProbability))}
    ${panel("Kortsiktig bias", "", `<div class="grid">${d.board.fxProbability.map((r) => `<div class="tile"><b>${r.id}</b><div>${esc(r.label)}</div><div class="small">${r.bull} % bull</div>${Charts.prob(r.bull)}</div>`).join("")}</div><p><button class="pill" data-jump="summary">Fullt sammendrag</button></p>`)}
    <div class="grid3">${d.board.macroFx.map((s) => `<button class="tile click" data-jump="macro"><b>${esc(s.step)} ${esc(s.title)}</b><div class="small">${esc(s.text)}</div></button>`).join("")}</div>
    ${panel("Endret denne uken", "", updatesList(d.board.updates.slice(0, 6)))}
    ${panel("Kommer", "", `${upcoming(6)}<p><button class="pill" data-jump="calendar" data-group="data">Full kalender</button> <button class="pill" data-jump="summary">Fullt sammendrag</button></p>`)}
    ${panel("Sentralbanker", "", `${d.banks.map((b) => `<div>${b.currency} ${esc(b.rate)} · ${esc(b.stance)}</div>`).join("")}<p><button class="pill" data-jump="banks">Detaljer</button></p>`)}
    ${panel("COT", d.board.cot.reportDate, `${(d.board.cot.markets || []).filter((m) => m.group === "fx").map((m) => `<div>${m.id} ${esc(m.read)}</div>`).join("")}<p><button class="pill" data-jump="cot">Detaljer</button></p>`)}
    ${panel("Par-matrise", "Rad mot kolonne, gap i prosentpoeng", pairMatrix())}`;
}

function viewGOverview() {
  const d = state.data;
  const factors = d.board.indexProbability.find((m) => m.id === "NQ")?.factors || [];
  const nq = d.board.indexProbability.find((m) => m.id === "NQ");
  const hike = fedwatchHikeSeries();
  return `${panel("Indekser · bias", nq.label, `${Charts.gauge(nq.bull, nq.label)}<p>${esc(d.indices.summary)}</p>${Charts.line(d.weeks.map((w) => ({ x: w.label, y: 50 + weekNet("USD", w.id) })), "Bias siste uker")}<div class="grid">${factors.map((f) => `<button class="tile click" data-jump="gprob"><span class="small">${esc(f.name)}</span><b class="${cls(f.score)}">${fmtScore(f.score)}</b></button>`).join("")}</div>`)}
    ${probCards(d.board.indexProbability)}
    ${panel("Kortsiktig bias", "", `<div class="grid">${d.board.indexProbability.map((m) => `<div class="tile"><b>${esc(m.name)}</b><div>${esc(m.label)}</div>${Charts.prob(m.bull)}</div>`).join("")}</div>`)}
    <div class="grid">${Object.entries(d.currencies.USD.all.categories).map(([k, v]) => `<button class="tile click" data-cat="${esc(k)}"><span class="small">${esc(k)}</span><b class="${cls(v)}">${fmtScore(v)}</b><div class="small">${esc(catTrend(k))}</div>${Charts.spark(d.currencies.USD.weeks.map((w) => w.stats.categories[k] || 0))}</button>`).join("")}<button class="tile click" data-cat="Interest Rates"><span class="small">Renter</span><b>${esc(rateBias())}</b><div class="small">FedWatch</div></button></div>
    ${dailyBias()}
    <div class="grid3">${d.board.macroIndex.map((s) => `<button class="tile click" data-jump="gmacro" data-group="idx"><b>${esc(s.step)} ${esc(s.title)}</b><div class="small">${esc(s.text)}</div></button>`).join("")}</div>
    ${panel("Endret denne uken", "", updatesList(d.board.updates.filter((u) => u.currency === "USD").slice(0, 6)))}
    ${panel("Kommer", "", upcoming(6))}
    ${panel("FedWatch", d.indices.fedwatch.asOf, `${Charts.line(hike, "Hevingssannsynlighet")}${fedwatchTable()}`)}
    ${panel("Earnings, Fed, COT og retail", "", `<p>${esc(d.indices.earningsNote)}</p><p>${esc(bankOf("USD").stance)} · ${esc(bankOf("USD").marketPricing)}</p><p>${(d.board.cot.markets || []).filter((m) => m.group === "index").map((m) => `${esc(m.label)}: ${esc(m.read)}`).join(" · ")}</p><p>Retail gull ${num(d.board.retail.pairs?.XAUUSD?.long)} % long.</p><p><button class="pill" data-jump="goutlook" data-group="idx">AI-utsikt</button></p>`)}
    ${state.modal ? categoryModal(state.modal) : ""}`;
}

function viewProb(rows, pairs, fx) {
  const intro = fx
    ? "Hver valuta har ti faktorer, scoret fra −2 til +2, med vekt. Vektet snitt blir bullish %. Par-sannsynlighet = 50 % + halve gapet."
    : "Hvert marked har egne faktorer, scoret fra −2 til +2. Vektet snitt blir bullish %.";
  const tables = rows.map((r) => `${panel(`${r.id} · ${r.label}`, `${r.bull} % bull / ${r.bear} % bear`, table(["Faktor","Vekt","Score","Hvorfor"], r.factors.map((f) => `<tr><td>${esc(f.name)}</td><td>${f.weight}</td><td class="${cls(f.score)}">${fmtScore(f.score)}</td><td>${esc(f.why)}</td></tr>`).join("")))}`).join("");
  const extra = fx ? "" : `${panel("Gull · nyheter som betyr noe", "", `<p>${esc(state.data.indices.cards.find((c) => c.name === "Gull")?.why || "")}</p><p>Arbeid ${fmtScore(state.data.currencies.USD.all.categories.Employment)}, inflasjon ${fmtScore(state.data.currencies.USD.all.categories.Inflation)}.</p>`)}${panel("UK100 · nyheter som betyr noe", "", `<p>UK100 følger britiske data og global risiko. GBP netto ${fmtScore(state.data.currencies.GBP.all.net)}. ${esc(bankOf("GBP").stance)}.</p>`)}${panel("Hva du skal følge med på", "", upcoming(5))}`;
  const detail = probCards(rows.map((r) => r));
  return `${pairs ? panel("Beste par", "Alle par rangert", pairTable(pairs.slice(0, 10))) : ""}${panel("Slik virker sannsynligheten", "", `<p>${intro}</p>`)}${detail}${rows.map((r) => `<p class="small">${esc(r.id)}: styrke ${Math.abs(r.bull - 50) * 2} · største driver ${esc((r.factors || []).slice().sort((a, b) => Math.abs(b.score * b.weight) - Math.abs(a.score * a.weight))[0]?.name || "–")}</p>`).join("")}${extra}${tables}`;
}

function viewFxSummary() {
  const d = state.data;
  const today = osloToday();
  const todayRows = d.board.updates.filter((u) => String(u.when).startsWith(today));
  return `${panel("Kort bias", "", probCards(d.board.fxProbability))}
    ${panel("Beste par", "", pairTable(d.board.pairs.slice(0, 5)))}
    ${panel("I dag · hva som endret seg", "", todayRows.length ? updatesList(todayRows) : "<p class='muted'>Ingen nye scorede slipp i dag ennå.</p>")}
    ${panel("Denne uken · hva som endret seg", "", updatesList(d.board.updates.slice(0, 8)))}
    ${panel("Sentralbanker · hva som betyr noe", "", d.banks.map((b) => `<p><b>${b.currency}</b> ${esc(b.rate)} · ${esc(b.stance)}. ${esc(b.marketPricing)}</p>`).join(""))}
    ${panel("Nyheter · hva som betyr noe", "", d.ranking.map((r) => `<p>${esc(d.currencies[r.currency].summary)}</p>`).join(""))}
    <p><button class="pill" data-jump="summary">Fullt sammendrag</button></p>`;
}
function viewGSummary() {
  const d = state.data;
  const earn = (d.earnings.events || []).slice(0, 12);
  return `${panel("Kort og flerukers bias", "", `<div class="grid">${d.board.indexProbability.map((m) => `<div class="tile"><b>${esc(m.name)}</b><div>${esc(m.label)}</div><div class="small">${m.bull} % bull nå</div>${Charts.prob(m.bull)}<div class="small">Uke: ${esc(indexLong(m.id))}</div></div>`).join("")}</div><p>${esc(d.indices.summary)}</p>`)}
    ${panel("I dag og denne uken", "", `${updatesList(d.board.updates.filter((u) => u.currency === "USD").slice(0, 8))}`)}
    ${panel("Earnings", "", table(["Dag","Tid","Selskap","Indeksvirkning"], earn.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(e.timeOslo)}</td><td>${esc(e.symbol)}</td><td>${esc(e.verdict)} · ${esc(e.epsResultNb)}</td></tr>`).join("")))}
    ${panel("Økonomiske data", "", updatesList(d.board.updates.filter((u) => u.currency === "USD").slice(0, 8)))}
    ${panel("Nyheter og fundamental", "", `<p>${esc(d.indices.summary)}</p><p>${esc(d.currencies.USD.all.inflationSignal)}</p><p>${esc(d.indices.earningsNote)}</p>`)}`;
}

function viewBanks() {
  const d = state.data;
  const cardsHtml = d.banks.map((b) => `<div class="tile"><div class="chip g">${esc(b.stance)}</div><b>${esc(b.rate)}</b><div>${esc(b.bank)}</div><div class="small">${b.currency} · neste ${esc(b.nextMeeting)}</div><div class="small">Inflasjon: ${b.inflation ? `${esc(b.inflation.actual)} · ${esc(b.inflation.title)} · ${esc(b.inflation.date)}` : "–"}</div><div class="small">${esc(b.marketPricing)}</div><details data-key="bank-${b.currency}" ${state.open["bank-" + b.currency] ? "open" : ""}><summary>Detaljer</summary><p>Siste vedtak: ${esc(b.lastDecision?.date || "–")} · ${esc(b.lastDecision?.move || "–")} · ${esc(b.lastDecision?.vote || "")}</p><ul>${(b.quotes || []).map((q) => `<li>${esc(q)}</li>`).join("")}</ul><p class="small">${esc(b.rateSource)} · ${esc(b.rateAsOf)}</p></details></div>`).join("");
  const fed = rateNum(d.banks.find((b) => b.currency === "USD")?.rate);
  const gaps = d.banks.map((b) => {
    const own = rateNum(b.rate);
    const gap = own == null || fed == null ? null : Math.round((own - fed) * 100) / 100;
    return `<tr><td>${b.currency}</td><td>${esc(b.rate)}</td><td class="${cls(gap)}">${b.currency === "USD" ? "–" : fmtScore(gap)}</td><td>${esc(gapRead(b.currency, gap))}</td></tr>`;
  }).join("");
  return `${panel("Sentralbanker", "Rente automatisk der kilden svarer", `<div class="grid3">${cardsHtml}</div>`)}${panel("Rentegap mot dollaren", "Øvre Fed-rente", table(["Valuta","Styringsrente","Gap mot Fed","Lesning"], gaps))}`;
}

function viewFed() {
  const d = state.data;
  const b = d.banks.find((x) => x.currency === "USD");
  const fw = d.indices.fedwatch;
  const proj = d.indices.fedProjection;
  const med = proj?.medians;
  return `${panel("Fed", b.stance, `<p>Rente ${esc(b.rate)}. Siste vedtak ${esc(b.lastDecision?.date || "–")} · ${esc(b.lastDecision?.move || "–")} · ${esc(b.lastDecision?.vote || "")}. Neste ${esc(b.nextMeeting)}.</p><p>${esc(b.marketPricing)}</p><ul>${(b.quotes || []).map((q) => `<li>${esc(q)}</li>`).join("")}</ul>`)}
    ${panel("Prikkediagram", proj?.asOf || "", `${Charts.dots(proj)}<p class="small">${esc(proj?.note || "")}</p><p class="small"><a href="${esc(proj?.source || "#")}">Kilde: FOMC-projeksjoner</a></p>${med ? table(["", ...(proj.years || [])], [["Styringsrente", ...med.fedFunds], ["BNP", ...med.gdp], ["Ledighet", ...med.unemployment], ["PCE", ...med.pce], ["Kjerne-PCE", ...med.corePce]].map((row) => `<tr>${row.map((c) => `<td>${esc(String(c).replace(".", ","))}</td>`).join("")}</tr>`).join("")) : ""}`)}
    ${panel("FedWatch", fw.asOf, `${Charts.line(fedwatchHikeSeries(), "Hevingssannsynlighet")}${fedwatchTable()}`)}
    ${panel("Siste Fed-bilde", "", `<p><b>Inflasjon.</b> ${esc(b.inflation ? `${b.inflation.title} ${b.inflation.actual}` : "–")}. Kjerne-PCE i septemberprojeksjonen: ${med ? String(med.corePce[0]).replace(".", ",") : "–"} %.</p><p><b>Arbeid.</b> Score ${fmtScore(d.currencies.USD.all.categories.Employment)}. Ledighet i projeksjonen ${med ? String(med.unemployment[0]).replace(".", ",") : "–"} %.</p><p><b>Vekst.</b> BNP-median ${med ? String(med.gdp[0]).replace(".", ",") : "–"} %. Score ${fmtScore(d.currencies.USD.all.categories["Productivity/Growth"])}.</p><p><b>Pengepolitikk.</b> ${esc(b.stance)}. ${esc(b.marketPricing)}</p><p><b>Hva som er endret.</b> ${esc(d.indices.summary)}</p>`)}
    ${viewTalk("Fed")}`;
}

function viewTalk(only) {
  const items = (state.data.board.talks.items || []).filter((i) => !only || i.bank === only);
  const rows = items.map((i) => `<tr><td>${esc((i.date || "").slice(0, 10))}</td><td>${esc(i.bank)}</td><td>${esc(i.who || i.bank)}</td><td>${esc(i.tone || "–")}</td><td>${i.link ? `<a href="${esc(i.link)}">${esc(i.title)}</a>` : esc(i.title)}<div class="small">${esc(i.summary || "")}</div></td></tr>`).join("");
  return panel("Sentralbankprat", "Nyeste først · alle sju bankene", table(["Dato","Bank","Hvem","Tone","Sammendrag"], rows) + `<p class="small">Talene hentes automatisk der banken har en gratis feed. Mangler feed, vises siste vedtak og sitat.</p>`);
}

function viewCot(d, group) {
  const rows = (d.board.cot.markets || []).filter((m) => m.group === group);
  const body = rows.map((m) => `<tr><td>${esc(m.label)}</td><td>${num(m.net)}</td><td>${num(m.priorNet)}</td><td class="${cls(m.change)}">${num(m.change)}</td><td>${esc(m.read)}</td></tr>`).join("");
  const hist = rows.map((m) => `<tr><td>${esc(m.label)}</td>${(m.history || []).slice(0, 4).map((h) => `<td>${num(h.net)}</td>`).join("")}</tr>`).join("");
  const dates = rows[0]?.history?.slice(0, 4).map((h) => h.date) || [];
  const crowded = rows.map((m) => `<p><b>${esc(m.label)}</b> ${esc(m.read)}. ${Math.abs(m.net || 0) > 0 && m.openInterest && Math.abs(m.net) / m.openInterest > 0.2 ? "Posisjonen er stor mot åpen interesse, så en vending kan bli brå." : "Posisjonen er ikke ekstrem mot åpen interesse."}</p>`).join("");
  return `${panel("COT · store spekulanter", `CFTC · ${d.board.cot.reportDate || "–"}`, `${Charts.cotBars(rows)}${table(["Marked","Netto","Forrige","Endring","Lesning"], body)}`)}${panel("Tett posisjon", "", crowded)}${panel("Siste rapporter", "", table(["Marked", ...dates], hist))}<p><button class="pill" data-jump="${group === "fx" ? "retail" : "gretail"}">Retail-sentiment</button></p>`;
}

function viewRetail(d, group) {
  const keys = group === "fx" ? ["EURUSD","GBPUSD","USDJPY","AUDUSD","NZDUSD","USDCAD"] : ["NAS100","SP500","US30","UK100","XAUUSD"];
  const pairs = d.board.retail.pairs || {};
  const cards = keys.map((k) => `<div class="tile"><b>${k}</b><div>${k === "UK100" && pairs[k]?.long == null ? "Ingen data" : `${num(pairs[k]?.long)} % long`}</div>${Charts.prob(pairs[k]?.long || 0)}<div class="small">${esc(pairs[k]?.read || (k === "UK100" ? "FXSSI har ingen UK100-andel" : "–"))}</div></div>`).join("");
  const brokers = pairs.XAUUSD?.brokers || {};
  const brokerRows = Object.entries(brokers).filter(([name]) => name !== "average").map(([name, value]) => `<tr><td>${esc(name)}</td><td>${esc(String(value).replace(".", ","))} %</td></tr>`).join("");
  const when = d.board.retail.fetchedAt ? new Date(d.board.retail.fetchedAt).toLocaleString("nb-NO", { timeZone: "Europe/Oslo" }) : "";
  const age = d.board.retail.fetchedAt ? Math.round((Date.now() - new Date(d.board.retail.fetchedAt).getTime()) / 60000) : null;
  return `${panel("Retail-sentiment", d.board.retail.source || "FXSSI", `<p class="small">Ekstrem short ved 25 % long eller lavere. Tett short ved 35 % eller lavere. Tett long fra 65 %. Ekstrem long fra 75 %. ${esc(when)}${age == null ? "" : ` · ${age} min siden`}</p><div class="grid">${cards}</div>`)}
    ${group === "index" ? panel("Gull per megler", "FXSSI", `${table(["Megler","Long %"], brokerRows)}<p class="small">Kilde: <a href="https://fxssi.com/tools/current-ratio">FXSSI current ratio</a>. Oppdatert ${esc(when)}.</p>`) : ""}
    ${panel("Slik brukes det", "", `<p>Når de fleste småsparere er long, er det ofte et motgående varsel. Ekstrem long over 75 % eller ekstrem short under 25 % veier tyngre enn et jevnt forhold. Bruk det sammen med COT, ikke alene.</p>`)}`;
}

function viewFxCats() {
  const d = state.data;
  const rows = ["Employment","Inflation","Productivity/Growth","Manufacturing","Housing","Consumer","Sentiment"].map((cat) => {
    return `<tr><td>${esc(cat)}</td>${["USD","EUR","GBP","JPY","CAD","AUD","NZD"].map((c) => `<td class="${cls(d.currencies[c].all.categories[cat])}"><button class="wkbtn" data-fxcat="${c}|${cat}">${fmtScore(d.currencies[c].all.categories[cat])}</button></td>`).join("")}</tr>`;
  }).join("");
  const factors = d.board.fxProbability[0].factors.map((f) => `<tr><td>${esc(f.name)}</td>${d.board.fxProbability.map((r) => `<td class="${cls(r.factors.find((x) => x.id === f.id)?.score)}">${fmtScore(r.factors.find((x) => x.id === f.id)?.score)}</td>`).join("")}</tr>`).join("");
  const country = table(["Land","Rente","Inflasjon","Jobber","BNP/vekst","Stemning"], ["USD","EUR","GBP","JPY","CAD","AUD","NZD"].map((c) => {
    const b = bankOf(c);
    const st = d.currencies[c].all.categories;
    return `<tr><td>${c}</td><td>${esc(b.rate)}</td><td>${esc(b.inflation?.actual || "–")}</td><td class="${cls(st.Employment)}">${fmtScore(st.Employment)}</td><td class="${cls(st["Productivity/Growth"])}">${fmtScore(st["Productivity/Growth"])}</td><td class="${cls(st.Sentiment)}">${fmtScore(st.Sentiment)}</td></tr>`;
  }).join(""));
  return `${panel("Data per land", "Siste inflasjonstall og kategoriscore", country)}${panel("Kategoriscore", "Klikk en score for slippene", table(["Kategori","USD","EUR","GBP","JPY","CAD","AUD","NZD"], rows))}${state.fxcat ? fxCatDetail(state.fxcat) : ""}${panel("Faktorscore", "", table(["Faktor","USD","EUR","GBP","JPY","CAD","AUD","NZD"], factors))}`;
}

function viewGCats() {
  const toggle = `<p><button class="pill ${state.catMode === "cat" ? "on" : ""}" data-mode="cat">Etter kategori</button> <button class="pill ${state.catMode === "list" ? "on" : ""}" data-mode="list">Nyhetslisten</button></p>`;
  if (state.catMode === "list") {
    return panel("Kategorier · USD", "", toggle + sideTable("Etterspørsel", histWeeks().flatMap((w) => weekBlock("USD", w.id)?.groups.Demand || [])) + sideTable("Tilbud", histWeeks().flatMap((w) => weekBlock("USD", w.id)?.groups.Supply || [])) + sideTable("Begge", histWeeks().flatMap((w) => weekBlock("USD", w.id)?.groups.Both || [])));
  }
  const cats = state.data.currencies.USD.all.categories;
  const blocks = Object.entries(cats).map(([k, v]) => `<h3>${esc(k)} <span class="${cls(v)}">${fmtScore(v)}</span></h3>${categoryReleases(k)}`).join("");
  return panel("Kategorier · USD", "Siste og tidligere slipp", toggle + blocks);
}

function viewFxHistory() {
  const weeks = histWeeks();
  const rows = ["USD","EUR","GBP","JPY","CAD","AUD","NZD"].map((ccy) => {
    const vals = weeks.map((w) => weekNet(ccy, w.id));
    return `<tr><td>${ccy}</td>${vals.map((n) => `<td class="${cls(n)}">${dirPct(n)} %<div class="small">${esc(biasWord(n))} · ${fmtScore(n)}</div></td>`).join("")}<td>${Charts.spark(vals)} ${trendText(vals)}</td></tr>`;
  }).join("");
  const best = `<tr><td>Beste par</td>${weeks.map((w) => `<td>${esc(bestPairWeek(w))}</td>`).join("")}<td></td></tr>`;
  const closes = (state.data.board.weeklyCloses || []).filter((r) => ["DXY","EURUSD","GBPUSD","USDJPY","AUDUSD","NZDUSD","USDCAD"].includes(r.id));
  const closeRows = closes.map((r) => `<tr><td>${esc(r.label)}</td>${weeks.map((w) => `<td>${fxNum(closeOn(r.id, w.end), r.id)}</td>`).join("")}</tr>`).join("");
  const moved = weeks.map((w) => `<p><b>${esc(w.labelNb || w.label)}</b> ${esc(weekMovers(w))}</p>`).join("");
  return `${panel("Rullerende ukesbias", "Netto score per uke", table(["Valuta", ...weeks.map((w) => w.label), "Trend"], rows + best))}
    ${panel("Beste par nå", "", pairTable(state.data.board.pairs.slice(0, 5)))}
    ${panel("Ukeslutt", "Siste kurs på eller før ukens slutt", table(["Marked", ...weeks.map((w) => w.label)], closeRows))}
    ${panel("Hva som flyttet uken", "", moved)}`;
}
function viewGHistory() {
  const d = state.data;
  const weeks = histWeeks();
  if (!state.histWeek) state.histWeek = weeks.at(-1).id;
  const cats = ["Employment","Inflation","Productivity/Growth","Manufacturing","Housing","Consumer","Sentiment"];
  const head = `<tr><th>Kategori</th>${weeks.map((w) => `<th><button class="wkbtn" data-hw="${w.id}">${esc(w.label)}</button></th>`).join("")}<th>Trend</th></tr>`;
  const body = cats.map((cat) => {
    const raw = weeks.map((w) => weekBlock("USD", w.id)?.stats.categories[cat] || 0);
    const counts = weeks.map((w) => weekReleases("USD", w.id).filter((r) => r.category === cat).length);
    return `<tr><td>${esc(cat)}</td>${raw.map((v, i) => `<td class="${cls(v)}">${biasWord(v)}${counts[i] ? "" : "<div class='small'>beholdt</div>"}</td>`).join("")}<td>${Charts.spark(raw)}</td></tr>`;
  }).join("") + `<tr><td>Renter</td>${weeks.map(() => `<td>${esc(rateBias())}</td>`).join("")}<td>→</td></tr>`
    + `<tr><td>USD netto</td>${weeks.map((w) => `<td>${fmtScore(weekNet("USD", w.id))}<div class="small">${biasWord(weekNet("USD", w.id))}</div></td>`).join("")}<td>${Charts.spark(weeks.map((w) => weekNet("USD", w.id)))}</td></tr>`
    + `<tr><td>US-indekser</td>${weeks.map((w) => `<td>${esc(indexWeekLabel(w))}</td>`).join("")}<td>${Charts.spark(weeks.map((w) => indexWeekScore(w)))}</td></tr>`;
  const picked = weeks.find((w) => w.id === state.histWeek) || weeks.at(-1);
  const releases = weekReleases("USD", picked.id);
  return `${panel("Rullerende ukesbias", "Den eldste uken faller av når en ny kommer. Klikk en uke for slippene.", `<div class="table-wrap"><table>${head}${body}</table></div><p class="small">↑ mer bullish, ↓ mer bearish enn uken før. «Beholdt» betyr ingen nye slipp den uken.</p>`)}
    ${panel(`Slipp · ${picked.labelNb || picked.label}`, "Valgt uke", `${sideTable("Slipp", releases)}<p>US-indekser: ${esc(indexWeekLabel(picked))}</p><p>Renter: ${esc(state.data.banks.find((b) => b.currency === "USD")?.marketPricing || "–")}</p>`)}
    ${instrumentPanel()}`;
}

function viewCalendar() {
  const today = osloToday();
  const tomorrow = shiftDate(today, 1);
  const bucket = (label, days) => {
    const rows = days.flatMap((g) => g.rows.map((r) => ({ ...r, day: g.date })));
    if (!rows.length) return `<h3>${label}</h3><p class="muted">Ingen hendelser.</p>`;
    return `<h3>${label}</h3>${days.map((g) => `<h3>${esc(g.date)}</h3>${table(["Tid Oslo","Tid ET","Valuta","Hendelse","Ventet","Forrige","Impact","Hvorfor det flytter"], g.rows.map((r) => `<tr><td>${esc(r.timeOslo || "–")}</td><td>${esc(r.timeEt || "–")}</td><td>${esc(r.currency)}</td><td>${esc(r.title)}</td><td>${esc(r.forecast || "–")}</td><td>${esc(r.previous || "–")}</td><td>${esc(r.impact || "–")}</td><td>${esc(r.why || "")}</td></tr>`).join(""))}`).join("")}`;
  };
  const cal = state.data.board.calendar || [];
  const groups = bucket("I dag", cal.filter((g) => g.date === today)) + bucket("I morgen", cal.filter((g) => g.date === tomorrow)) + bucket("Senere", cal.filter((g) => g.date > tomorrow));
  const earns = (state.data.earnings.events || []).filter((e) => e.date >= today).slice(0, 20);
  return `${panel("Kalender", "Oslo-tid og ET · i dag, i morgen og senere", groups || "<p class='muted'>Ingen kommende hendelser.</p>")}${panel("Earnings i kalenderen", "", earns.length ? table(["Dag","Tid","Selskap","Økt"], earns.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(e.timeOslo)}</td><td>${esc(e.symbol)} ${esc(e.name)}</td><td>${esc(e.session)}</td></tr>`).join("")) : "<p class='muted'>Ingen kommende earnings i listen.</p>")}`;
}

function viewLabour() {
  const L = state.data.labour;
  const head = `<tr><th>Valuta</th>${L.weeks.map((w) => `<th>${esc(w.label)}</th>`).join("")}<th>Sum</th></tr>`;
  const body = L.comparison.map((r) => `<tr><td><b>${r.currency}</b></td>${r.weeks.map((v) => `<td class="${cls(v)}">${fmtScore(v)}</td>`).join("")}<td class="${cls(r.total)}">${fmtScore(r.total)}</td></tr>`).join("");
  const open = state.lab ? L.byCurrency?.[state.lab] : null;
  const detail = open ? panel(`Arbeidsslipp · ${state.lab}`, "Klikk valutaen igjen for å lukke", (open.weeks || open || []).map((w) => `<h3>${esc(w.label || w.week)}</h3>${sideTable("Slipp", w.items || [])}`).join("")) : "";
  const clickBody = L.comparison.map((r) => `<tr><td><button class="wkbtn" data-lab="${r.currency}"><b>${r.currency}</b></button></td>${r.weeks.map((v) => `<td class="${cls(v)}">${fmtScore(v)}</td>`).join("")}<td class="${cls(r.total)}">${fmtScore(r.total)}</td></tr>`).join("");
  return `${panel("Arbeidsmarked", "Uke for uke · klikk en valuta", `<div class="table-wrap"><table>${head}${clickBody}</table></div>`)}${detail}`;
}

function viewEarnings() {
  const E = state.data.earnings;
  const today = osloToday();
  const done = E.events.filter((e) => e.epsResult === "beat" || e.epsResult === "miss");
  const help = done.filter((e) => e.epsResult === "beat").slice(0, 8).map((e) => `<div>${esc(e.symbol)} bedre enn ventet</div>`).join("");
  const hurt = done.filter((e) => e.epsResult === "miss").slice(0, 8).map((e) => `<div>${esc(e.symbol)} svakere enn ventet</div>`).join("");
  const groups = [
    ["1–2 dager", 0, 2],
    ["3–7 dager", 3, 7],
    ["1–2 uker", 8, 14],
    ["3 uker", 15, 21],
  ].map(([label, a, b]) => {
    const rows = E.events.filter((e) => e.date && e.date >= today && e.date >= shiftDate(today, a) && e.date <= shiftDate(today, b));
    return `<div class="tile"><b>${label}</b>${rows.slice(0, 8).map((e) => `<div class="small">${esc(e.date)} ${esc(e.symbol)}</div>`).join("") || "<div class='small'>Ingen</div>"}</div>`;
  }).join("");
  const resultRows = E.events.filter((e) => e.date && e.date <= today).map((e) => `<tr><td><b>${esc(e.symbol)}</b><div class="small">${esc(e.name)}</div></td><td>${esc(e.epsActual)} / ${esc(e.epsEstimate)}</td><td>${esc(e.revenueActual)} / ${esc(e.revenueEstimate)}</td><td>${esc(e.guidance || "–")}</td><td>${esc(e.reaction || "–")}</td><td>${esc(e.verdict || "–")}</td></tr>`).join("");
  return `${panel("Earnings-bias per indeks", E.updatedOslo, `<p>${esc(state.data.indices.earningsNote)}</p><div class="grid3">${state.data.indices.cards.filter((c) => c.name !== "Gull").map((c) => `<div class="tile"><b>${esc(c.name)}</b><div>${esc(c.bias)}</div><div class="small">Score ${fmtScore(c.score)} · ${done.length} rapporter med utfall</div><div class="small">${esc(c.why)}</div></div>`).join("")}</div><h3>Hjelper</h3>${help || "<p class='muted'>Ingen beat i listen.</p>"}<h3>Trekker ned</h3>${hurt || "<p class='muted'>Ingen miss i listen.</p>"}`)}
    ${panel("Neste store rapporter", "Horisont", `<div class="grid">${groups}</div>`)}
    ${panel("Resultater", E.updatedOslo, `<p><button class="pill" data-jump="calendar" data-group="data">Kalender</button></p><p class="small">Guidance vises bare når kilden har et tall. Ellers står –.</p>` + table(["Selskap","EPS","Omsetning","Guidance","Reaksjon","Dom"], resultRows))}`;
}

function viewUpdates() { return panel("Oppdateringer", "Nyeste scorede slipp", updatesList(state.data.board.updates)); }
function viewGuide() {
  const tabs = [
    ["Nyheter", "Velg valuta og uke. All 7 viser rangering med skrevet analyse, sammenligning og fem beste par."],
    ["I dag", "Humørmåler, halvsirkler for valutaene, sannsynlighetsstolper og hovedpar med støtte og motstand."],
    ["Par-retning", "Alle 21 par, sortert fra mest bullish til mest bearish. Klikk for hvorfor."],
    ["Store bevegelser", "Retningskort, sannsynlighetsstolper, hendelseskort med prikker og tillit, og scenario for opp og ned."],
    ["Oversikt", "Bias-måler, ukestripe, beste par, styrke og kortsiktig bias."],
    ["Sannsynlighet", "Faktortabeller og rangerte par med stolper."],
    ["AI-utsikt", "Parkort med Wyckoff-fase, scenariostolper, støtte, motstand og oppsettdiagram."],
    ["Sammendrag", "Bias, dagens endring, ukens endring, sentralbanker og nyheter."],
    ["Makrokjede", "Seks steg med detaljer og kilder."],
    ["Kalender", "I dag, i morgen og senere, med påvirkningsforklaring. Oslo-tid og ET."],
    ["Sentralbanker", "Kort med rente, inflasjon, stance og rentegap mot dollaren."],
    ["Kategorier", "Landdata og kategoriscore. Klikk en score for slippene."],
    ["Historikk", "Ukesbias i prosent, trendlinjer og ukeslutt med fire desimaler for valutapar."],
    ["Sentralbankprat", "Dato, bank, hvem, tone og sammendrag for alle sju bankene."],
    ["COT", "Netto stolper, lesning av long og short hver for seg, og kommentar om tette posisjoner."],
    ["Retail", "Long/short, terskler og hvordan tallet brukes."],
    ["TradingView", "Kode til GULLED-indikatoren, med gyldig-til og innliming."],
    ["Indekser · I dag", "Lysestaker, soner, egen kurs for NQ, ES, YM, gull og UK100, Fear & Greed og VIX."],
    ["Earnings", "Bias per indeks, horisontgrupper og resultat med reaksjon og dom."],
    ["Fed", "Prikkediagram fra september 2026, FedWatch-linje og siste Fed-bilde."],
    ["Arbeidsmarked", "Uke for uke for alle sju valutaene."],
  ];
  return `${panel("Slik virker MakroNytt", "", `<p>Samme faner som forexnews33 og G24, samlet i grupper. Valuta dekker de sju valutaene. Indekser og gull dekker Nasdaq, S&P, Dow og gull. Kalender og data har kalender, arbeidsmarked og earnings.</p><p>Nyheter scores som før: faktisk mot forrige, high ±3, medium ±2, low ±1. Sannsynlighet bruker faktorer fra −2 til +2.</p><p>Siden oppdaterer seg selv hvert 15. minutt. Guide og Kilder viser hva som hentes automatisk og hva som står i konfig.</p>`)}
    ${panel("Fanene", "Hva du finner hvor", tabs.map(([name, text]) => `<p><b>${esc(name)}.</b> ${esc(text)}</p>`).join(""))}
    ${panel("Par-retning · formelen", "Oppdateres hvert 15. minutt", `<p>Sju valutaer gir 21 unike par. Listen er sortert fra mest bullish til mest bearish for basisvalutaen i paret. De tre øverste og de tre nederste er markert.</p>
    <p><b>Fundamental %</b> = 50 + 50 × fundamental. Fundamental er et tall fra −1 til +1:</p>
    <p>35 % netto makroscore-gap, 20 % arbeidsscore-gap, 15 % rentegap, 15 % prisingsgap og 15 % stance-gap. Hvert gap deles på et fast tak: 40 poeng for netto, 12 poeng for arbeid, 3 prosentpoeng for rente, og 2 for prising og stance. Prising går fra −1 (kutt) til +1 (heving). Stance er hawkisk positiv og dueaktig negativ.</p>
    <p><b>Pristrend %</b> = 50 + 50 × pristrend. Pristrend er 50 % av 4-ukers kursendring (tak 4 %), 25 % av avstand til 20-dagers snitt (tak 1,5 %) og 25 % av avstand til 50-dagers snitt (tak 2,5 %). Kursen kommer fra Yahoo Finance.</p>
    <p><b>Kombinert %</b> = 50 + 50 × (55 % fundamental + 45 % pristrend). Over 50 % er Bullish for paret, under 50 % er Bearish. Mangler kurs, brukes bare fundamentalen.</p>
    <p><b>Styrke %</b> er avstanden fra 50, ganget med 2. 0 % er ingen klar retning. 100 % er maksimal klarhet. Fundamental og pris er enige når begge ligger på samme side av 50 %.</p>
    <p>Klikk et par for den norske begrunnelsen. Tallene er en nyhets- og kurslesning.</p>`)}`;
}
function viewSources() {
  const d = state.data;
  const src = Object.entries(d.sources || {}).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.ok ? "OK" : "Feil"}</td><td>${esc(v.error || "")}</td></tr>`).join("");
  const logs = (d.logs || []).slice().reverse().map((l) => `<tr><td>${esc(l.finishedOslo || "–")}</td><td>${esc(l.reason)}</td><td>${l.ok ? "OK" : "Feil"}</td></tr>`).join("");
  return `${panel("Siste henting", "", table(["Kilde","Status","Merknad"], src))}${panel("Automatisk", "", `<ul>${d.automation.automatic.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`)}${panel("Manuelt", "", `<ul>${d.automation.manual.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`)}${panel("Jobblogg", "", table(["Tid Oslo","Årsak","Status"], logs))}`;
}
function viewTv(code, rows) {
  const body = rows.map((r) => `<tr><td>${esc(r.id)}</td><td>${r.bull}</td><td>${esc(r.label)}</td></tr>`).join("");
  const valid = state.data.board.tradingView.validUntil ? new Date(state.data.board.tradingView.validUntil).toLocaleString("nb-NO", { timeZone: "Europe/Oslo" }) : "–";
  const steps = state.tab === "gtv"
    ? `<ol><li>Bare nødvendig når siden er oppdatert og du ikke har fått et nytt GULLED-skript.</li><li>Kopier koden, åpne GULLED-innstillinger, seksjon 10, og lim inn i Newer G24 code. Klikk utenfor boksen.</li><li>G24-panelet på chartet skal da si pasted code med den nye datoen.</li></ol>`
    : `<p>Format: valuta=% bullish. Ingen indikator leser dette ennå. Det er klart for en senere versjon av GULLED. Koden slutter med EV og de viktigste hendelsene.</p>`;
  return panel("TradingView-kode", `Gyldig til ${valid}`, `${steps}<textarea readonly>${esc(code)}</textarea><p><button class="pill" data-copy="${esc(code)}">Kopier kode</button> ${state.copied ? "<span class='small'>Kopiert.</span>" : ""}</p><p class="small">Gyldig til ${esc(valid)}. Etter det har neste 15-minutters oppdatering laget en ny kode.</p>${table(["Marked","Bull %","Trend"], body)}`);
}

function currencyWeekSafe() {}
function weekPills() {
  const d = state.data;
  const btns = [...d.weeks.map((w) => [w.id, w.label]), ["current", "Denne uken"], ["all", "Alle 5 uker"], ["latest", "Siste"]].map(([id, label]) => `<button class="pill ${state.week === id ? "on" : ""}" data-week="${id}">${esc(label)}</button>`).join("");
  return `<div class="pills">${btns}</div>`;
}
function weekNet(ccy, weekId) {
  const w = weekBlock(ccy, weekId);
  return w ? w.stats.net : 0;
}
function bankOf(ccy) { return state.data.banks.find((b) => b.currency === ccy) || {}; }
function pairTable(rows) {
  return table(["#","Par","Retning","Sannsynlighet","3 uker enige","Note"], rows.map((p) => `<tr><td>${p.rank}</td><td>${esc(p.pair)}</td><td>${p.direction === "LONG" ? "▲ Long" : "▼ Short"}</td><td>${p.probability} %${Charts.prob(p.probability)}</td><td>${p.agree ? "Ja" : "Nei"}</td><td>${esc(p.note)}</td></tr>`).join(""));
}
function probCards(rows) {
  return `<div class="grid">${rows.map((r) => `<div class="tile"><b>${esc(r.id)}</b><div>${esc(r.label)}</div><div class="small">Bull ${r.bull} % · bear ${r.bear} %</div><div class="bar ${r.bull < 50 ? "bear" : ""}"><span style="width:${r.bull}%"></span></div></div>`).join("")}</div>`;
}
function sideTable(title, rows) {
  if (!rows?.length) return `<h3>${title}</h3><p class="muted">Ingen slipp.</p>`;
  const impacts = [["High", "Høy påvirkning · ±3"], ["Medium", "Middels påvirkning · ±2"], ["Low", "Lav påvirkning · ±1"]];
  let html = `<h3>${title}</h3>`;
  for (const [imp, label] of impacts) {
    const part = rows.filter((r) => (r.impact || "Low") === imp);
    if (!part.length) continue;
    html += `<div class="small">${label}</div>${table(["Indikator","Tid","Faktisk","Ventet","Forrige","Score"], part.map((r) => `<tr><td>${esc(r.title)}<div class="small">${esc(r.categoryNb || r.category || "")}${r.rule === "inverse" ? " · invers: lavere er bedre" : ""}</div></td><td>${esc(r.timeOslo && r.timeOslo !== "–" ? r.timeOslo : r.date)}</td><td><b>${esc(r.actual)}</b></td><td>${esc(r.forecast)}</td><td>${esc(r.previous)}</td><td class="${cls(r.score)}">${esc(r.scoreLabel)}</td></tr>`).join(""))}`;
  }
  return html;
}
function updatesList(rows) {
  return table(["Tid","Valuta","Slipp","Faktisk","Forrige","Score"], rows.map((r) => `<tr><td>${esc(r.when)}</td><td>${esc(r.currency)}</td><td>${esc(r.title)}</td><td>${esc(r.actual)}</td><td>${esc(r.previous)}</td><td class="${cls(r.score)}">${fmtScore(r.score)}</td></tr>`).join(""));
}
function upcoming(n) {
  return table(["Tid","Valuta","Hendelse"], (state.data.board.calendar.flatMap((g) => g.rows)).slice(0, n).map((r) => `<tr><td>${esc(r.timeOslo || r.date)}</td><td>${esc(r.currency)}</td><td>${esc(r.title)}</td></tr>`).join(""));
}
function earningsMini() {
  return `<p>${esc(state.data.indices.earningsNote)}</p>`;
}
function cards(title, rows) {
  const strip = state.group === "idx"
    ? `<div class="grid">${state.data.board.indexProbability.map((m) => `<div class="tile"><b>${esc(m.name || m.id)}</b><div>${esc(m.label)}</div><div class="small">${m.bull} % bull</div>${Charts.prob(m.bull)}</div>`).join("")}</div>`
    : `<div class="grid7">${state.data.board.fxProbability.map((m) => `<div class="tile"><b>${m.id}</b><div>${esc(m.label)}</div><div class="small">Neste ${esc(bankOf(m.id).nextMeeting)}</div>${Charts.prob(m.bull)}</div>`).join("")}</div>`;
  const pairs = state.group === "idx" ? "" : panel("Beste par", "Sannsynlighet", pairTable(state.data.board.pairs.slice(0, 6)));
  const events = (state.data.board.calendar.flatMap((g) => g.rows).filter((r) => r.impact === "High").slice(0, 5));
  const cardsHtml = (events.length ? events : rows).slice(0, 5).map((r, i) => {
    const titleText = r.title;
    const text = r.text || r.why || "";
    const size = r.impact === "High" ? 3 : 2;
    const conf = r.impact === "High" ? "Høy" : "Middels";
    const prob = eventProb(r);
    return `<div class="tile" style="margin:8px 0"><b>${i + 1}. ${esc(titleText)}</b><div>${esc(text)}</div><div class="small">${esc(r.timeOslo || "")} ${esc(r.currency || "")} · ${esc(r.timeEt || "")}</div><div>Størrelse <span class="dots-move">${"●".repeat(size)}${"○".repeat(3 - size)}</span> · Tillit ${conf}</div>${Charts.scenario(prob, 100 - prob)}<details data-key="why-${state.tab}-${i}" ${state.open[`why-${state.tab}-${i}`] ? "open" : ""}><summary>Vis hvorfor</summary><p><b>Bekreftet i dataene</b></p>${confirmedFacts({ text })}<p><b>Ikke bekreftet</b></p><p>Geopolitikk, kursmål og tall som ikke ligger i feeden, vises ikke som fakta.</p></details>${scenarioTable(r)}</div>`;
  }).join("");
  return `${panel(title, "Hva som kan gi et stort utslag", `${strip}<p class="small">Neste store øyeblikk: ${esc((state.data.board.calendar[0]?.rows || [])[0]?.title || "–")}</p>`)}
    ${pairs}
    ${panel("Hendelser", "Scenario opp og ned", cardsHtml)}`;
}
function macro(steps) {
  const narrative = state.group === "idx" ? `<p><b>Frykt mot fundamental.</b> Fear & Greed er ${state.data.board.fearGreed?.score == null ? "–" : Math.round(state.data.board.fearGreed.score)}. Fundamental lesning: ${esc(state.data.indices.summary)}</p>` : "";
  return narrative + steps.map((s) => panel(`${s.step} ${s.title}`, "", `<p>${esc(s.text)}</p><p class="small">${(s.links || []).map((link) => link.startsWith("http") ? `<a href="${esc(link)}">${esc(link)}</a>` : esc(link)).join(" · ")}</p>`)).join("");
}
function outlook(o) {
  const rows = o.ranked || o.markets || [];
  const rankRows = state.group === "fx" ? state.data.board.pairs.slice(0, 6).map((p) => ({ id: p.base, name: p.pair, bull: p.probability, label: p.direction === "LONG" ? "Long" : "Short", text: `${p.direction === "LONG" ? "Long" : "Short"} ${p.pair}, ${p.probability} %. ${p.note}` })) : rows;
  const lines = rankRows.map((r, i) => `<div class="tile" style="margin:8px 0"><b>#${i + 1} ${esc(r.name || r.id)}</b><div>${esc(r.text || `${r.bull} % · ${r.label}`)}</div>
    <p>${evidenceChips(r.id)}</p>
    <details data-key="ai-${state.tab}-${r.id}" ${state.open[`ai-${state.tab}-${r.id}`] ? "open" : ""}><summary>Full analyse</summary>
      <p><b>Hva som støtter</b></p><p>${esc(supportText(r.id))}</p>
      <p><b>Hva som taler imot</b></p><p>${esc(againstText(r.id))}</p>
      <p><b>Hva som endrer bildet</b></p><p>${esc(changeText(r.id))}</p>
      <p><b>Hendelser som avgjør</b></p>${upcoming(4)}
    </details></div>`).join("");
  const pairs = "";
  const chips = `<p>${[["prob","Nyheter nå"],["cot","COT"],["retail","Retail"],["earnings","Earnings"],["calendar","Neste hendelse"],["moves","Store bevegelser"]].map(([tab, label]) => {
    const jump = tab === "calendar" ? "calendar" : tab === "earnings" ? "earnings" : state.group === "idx" ? (tab === "moves" ? "gmoves" : "g" + tab) : tab;
    const group = tab === "calendar" || tab === "earnings" ? (tab === "earnings" ? "idx" : "data") : state.group;
    return `<button class="pill" data-jump="${jump}" data-group="${group}">${label}</button>`;
  }).join(" ")}</p>`;
  const pairCardsAi = state.group === "fx" ? state.data.board.pairs.slice(0, 6).map((p) => {
    const phase = wyckoff(p);
    const id = pairSymbol(p.pair);
    const level = state.data.board.levels?.[id];
    return `<div class="tile" style="margin:8px 0"><b>${esc(p.pair)}</b> · ${esc(phase)}<div>${p.direction === "LONG" ? "Long" : "Short"} ${p.probability} %</div>${Charts.scenario(p.direction === "LONG" ? p.probability : 100 - p.probability, p.direction === "LONG" ? 100 - p.probability : p.probability)}${Charts.setup(p.direction, fxNum(level?.support, id), fxNum(level?.resistance, id))}<p>Støtter: ${esc(supportText(p.base))}</p><p>Taler imot: ${esc(againstText(p.quote))}</p><p>Vilkår: ${p.agree ? "De tre siste ukene er enige." : "Ukene er ikke enige, så fasen er svakere."}</p><p>Fra store bevegelser: ${esc(p.note)}</p></div>`;
  }).join("") : state.data.board.indexProbability.map((m) => `<div class="tile" style="margin:8px 0"><b>${esc(m.name)}</b> · ${esc(wyckoffMarket(m))}<div>${esc(m.label)} · ${m.bull} % bull</div>${Charts.scenario(m.bull, m.bear)}${Charts.setup(m.bull >= 50 ? "LONG" : "SHORT", num(state.data.board.levels?.[m.id]?.support), num(state.data.board.levels?.[m.id]?.resistance))}<p>${evidenceChips(m.id)}</p><p>Fra store bevegelser: ${esc(state.data.board.bigMovesIndex.find((x) => x.title === m.name)?.text || m.label)}</p><details data-key="ai-full-${m.id}" ${state.open["ai-full-" + m.id] ? "open" : ""}><summary>Full analyse</summary><p>${esc(supportText(m.id))}</p><p>${esc(againstText(m.id))}</p></details></div>`).join("");
  const topPairs = state.group === "fx" ? panel("Høyest sannsynlighet", "", pairTable(state.data.board.pairs.slice(0, 6))) : "";
  return `${panel("AI-utsikt", o.note, `<p>Lesningen bruker fanene på dette nettstedet. Ingen kursmål.</p>${chips}<h3>Mest bullish → mest bearish</h3>${lines}`)}${topPairs}${panel(state.group === "fx" ? "Parkort" : "Markedskort", "Wyckoff, scenario og oppsett", pairCardsAi)}`;
}
function gapRead(ccy, gap) {
  if (ccy === "USD") return "Fed er referansen.";
  if (gap == null) return "–";
  if (gap > 0) return "Høyere rente enn Fed.";
  return "Lavere rente enn Fed. Gapet øker hvis Fed hever og denne ikke gjør det.";
}
function rateNum(text) {
  const nums = String(text || "").replace(",", ".").match(/\d+(?:\.\d+)?/g);
  return nums?.length ? Number(nums[nums.length - 1]) : null;
}
function panel(title, aside, body) {
  return `<section class="panel"><div class="ph"><h2>${esc(title)}</h2><span class="aside">${esc(aside || "")}</span></div>${body}</section>`;
}
function table(headers, body) {
  return `<div class="table-wrap"><table><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${body}</table></div>`;
}
function fmtScore(n) {
  if (n == null || n === "") return "–";
  const v = Number(n);
  if (!Number.isFinite(v)) return esc(n);
  return `${v > 0 ? "+" : ""}${String(v).replace(".", ",")}`;
}
function num(n) {
  if (n == null || !Number.isFinite(Number(n))) return "–";
  return String(Math.round(Number(n) * 100) / 100).replace(".", ",");
}
function cls(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return "zero";
  return v > 0 ? "pos" : "neg";
}
function esc(v) {
  return String(v ?? "–").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function histWeeks() {
  const d = state.data;
  return [...d.weeks, d.currentWeek].filter(Boolean);
}
function weekBlock(ccy, id) {
  const block = state.data.currencies[ccy];
  if (id === "current") return block.current;
  return block.weeks.find((w) => w.id === id);
}
function weekReleases(ccy, id) {
  const w = weekBlock(ccy, id);
  if (!w) return [];
  return [...(w.groups.Demand || []), ...(w.groups.Supply || []), ...(w.groups.Both || [])];
}
function allReleases(ccy) {
  return histWeeks().flatMap((w) => weekReleases(ccy, w.id));
}
function biasWord(n) {
  const v = Number(n) || 0;
  if (v >= 6) return "Bullish";
  if (v <= -6) return "Bearish";
  if (v > 0) return "Svakt bullish";
  if (v < 0) return "Svakt bearish";
  return "Nøytral";
}
function trendText(vals) {
  if (!vals?.length) return "–";
  const a = Number(vals[0]) || 0;
  const b = Number(vals.at(-1)) || 0;
  if (b > a) return "▲ Sterkere";
  if (b < a) return "▼ Svakere";
  return "→ Flat";
}
function rateBias() {
  const hike = String(state.data.indices.fedwatch?.rows?.find((r) => /heving|hike/i.test(r.range))?.now || "");
  const n = Number(hike.replace(",", ".").replace("%", ""));
  if (!Number.isFinite(n)) return "–";
  return n >= 55 ? "Bearish for indekser" : "Nøytral";
}
function catTrend(cat) {
  const weeks = histWeeks();
  const last = weekBlock("USD", weeks.at(-1).id)?.stats.categories[cat] || 0;
  const prev = weekBlock("USD", weeks.at(-2)?.id)?.stats.categories[cat] || 0;
  const kept = weekReleases("USD", weeks.at(-1).id).filter((r) => r.category === cat).length === 0;
  const dir = last > prev ? "↑ mer bullish" : last < prev ? "↓ mer bearish" : "→ uendret";
  return `${dir} · forrige uke ${fmtScore(prev)}${kept ? " · ingen nye slipp, beholdt" : ""}`;
}
function indexWeekScore(week) {
  const net = weekNet("USD", week.id);
  const infl = weekBlock("USD", week.id)?.stats.categories.Inflation || 0;
  return Math.round((-net / 8 - infl / 6) * 10) / 10;
}
function indexWeekLabel(week) {
  return biasWord(indexWeekScore(week) * 6);
}
function closeOn(id, date) {
  const series = state.data.board.prices?.symbols?.[id]?.series || [];
  const hit = [...series].reverse().find((p) => p.date <= date);
  return hit ? hit.close : null;
}
function weekMove(id, week) {
  const a = closeOn(id, week.start);
  const b = closeOn(id, week.end);
  if (a == null || b == null || !a) return null;
  return ((b - a) / a) * 100;
}
function instrumentWeekBull(id, week) {
  const pxId = id === "UK100" ? "UK100" : id;
  const mom = weekMove(pxId, week);
  const data = indexWeekScore(week);
  let score = data;
  if (mom != null) score += Math.max(-2, Math.min(2, mom / 1.5));
  if (id === "GOLD") score = -score / 2 + (mom == null ? 0 : Math.max(-2, Math.min(2, mom / 1.5)));
  const bull = Math.round(50 + (Math.max(-2, Math.min(2, score / 2)) / 2) * 50);
  return bull;
}
function instrumentPanel() {
  const id = state.instrument || "NQ";
  const names = { NQ: "Nasdaq 100", ES: "S&P 500", YM: "Dow", GOLD: "Gull", UK100: "UK100" };
  const weeks = histWeeks();
  const bulls = weeks.map((w) => instrumentWeekBull(id, w));
  const chart = Charts.line(bulls.map((b, i) => ({ x: weeks[i].label, y: b })), "Ukentlig bullish %");
  const changes = weeks.map((w, i) => {
    const prev = i ? bulls[i - 1] : null;
    const items = weekChangeItems(id, w);
    const shown = state.more[w.id] ? items : items.slice(0, 5);
    const rest = items.length - shown.length;
    return `<div class="release"><b>${esc(w.labelNb || w.label)}</b> · ${prev == null ? "Første uke i vinduet" : `${prev} % bull → ${bulls[i]} % bull`}<div class="small">Flyttet av: ${esc(movedBy(id, w, weeks[i - 1]))}</div>${shown.map((line) => `<div>${esc(line)}</div>`).join("")}${rest > 0 ? `<button class="wkbtn" data-more="${w.id}">… og ${rest} til</button>` : ""}</div>`;
  }).join("");
  const factors = instrumentFactors(id);
  return `${panel("Instrumentanalyse", "Hvert marked scores på egne faktorer", `<div class="pills">${Object.keys(names).map((k) => `<button class="pill ${id === k ? "on" : ""}" data-inst="${k}">${names[k]}</button>`).join("")}</div><h3>${esc(names[id])} · ukentlig score (% bullish)</h3>${chart}<p>Nå: ${esc(state.data.board.indexProbability.find((m) => m.id === id)?.label || biasWord(bulls.at(-1) - 50))} (${bulls.at(-1)} % bullish). Live score på Sannsynlighet-fanen: ${state.data.board.indexProbability.find((m) => m.id === id)?.bull ?? "–"} % bull.</p><p class="small">${esc(names[id])} bruker økonomiske data, inflasjon, overraskelser, Fed-prising, earnings, COT, renter og egen ukebevegelse. Hver uke bygges av det som var kjent ved ukeslutt. Scoren er en vektet nyhetsscore.</p>`)}
    ${panel("Hva som endret seg, uke for uke", "", changes)}
    ${panel("Faktorer bak scoren", "Faktor · vekt · uker · trend", factors)}`;
}
function weekChangeItems(id, week) {
  const lines = weekReleases("USD", week.id).map((r) => `${r.timeOslo} · ${r.title} ${r.actual} mot ${r.forecast} ventet, forrige ${r.previous} (${r.scoreLabel})`);
  const earns = (state.data.earnings.events || []).filter((e) => e.date >= week.start && e.date <= week.end && e.epsActual !== "–").map((e) => `${e.timeOslo} · ${e.symbol} earnings: ${e.epsResultNb}`);
  const mom = weekMove(id === "UK100" ? "UK100" : id, week);
  if (mom != null) lines.push(`${week.end} · ${id} uke ${num(mom)} %`);
  return [...lines, ...earns];
}
function movedBy(id, week, prev) {
  if (!prev) return "Første uke i vinduet.";
  const now = weekBlock("USD", week.id)?.stats;
  const old = weekBlock("USD", prev.id)?.stats;
  if (!now || !old) return "–";
  return `USD-netto ${fmtScore(old.net)} → ${fmtScore(now.net)} · inflasjon ${fmtScore(old.categories.Inflation)} → ${fmtScore(now.categories.Inflation)} · ${id} ${num(weekMove(id, week))} %`;
}
function instrumentFactors(id) {
  const weeks = histWeeks();
  const live = state.data.board.indexProbability.find((m) => m.id === id);
  const rows = (live?.factors || []).map((f) => {
    const vals = weeks.map((w) => factorWeek(f.id, id, w));
    return `<tr><td>${esc(f.name)}</td><td>${f.weight}</td>${vals.map((v) => `<td class="${cls(v)}">${v == null ? "–" : fmtScore(v)}</td>`).join("")}<td>${Charts.spark(vals.map((v) => v || 0))}</td></tr>`;
  }).join("");
  const bulls = weeks.map((w) => instrumentWeekBull(id, w));
  const score = `<tr><td>Score</td><td></td>${bulls.map((b, i) => `<td>${b} % bull${i ? `<div class="small">${b - bulls[i - 1] > 0 ? "+" : ""}${b - bulls[i - 1]} pkt</div>` : ""}</td>`).join("")}<td></td></tr>`;
  return `<div class="table-wrap"><table><tr><th>Faktor</th><th>Vekt</th>${weeks.map((w) => `<th>${esc(w.label)}</th>`).join("")}<th>Trend</th></tr>${rows}${score}</table></div><p class="small">Faktorskala: +2 sterkt støttende, −2 sterkt negativt for dette markedet. Tom celle betyr at uken ikke har et eget tall.</p>`;
}
function factorWeek(fid, id, week) {
  const stats = weekBlock("USD", week.id)?.stats;
  if (!stats) return null;
  if (fid === "data") return clampScore(stats.net / 10);
  if (fid === "inflation") return clampScore(-(stats.categories.Inflation || 0) / 4);
  if (fid === "surprise") {
    const rows = weekReleases("USD", week.id).filter((r) => r.actual && r.forecast && r.actual !== "–");
    return rows.length ? clampScore(rows.reduce((a, r) => a + (r.score || 0), 0) / rows.length) : 0;
  }
  if (fid === "momentum") {
    const mom = weekMove(id, week);
    return mom == null ? null : clampScore(mom / 1.5);
  }
  if (fid === "yields") {
    const mom = weekMove("US10Y", week);
    return mom == null ? null : clampScore(-mom / 2);
  }
  if (fid === "earnings") {
    const ev = (state.data.earnings.events || []).filter((e) => e.date >= week.start && e.date <= week.end && (e.epsResult === "beat" || e.epsResult === "miss"));
    if (!ev.length) return 0;
    return clampScore((ev.filter((e) => e.epsResult === "beat").length - ev.filter((e) => e.epsResult === "miss").length) / 2);
  }
  if (fid === "cot") {
    const cotId = id === "GOLD" ? "GC" : id === "UK100" ? null : id;
    const m = state.data.board.cot.markets.find((x) => x.id === cotId);
    const hit = (m?.history || []).find((h) => h.date <= week.end);
    return hit ? clampScore((hit.net || 0) / 50000) : null;
  }
  if (fid === "pricing" || fid === "tone" || fid === "oil" || fid === "risk") {
    const live = state.data.board.indexProbability.find((m) => m.id === (id === "UK100" ? "ES" : id));
    return live?.factors.find((f) => f.id === fid)?.score ?? null;
  }
  return null;
}
function clampScore(n) {
  return Math.round(Math.max(-2, Math.min(2, n)) * 100) / 100;
}
function categoryModal(cat) {
  if (cat === "Interest Rates") {
    const fw = state.data.indices.fedwatch;
    return `<div class="modal"><div class="panel"><div class="ph"><h2>Renter</h2><button class="pill" data-close="1">Lukk</button></div><p>${esc(fw.readNo)}</p>${table(["Intervall","Nå","Forrige","1 uke","1 måned"], fw.rows.map((r) => `<tr><td>${esc(r.range)}</td><td>${esc(r.now)}</td><td>${esc(r.prevClose)}</td><td>${esc(r.weekAgo)}</td><td>${esc(r.monthAgo)}</td></tr>`).join(""))}<p class="small">${esc(fw.source)}</p><p>Heving priset er motvind for indekser. Hold eller kutt er medvind.</p><p>${esc(state.data.banks.find((b) => b.currency === "USD")?.marketPricing || "")}</p></div></div>`;
  }
  const rows = categoryHistory(cat);
  const avg = rows.length ? rows.reduce((a, r) => a + (r.latest.score || 0), 0) / rows.length : 0;
  return `<div class="modal"><div class="panel"><div class="ph"><h2>${esc(cat)}</h2><button class="pill" data-close="1">Lukk</button></div><p>Bias: ${esc(biasWord(avg * 3))} · snittscore ${fmtScore(Math.round(avg * 10) / 10)}</p>${rows.map((r) => `<div class="release"><b>${esc(r.latest.title)}</b><div>${esc(r.latest.actual)} · V ${esc(r.latest.forecast)} · F ${esc(r.latest.previous)} · ${esc(r.latest.timeOslo)}</div><div class="small">Tidligere: ${r.earlier.map((e) => `${esc(e.date)}: ${esc(e.actual)} (${esc(e.scoreLabel)})`).join(" · ") || "–"}</div><b class="${cls(r.latest.score)}">${esc(r.latest.scoreLabel)}</b></div>`).join("") || "<p class='muted'>Ingen slipp.</p>"}</div></div>`;
}
function categoryHistory(cat) {
  const rows = allReleases("USD").filter((r) => r.category === cat && r.actual && r.actual !== "–");
  const by = new Map();
  for (const r of rows) {
    if (!by.has(r.title)) by.set(r.title, []);
    by.get(r.title).push(r);
  }
  return [...by.values()].map((list) => {
    const sorted = list.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return { latest: sorted[0], earlier: sorted.slice(1, 4) };
  });
}
function categoryReleases(cat) {
  return categoryHistory(cat).map((r) => `<div class="release"><b>${esc(r.latest.title)}</b><div>${esc(r.latest.actual)} · V ${esc(r.latest.forecast)} · F ${esc(r.latest.previous)} · ${esc(r.latest.date)}</div><div class="small">Tidligere: ${r.earlier.map((e) => `${esc(e.date)}: ${esc(e.actual)} (${esc(e.scoreLabel)})`).join(" · ") || "–"}</div><span class="${cls(r.latest.score)}">${esc(r.latest.scoreLabel)}</span></div>`).join("") || "<p class='muted'>Ingen slipp.</p>";
}
function fxCatDetail(key) {
  const [ccy, cat] = key.split("|");
  const rows = allReleases(ccy).filter((r) => r.category === cat);
  return panel(`${ccy} · ${cat}`, "Klikk scoren igjen for å lukke", sideTable("Slipp", rows));
}
function categoryCompare(ccy, week) {
  const weeks = state.data.currencies[ccy].weeks;
  const idx = weeks.findIndex((w) => w.id === week.id);
  const prev = idx > 0 ? weeks[idx - 1] : null;
  return Object.entries(week.stats.categories || {}).map(([k, v]) => {
    const before = prev ? prev.stats.categories[k] : null;
    const dir = before == null ? "" : v > before ? "↑ mot forrige uke" : v < before ? "↓ mot forrige uke" : "Uendret mot forrige uke";
    return `<div class="tile"><span class="small">${esc(k)}</span><b class="${cls(v)}">${esc(biasWord(v))} ${fmtScore(v)}</b><div class="small">${dir}${before == null ? "" : ` (${fmtScore(before)})`}</div></div>`;
  }).join("");
}
function coming(ccy) {
  const rows = state.data.currencies[ccy].upcoming || [];
  return `<h3>Kommer</h3>${rows.length ? table(["Tid","Hendelse","Påvirkning"], rows.map((r) => `<tr><td>${esc(r.timeOslo || r.date)}</td><td>${esc(r.title)}</td><td>${esc(r.impact || "–")}</td></tr>`).join("")) : "<p class='muted'>Ingen kommende slipp i feeden.</p>"}`;
}
function dataNotes(ccy) {
  const note = DATA_NOTES[ccy] || "Ingen egne datanotater for denne valutaen.";
  return `<details data-key="notes-${ccy}" ${state.open["notes-" + ccy] ? "open" : ""}><summary>Datanotater for ${ccy}</summary><p>${esc(note)}</p></details>`;
}
function scoringNotes() {
  return `<details data-key="score" ${state.open.score ? "open" : ""}><summary>Scoringsmetode, kilder og forbehold</summary><p>Score sammenligner faktisk med forrige. High ±3, Medium ±2, Low ±1. Pluss er bullish for valutaen. Invers for ledighet, jobless claims og lignende: lavere tall gir pluss. Større handelsunderskudd er minus. Ventet vises for å se overraskelsen, men scoren bruker faktisk mot forrige.</p><p>Forrige kan bli revidert senere. Slipp utenfor vinduet scores ikke. Manglende tall vises som –.</p><p>Sentralbankilder: federalreserve.gov · ecb.europa.eu · bankofengland.co.uk · boj.or.jp · bankofcanada.ca · rba.gov.au · rbnz.govt.nz.</p></details>`;
}
function sortingNotes() {
  return `<details data-key="sort" ${state.open.sort ? "open" : ""}><summary>Slik sorteres nyhetene (etterspørsel / tilbud / begge)</summary><p>Etterspørsel er tall som viser kjøpelyst, som detaljhandel og forbrukertillit. Tilbud er tall som viser kapasitet og kostnader, som industriproduksjon og ledighet. Inflasjon, renter og sentralbankvedtak påvirker begge. Mer etterspørsel enn tilbud gir inflasjonspress opp. Mer tilbud enn etterspørsel gir inflasjonspress ned.</p></details>`;
}
function bankTable() {
  const rows = state.data.ranking.map((r) => {
    const b = bankOf(r.currency);
    return `<tr><td>${r.currency}<div class="small">${esc(b.bank)}</div></td><td>${esc(b.rate)}</td><td>${esc(b.lastDecision?.date || "–")}<div class="small">${esc(b.lastDecision?.move || "")}</div></td><td>${esc(b.nextMeeting)}</td><td>${esc(b.marketPricing)}</td><td>${esc(b.stance)}</td></tr>`;
  }).join("");
  return table(["Valuta","Rente nå","Siste vedtak","Neste møte","Markedsprising","Stance"], rows);
}
function pairCards() {
  const px = state.data.board.prices.symbols || {};
  const map = { "EUR/USD": "EURUSD", "GBP/USD": "GBPUSD", "USD/JPY": "USDJPY", "AUD/USD": "AUDUSD", "NZD/USD": "NZDUSD", "USD/CAD": "USDCAD" };
  return `<div class="grid">${state.data.board.pairs.filter((p) => map[p.pair]).map((p) => {
    const price = px[map[p.pair]] || {};
    const prob = state.data.board.fxProbability;
    const base = prob.find((x) => x.id === p.base);
    const quote = prob.find((x) => x.id === p.quote);
    const level = state.data.board.levels?.[map[p.pair]];
    return `<div class="tile"><b>${esc(p.pair)}</b><div>${fxNum(price.last, map[p.pair])}</div><div class="small">Kortsiktig nyhet: ${p.direction === "LONG" ? "▲" : "▼"} ${p.probability} %</div><div class="small">Lengre: ${esc(base?.label || "")} mot ${esc(quote?.label || "")}</div><p class="small">Støtte ${fxNum(level?.support, map[p.pair])} · motstand ${fxNum(level?.resistance, map[p.pair])}</p>${Charts.setup(p.direction, fxNum(level?.support, map[p.pair]), fxNum(level?.resistance, map[p.pair]))}<p class="small">Oppsett: ${p.direction === "LONG" ? "long" : "short"} mens kursen holder ${p.direction === "LONG" ? "over støtte" : "under motstand"}. Brytes nivået, er oppsettet ugyldig.</p><details data-key="pair-${p.pair}" ${state.open["pair-" + p.pair] ? "open" : ""}><summary>Hvorfor</summary><p>${esc(p.note)}</p><p>Støtter: ${esc(supportText(p.base))}</p><p>Taler imot: ${esc(againstText(p.quote))}</p><p>Endres hvis: neste store slipp eller sentralbankmøte for ${p.base} eller ${p.quote}.</p><p class="small">10d ${fxNum(price.low10, map[p.pair])}–${fxNum(price.high10, map[p.pair])}</p></details></div>`;
  }).join("")}</div>`;
}
function riskTable() {
  const px = state.data.board.prices.symbols || {};
  const rows = [
    ["Nasdaq", "▲▲", "▼▼", px.NQ],
    ["S&P 500", "▲", "▼", px.ES],
    ["Dow", "▲", "▼", px.YM],
    ["UK100", "▲", "▼", px.UK100],
    ["Gull", "▼", "▲", px.GOLD],
    ["USD/JPY", "▲", "▼", px.USDJPY],
    ["DXY", "▼", "▲", px.DXY],
    ["US 10Y", "▲", "▼", px.US10Y],
    ["VIX", "▼", "▲", px.VIX],
    ["WTI", "▼", "▲", px.WTI],
  ].map(([name, on, off, p]) => `<tr><td>${name}</td><td>${on}</td><td>${off}</td><td>${num(p?.last)} · uke ${num(p?.weekChangePct)} %</td></tr>`).join("");
  return `${table(["Marked","Risk-on","Risk-off","Nå"], rows)}<p class="small">Risk-on = penger går inn i aksjer og vekst. Risk-off = penger går til sikkerhet. Scoren bygger på VIX og indeksbevegelse.</p>`;
}
function priceBoxes() {
  return `<div class="grid">${["NQ","ES","YM","GOLD","UK100"].map((id) => {
    const p = state.data.board.prices.symbols?.[id] || {};
    const raw = String(state.prices[id] || "").trim().replace(",", ".");
    const typed = raw === "" ? null : Number(raw);
    const shift = typed != null && Number.isFinite(typed) && p.last != null ? typed - p.last : 0;
    const low = p.low10 == null ? null : p.low10 + shift;
    const high = p.high10 == null ? null : p.high10 + shift;
    return `<label class="tile"><b>${id}</b><div class="small">Siste ${num(p.last)}</div><input class="price" data-price="${id}" value="${esc(state.prices[id] || "")}" placeholder="Din ${id}-kurs"><div class="small">Intervall ${num(low)}–${num(high)}${shift ? ` · flyttet ${num(shift)}` : ""}</div></label>`;
  }).join("")}</div>`;
}
function strengthBars(rows) {
  return [...rows].sort((a, b) => b.bull - a.bull).map((r) => `<div class="release"><b>${r.id}</b> ${r.bull} % · ${esc(r.label)}<div class="bar ${r.bull < 50 ? "bear" : ""}"><span style="width:${r.bull}%"></span></div></div>`).join("");
}
function pairMatrix() {
  const ids = ["USD","EUR","GBP","JPY","CAD","AUD","NZD"];
  const by = Object.fromEntries(state.data.board.fxProbability.map((r) => [r.id, r.bull]));
  const head = `<tr><th></th>${ids.map((id) => `<th>${id}</th>`).join("")}</tr>`;
  const body = ids.map((row) => `<tr><td>${row}</td>${ids.map((col) => `<td class="${row === col ? "" : cls(by[row] - by[col])}">${row === col ? "" : fmtScore(by[row] - by[col])}</td>`).join("")}</tr>`).join("");
  return `<div class="table-wrap"><table>${head}${body}</table></div>`;
}
function supportText(id) {
  const row = state.data.board.fxProbability.find((r) => r.id === id) || state.data.board.indexProbability.find((r) => r.id === id);
  if (!row) return "–";
  return row.factors.filter((f) => f.score > 0).map((f) => `${f.name} ${fmtScore(f.score)}: ${f.why}`).join(" ") || "Ingen faktor peker opp.";
}
function againstText(id) {
  const row = state.data.board.fxProbability.find((r) => r.id === id) || state.data.board.indexProbability.find((r) => r.id === id);
  if (!row) return "–";
  return row.factors.filter((f) => f.score < 0).map((f) => `${f.name} ${fmtScore(f.score)}: ${f.why}`).join(" ") || "Ingen faktor peker ned.";
}
function changeText(id) {
  const next = (state.data.board.calendar.flatMap((g) => g.rows) || [])[0];
  return next ? `Neste hendelse: ${next.timeOslo || next.date} ${next.currency || ""} ${next.title}.` : "Neste hendelse mangler i kalenderen.";
}
function evidenceChips(id) {
  const row = state.data.board.fxProbability.find((r) => r.id === id) || state.data.board.indexProbability.find((r) => r.id === id);
  if (!row) return "";
  return row.factors.map((f) => `<button class="pill" data-jump="${state.group === "idx" ? "gprob" : "prob"}" data-group="${state.group}">${esc(f.name)} ${fmtScore(f.score)}</button>`).join(" ");
}
function confirmedFacts(r) {
  const px = state.data.board.prices.symbols || {};
  const facts = [
    r.text,
    `VIX ${num(px.VIX?.last)}, WTI ${num(px.WTI?.last)}, US 10Y ${num(px.US10Y?.last)}, DXY ${num(px.DXY?.last)}.`,
    state.data.indices.earningsNote,
    ...(state.data.board.updates || []).slice(0, 4).map((u) => `${u.when} ${u.currency} ${u.title} ${u.actual} mot forrige ${u.previous} (${fmtScore(u.score)})`),
  ];
  return facts.map((f) => `<p>${esc(f)}</p>`).join("");
}
function bestPairWeek(week) {
  const ids = ["USD","EUR","GBP","JPY","CAD","AUD","NZD"];
  let best = null;
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    const gap = weekNet(a, week.id) - weekNet(b, week.id);
    if (!best || gap > best.gap) best = { pair: `${a}/${b}`, gap };
  }
  return best ? `${best.pair} gap ${fmtScore(best.gap)}` : "–";
}
function weekMovers(week) {
  const rows = ["USD","EUR","GBP","JPY","CAD","AUD","NZD"].flatMap((ccy) => weekReleases(ccy, week.id).filter((r) => Math.abs(r.score || 0) >= 3).map((r) => `${ccy} ${r.title} ${r.scoreLabel}`));
  return rows.slice(0, 8).join(" · ") || "Ingen high-impact score ±3 denne uken.";
}
function fiveWeekChange(ccy) {
  return state.data.currencies[ccy].weeks.map((w) => `<p><b>${esc(w.labelNb || w.label)}</b> netto ${fmtScore(w.stats.net)} · ${esc(w.stats.inflationSignal)}</p>`).join("");
}
function dailyBias() {
  const ids = [["NQ","Nasdaq"],["ES","S&P 500"],["YM","Dow"],["GOLD","Gull"],["UK100","UK100"]];
  return panel("Daglig bias · siste uker", "Linje for daglig kurs. Klikk en dag for bevegelsen", ids.map(([id, name]) => {
    const series = (state.data.board.prices.symbols?.[id]?.series || []).slice(-15);
    const line = Charts.line(series.map((p) => ({ x: String(p.date || "").slice(5), y: p.close })), `${name} daglig`);
    const bars = series.map((p) => `<button data-day="${id}|${p.date}" title="${p.date}">${esc(String(p.date || "").slice(8))}</button>`).join("");
    const picked = state.day && state.day.startsWith(id + "|") ? state.day.split("|")[1] : null;
    const point = series.find((p) => p.date === picked);
    const prev = point ? series[series.findIndex((p) => p.date === picked) - 1] : null;
    const detail = point ? `<p>${esc(point.date)} · ${name} ${num(point.close)}${prev ? ` · ${num(((point.close - prev.close) / prev.close) * 100)} %` : ""}. Dagens slipp: ${esc(dayReleases(point.date))}</p>` : series.length ? `<p class="small">Klikk en dag for bevegelsen.</p>` : `<p class="small">Ingen kursrekke ennå. Oppdateringen henter den.</p>`;
    return `<h3>${name}</h3>${line}<div class="days">${bars}</div>${detail}`;
  }).join(""));
}
function reactionFor(r) {
  const px = state.data.board.prices.symbols || {};
  if (r.currency === "USD") return `DXY uke ${num(px.DXY?.weekChangePct)} %, Nasdaq uke ${num(px.NQ?.weekChangePct)} %`;
  const map = { EUR: "EURUSD", GBP: "GBPUSD", JPY: "USDJPY", AUD: "AUDUSD", NZD: "NZDUSD", CAD: "USDCAD" };
  const id = map[r.currency];
  return id ? `${id} uke ${num(px[id]?.weekChangePct)} %` : "–";
}
function dayReleases(date) {
  const rows = allReleases("USD").filter((r) => r.date === date);
  return rows.length ? rows.map((r) => `${r.title} ${r.actual} (${r.scoreLabel})`).join(" · ") : "Ingen USD-slipp den dagen.";
}
function viewMoveUpdates(kind) {
  const rows = state.data.board.updates || [];
  const px = state.data.board.prices.symbols || {};
  const status = kind === "idx"
    ? state.data.board.indexProbability.map((m, i) => `<div>${i + 1}. ${esc(m.name)} · ${m.bull >= 55 ? "Sterkere" : m.bull <= 45 ? "Snur" : "Samme"} · ${esc(m.label)}</div>`).join("")
    : state.data.board.fxProbability.map((m, i) => `<div>${i + 1}. ${m.id} · ${m.bull >= 55 ? "Sterkere" : m.bull <= 45 ? "Snur" : "Samme"} · ${esc(m.label)}</div>`).join("");
  const list = rows.map((r) => `<div class="release"><b>${esc(r.when)}</b> · ${esc(r.currency)} · ${r.score > 0 ? "Sterkere" : r.score < 0 ? "Svakere" : "Samme"}<div>${esc(r.title)} ${esc(r.actual)} mot forrige ${esc(r.previous)}</div><div class="small">Så: ${r.score > 0 ? "bullish for valutaen" : r.score < 0 ? "bearish for valutaen" : "uendret"} (${fmtScore(r.score)}). Markedsreaksjon: ${esc(reactionFor(r))}</div></div>`).join("");
  return `${panel("Status nå", "", status)}
    ${panel("Hva som skjedde, nyeste først", "Oslo-tid", `${list}<p class="small">Nasdaq uke ${num(px.NQ?.weekChangePct)} % · S&P ${num(px.ES?.weekChangePct)} % · Dow ${num(px.YM?.weekChangePct)} % · gull ${num(px.GOLD?.weekChangePct)} %.</p>`)}`;
}
function goldTable() {
  const usd = state.data.currencies.USD;
  const px = state.data.board.prices.symbols?.GOLD || {};
  const factors = state.data.board.indexProbability.find((m) => m.id === "GOLD")?.factors || [];
  return `<p>Gull nå ${num(px.last)} · uke ${num(px.weekChangePct)} % · 10d ${num(px.low10)}–${num(px.high10)}.</p><p>${esc(state.data.indices.summary)}</p><p class="small">Arbeid ${fmtScore(usd.all.categories.Employment)}, inflasjon ${fmtScore(usd.all.categories.Inflation)}.</p>${table(["Faktor","Siste","Hvordan det flytter gull"], factors.map((f) => `<tr><td>${esc(f.name)}</td><td class="${cls(f.score)}">${fmtScore(f.score)}</td><td>${esc(f.why)}</td></tr>`).join(""))}`;
}

const DATA_NOTES = {
  NZD: "Gratis OIS-prising for RBNZ 10. feb 2027 lå bak betalingsmur. Q3 KPI og ledighet kom før vinduet og er ikke scoret.",
  AUD: "ABS månedlig detaljhandel er erstattet av husholdningenes forbruksindikator. Lønnsprisindeks Q3 kom før 23. nov. Trimmet snitt år/år ble verifisert, men forrige år/år manglet og ble scoret 0.",
  JPY: "Nasjonal headline KPI år/år er verifisert, men forrige år/år var ikke verifisert og ble scoret 0. Tokyo headline KPI, flash services PMI og nasjonal jobs-to-applicants manglet i feeden og er utelatt.",
  GBP: "ONS gjennomsnittslønn uten bonus ble verifisert, men forrige 3m/å manglet og ble scoret 0. Inkludert bonus er scoret.",
  CAD: "Q3 BNP annualisert er bekreftet i BoC-meldingen 9. des. Månedlig BNP er scoret i uke 2 og uke 5.",
  EUR: "Eurosonens flash composite PMI var ikke listet separat. Manufacturing og services flash PMI for EZ, Tyskland og Frankrike er med.",
  USD: "Scoren bruker faktisk mot forrige. FedWatch er manuelt felt fordi CME ikke svarer automatisk her.",
};

function viewPairDirection() {
  return pairDirectionPanel(false);
}
function pairDirectionPanel(compact) {
  const rows = state.data.board.pairDirection || [];
  const body = rows.map((r) => {
    const why = state.pairWhy === r.pair ? `<div class="pairwhy">${esc(r.why)}</div>` : "";
    return `<button class="pairrow ${r.highlight || ""}" data-pair="${esc(r.pair)}"><b>${r.rank}. ${esc(r.pair)}</b><span class="${r.direction === "Bullish" ? "pos" : r.direction === "Bearish" ? "neg" : ""}"><i class="pairlab">Retning</i>${esc(r.direction)}</span><span><i class="pairlab">Styrke</i>${r.strength} %</span><span><i class="pairlab">Fundamental</i>${r.fundamentalPct} %</span><span><i class="pairlab">Pristrend</i>${r.pricePct == null ? "–" : `${r.pricePct} %`}</span><span><i class="pairlab">Kombinert</i><b>${r.combinedPct} %</b></span><span class="small"><i class="pairlab">Enighet</i>${r.agree == null ? "Pris mangler" : r.agree ? "Enige" : "Uenige"}</span></button>${why}`;
  }).join("");
  const top = rows.slice(0, 3).map((r) => `${r.pair} ${r.direction} ${r.combinedPct} %`).join(" · ");
  const bottom = rows.slice(-3).map((r) => `${r.pair} ${r.direction} ${r.combinedPct} %`).join(" · ");
  return panel("Par-retning", "Mest bullish til mest bearish · klikk for hvorfor", `<p class="small">21 par mellom de sju valutaene. Styrke er hvor klar retningen er. Kombinert % over 50 er bullish for paret. ${compact ? `<button class="pill" data-jump="pdir" data-group="fx">Åpne fanen</button>` : ""}</p><p><b>Mest bullish:</b> ${esc(top)}</p><p><b>Mest bearish:</b> ${esc(bottom)}</p><div class="pairhead"><span>Par</span><span>Retning</span><span>Styrke</span><span>Fundamental</span><span>Pristrend</span><span>Kombinert</span><span>Enighet</span></div>${body || "<p class='muted'>Par-retning kommer etter neste oppdatering.</p>"}`);
}

function fedwatchTable() {
  const fw = state.data.indices.fedwatch;
  const pct = (v) => Number(String(v || "").replace("%", "").replace(",", "."));
  const rows = (fw.rows || []).map((r) => {
    const now = pct(r.now);
    const day = pct(r.prevClose);
    const week = pct(r.weekAgo);
    const month = pct(r.monthAgo);
    const d = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? `${a - b > 0 ? "+" : ""}${String(Math.round((a - b) * 10) / 10).replace(".", ",")} pp` : "–";
    return `<tr><td>${esc(r.range)}</td><td>${esc(r.now)}</td><td>${esc(r.prevClose)}</td><td>${esc(r.weekAgo)}</td><td>${esc(r.monthAgo)}</td><td>${d(now, day)}</td><td>${d(now, week)}</td><td>${d(now, month)}</td></tr>`;
  }).join("");
  return `${table(["Målintervall","Nå","1 dag","1 uke","1 måned","Δ 1 dag","Δ 1 uke","Δ 1 måned"], rows)}<p class="small">${esc(fw.readNo)}</p><p class="small">${esc(fw.source)}</p>`;
}
function fedwatchHikeSeries() {
  const row = (state.data.indices.fedwatch.rows || []).find((r) => /heving|hike/i.test(r.range)) || {};
  const pct = (v) => Number(String(v || "").replace("%", "").replace(",", "."));
  return [
    { x: "1 md", y: pct(row.monthAgo) },
    { x: "1 u", y: pct(row.weekAgo) },
    { x: "1 d", y: pct(row.prevClose) },
    { x: "Nå", y: pct(row.now) },
  ].filter((p) => Number.isFinite(p.y));
}
function dirPct(net) {
  return Math.max(5, Math.min(95, Math.round(50 + Number(net || 0) * 2)));
}
function fxNum(n, id) {
  if (n == null || !Number.isFinite(Number(n))) return "–";
  const digits = id === "USDJPY" || id === "DXY" ? 3 : ["EURUSD","GBPUSD","AUDUSD","NZDUSD","USDCAD","EURGBP"].includes(id) || String(id || "").length === 6 ? 4 : 2;
  return Number(n).toFixed(digits).replace(".", ",");
}
function osloToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(new Date());
}
function shiftDate(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function vixFear(vix) {
  if (vix == null) return 50;
  return Math.max(0, Math.min(100, Math.round(100 - (Number(vix) - 10) * 4)));
}
function indexLong(id) {
  const weeks = state.data.weeks || [];
  const vals = weeks.map((w) => weekMove(id === "GOLD" ? "GOLD" : id, w)).filter((n) => n != null);
  if (!vals.length) return "–";
  const sum = vals.reduce((a, b) => a + b, 0);
  return sum > 1 ? "Bullish over ukene" : sum < -1 ? "Bearish over ukene" : "Nøytral over ukene";
}
function scenarioTable(ev) {
  const pairs = state.group === "idx"
    ? state.data.board.indexProbability.map((m) => m.name || m.id)
    : state.data.board.pairs.slice(0, 4).map((p) => p.pair);
  const rows = state.group === "idx"
    ? state.data.board.indexProbability.map((m) => `<tr><td>${esc(m.name)}</td><td>${m.bull} % bull. Sterkere tall enn ventet løfter ${esc(m.name)} når det senker rentepresset eller løfter veksten.</td><td>${m.bear} % bear. Svakere tall enn ventet snur lesningen.</td></tr>`).join("")
    : state.data.board.pairs.slice(0, 6).map((p) => `<tr><td>${esc(p.pair)}</td><td>${p.direction === "LONG" ? p.probability : 100 - p.probability} % for oppgang. Sterkere ${esc(ev.currency || "")}-tall enn forrige støtter den sterkere siden.</td><td>${p.direction === "LONG" ? 100 - p.probability : p.probability} % for nedgang. Svakere tall snur paret.</td></tr>`).join("");
  return `<h3>Scenario</h3>${table(["Marked","Oppside","Nedside"], rows)}<p class="small">${esc(ev.title || "")}</p>`;
}
function eventProb(ev) {
  if (state.group === "idx") return state.data.board.indexProbability.find((m) => m.id === "NQ")?.bull || 50;
  return state.data.board.fxProbability.find((r) => r.id === ev.currency)?.bull || 50;
}
function pairSymbol(pair) {
  return String(pair || "").replace("/", "");
}
function wyckoff(pair) {
  if (pair.agree && pair.probability >= 62) return pair.direction === "LONG" ? "Markup" : "Markdown";
  if (pair.agree) return pair.direction === "LONG" ? "Akkumulering" : "Distribusjon";
  return "Range";
}
function wyckoffMarket(m) {
  if (m.bull >= 62) return "Markup";
  if (m.bull <= 38) return "Markdown";
  return "Range";
}

load();
setInterval(load, 60000);
