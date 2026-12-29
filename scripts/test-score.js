import { parseValue, scoreRelease } from "../lib/score.js";

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL", msg);
    process.exitCode = 1;
  } else {
    console.log("ok", msg);
  }
}

assert(parseValue("181K") === 181000, "parse 181K");
assert(parseValue("-162.7B") === -162.7e9, "parse deficit");
assert(parseValue("0.3%") === 0.3, "parse percent");
assert(parseValue("N/A") == null, "N/A is missing");
assert(parseValue("") == null, "empty is missing");

// Brief examples
assert(scoreRelease({ actual: "3.4", previous: "3.5", impact: "High", rule: "normal" }) === -3, "CPI lower than previous");
assert(scoreRelease({ actual: "0.2%", previous: "0.0%", impact: "High", rule: "normal" }) === 3, "core CPI higher");
assert(scoreRelease({ actual: "206K", previous: "207K", impact: "Medium", rule: "inverse" }) === 2, "claims lower is bullish");
assert(scoreRelease({ actual: "4.0%", previous: "4.1%", impact: "High", rule: "inverse" }) === 3, "unemployment lower is bullish");
assert(scoreRelease({ actual: "3.7%", previous: "3.7%", impact: "High", rule: "normal" }) === 0, "equal is zero");
assert(scoreRelease({ actual: "-162.7B", previous: "-149.5B", impact: "Medium", rule: "normal" }) === -2, "wider deficit is bearish");
assert(scoreRelease({ actual: "-6K", previous: "165K", impact: "High", rule: "normal" }) === -3, "NFP drop");
assert(scoreRelease({ actual: "–", previous: "1.0", impact: "High", rule: "normal" }) == null, "missing actual is unscored");
assert(scoreRelease({ actual: "1.0", previous: "N/A", impact: "Low", rule: "normal" }) == null, "missing previous is unscored");

if (!process.exitCode) console.log("all scoring checks passed");
