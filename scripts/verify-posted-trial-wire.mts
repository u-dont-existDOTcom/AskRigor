import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { projectPostedTrialResults } from "../packages/sources/src/clinical-trial-posted-results.js";
import { projectPostedTrialResults as runtimeProjection } from "@askrigor/sources";
import { researchOperationsFor } from "../apps/research-mcp/src/register-tools.js";
import { type PostedTrialSelection } from "../apps/research-mcp/src/posted-trial-results.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import { WireProof, arr, obj, rows, type Row } from "./posted-trial-wire-proof.mts";

// Offline replay of the real runtime operation: the only fetch implementation here
// returns this saved record or a fixed version response; no provider call is possible.
// The full source projection has separately been checked cell-by-cell against the
// registry. Decode the compact wire rows independently, before comparing to it.
// The MCP operation imports the package name. Refuse any replay of stale dist
// bytes (the source projection and operation must use the very same module).
if (runtimeProjection !== projectPostedTrialResults) throw new Error("Use tsx --tsconfig scripts/tsconfig.posted-trial-proof.json for a source-bound replay.");
const args = process.argv.slice(2);
if (!args.length) throw new Error("usage: tsx --tsconfig scripts/tsconfig.posted-trial-proof.json scripts/verify-posted-trial-wire.mts record.json [record.json ...]");
let failed = 0;
const savedFetch = globalThis.fetch;
const savedMode = process.env.ASKRIGOR_POSTED_RESULTS;
const operation = researchOperationsFor().find(op => op.name === "fetch_clinical_trial");
if (!operation) throw new Error("fetch_clinical_trial registration absent");

try {
  for (const file of args) {
    const rawText = readFileSync(file, "utf8"), raw = JSON.parse(rawText);
    const source = projectPostedTrialResults(raw);
    const nct = String(raw.protocolSection.identificationModule.nctId);
    const proof = new WireProof();
    let maxBytes = 0, rowsChecked = 0, notFit = 0, contextPages = 0;
    let fetched = 0;
    globalThis.fetch = async input => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === "https://clinicaltrials.gov/api/v2/version") {
        return new Response(JSON.stringify({ dataTimestamp: "2025-01-18T12:00:00Z" }), { status: 200 });
      }
      if (url !== "https://clinicaltrials.gov/api/v2/studies/" + nct) throw new Error("offline trial replay refused an unexpected request");
      fetched++;
      return new Response(rawText, { status: 200 });
    };

    process.env.ASKRIGOR_POSTED_RESULTS = "off";
    const off = await operation.execute({ nct_id: nct });
    proof.check("off.error", off.isError === true, false);
    proof.check("off.record", off.structuredContent?.primary_identifier, nct);
    proof.check("off.posted_results", off.structuredContent?.posted_results, undefined);
    proof.check("off.data.nct_id", obj(off.structuredContent?.data).nct_id, nct);

    process.env.ASKRIGOR_POSTED_RESULTS = "on";
    const page = async (selection: PostedTrialSelection) => {
      const before = fetched;
      const r = await operation.execute({ nct_id: nct, ...(Object.keys(selection).length ? { later_inputs: selection } : {}) });
      proof.check("page.refetch", fetched - before, 1);
      proof.check("page.error", r.isError === true, false);
      const bytes = Math.max(clientResultBytes(r, true), clientResultBytes(r, false), Buffer.byteLength(JSON.stringify(r), "utf8"));
      maxBytes = Math.max(maxBytes, bytes);
      proof.check("page.cap", bytes <= MCP_RESULT_MAX_BYTES, true);
      return obj(r.structuredContent?.posted_results);
    };

    const first = await page({}), initial = arr(first.outcomes);
    const firstOutcomes = initial.length;
    const firstSerious = arr(obj(first.adverse_events).serious_events).length;
    const firstOther = arr(obj(first.adverse_events).other_events).length;
    const estimates = obj(obj(first.read_more).estimated_replies_for_all);
    let outcomeAllPages = 0;
    if (nct === "NCT04368728") {
      proof.check("large_estimate.outcomes_positive", typeof estimates.outcomes === "number" && estimates.outcomes > 0, true);
      proof.check("large_estimate.serious_positive", typeof estimates.serious_events === "number" && estimates.serious_events > 0, true);
      let from = 1;
      while (from <= source.outcomes.length) {
        const selection = await page({ outcomes: "all", from });
        outcomeAllPages++;
        const coverage = obj(selection.selection), shown = Number(coverage.shown ?? 0);
        if (shown > 0) { from += shown; continue; }
        const request = obj(obj(coverage.read_oversized_outcome).later_inputs), number = arr(request.outcomes)[0];
        if (typeof number !== "number") { proof.check("large_estimate.outcomes_progress", false, true); break; }
        let part = 1;
        while (true) {
          const fragment = await page({ outcomes: [number], from: part });
          outcomeAllPages++;
          const c = obj(fragment.outcome_fragment_coverage);
          const shown = Number(c.shown ?? 0);
          if (shown <= 0) { proof.check("large_estimate.fragment_progress", false, true); break; }
          part += shown;
          if (part > Number(c.of)) break;
        }
        from++;
      }
      proof.check("large_estimate.outcomes_replays", estimates.outcomes, outcomeAllPages);
    }
    proof.check("initial.outcomes.all-or-none", initial.length === 0 || initial.length === source.outcomes.length, true);
    initial.forEach((outcome, i) => proof.outcome("initial.outcomes." + i, outcome, source.outcomes[i]));
    if (initial.length) {
      proof.check("initial.no_duplicate_directory", first.outcome_list, undefined);
      proof.check("initial.directory_supplied_by_figures", obj(first.outcome_list_coverage).supplied_by, "outcomes");
    }
    if (nct === "NCT00562484") {
      proof.check("flu.all_outcomes_first_reply", initial.length, source.outcomes.length);
      // This class and all its posted figures are checked above against the full source.
      proof.check("flu.grade_3_malaise_first_reply", rows(obj(initial[9]).classes).some(c => c.title === "Grade 3 malaise"), true);
    }
    if (nct === "NCT04368728") {
      proof.check("large_flow.complete_first_reply", first.participant_flow_complete, true);
      proof.check("large_flow.all_periods_first_reply", rows(obj(first.participant_flow).periods).length, source.participant_flow?.periods.length);
      proof.check("large_flow.event_context_first_reply", obj(first.adverse_events).description, source.adverse_events?.description);
      proof.check("large_flow.all_event_groups_first_reply", arr(obj(first.adverse_events).groups).length, source.adverse_events?.groups.length);
      proof.check("large_flow.outcome_directory_begins_first_reply", arr(first.outcome_list).length > 0, true);
    }
    if (first.participant_flow !== undefined) proof.flow("initial.flow", first.participant_flow, source.participant_flow);
    if (first.adverse_events !== undefined) proof.eventTable("initial.events", first.adverse_events, source.adverse_events);
    if (first.metadata !== undefined) proof.check("initial.metadata", first.metadata, source.metadata);
    if (first.design !== undefined) proof.check("initial.design", first.design, source.design);
    if (first.limitations_and_caveats !== undefined) proof.check("initial.limitations", first.limitations_and_caveats, source.limitations_and_caveats);
    proof.check("initial.outcomes.coverage", first.outcome_figures_not_shown, source.outcomes.length - initial.length);
    for (const kind of ["serious", "other"] as const) {
      const k = kind + "_events";
      const sourceCount = arr(obj(source.adverse_events)[k]).length;
      const shown = arr(obj(first.adverse_events)[k]).length;
      proof.check("initial." + kind + ".all-or-none", shown === 0 || shown === sourceCount, true);
      proof.check("initial." + kind + ".coverage", first[kind + "_event_rows_not_shown"], sourceCount - shown);
    }

    // Mandatory context may span replies in the old fallback. Validate complete
    // table/metadata pieces whenever the fitter delivers them as a whole.
    let context = first;
    for (let c = obj(context.context_page); typeof c.from === "number" && typeof c.shown === "number" && typeof c.of === "number";) {
      contextPages++;
      if (c.shown === 0 || contextPages > c.of) { proof.check("context.makes-progress", false, true); break; }
      for (const part of rows(context.context_parts)) {
        if (part.path === "posted_results.participant_flow") proof.flow("context.flow", part.value, source.participant_flow);
        if (part.path === "posted_results.adverse_events") proof.eventTable("context.events", part.value, source.adverse_events);
        if (part.path === "posted_results.metadata") proof.check("context.metadata", part.value, source.metadata);
        if (part.path === "posted_results.design") proof.check("context.design", part.value, source.design);
      }
      if (c.from + c.shown > c.of) break;
      context = await page({ from: c.from + c.shown });
      c = obj(context.context_page);
    }

    for (const outcome of source.outcomes) {
      const result = await page({ outcomes: [outcome.number] }), shown = arr(result.outcomes);
      if (!shown.length) {
        const expected: Row[] = [];
        outcome.classes.forEach((cls, i) => {
          if (!cls.categories.length) expected.push({ class_number: i + 1, class_title: cls.title, denominators: cls.denominators, categories: [] });
          cls.categories.forEach((category, j) => expected.push({ class_number: i + 1, class_title: cls.title,
            denominators: cls.denominators, category_number: j + 1, category }));
        });
        outcome.analyses.forEach((analysis, j) => expected.push({ analysis_number: j + 1, analysis }));
        let from = 1;
        while (from <= expected.length) {
          const r = from === 1 ? result : await page({ outcomes: [outcome.number], from });
          const fragment = obj(r.outcome_fragment), parts = arr(fragment.parts);
          if (!parts.length) { notFit++; break; }
          proof.fragment("outcome." + outcome.number + ".fragment", fragment, outcome, expected, from);
          proof.check("fragment.coverage.from", obj(r.outcome_fragment_coverage).from, from);
          proof.check("fragment.coverage.shown", obj(r.outcome_fragment_coverage).shown, parts.length);
          proof.check("fragment.coverage.of", obj(r.outcome_fragment_coverage).of, expected.length);
          rowsChecked += parts.length;
          from += parts.length;
        }
        continue;
      }
      proof.check("selected.outcome.length", shown.length, 1);
      proof.outcome("selected.outcome." + outcome.number, shown[0], outcome);
      rowsChecked++;
    }

    for (const kind of ["serious", "other"] as const) {
      const expected = arr(obj(source.adverse_events)[kind + "_events"]);
      let from = 1, eventPages = 0;
      while (from <= expected.length) {
        const result = await page({ events: kind, from });
        eventPages++;
        const shown = arr(obj(result.adverse_events)[kind + "_events"]);
        if (!shown.length) { notFit++; break; }
        proof.eventTable("selected." + kind + ".events", result.adverse_events, source.adverse_events, kind, from);
        proof.check("selected.event.coverage.from", obj(result.selection).from, from);
        proof.check("selected.event.coverage.shown", obj(result.selection).shown, shown.length);
        proof.check("selected.event.coverage.matched", obj(result.selection).matched, expected.length);
        rowsChecked += shown.length;
        from += shown.length;
      }
      if (nct === "NCT04368728" && estimates[kind + "_events"] !== undefined) {
        proof.check("large_estimate." + kind + "_replays", estimates[kind + "_events"], eventPages);
      }
    }

    // Required one-request targets: the exact outcome, class title, posted
    // values and class denominator; read by named column, never row position.
    const target = nct === "NCT01165177" ? { number: 15, title: "Grade 3 Fatigue, Overall", values: ["241", "46"], denoms: ["4372", "4376"] }
      : nct === "NCT00562484" ? { number: 10, title: "Grade 3 malaise", values: ["67", "24"], denoms: ["10015", "5005"] } : undefined;
    let reached: boolean | undefined;
    if (target) {
      const got = obj(arr((await page({ outcomes: [target.number] })).outcomes)[0]);
      const c = rows(got.classes).find(c => c.title === target.title);
      const valueIndex = arr(got.measurement_columns).indexOf("value"), denomIndex = arr(got.denominator_columns).indexOf("value");
      const cells = arr(obj(arr(c?.categories)[0]).cells).map(v => String(arr(v)[valueIndex]));
      const denomSource = arr(c?.denominators).length ? c?.denominators : got.denominators;
      const denom = arr(obj(arr(denomSource)[0]).cells).map(v => String(arr(v)[denomIndex]));
      reached = target.values.every(v => cells.includes(v)) && target.denoms.every(v => denom.includes(v));
      proof.check("target.reached", reached, true);
    }

    failed += proof.differences.length + notFit;
    console.log(JSON.stringify({ record: basename(file), rowsChecked, compared: proof.compared, firstOutcomes, firstSerious, firstOther, estimates, ...(outcomeAllPages ? { outcomeAllPages } : {}), notFit, maxBytes, contextPages,
      differences: proof.differences.length, firstMismatchPaths: proof.differences.slice(0, 8),
      ...(reached === undefined ? {} : { requiredTargetReached: reached }) }));
  }
} finally {
  globalThis.fetch = savedFetch;
  if (savedMode === undefined) delete process.env.ASKRIGOR_POSTED_RESULTS;
  else process.env.ASKRIGOR_POSTED_RESULTS = savedMode;
}
console.log(JSON.stringify({ differences: failed }));
if (failed) process.exitCode = 1;
