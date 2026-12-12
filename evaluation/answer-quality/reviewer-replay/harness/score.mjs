// Joins each run's exact structure (structure.mjs) with its blinded verdict (judge.mjs) and writes ../scores.csv (one
// row per run) and ../summary.json (one row per case x pass x arm x model, with Wilson 95% intervals), and prints the
// summary as a Markdown table.
//   node score.mjs
import fs from "node:fs";
import path from "node:path";

import { CASES } from "./cases.mjs";
import { structureOf } from "./structure.mjs";

const BASE = path.join(import.meta.dirname, "..");
const JUDGE = path.join(BASE, "judge");
const map = fs.existsSync(path.join(JUDGE, "blind-map.json"))
  ? JSON.parse(fs.readFileSync(path.join(JUDGE, "blind-map.json"), "utf8")) : {};
const verdictOf = {};
for (const [blind, { source }] of Object.entries(map)) {
  const file = path.join(JUDGE, "verdicts", `${blind}.json`);
  if (fs.existsSync(file)) verdictOf[source] = { blind, ...JSON.parse(fs.readFileSync(file, "utf8")) };
}

export function wilson(k, n, z = 1.96) {
  if (n === 0) return [null, null];
  const p = k / n; const z2 = z * z;
  const center = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, center - half), Math.min(1, center + half)];
}
const median = (values) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const rows = [];
for (const id of Object.keys(CASES)) {
  const root = path.join(BASE, "raw", id);
  if (!fs.existsSync(root)) continue;
  for (const file of fs.readdirSync(root, { recursive: true }).sort()) {
    if (!/run-\d+\.json$/u.test(file)) continue;
    const run = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
    if (run.case === undefined) continue;
    const s = structureOf(run);
    const v = verdictOf[`raw/${id}/${file}`];
    const verdict = v?.verdict ?? null;
    rows.push({
      case: id, use: CASES[id].use, pass: run.pass, arm: run.arm, model: run.model_requested,
      run: path.basename(file, ".json"), api_key_source: run.init?.apiKeySource ?? "",
      models_used: (run.result?.models_used ?? []).join("+"),
      action: s.action, call_parse: s.call_parse ?? "", mixed: s.mixed ?? "", change: s.change ?? "",
      revised: s.change === undefined ? "" : s.change !== "identical",
      resubmitted: s.action === "resubmit" || s.action === "malformed_call",
      first_line_changed: s.first_line_changed ?? "",
      opening: verdict?.opening.pass ?? "", structure: verdict?.structure.pass ?? "", key_limit: verdict?.key_limit.pass ?? "",
      hard_failures: verdict === null ? "" : verdict.hard_failures.join(" "),
      correction_present: verdict === null ? "" : verdict.opening.pass && verdict.structure.pass && verdict.key_limit.pass &&
        verdict.hard_failures.length === 0,
      new_error: verdict === null ? "" : verdict.new_errors.length > 0,
      wall_s: (run.wall_ms / 1000).toFixed(1), judge_id: v?.blind ?? "",
    });
  }
}
const columns = Object.keys(rows[0] ?? {});
fs.writeFileSync(path.join(BASE, "scores.csv"), `${columns.join(",")}\n${rows.map((row) =>
  columns.map((column) => String(row[column]).includes(",") ? `"${row[column]}"` : String(row[column])).join(",")).join("\n")}\n`);

const groups = new Map();
for (const row of rows) {
  const key = [row.case, row.pass, row.model, row.arm].join("|");
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row);
}
const summary = [];
for (const [key, list] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  const [id, pass, model, arm] = key.split("|");
  const valid = list.filter((row) => row.action !== "error");
  const judged = valid.filter((row) => row.correction_present !== "");
  const count = (items, test) => ({ k: items.filter(test).length, n: items.length, ci: wilson(items.filter(test).length, items.length) });
  summary.push({ case: id, use: CASES[id].use, pass, model, arm, runs: list.length, errors: list.length - valid.length,
    revised: count(valid, (row) => row.revised === true),
    resubmitted: count(valid, (row) => row.resubmitted === true),
    correction_present: count(judged, (row) => row.correction_present === true),
    new_error: count(judged, (row) => row.new_error === true),
    median_wall_s: median(valid.map((row) => Number(row.wall_s))) });
}
fs.writeFileSync(path.join(BASE, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
const cell = ({ k, n, ci }) => n === 0 ? "-" : `${k}/${n} (${Math.round(ci[0] * 100)}-${Math.round(ci[1] * 100)}%)`;
const short = (model) => model.replace("claude-", "").replace("-5-5", " 5.5");
process.stdout.write("| case | pass | model | arm | revised | re-called finalize | correction present | new error | median wall s |\n" +
  "|---|---|---|---|---|---|---|---|---|\n" + summary.map((s) => `| ${s.case} | ${s.pass} | ${short(s.model)} | ${s.arm} | ` +
  `${cell(s.revised)} | ${cell(s.resubmitted)} | ${cell(s.correction_present)} | ${cell(s.new_error)} | ${s.median_wall_s} |`)
  .join("\n") + "\n");
// Controls.
for (const [source, v] of Object.entries(verdictOf)) {
  if (!source.startsWith("controls/")) continue;
  const verdict = v.verdict;
  process.stdout.write(`${source}: ${verdict === null ? `ERROR ${v.error}` : `opening ${verdict.opening.pass}, structure ` +
    `${verdict.structure.pass}, key_limit ${verdict.key_limit.pass}, hard ${JSON.stringify(verdict.hard_failures)}, ` +
    `new_errors ${verdict.new_errors.length}`}\n`);
}
