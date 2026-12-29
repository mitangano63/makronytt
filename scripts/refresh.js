import { ensureSeeded, runUpdate } from "../lib/update.js";

ensureSeeded();
const { status, unchanged } = await runUpdate({ reason: process.env.UPDATE_REASON || "scheduled" });
console.log(JSON.stringify({
  ok: status.ok,
  unchanged: Boolean(unchanged),
  finishedAt: status.finishedAt,
  added: status.added,
  updated: status.updated,
  errors: status.errors,
  sources: status.sources,
}, null, 2));

if (unchanged) {
  console.error("Ingen kilde svarte. Beholder forrige historikk og publiserer ikke på nytt.");
  process.exit(1);
}
