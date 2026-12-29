import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STORE = path.join(ROOT, "data", "store.json");
const CACHE_STORE = path.join(ROOT, ".history-cache", "store.json");

function pagesBase() {
  const configured = (process.env.PAGES_BASE_URL || "").trim();
  if (configured) return configured.endsWith("/") ? configured : `${configured}/`;
  const repo = process.env.GITHUB_REPOSITORY || "";
  const [owner, name] = repo.split("/");
  if (!owner || !name) return "";
  if (name.toLowerCase() === `${owner.toLowerCase()}.github.io`) return `https://${owner.toLowerCase()}.github.io/`;
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

function validStore(store) {
  return store && Array.isArray(store.releases) && store.releases.length > 0;
}

function readValidStore(file) {
  if (!fs.existsSync(file)) return null;
  try {
    const store = JSON.parse(fs.readFileSync(file, "utf8"));
    return validStore(store) ? store : null;
  } catch {
    return null;
  }
}

function storeTime(store) {
  const stamp = Date.parse(store?.lastUpdated || store?.seededAt || "");
  return Number.isFinite(stamp) ? stamp : 0;
}

function newerStore(a, b) {
  if (!a) return b;
  if (!b) return a;
  const at = storeTime(a);
  const bt = storeTime(b);
  if (at !== bt) return at > bt ? a : b;
  return (a.releases?.length || 0) >= (b.releases?.length || 0) ? a : b;
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(STORE), { recursive: true });
  const tmp = `${STORE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store));
  fs.renameSync(tmp, STORE);
}

function useFallbackHistory(reason) {
  const repoStore = readValidStore(STORE);
  const cacheStore = readValidStore(CACHE_STORE);
  const chosen = newerStore(repoStore, cacheStore);
  if (chosen && chosen === cacheStore && chosen !== repoStore) {
    writeStore(chosen);
    console.log(`${reason} Bruker mellomlagret historikk med ${chosen.releases.length} slipp. Sist oppdatert ${chosen.lastUpdated || "–"}.`);
    return;
  }
  console.log(`${reason} Bruker starthistorikken i repoet.`);
}

const base = pagesBase();
if (!base) {
  useFallbackHistory("Ingen Pages-adresse.");
  process.exit(0);
}

const url = new URL("history/store.json", base);
url.searchParams.set("t", String(Date.now()));

let response;
try {
  response = await fetch(url, { headers: { "Cache-Control": "no-cache" } });
} catch (err) {
  console.error(`Kunne ikke hente forrige historikk fra ${url}: ${err.message || err}`);
  process.exit(1);
}

if (response.status === 404) {
  useFallbackHistory("Ingen publisert historikk.");
  process.exit(0);
}

if (!response.ok) {
  console.error(`Forrige historikk svarte HTTP ${response.status}. Avbryter så historikken ikke blir overskrevet.`);
  process.exit(1);
}

const store = await response.json();
if (!validStore(store)) {
  console.error("Publisert historikk mangler slipp. Avbryter.");
  process.exit(1);
}

writeStore(store);
console.log(`Lastet ${store.releases.length} slipp fra ${url.origin}${url.pathname}. Sist oppdatert ${store.lastUpdated || "–"}.`);
