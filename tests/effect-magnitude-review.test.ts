import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { effectMagnitudeNotes } from "../apps/research-mcp/src/effect-magnitude-review.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { getProtocolManifest } from "@askrigor/protocol";

const SECRET = "synthetic-magnitude-review-0123456789";
const doi = "10.1000/fictional-effect";
const link = `[study](https://doi.org/${doi})`;
const claim = "The intervention reduced episode frequency";
const magnitude = "from 8/100 to 4/100 (4 fewer per 100)";
const passage = `${claim} ${magnitude} among 200 fictional animals over four weeks, compared with controls.`;
const missing = `${claim}.`;
const unavailable = "The report gives direction only; the magnitude could not be found.";
const declaration = {
  claims: [{ source: doi, claim, passage, state: "quantified", detail: magnitude,
    locator: "Fictional table 2", precision: "exact", comparator: "compared with controls" }],
};
const unresolved = { claims: [{ source: doi, claim, passage: missing, state: "unresolved" }] };
type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
function tools() {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  const handlers = new Map<string, Handler>();
  registerTools({ registerTool: (name: string, _config: unknown, handler: Handler) => {
    handlers.set(name, (input) => handler(input, {}));
  } } as unknown as McpServer, {
    mcpSurface: "/mcp/claude", researchAccessRequired: false, findingsLibrary: false,
    secondReader: { enabled: false, readAnswer: async () => { throw new Error("No external reader"); } },
    meaningJudge: { enabled: false, judge: async () => { throw new Error("No external judge"); } },
  });
  return handlers;
}
function call(draft: string, effectReview?: unknown) {
  const receipt = issueResearchReceipt("study_audit", { doi, content: "a".repeat(16) }, { secret: SECRET });
  return {
    answer_draft: `${draft} ${link}`, research_target: "Fictional experiment", receipts: [receipt],
    key_sources: [{ id: doi, status: "validated", read_depth: "full_text_audited", answer_marker: "study" }],
    research_depth: "deep", treatment_choice: "not_compared", community_evidence: "not_relevant",
    not_relevant_basis: "emergency_before_triage", not_relevant_reason: "Synthetic isolated check.",
    question_about: "other", safety_question: false, safety_claims: [],
    later_inputs: { findings_save: "off",
      source_reading: [{ source: doi, reading: "full_text_audited", quote: "study" }],
      ...(effectReview === undefined ? {} : { effect_review: effectReview }) },
  };
}
const output = (r: CallToolResult) => r.structuredContent as { status: string; round: unknown;
  next_steps: string[]; next_step_kinds: unknown; limits: string[]; notes?: string[];
  finalization_receipt?: string; checked_answer?: string; round_token?: string; carry_forward?: string;
  stuck_steps?: unknown; check_delta?: unknown; stopped?: unknown; };
const notes = (r: ReturnType<typeof output>) => (r.notes ?? []).filter(n => n.startsWith("Effect magnitude review:"));
const unchanged = (r: ReturnType<typeof output>) => ({
  status: r.status, round: r.round, next_steps: r.next_steps, next_step_kinds: r.next_step_kinds, limits: r.limits,
});
afterEach(() => vi.unstubAllEnvs());

describe("owner bug #472: caller-declared effect magnitude (not a meaning judge)", () => {
  it("names the existing rule and optional input before drafting, outside the canonical bytes", async () => {
    const handlers = tools();
    const loaded = await handlers.get("load_protocol")!({ protocol: "hrp", section: "index" });
    expect(JSON.stringify(loaded.content)).toContain("WordsAreNotSizes");
    expect(JSON.stringify(loaded.content)).toContain("later_inputs.effect_review");
    expect(JSON.stringify(loaded.content)).toContain("comparator, group/denominator and follow-up as applicable, uncertainty");
    expect(JSON.stringify(loaded.content)).toContain("never invent it");
    const manifest = await getProtocolManifest("hrp");
    expect(loaded.structuredContent?.manifest).toMatchObject({ sha256: manifest.sha256 });
    const core = await handlers.get("load_protocol")!({ protocol: "hrp", section: "core" });
    expect(JSON.stringify(core.content)).not.toContain("later_inputs.effect_review");
    expect(core.structuredContent?.text).not.toContain("later_inputs.effect_review");
  });

  it("says how to report a standardized difference, which has no maximum and is not a percentage", async () => {
    const loaded = await tools().get("load_protocol")!({ protocol: "hrp", section: "index" });
    const text = JSON.stringify(loaded.content);
    expect(text).toContain("A standardized difference (SMD, Cohen's d, Hedges' g) counts standard deviations");
    expect(text).toContain("it has no maximum and is not a percentage");
    expect(text).toContain("never draw it on a bar or scale that looks capped");
    expect(text).toContain("0.2, 0.5 and 0.8 are rough conventions, not thresholds for what matters to patients");
    expect(text).toContain("how many studies and people gave that estimate, not the whole review");
    // The control: a rating scale that really ends may show where it ends.
    expect(text).toContain("A scale with real limits, such as 0 to 10, may show them");
  });

  it("reports the original-shaped directional omission without introducing a block or round", async () => {
    const handler = tools().get("finalize_research")!;
    const absent = await handler(call(missing));
    const before = output(absent);
    const result = output(await handler(call(missing, unresolved)));
    expect(JSON.stringify(absent.content)).not.toContain("Effect magnitude review:");
    expect(notes(before)).toEqual([]);
    expect(notes(result)).toEqual([expect.stringContaining("unresolved")]);
    expect(unchanged(result)).toEqual(unchanged(before));
    expect(result.status).toBe("ready");
    expect(result.finalization_receipt).toBeTruthy();
    expect(result.checked_answer).toBe(call(missing).answer_draft);
    expect(result.checked_answer).toBe(before.checked_answer);
    expect(notes(result)[0]).toContain("no change to this checked draft or additional check");
    const fixed = output(await handler(call(passage, declaration)));
    expect(notes(fixed)).toEqual([]);
    expect(unchanged(fixed)).toEqual(unchanged(output(await handler(call(passage)))));
  });

  it("does not tell a failed check to leave its draft unchanged or stop checking", async () => {
    const handler = tools().get("finalize_research")!;
    const incomplete = { ...call(missing, unresolved), receipts: [] };
    const result = output(await handler(incomplete));
    expect(result.status).toBe("not_ready");
    expect(result.next_steps.length).toBeGreaterThan(0);
    expect(notes(result)).toHaveLength(1);
    expect(notes(result)[0]).toMatch(/Declaration feedback only; this note itself asks for nothing\.$/u);
    expect(notes(result)[0]).not.toContain("no change to this checked draft or additional check");
  });

  it("shows the report-shaped frequency, duration and persistence omission against the same ordinary check", async () => {
    const handler = tools().get("finalize_research")!;
    const draft = "In the fictional animal experiment, the intervention reduced seizure frequency and duration, with lasting benefits.";
    const reportClaims = ["reduced seizure frequency", "duration", "lasting benefits"].map(claim => ({
      source: doi, claim, passage: draft, state: "unresolved",
    }));
    const ordinary = await handler(call(draft));
    const advisory = await handler(call(draft, { claims: reportClaims }));
    const before = output(ordinary);
    const after = output(advisory);
    expect(before.status).toBe("ready");
    expect(unchanged(after)).toEqual(unchanged(before));
    expect(after.checked_answer).toBe(before.checked_answer);
    expect(before.notes!.length).toBeGreaterThan(0);
    expect(after.notes).toEqual(expect.arrayContaining(before.notes!));
    expect(notes(after)).toHaveLength(3);
    expect(notes(after).filter(note => note.includes("Declaration feedback only, for later answers;"))).toHaveLength(1);
    expect(notes(after).at(-1)).toContain("no change to this checked draft or additional check");
    expect(notes(after).every(note => note.includes("caller declared magnitude unresolved") &&
      !note.includes("does not resolve"))).toBe(true);
    // Print the entire synthetic returned structured results for the coordinator,
    // when explicitly requested. No provider arguments, real sources or user text.
    if (process.env.ASKRIGOR_PRINT_472_REGRESSION === "1") {
      console.log("472-UNCHANGED " + JSON.stringify(ordinary.structuredContent));
      console.log("472-ADVISORY " + JSON.stringify(advisory.structuredContent));
    }
  });

  it.each([
    ["inline source link", `${claim} ([study](https://doi.org/${doi})) ${magnitude} compared with controls.`,
      `${claim} (study) ${magnitude} compared with controls.`, claim],
    ["bold claim", `**${claim}** ${magnitude} compared with controls.`,
      `${claim} ${magnitude} compared with controls.`, `**${claim}**`],
    ["wrapped paragraph", `${claim}\n${magnitude} compared with controls.`,
      `${claim} ${magnitude} compared with controls.`, claim],
    ["bold and linked", `**${claim}** ([study](https://doi.org/${doi})) ${magnitude} compared with controls.`,
      `${claim} (study) ${magnitude} compared with controls.`, `**${claim}**`],
    ["table row", `| **${claim}** | ${magnitude} | compared with controls |`,
      `${claim} ${magnitude} compared with controls`, `**${claim}**`],
  ])("binds markdown and displayed copies of %s", (shape, markdown, displayed, markdownClaim) => {
    const draft = shape === "table row" ? "| Outcome | Size | Comparator |\n| --- | --- | --- |\n" + markdown : markdown;
    for (const [copiedPassage, copiedClaim] of [[markdown, markdownClaim], [displayed, claim]]) {
      expect(effectMagnitudeNotes({ claims: [{ ...declaration.claims[0], claim: copiedClaim, passage: copiedPassage }] },
        draft, [{ id: doi }], [{ source: doi, name: "Study", reading: "full_text_read", shown: true }])).toEqual([]);
    }
  });

  it.each([
    [`${claim}<br>${magnitude} compared with controls.`, `${claim} ${magnitude} compared with controls.`],
    [`${claim} ${magnitude}<sup>2</sup> compared with controls.`, `${claim} ${magnitude}2 compared with controls.`],
  ])("does not bind raw inline HTML even when copied as displayed: %s", (draft, displayed) => {
    for (const copiedPassage of [draft, displayed]) {
      expect(effectMagnitudeNotes({ claims: [{ ...declaration.claims[0], passage: copiedPassage }] },
        draft, [{ id: doi }], [{ source: doi, name: "Study", reading: "full_text_read", shown: true }])).toEqual([
        "Effect magnitude review: claim 1: declared claim and passage are not bound to one displayed answer block.",
      ]);
    }
  });

  it("normalizes every declared span, while leaving hidden and empty details unbound", () => {
    const draft = `**${claim}** *${magnitude}* [compared with controls](https://doi.org/${doi}).`;
    const check = (detail: string, comparator: string) => effectMagnitudeNotes({ claims: [{
      ...declaration.claims[0], passage: draft, claim: `**${claim}**`, detail, comparator,
    }] }, draft, [{ id: doi }], [{ source: doi, name: "Study", reading: "full_text_read", shown: true }]);
    expect(check(`*${magnitude}*`, `[compared with controls](https://doi.org/${doi})`)).toEqual([]);
    expect(check(magnitude, "compared with controls")).toEqual([]);
    expect(check("https://doi.org/" + doi, "compared with controls")).toEqual([expect.stringContaining("detail")]);
    expect(check("[ ](https://example.invalid)", "compared with controls")).toEqual([expect.stringContaining("detail")]);
  });

  it("distinguishes absent detail from detail already inside the directional claim", () => {
    const check = (detail: string) => effectMagnitudeNotes({ claims: [{ ...declaration.claims[0], detail }] },
      passage, [{ id: doi }], [{ source: doi, name: "Study", reading: "full_text_read", shown: true }]);
    expect(check("a different magnitude")).toEqual([
      "Effect magnitude review: claim 1: declared detail is not in the displayed passage.",
    ]);
    expect(check(claim)).toEqual([
      "Effect magnitude review: claim 1: declared detail is not distinct from the directional claim within the displayed passage.",
    ]);
    expect(check(magnitude)).toEqual([]);
  });

  it("does not bind across separate paragraphs or rows, quoted sources, code or hidden link targets", () => {
    const short = `${claim} ${magnitude} compared with controls`;
    const review = { claims: [{ ...declaration.claims[0], passage: short }] };
    for (const draft of [
      `${claim}\n\n${magnitude} compared with controls`,
      `| Outcome | Size | Comparator |\n| --- | --- | --- |\n| ${claim} | | |\n| | ${magnitude} | compared with controls |`,
      `> ${short}`, `\`\`\`\n${short}\n\`\`\``,
      `[study](https://example.invalid/${encodeURIComponent(short)})`,
    ]) {
      expect(effectMagnitudeNotes(review, draft, [{ id: doi }],
        [{ source: doi, name: "Study", reading: "full_text_read", shown: true }])).toEqual([expect.stringContaining("not bound")]);
    }
  });

  const read = [{ source: doi, name: "Study", reading: "full_text_read" as const, shown: true }];

  it("does not bind a claim that is not inside its declared passage", () => {
    const elsewhere = "The intervention prevented every episode";
    expect(effectMagnitudeNotes({ claims: [{ ...declaration.claims[0], claim: elsewhere }] },
      `${elsewhere}.\n\n${passage}`, [{ id: doi }], read)).toEqual([expect.stringContaining("not bound")]);
  });

  it("checks that declared missing-magnitude wording is in the displayed passage", () => {
    expect(effectMagnitudeNotes({ claims: [{ source: doi, claim, passage: missing, state: "magnitude_unavailable",
      detail: unavailable, locator: "Fictional abstract" }] }, missing, [{ id: doi }], read))
      .toEqual([expect.stringContaining("not in the displayed passage")]);
  });

  it("never echoes the caller's source or words in its notes", () => {
    const marker = "PRIVATEMARKER";
    const words = { source: doi, claim: `${marker} claim`, passage: `${marker} claim passage` };
    const quantified = { ...words, state: "quantified", detail: `${marker} detail`, comparator: `${marker} comparator`,
      locator: `${marker} locator`, precision: "exact" };
    const result = effectMagnitudeNotes({ claims: [
      { ...quantified, source: `10.1000/${marker}` },
      { ...quantified, passage: `${marker} claim in another passage` },
      quantified,
      { ...words, state: "unresolved" },
    ] }, `${marker} claim passage`, [{ id: doi }], []);
    expect(result).toHaveLength(4);
    expect(JSON.stringify(result)).not.toContain(marker);
  });

  it("does not confuse a verified metadata receipt with reading the source", async () => {
    const handler = tools().get("finalize_research")!;
    const base = call(passage, declaration);
    const metadata = issueResearchReceipt("doi_resolution", { doi }, { secret: SECRET });
    const input = { ...base, receipts: [metadata],
      key_sources: [{ ...base.key_sources[0], read_depth: "metadata_only" }],
      later_inputs: { ...base.later_inputs, source_reading: [{ source: doi, reading: "metadata_only", quote: "study" }] } };
    const after = output(await handler(input));
    expect(notes(after)).toEqual([expect.stringContaining("does not resolve to a verified reading receipt")]);
    const before = output(await handler({ ...input, later_inputs: { ...input.later_inputs,
      effect_review: undefined } }));
    expect(["ready", "ready_with_limits"]).toContain(before.status);
    expect(unchanged(after)).toEqual(unchanged(before));
  });

  it("does not accept a declared reading that no receipt shows", async () => {
    const handler = tools().get("finalize_research")!;
    const base = call(passage, declaration);
    const result = output(await handler({ ...base, receipts: [issueResearchReceipt("doi_resolution", { doi }, { secret: SECRET })],
      key_sources: [{ ...base.key_sources[0], status: "lead_only", read_depth: "abstract_only" }],
      later_inputs: { ...base.later_inputs, source_reading: [{ source: doi, reading: "abstract_only", quote: "study" }] } }));
    expect(notes(result)).toEqual([expect.stringContaining("does not resolve to a verified reading receipt")]);
  });

  it("leaves an existing blocking failure and its next steps unchanged", async () => {
    const handler = tools().get("finalize_research")!;
    const blocked = { ...call(missing), receipts: [] };
    const before = output(await handler(blocked));
    const result = output(await handler({ ...blocked, later_inputs: { ...blocked.later_inputs, effect_review: unresolved } }));
    expect(before.status).toBe("not_ready");
    expect(before.next_steps.length).toBeGreaterThan(0);
    expect(unchanged(result)).toEqual(unchanged(before));
    expect(notes(result)).toEqual([expect.stringContaining("unresolved")]);
    expect(notes(result)[0]).toContain("does not resolve to a verified reading receipt");
    expect(result.finalization_receipt).toBeUndefined();
  });

  it.each([
    ["added", undefined, unresolved],
    ["changed", unresolved, { claims: [] }],
    ["removed", unresolved, undefined],
  ])("keeps successive blocked checks identical when effect_review is %s", async (_change, firstReview, secondReview) => {
    const handler = tools().get("finalize_research")!;
    const blocked = { ...call(missing), receipts: [] };
    const rounds = async (first: unknown, second: unknown) => {
      const results = [];
      let previous: ReturnType<typeof output> | undefined;
      // The third call also exercises actual stuck-step reporting; no extra runtime round is introduced.
      for (const review of [first, second, second]) {
        const result = await handler({
          ...blocked,
          later_inputs: { ...blocked.later_inputs, ...(review === undefined ? {} : { effect_review: review }) },
          ...(previous ? { round_token: previous.round_token, carried_state: previous.carry_forward } : {}),
        });
        previous = output(result);
        expect(previous).toBeDefined();
        if (!previous) throw new Error("missing final-check output");
        results.push(previous);
      }
      return results;
    };
    const baseline = await rounds(undefined, undefined);
    const reviewed = await rounds(firstReview, secondReview);
    const state = (result: ReturnType<typeof output>) => {
      return { ...unchanged(result), stuck_steps: result.stuck_steps, check_delta: result.check_delta, stopped: result.stopped };
    };
    expect(baseline[0].status).toBe("not_ready");
    expect(baseline[1].status).toBe("not_ready");
    expect(baseline[2].status).toBe("stopped");
    expect(baseline[0].round_token).toBeTruthy();
    expect(baseline[1].round_token).toBeTruthy();
    expect(baseline[1].round).toMatchObject({ number: 2 });
    expect(state(baseline[1]).check_delta).toMatchObject({ inputs_changed: [], summary: expect.stringContaining("unchanged") });
    expect(state(baseline[2]).stopped).toMatchObject({ reason: "stuck", could_not: expect.arrayContaining([expect.any(Object)]) });
    expect(reviewed.map(state)).toEqual(baseline.map(state));
    expect(notes(reviewed[0])).toHaveLength(firstReview === undefined ? 0 : 1);
    expect(notes(reviewed[1])).toHaveLength(secondReview === unresolved ? 1 : 0);
  });

  it("accepts a stated access/measurement boundary and caller-declared absence of claims, without guessing", async () => {
    const handler = tools().get("finalize_research")!;
    const span = missing + " " + unavailable;
    const r = output(await handler(call(span, { claims: [{ source: doi, claim, passage: span,
      state: "magnitude_unavailable", detail: unavailable, locator: "Fictional abstract; full report unavailable" }] })));
    expect(notes(r)).toEqual([]);
    const qualitative = output(await handler(call("The report describes how the fictional apparatus was assembled.", { claims: [] })));
    expect(notes(qualitative)).toEqual([]);
  });

  it.each([
    ["La fréquence a diminué", "de 8 sur 100 à 4 sur 100", " par rapport au groupe témoin pendant quatre semaines.", "par rapport au groupe témoin", "exact"],
    ["Score changed", "from 10 to 9.99 points", " versus control at week 4.", "versus control", "exact"],
    ["Score changed", "from 10 to 5 points", " versus control at week 4.", "versus control", "exact"],
    ["No episodes were observed", "0/20 over a week; this does not establish zero risk", "; no comparison group was reported.", "no comparison group was reported", "exact"],
    ["The surrogate marker fell", "about 3 units from the plotted figure", " versus baseline; clinical benefit was not measured.", "versus baseline", "approximate_figure"],
  ])("checks exact declared spans without judging language or size: %s", async (direction, detail, context, comparator, precision) => {
    const handler = tools().get("finalize_research")!;
    const span = direction + " " + detail + context;
    const result = output(await handler(call(span, { claims: [{ source: doi, claim: direction, passage: span,
      state: "quantified", detail, comparator, locator: "Fictional results", precision }] })));
    expect(notes(result)).toEqual([]);
  });

  it("does not accept unrelated passages, a missing source, missing information or malformed declarations", async () => {
    const handler = tools().get("finalize_research")!;
    for (const [draft, review, expected] of [
      [missing + "\n\n" + magnitude, declaration, "passage"],
      [missing + ` [hidden](https://example.invalid/${encodeURIComponent(passage)})`, declaration, "passage"],
      [passage, { claims: [{ ...declaration.claims[0], source: "10.1000/not-listed" }] }, "key_sources"],
      [passage, { claims: [{ ...declaration.claims[0], detail: "another figure" }] }, "detail"],
      [passage, { claims: [{ ...declaration.claims[0], detail: claim }] }, "detail"],
      [passage, { claims: [{ ...declaration.claims[0], comparator: "different comparator" }] }, "comparator"],
      [passage, { claims: [{ ...declaration.claims[0], locator: undefined }] }, "invalid"],
      [passage, { claims: "not a list" }, "invalid"],
    ] as const) {
      const before = output(await handler(call(draft)));
      const after = output(await handler(call(draft, review)));
      expect(notes(after)).toEqual([expect.stringContaining(expected)]);
      expect(unchanged(after)).toEqual(unchanged(before));
    }
  });
});
