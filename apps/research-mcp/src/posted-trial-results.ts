import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { MCP_RESULT_MAX_BYTES } from "./config.js";
import { compactPostedTrialResults } from "./posted-trial-compact.js";
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.map(obj) : []);
const omit = (r: Row, ...keys: string[]): Row =>
  Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k)));
/** Trial-only selectors; these are not final-check report codes. */
export const postedTrialLaterInputs = {
  outcomes: z.union([z.literal("all"), z.array(z.number().int().positive()).min(1).max(500)]).optional(),
  events: z.enum(["serious", "other"]).optional(),
  organ_system: z.string().min(1).max(1000).optional(),
  term_contains: z.string().min(1).max(1000).optional(),
  from: z.number().int().positive().max(1000000).optional()
};
export type PostedTrialSelection = {
  outcomes?: "all" | number[];
  events?: "serious" | "other";
  organ_system?: string;
  term_contains?: string;
  from?: number;
};
const CAUTION =
  "Counts reported by the sponsor, not proven effects; AskRigor audited none of this. " +
  "Groups can be periods or parts of a trial, one person can be in several, and follow-up can differ between groups. " +
  "A missing row or cell is not zero. The paper and record are one trial; where they differ, say so.";
// Reserve room for outer call-record and app delivery directions.
const LIMIT = MCP_RESULT_MAX_BYTES - 2000;
const directory = (o: Row, description: boolean): Row => ({
  number: o.number,
  type: o.type,
  title: o.title,
  time_frame: o.time_frame,
  unit: o.unit,
  measure_kind: o.measure_kind,
  row_count: o.row_count,
  ...(description ? { description: o.description } : {})
});
const equal = (r: Row, o: Row, k: string) =>
  r.measure === o.title &&
  r.time_frame === o.time_frame &&
  r.description === o.description &&
  String(o.type).toLowerCase() + "_outcomes" === k;

/** Fit the rendered response; all or none outcome figures initially, complete selected rows on continuation. */
export function fittedPostedTrialResult(
  content: Row,
  selection: PostedTrialSelection,
  canContinue: boolean,
  buildResult: (body: Row, reading: string) => CallToolResult,
  bytes: (result: CallToolResult) => number
): CallToolResult {
  const p = compactPostedTrialResults(obj(content.posted_results)),
    ae = obj(p.adverse_events),
    all = rows(p.outcomes),
    serious = rows(ae.serious_events),
    other = rows(ae.other_events);
  const base = omit(content, "posted_results"),
    reg = obj(base.registration),
    data = obj(base.data),
    keys = ["primary_outcomes", "secondary_outcomes", "other_outcomes"];
  const regCount = keys.reduce((n, k) => n + rows(reg[k]).length, 0);
  // Each continuation is a copyable argument fragment for the published shape.
  const argument = (request: PostedTrialSelection) => ({ later_inputs: request });
  const next = (request: PostedTrialSelection): Row => (canContinue ? { next_later_inputs: argument(request) } : {});
  const counts = { outcomes: all.length, serious_events: serious.length, other_events: other.length };
  const note =
    p.status === "none"
      ? "No results section is posted in the record returned; this does not mean no harms."
      : p.status === "unavailable"
        ? "Results flag set but no event table or outcome downloaded; their figures were not read."
        : "";
  const context = omit(p, "outcomes", "adverse_events"),
    eventContext = omit(ae, "serious_events", "other_events");
  const small = {
    ...omit(base, "registration", "data", "source_identity"),
    data: { nct_id: data.nct_id },
    source_identity: {}
  };
  const build = (b: Row, v: Row, r: Row, o: number, s: number, a: number, extra = "") =>
    buildResult(
      {
        ...b,
        posted_results: {
          ...v,
          counts,
          outcome_figures_not_shown: all.length - o,
          serious_event_rows_not_shown: serious.length - s,
          other_event_rows_not_shown: other.length - a,
          ...r,
          caution: CAUTION,
          ...(note ? { status_note: note } : {})
        }
      },
      p.status === "posted"
        ? `part of the trial record read, ${o}/${all.length} posted outcomes with figures, ` +
            `${s}/${serious.length} serious-event rows and ${a}/${other.length} other-event rows read, not audited${extra}`
        : "part of the trial record read, not its posted results, not audited"
    );
  const fit = (r: CallToolResult) => bytes(r) <= LIMIT;
  // Grow from the next row instead of serializing many huge suffixes. Each
  // candidate still uses the actual client byte function and the same cap.
  function prefix(max: number, page: (n: number) => CallToolResult): CallToolResult {
    let best = page(0),
      lo = 0,
      hi = Math.max(0, max);
    for (let n = 1; n <= hi; n = Math.min(hi, n * 2)) {
      const candidate = page(n);
      if (!fit(candidate)) {
        hi = n - 1;
        break;
      }
      best = candidate;
      lo = n;
      if (n === hi) return best;
    }
    while (lo < hi) {
      const n = Math.ceil((lo + hi) / 2),
        candidate = page(n);
      if (fit(candidate)) {
        best = candidate;
        lo = n;
      } else hi = n - 1;
    }
    return best;
  }
  const start = Math.max(1, selection.from ?? 1) - 1;
  const selectedPage = (request: PostedTrialSelection, selected: Row[], n: number, offset: number) => {
    const isOutcome = request.outcomes !== undefined;
    const shown = selected.slice(offset, offset + n),
      more = offset + shown.length < selected.length,
      noFit = shown.length === 0 && offset < selected.length;
    return build(
      small,
      {
        ...omit(context, "participant_flow"),
        ...(isOutcome
          ? { outcomes: shown }
          : { adverse_events: { ...eventContext, [request.events + "_events"]: shown } })
      },
      {
        selection: {
          ...request,
          from: offset + 1,
          matched: selected.length,
          shown: shown.length,
          ...(more && !noFit ? next({ ...request, from: offset + shown.length + 1 }) : {}),
          ...(noFit && isOutcome && canContinue && selected[offset] !== undefined
            ? {
                read_oversized_outcome: argument({ outcomes: [Number(selected[offset]!.number)] }),
                ...(offset + 1 < selected.length
                  ? { resume_selection: argument({ ...request, from: offset + 2 }) }
                  : {})
              }
            : {}),
          ...(noFit
            ? {
                limit:
                  isOutcome && canContinue
                    ? "No complete selected outcome fit. Use read_oversized_outcome with the same nct_id to page complete group rows."
                    : "A complete selected row with its context cannot fit. No such row delivered; read the registry directly."
              }
            : {}),
          ...(selected.length === 0
            ? {
                note: isOutcome
                  ? "No selected outcome number exists in the current record."
                  : "No matching term in the sponsor's English coding words; this does not show the event did not happen."
              }
            : {}),
          ...(offset >= selected.length && selected.length > 0
            ? { note: "This start is beyond the current matching list." }
            : {})
        },
        registration_not_shown: regCount,
        participant_flow_not_repeated: true,
        record_note:
          "Re-fetched current record; compare dates, outcome numbers and group labels before combining pages."
      },
      isOutcome ? shown.length : 0,
      request.events === "serious" ? shown.length : 0,
      request.events === "other" ? shown.length : 0,
      ", selected page"
    );
  };

  function outcomePieces(outcome: Row): Row[] {
    const pieces: Row[] = [];
    rows(outcome.classes).forEach((cls, ci) => {
      const categories = rows(cls.categories);
      if (categories.length === 0)
        pieces.push({
          class_number: ci + 1,
          class_title: cls.title,
          denominators: cls.denominators,
          categories: []
        });
      categories.forEach((category, j) =>
        pieces.push({
          class_number: ci + 1,
          class_title: cls.title,
          denominators: cls.denominators,
          category_number: j + 1,
          category
        })
      );
    });
    rows(outcome.analyses).forEach((analysis, j) => pieces.push({ analysis_number: j + 1, analysis }));
    return pieces;
  }

  const fragmentPage = (outcome: Row, pieces: Row[], n: number, offset: number) => {
    const shown = pieces.slice(offset, offset + n),
      more = offset + shown.length < pieces.length;
    return build(
      small,
      {
        ...omit(context, "participant_flow"),
        outcome_fragment: { ...omit(outcome, "classes", "analyses"), parts: shown }
      },
      {
        incomplete:
          "This one outcome is larger than a reply. Only the listed complete category/analysis rows were read, " +
          "not the whole outcome. All groups in each row are together.",
        outcome_fragment_coverage: {
          number: outcome.number,
          title: outcome.title,
          from: offset + 1,
          shown: shown.length,
          of: pieces.length,
          ...(more && shown.length > 0
            ? next({ outcomes: [Number(outcome.number)], from: offset + shown.length + 1 })
            : {}),
          ...(more && shown.length === 0
            ? { limit: "A complete group row and its context cannot fit; read the registry directly." }
            : {})
        },
        registration_not_shown: regCount,
        participant_flow_not_repeated: true
      },
      0,
      0,
      0,
      `, partial outcome ${outcome.number}: ${shown.length}/${pieces.length} rows`
    );
  };

  // A read-more estimate replays the same local fitter, without another
  // registry request. Limit the work on extraordinary records; a lower
  // bound or an unpageable row is shown explicitly rather than promised.
  const estimateCache = new Map<string, number | string>();
  function estimatedReplies(kind: "outcomes" | "serious" | "other"): number | string {
    const cached = estimateCache.get(kind);
    if (cached !== undefined) return cached;
    const request: PostedTrialSelection = kind === "outcomes" ? { outcomes: "all" } : { events: kind };
    const selected = kind === "outcomes" ? all : kind === "serious" ? serious : other;
    const maxPages = 200;
    let count = 0,
      offset = 0;
    const finish = (value: number | string) => {
      estimateCache.set(kind, value);
      return value;
    };
    while (offset < selected.length) {
      if (count >= maxPages) return finish("at least " + count);
      const result = prefix(selected.length - offset, (n) => selectedPage(request, selected, n, offset));
      const coverage = obj(obj(result.structuredContent?.posted_results).selection);
      const shown = Number(coverage.shown ?? 0);
      if (shown > 0 && fit(result)) {
        count++;
        offset += shown;
        continue;
      }
      if (kind !== "outcomes" || !fit(result)) return finish("not fully pageable under this cap");
      // A multi-outcome selection first has to report that its next whole
      // outcome cannot fit; the singleton selection opens the fragments.
      if (selected.length > 1) count++;
      const outcome = selected[offset]!,
        pieces = outcomePieces(outcome);
      if (!pieces.length) return finish("not fully pageable under this cap");
      let part = 0;
      while (part < pieces.length) {
        if (count >= maxPages) return finish("at least " + count);
        const fragment = prefix(pieces.length - part, (n) => fragmentPage(outcome, pieces, n, part));
        const shown = Number(
          obj(obj(fragment.structuredContent?.posted_results).outcome_fragment_coverage).shown ?? 0
        );
        if (shown <= 0 || !fit(fragment)) return finish("not fully pageable under this cap");
        count++;
        part += shown;
      }
      offset++;
    }
    return finish(count);
  }
  const readMore = (o = 0, s = 0, a = 0) => {
    if (
      !canContinue ||
      p.status !== "posted" ||
      (o === all.length && s === serious.length && a === other.length)
    )
      return {};
    return {
      read_more: {
        ...(o < all.length ? { outcomes: argument({ outcomes: "all" }) } : {}),
        ...(s < serious.length ? { serious_events: argument({ events: "serious" }) } : {}),
        ...(a < other.length ? { other_events: argument({ events: "other" }) } : {}),
        estimated_replies_for_all: {
          ...(o < all.length ? { outcomes: estimatedReplies("outcomes") } : {}),
          ...(s < serious.length ? { serious_events: estimatedReplies("serious") } : {}),
          ...(a < other.length ? { other_events: estimatedReplies("other") } : {})
        },
        note:
          "Approximate number of further replies for the whole listed selection, based on this record and reply limit. " +
          "Large outcomes may need their own row pages. Repeat fetch_clinical_trial with the same nct_id alongside the offered later_inputs argument. " +
          "Narrow inside later_inputs to outcome numbers or events with exact organ_system or case-sensitive literal term_contains. " +
          "Copy next_later_inputs, read_oversized_outcome or resume_selection as an argument fragment with the same nct_id. " +
          "Each call re-fetches the current record; compare dates, outcome numbers and titles."
      }
    };
  };
  if (selection.outcomes !== undefined || selection.events !== undefined) {
    const isOutcome = selection.outcomes !== undefined;
    const selected = isOutcome
      ? all.filter(
          (o) =>
            selection.outcomes === "all" ||
            (Array.isArray(selection.outcomes) && selection.outcomes.includes(Number(o.number)))
        )
      : (selection.events === "serious" ? serious : other).filter(
          (e) =>
            (selection.organ_system === undefined || e.organ_system === selection.organ_system) &&
            (selection.term_contains === undefined ||
              (typeof e.term === "string" && e.term.includes(selection.term_contains)))
        );
    const page = (n: number, offset = start) => selectedPage(selection, selected, n, offset);
    // Some posted outcomes are larger than an entire tool reply. Explicitly page complete
    // group rows (never partial cells, or by arm) only when the one requested outcome cannot fit.
    // On this singleton request, from indexes its complete category/analysis rows.
    if (isOutcome && selected.length === 1 && !fit(page(1, 0))) {
      const outcome = selected[0]!,
        pieces = outcomePieces(outcome);
      const fragment = (n: number) => fragmentPage(outcome, pieces, n, start);
      const r = prefix(pieces.length - start, fragment);
      return fit(r)
        ? r
        : build(
            small,
            { status: p.status },
            {
              incomplete:
                "Outcome metadata and group context alone exceed the reply limit; no outcome figures delivered."
            },
            0,
            0,
            0
          );
    }
    const r = prefix(selected.length - start, page);
    return fit(r)
      ? r
      : build(
          small,
          { status: p.status },
          {
            incomplete:
              "Selected page context alone cannot fit; no selected figures delivered. Read the registry directly."
          },
          0,
          0,
          0
        );
  }
  // Review point 5: each section is indivisible on the first reading. Try
  // the prescribed priority order, never a prefix of one of the three sets.
  type FigureSet = readonly [outcomes: boolean, serious: boolean, other: boolean];
  const priorities: FigureSet[] = [
    [true, true, true],
    [true, true, false],
    [true, false, false],
    [false, true, true],
    [false, true, false],
    [false, false, true],
    [false, false, false]
  ];
  const none: FigureSet = [false, false, false];
  const first = (stage: number, offset: number, entries = all.length - offset, sets: FigureSet = none) => {
    const r = { ...reg },
      d = { ...data };
    let dedup = 0,
      sites = 0,
      refs = 0;
    if (stage >= 1 && p.status === "posted")
      for (const k of keys) {
        if (!Array.isArray(r[k])) continue;
        const before = rows(r[k]),
          kept = before.filter((a) => !all.some((o) => equal(a, o, k)));
        dedup += before.length - kept.length;
        r[k] = kept;
      }
    if (stage >= 2 && r.sites !== undefined) {
      sites = rows(obj(r.sites).listed).length;
      r.sites = { ...obj(r.sites), listed: [] };
    }
    if (stage >= 3 && Array.isArray(d.references)) {
      refs = Math.max(0, d.references.length - 5);
      d.references = d.references.slice(0, 5);
    }
    const figures = sets[0] ? all : [],
      shownSerious = sets[1] ? serious : [],
      shownOther = sets[2] ? other : [];
    const givenByFigures = figures.length === all.length && all.length > 0;
    const listed = givenByFigures
      ? []
      : all.slice(offset, offset + Math.max(0, entries)).map((o) => directory(o, stage < 6));
    return build(
      { ...base, data: d, ...(base.registration === undefined ? {} : { registration: r }) },
      {
        ...context,
        adverse_events:
          p.adverse_events == null
            ? p.adverse_events
            : { ...eventContext, serious_events: shownSerious, other_events: shownOther },
        ...(givenByFigures ? {} : { outcome_list: listed }),
        outcomes: figures
      },
      {
        identical_registered_outcomes_not_repeated: dedup,
        listed_sites_not_shown: sites,
        references_not_shown: refs,
        outcome_list_coverage: givenByFigures
          ? { from: 1, shown: all.length, not_shown: 0, descriptions_not_shown: 0, supplied_by: "outcomes" }
          : {
              from: offset + 1,
              shown: listed.length,
              not_shown: all.length - listed.length,
              descriptions_not_shown: stage >= 6 ? all.length : all.length - listed.length,
              ...(offset + listed.length < all.length && listed.length > 0
                ? next({ from: offset + listed.length + 1 })
                : {})
            },
        ...readMore(figures.length, shownSerious.length, shownOther.length),
        event_group_totals_shown: rows(ae.groups).length,
        participant_flow_complete: p.participant_flow != null
      },
      figures.length,
      shownSerious.length,
      shownOther.length,
      ", group totals and participant flow where posted"
    );
  };
  if (start === 0)
    for (const sets of priorities) {
      // Within a choice, keep existing registration reductions in their order;
      // figures replace the directory, otherwise removing its descriptions is
      // the last allowed reduction before considering a lower-priority choice.
      for (const stage of [0, 1, 2, 3, ...(sets[0] ? [] : [6])]) {
        const r = first(stage, 0, all.length, sets);
        if (fit(r)) return r;
      }
    }
  // Test fixed context BEFORE using offset, so all bare-from continuations consistently refer to
  // either the outcome directory or the oversized context sequence in the same record.
  const fixed = first(7, 0, 0);
  if (fit(fixed) && all.every((_, i) => fit(first(7, i, 1)))) {
    const r = prefix(all.length - start, (n) => first(7, start, n));
    if (
      Number(obj(obj(r.structuredContent?.posted_results).outcome_list_coverage).shown) > 0 ||
      start >= all.length
    )
      return r;
  }
  // Mandatory context alone is oversized. Each piece is tagged by its path; no number of people
  // from a group on one page is a complete comparison. Retain differing registration too.
  const parts: Row[] = [];
  const add = (path: string, value: unknown): void => {
    if (value === undefined) return;
    // Preserve whole labelled sections, tables, and rows whenever individually representable.
    // Only an intrinsically oversized section is decomposed by named field or array entry.
    if (Buffer.byteLength(JSON.stringify(value), "utf8") <= 14_000) {
      parts.push({ path, value });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((v, i) => add(`${path}[${i}]`, v));
    } else if (value !== null && typeof value === "object") {
      for (const [k, v] of Object.entries(value as Row)) add(`${path}.${k}`, v);
    } else if (typeof value === "string") {
      const chars = [...value];
      for (let i = 0; i < chars.length; i += 1000)
        parts.push({
          path,
          text_from: i + 1,
          text_length: chars.length,
          value: chars.slice(i, i + 1000).join("")
        });
    } else parts.push({ path, value });
  };
  // Apply the same reduction order to data already represented by the outcomes.
  const reduced = { ...reg };
  for (const k of keys)
    if (Array.isArray(reduced[k]))
      reduced[k] = rows(reduced[k]).filter((a) => !all.some((o) => equal(a, o, k)));
  const reducedData = { ...data };
  if (Array.isArray(reducedData.references)) reducedData.references = reducedData.references.slice(0, 5);
  if (reduced.sites !== undefined) reduced.sites = { ...obj(reduced.sites), listed: [] };
  add("posted_results.metadata", context.metadata);
  add("posted_results.design", context.design);
  add("posted_results.adverse_events", eventContext);
  add("posted_results.participant_flow", context.participant_flow);
  add("posted_results.limitations_and_caveats", context.limitations_and_caveats);
  add(
    "posted_results.outcome_list",
    all.map((o) => directory(o, false))
  );
  add("record", reducedData);
  add("registration", reduced);
  const contextPage = (n: number) =>
    build(
      small,
      { status: p.status, context_parts: parts.slice(start, start + n) },
      {
        incomplete:
          "Mandatory trial context alone exceeds the reply limit. This is a page of context, not a complete comparison; " +
          "read all applicable context before interpreting figures.",
        registration_not_shown: regCount,
        identical_registered_outcomes_not_repeated:
          regCount - keys.reduce((n, k) => n + rows(reduced[k]).length, 0),
        listed_sites_not_shown: rows(obj(reg.sites).listed).length,
        references_not_shown: Math.max(0, rows(data.references).length - 5),
        outcome_list_descriptions_not_shown: all.length,
        context_page: {
          from: start + 1,
          shown: n,
          of: parts.length,
          ...(start + n < parts.length && n > 0 ? next({ from: start + n + 1 }) : {})
        },
        ...readMore()
      },
      0,
      0,
      0,
      ", mandatory context incomplete"
    );
  const r = prefix(parts.length - start, contextPage);
  return fit(r)
    ? r
    : build(
        small,
        { status: p.status },
        { incomplete: "Mandatory context cannot fit; no comparison delivered. Read the registry directly." },
        0,
        0,
        0
      );
}
