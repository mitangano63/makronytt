window.Charts = {
  moodMeter(score) {
    const value = Number(score);
    const pct = Number.isFinite(value) ? (value + 100) / 200 : 0.5;
    return `<div class="meter" role="img" aria-label="Markedshumør ${Number.isFinite(value) ? value : "mangler"}">
      <div class="meter-track"><i style="left:${Math.max(0, Math.min(100, pct * 100))}%"></i></div>
      <div class="meter-scale"><span>−100 risk-off</span><span>0</span><span>+100 risk-on</span></div>
    </div>`;
  },
  bars(points, key = "score") {
    if (!points?.length) return `<p class="muted">Ingen historikk ennå.</p>`;
    const max = Math.max(1, ...points.map((p) => Math.abs(Number(p[key]) || 0)));
    return `<div class="histbars">${points.map((p) => {
      const v = Number(p[key]) || 0;
      const h = Math.max(4, Math.round((Math.abs(v) / max) * 72));
      return `<span title="${p.date || ""} ${v}" style="height:${h}px;background:${v >= 0 ? "var(--bull)" : "var(--bear)"}"></span>`;
    }).join("")}</div>`;
  },
  gauge(pct, label) {
    const value = Math.max(0, Math.min(100, Number(pct) || 0));
    const angle = Math.PI * (1 - value / 100);
    const x = 60 + Math.cos(angle) * 42;
    const y = 58 - Math.sin(angle) * 42;
    const color = value >= 58 ? "var(--bull)" : value <= 42 ? "var(--bear)" : "var(--brass)";
    return `<svg class="gauge" viewBox="0 0 120 78" aria-label="${label || ""} ${value} %">
      <path d="M18 58 A42 42 0 0 1 102 58" fill="none" stroke="var(--line)" stroke-width="10" stroke-linecap="round"/>
      <path d="M18 58 A42 42 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"/>
      <text x="60" y="52" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${Math.round(value)}%</text>
      <text x="60" y="70" text-anchor="middle" font-size="10" fill="var(--muted)">${label || ""}</text>
    </svg>`;
  },
  prob(pct) {
    const value = Math.max(0, Math.min(100, Number(pct) || 0));
    return `<div class="bar ${value < 50 ? "bear" : ""}"><span style="width:${value}%"></span></div>`;
  },
  spark(values) {
    const nums = (values || []).map(Number).filter((n) => Number.isFinite(n));
    if (nums.length < 2) return `<span class="muted">–</span>`;
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = max - min || 1;
    const pts = nums.map((n, i) => `${(i / (nums.length - 1)) * 86 + 2},${28 - ((n - min) / span) * 24}`).join(" ");
    const up = nums.at(-1) >= nums[0];
    return `<svg class="spark" viewBox="0 0 90 32"><polyline fill="none" stroke="${up ? "var(--bull)" : "var(--bear)"}" stroke-width="2" points="${pts}"/></svg>`;
  },
  line(points, label) {
    const nums = (points || []).filter((p) => Number.isFinite(Number(p.y)));
    if (nums.length < 2) return `<p class="muted">For få punkt til linjediagram.</p>`;
    const ys = nums.map((p) => Number(p.y));
    const min = Math.min(...ys, 0);
    const max = Math.max(...ys, 100);
    const span = max - min || 1;
    const coords = nums.map((p, i) => {
      const x = (i / (nums.length - 1)) * 300 + 10;
      const y = 110 - ((Number(p.y) - min) / span) * 90;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `<svg class="linechart" viewBox="0 0 320 130" role="img" aria-label="${label || "Linjediagram"}">
      <polyline fill="none" stroke="var(--brass)" stroke-width="2.5" points="${coords.join(" ")}"/>
      ${nums.map((p, i) => {
        const [x, y] = coords[i].split(",");
        return `<circle cx="${x}" cy="${y}" r="3" fill="var(--ink)"/><text x="${x}" y="126" text-anchor="middle" font-size="8" fill="var(--muted)">${p.x || ""}</text>`;
      }).join("")}
    </svg>`;
  },
  candles(series, zones) {
    const rows = (series || []).filter((p) => p.close != null).slice(-30);
    if (rows.length < 2) return `<p class="muted">Kursrekke mangler.</p>`;
    const highs = rows.map((p) => p.high ?? p.close);
    const lows = rows.map((p) => p.low ?? p.close);
    const max = Math.max(...highs);
    const min = Math.min(...lows);
    const span = max - min || 1;
    const w = 320;
    const h = 140;
    const step = w / rows.length;
    const y = (v) => 8 + ((max - v) / span) * (h - 16);
    const zoneRects = (zones || []).map((z) => {
      const top = y(z.high);
      const bot = y(z.low);
      const fill = z.kind === "Tilbud" ? "rgba(188,59,70,.16)" : "rgba(23,128,94,.16)";
      return `<rect x="0" y="${Math.min(top, bot)}" width="${w}" height="${Math.max(2, Math.abs(bot - top))}" fill="${fill}"/>`;
    }).join("");
    const candles = rows.map((p, i) => {
      const open = p.open ?? p.close;
      const close = p.close;
      const high = p.high ?? Math.max(open, close);
      const low = p.low ?? Math.min(open, close);
      const x = i * step + step / 2;
      const color = close >= open ? "var(--bull)" : "var(--bear)";
      const top = y(Math.max(open, close));
      const bot = y(Math.min(open, close));
      return `<line x1="${x}" x2="${x}" y1="${y(high)}" y2="${y(low)}" stroke="${color}"/><rect x="${x - step * 0.28}" y="${top}" width="${Math.max(2, step * 0.56)}" height="${Math.max(1.5, bot - top)}" fill="${color}"/>`;
    }).join("");
    return `<svg class="candles" viewBox="0 0 ${w} ${h}">${zoneRects}${candles}</svg>`;
  },
  cotBars(rows) {
    if (!rows?.length) return "";
    const max = Math.max(1, ...rows.map((r) => Math.abs(Number(r.net) || 0)));
    return `<div class="cotbars">${rows.map((r) => {
      const net = Number(r.net) || 0;
      const w = Math.round((Math.abs(net) / max) * 46);
      return `<div class="cotbar"><span>${r.label || r.id}</span><div class="cottrack"><i class="${net >= 0 ? "posbar" : "negbar"}" style="width:${w}%"></i></div><b>${net}</b></div>`;
    }).join("")}</div>`;
  },
  dots(projection) {
    if (!projection?.dots) return `<p class="muted">Prikkediagram mangler.</p>`;
    const years = projection.years || [];
    const levels = Object.keys(projection.dots).sort((a, b) => Number(b) - Number(a));
    return `<div class="dotplot">${levels.map((level) => `<div class="dotrow"><span>${level.replace(".", ",")}</span>${years.map((_, yi) => {
      const n = projection.dots[level][yi] || 0;
      return `<span class="dots">${"●".repeat(n) || ""}</span>`;
    }).join("")}</div>`).join("")}<div class="dotrow head"><span></span>${years.map((y) => `<span>${y}</span>`).join("")}</div></div>`;
  },
  setup(direction, support, resistance) {
    const long = direction === "LONG" || direction === "Bullish" || direction === "bull";
    return `<svg class="setup" viewBox="0 0 220 90" role="img" aria-label="Oppsettdiagram">
      <line x1="16" y1="70" x2="204" y2="70" stroke="var(--line)"/>
      <line x1="16" y1="22" x2="204" y2="22" stroke="var(--bear)" stroke-dasharray="4 3"/>
      <line x1="16" y1="58" x2="204" y2="58" stroke="var(--bull)" stroke-dasharray="4 3"/>
      <polyline fill="none" stroke="var(--ink)" stroke-width="2" points="${long ? "20,60 70,48 110,54 150,34 200,28" : "20,30 70,40 110,36 150,56 200,64"}"/>
      <text x="18" y="18" font-size="9" fill="var(--bear)">Tilbud ${resistance ?? "–"}</text>
      <text x="18" y="84" font-size="9" fill="var(--bull)">Etterspørsel ${support ?? "–"}</text>
    </svg>`;
  },
  scenario(up, down) {
    return `<div class="scenario"><div><span>Bull ${up} %</span>${this.prob(up)}</div><div><span>Bear ${down} %</span>${this.prob(down)}</div></div>`;
  },
  biasStrip(values) {
    return `<div class="biasstrip">${(values || []).map((v) => `<i class="${v > 0 ? "up" : v < 0 ? "down" : ""}" title="${v}"></i>`).join("")}</div>`;
  },
};
