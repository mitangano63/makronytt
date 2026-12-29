import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDashboard } from "../lib/dashboard.js";
import { readStore } from "../lib/store.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "_site");
const PUBLIC = path.join(ROOT, "public");

const store = readStore();
if (!store?.releases?.length) {
  console.error("Mangler historikk. Avbryter byggingen.");
  process.exit(1);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "history"), { recursive: true });

for (const name of fs.readdirSync(PUBLIC)) {
  fs.copyFileSync(path.join(PUBLIC, name), path.join(OUT, name));
}

if (!(store.publicRuns || []).length && store.lastUpdated) {
  store.publicRuns = [{
    reason: "start",
    startedAt: store.lastUpdated,
    finishedAt: store.lastUpdated,
    ok: Boolean(store.lastUpdateOk),
  }];
}
const dashboard = buildDashboard(store);
fs.writeFileSync(path.join(OUT, "dashboard.json"), JSON.stringify(dashboard));
fs.writeFileSync(path.join(OUT, "history", "store.json"), JSON.stringify(store));
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

console.log(JSON.stringify({
  out: OUT,
  lastUpdated: dashboard.lastUpdated,
  lastUpdatedOslo: dashboard.lastUpdatedOslo,
  releases: store.releases.length,
  bytes: fs.statSync(path.join(OUT, "dashboard.json")).size,
}));
