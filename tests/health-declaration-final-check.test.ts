import { describe, expect, it } from "vitest";
import { finalizeResearch, plainAnswerClaimDigest, TOOL_LIST_REFRESH_HINT, type FinalizeResearchOptions,
  type FinalizeResearchOutput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, verifyResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { verifyFindingsLedger } from "../apps/research-mcp/src/findings-ledger.js";
import { verifyCarriedState } from "../apps/research-mcp/src/carried-state.js";
import { verifyCheckReportToken } from "../apps/research-mcp/src/check-report.js";
import { REPORT_PROTOCOL_VERSIONS } from "../apps/research-mcp/src/check-report-vocabulary.js";
import * as health from "../apps/research-mcp/src/health-declaration.js";
import { withSourceReading } from "./helpers/source-reading.js";
import { withCommunitySkip } from "./helpers/community-skip.js";

const secret = "w41-synthetic-declaration-test-signing-secret";
const now = () => new Date("2026-12-01T12:00:00Z");
const target = "How does the classical limit arise?";
const doi = "10.1000/classical-model";
const reason = "The question is about the classical limit of quantum mechanics";
const outside = { touches_health_or_safety: false, reason };
const inside = { touches_health_or_safety: true };
const account = plainAnswerAccountBinding(secret, "b".repeat(64));
const withPlain = { plainAnswer: { account, note: false } };
const sign = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Parameters<typeof issueResearchReceipt>[1]) =>
  issueResearchReceipt(kind, claims, { secret, now });
const audit = sign("study_audit", { id: doi, status: "complete_no_unresolved_fields", t: 2000 });
const registered = (hq?: string, t = 1000, forTarget = target) => sign("plain_answer", {
  acct: account, target: researchTargetDigest(forTarget), claims: [plainAnswerClaimDigest("Action scales matter.")],
  t, ...(hq === undefined ? {} : { hq }),
});
const search = (src: string, ids: string[] = []) => sign("literature_search", { src, ids, n: ids.length, t: 2001 });
const key = (id: string) => ({ id, status: "validated" as const, read_depth: "full_text_audited" as const, answer_marker: "Study" });
const base = withCommunitySkip({ research_target: target, research_depth: "deep", treatment_choice: "not_compared",
  receipts: [audit], key_sources: [key(doi)], community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
  question_about: "other", not_relevant_reason: "The comparison concerns mathematical models.",
  commercial_review_applicability: { status: "not_applicable", reason: "No products." },
  safety_question: false, safety_claims: [], key_terms: [], absence_claims: [], binary_results: [], scale_results: [],
  proposed_tests: [], user_observations: [], answer_draft: `[Study](https://doi.org/${doi}) describes a classical limit.`,
});
const check = (declaration?: unknown, fields: Record<string, unknown> = {}, options: Partial<FinalizeResearchOptions> = {}) => {
  const settings = { secret, now, healthDeclaration: true, ...options };
  const input = { ...base, ...fields, later_inputs: { ...(declaration === undefined ? {} : { health_question: declaration }) } };
  return finalizeResearch(withSourceReading(input, { check: settings }), settings);
};
const notes = (result: FinalizeResearchOutput) => result.notes ?? [];
const five = ["full_text_search", "intervention_identity", "lab_preparation", "mechanism_claims", "recommendations"];
const asked = (r: FinalizeResearchOutput) => five.filter(field => notes(r).some(n =>
  n.startsWith("Give " + field) || n.startsWith(field + " is missing")));
const safety = { quote: "Harm was reported.", direction: "harm", exposure: "test exposure", basis: "not_quantified" };
const n1 = (trigger: string) => health.OUTSIDE_HEALTH_SAFETY_NOTE_START + trigger + health.OUTSIDE_HEALTH_SAFETY_NOTE_END;

// Two identical checks identify nondeterministic result fields. Only round/carry signatures and turn identifiers may vary.
function comparable(first: FinalizeResearchOutput, repeat: FinalizeResearchOutput, result: FinalizeResearchOutput) {
  const varying = Object.keys(first).filter(key => JSON.stringify(Reflect.get(first, key)) !== JSON.stringify(Reflect.get(repeat, key)));
  expect(varying.filter(key => !["round", "round_token", "carried", "carry_forward", "finalization_receipt"].includes(key))).toEqual([]);
  return Object.fromEntries(Object.entries(result).filter(([key]) => !varying.includes(key)));
}

describe("the current declaration at the final check", () => {
  it("ignores both usable and unusable inputs with the switch off", () => {
    const run = (v?: unknown) => check(v, {}, { healthDeclaration: false });
    const baseline = run(), repeat = run();
    for (const v of [outside, null]) expect(comparable(baseline, repeat, run(v))).toEqual(comparable(baseline, repeat, baseline));
    // A signed outside-health registration is history only when the switch holds.
    const disabled = (hq?: string) => check(undefined, { receipts: [registered(hq), audit] },
      { ...withPlain, healthDeclaration: false });
    const ordinary = disabled(), again = disabled(), registeredOutside = disabled("0");
    expect(registeredOutside.health_scope).toBeUndefined();
    expect(notes(registeredOutside)).not.toContain(health.HEALTH_QUESTION_AGAIN_NOTE);
    expect(comparable(ordinary, again, registeredOutside)).toEqual(comparable(ordinary, again, ordinary));
  });
  it("leaves out exactly five requests for a nonbiomedical source", () => {
    const yes = check(inside), no = check(outside);
    expect(asked(yes)).toEqual(five);
    expect(asked(no)).toEqual([]);
    expect(no.status).toBe(yes.status);
    expect(no.next_steps).toEqual(yes.next_steps);
    expect(no.limits).toEqual(yes.limits);
    expect(no.caveats).toEqual(yes.caveats);
    expect(notes(no)).toEqual(notes(yes).filter(n => n !== TOOL_LIST_REFRESH_HINT && !five.some(f =>
      n.startsWith("Give " + f) || n.startsWith(f + " is missing"))));
    expect(notes(yes)).toContain(TOOL_LIST_REFRESH_HINT);
    expect(notes(no)).not.toContain(TOOL_LIST_REFRESH_HINT);
  });
  it.each([
    ["99310571", audit], ["PMC9910582", audit], [doi, search("pubmed", [doi])],
    ["NCT09910574", search("ctgov", ["NCT09910574"])],
    [doi, search("europepmc", [doi])], [doi, sign("pubmed_record", { pmid: "99310571", doi })],
  ] as const)("keeps the two biomedical requests for %s", (id, evidence) => {
    expect(asked(check(outside, { receipts: [audit, evidence], key_sources: [key(id)] }))).toEqual(five.slice(0, 2));
  });
  it("keeps the biomedical questions with mixed key sources", () => {
    const nct = "NCT09910574";
    const sources = [key("99310571"), key(doi), key(nct)];
    expect(asked(check(outside, { key_sources: sources, receipts: [audit, search("pubmed", [doi]), search("ctgov", [nct])] })))
      .toEqual(five.slice(0, 2));
  });
  it("checks declarations given in a faulty form", () => {
    const fields = { lab_preparation: { status: "covered" }, full_text_search: { status: "run" },
      intervention_identity: { status: "checked" }, mechanism_claims: [], recommendations: [] };
    const no = check(outside, fields), yes = check(inside, fields);
    for (const field of ["lab_preparation", "full_text_search", "intervention_identity"]) {
      const steps = notes(yes).filter(n => n.includes(field));
      expect(steps.length).toBeGreaterThan(0);
      expect(notes(no)).toEqual(expect.arrayContaining(steps));
    }
  });
  it.each([
    [{ safety_claims: [safety] }, "the answer makes safety statements (safety_claims)"],
    [{ safety_question: true }, "the question is about safety (safety_question)"],
    [{ recommendations: [{ quote: "An option for long-term use.", intervention: "an example medicine",
      safety_check: "conditional", open_inputs: "confirm the indication", long_term_use: true, longest_follow_up: "26 weeks",
      follow_up_matches_use: true, stopping_covered: true }] },
    "the answer recommends, puts forward or ranks a medicine likely to be taken for months or years (recommendations)"],
  ] as const)("retains the harm screen and adds the trigger's note", (fields, trigger) => {
    const no = check(outside, { ...fields, harm_screen: [] }), yes = check(inside, { ...fields, harm_screen: [] });
    expect(notes(no)).toContain(n1(trigger));
    expect(notes(yes)).not.toContain(n1(trigger));
    expect(no.next_steps).toEqual(yes.next_steps);
    if ("safety_claims" in fields) {
      expect(no.status).toBe("not_ready");
      expect(no.next_steps.join(" ")).toContain("harm_screen");
    } else {
      for (const result of [yes, no]) {
        expect(notes(result)).toContainEqual(expect.stringContaining(`harm_screen lists no harm: ${trigger}`));
      }
    }
  });
  it("still blocks a wrong binary result", () => {
    const r = check(outside, { binary_results: [{ quote: "30 of 100 versus 10 of 100 at 12 weeks: NNT 9.",
      outcome: "response", better: "more", option: "A", option_events: 30, option_total: 100, comparator: "B",
      comparator_events: 10, comparator_total: 100, follow_up: "12 weeks", nnt: 9 }] });
    expect(r.status).toBe("not_ready");
    expect(r.next_steps.join(" ")).toContain("rounds up to 5");
  });
  it("notes only verified biomedical searches or records", () => {
    for (const receipt of [search("pubmed"), search("europepmc"), search("ctgov"), sign("pubmed_record", { pmid: "99310571" })]) {
      expect(notes(check(outside, { receipts: [audit, receipt] }))).toContain(health.OUTSIDE_HEALTH_BIOMEDICAL_NOTE);
    }
    expect(notes(check(outside, { receipts: [audit, search("openalex", [doi])] }))).not.toContain(health.OUTSIDE_HEALTH_BIOMEDICAL_NOTE);
  });
  it("uses the registration only as history for the current target", () => {
    const reg = (v: unknown, hq?: string) => check(v, { receipts: [registered(hq), audit] }, withPlain);
    const changed = reg(outside, "1");
    expect(changed.health_scope).toEqual({ ...outside, registered: true });
    expect(notes(changed)).toContain(health.OUTSIDE_HEALTH_CHANGED_NOTE);
    expect(asked(changed)).toEqual([]);
    for (const hq of ["0", "1", undefined]) {
      const missing = reg(undefined, hq);
      expect(missing.health_scope).toBeUndefined();
      expect(asked(missing)).toEqual(five);
      expect(notes(missing).includes(health.HEALTH_QUESTION_AGAIN_NOTE)).toBe(hq === "0");
    }
    const back = reg(inside, "0");
    expect(back.health_scope).toEqual({ ...inside, registered: false });
    expect(asked(back)).toEqual(five);
    expect(notes(back)).not.toContain(health.HEALTH_QUESTION_AGAIN_NOTE);
    for (const hq of ["0", "1"]) for (const receipt of [registered(hq, 999, "Another target"), registered(hq, 3000)]) {
      for (const v of [undefined, outside]) {
        const r = check(v, { receipts: [receipt, audit] }, withPlain);
        expect(r.health_scope?.registered).toBeUndefined();
        expect(notes(r)).not.toContain(health.OUTSIDE_HEALTH_CHANGED_NOTE);
        expect(notes(r)).not.toContain(health.HEALTH_QUESTION_AGAIN_NOTE);
      }
    }
    const alone = check(outside, { receipts: [registered("1"), audit] });
    expect(alone.health_scope).toEqual(outside);
    expect(asked(alone)).toEqual([]);
  });
  it.each([{ touches_health_or_safety: false }, { ...outside, reason: " . " }, { ...outside, reason: "x".repeat(301) },
    { touches_health_or_safety: "false" }, {}, null, "false"])("ignores an unusable current declaration", value => {
    const r = check(value, { receipts: [registered("0"), audit] }, withPlain);
    expect(r.health_scope).toBeUndefined();
    expect(notes(r)).toContain(health.HEALTH_QUESTION_NOT_USED);
    expect(notes(r)).not.toContain(health.HEALTH_QUESTION_AGAIN_NOTE);
    expect(asked(r)).toEqual(five);
  });
  it("keeps the switch-off result for true and adds no limit for false", () => {
    const off = () => check(undefined, {}, { healthDeclaration: false });
    const baseline = off(), repeat = off();
    const { health_scope, ...rest } = comparable(baseline, repeat, check(inside));
    expect(health_scope).toEqual(inside);
    expect(rest).toEqual(comparable(baseline, repeat, baseline));
    const fields = { not_relevant_basis: "emergency_before_triage" };
    const yes = check(inside, fields), no = check(outside, fields);
    expect(yes.status).toBe("ready");
    expect(no.status).toBe("ready");
    expect(no.limits).toEqual(yes.limits);
    expect(no.caveats).toEqual(yes.caveats);
  });
  it("gives each new note once in the turn", () => {
    const receipts = [audit, search("pubmed"), registered("1")];
    for (const [v, fields, expected] of [
      [outside, { receipts, safety_question: true }, [n1("the question is about safety (safety_question)"),
        health.OUTSIDE_HEALTH_BIOMEDICAL_NOTE, health.OUTSIDE_HEALTH_CHANGED_NOTE]],
      [undefined, { receipts: [audit, registered("0")] }, [health.HEALTH_QUESTION_AGAIN_NOTE]],
      [null, { receipts }, [health.HEALTH_QUESTION_NOT_USED]],
    ] as const) {
      const first = check(v, fields, withPlain);
      expect(notes(first)).toEqual(expect.arrayContaining([...expected]));
      expect(first.carry_forward).toBeDefined();
      const again = check(v, { ...fields, carried_state: first.carry_forward, round_token: first.round_token }, withPlain);
      for (const note of expected) expect(notes(again)).not.toContain(note);
    }
  });
  it("keeps the reason in health_scope alone, including with a stopped debug report", () => {
    const r = check(outside, {}, { findingsLedger: { account } });
    expect(r.check_findings).toBeDefined();
    const ledger = verifyFindingsLedger(r.findings_ledger!, secret);
    expect(ledger.ok).toBe(true);
    expect(JSON.stringify(ledger)).not.toContain(reason);
    const { health_scope, ...rest } = r;
    expect(health_scope).toEqual(outside);
    expect(JSON.stringify(rest)).not.toContain(reason);
    const carry = verifyCarriedState(r.carry_forward!, { secret });
    const receipt = verifyResearchReceipt(r.finalization_receipt!, { secret, now });
    expect(carry.ok && receipt.ok).toBe(true);
    expect(JSON.stringify([carry, receipt])).not.toContain(reason);
    const opts = { runningVersions: { build: "test", ...REPORT_PROTOCOL_VERSIONS } };
    const fields = { receipts: [] };
    let stopped = check(outside, fields, opts);
    for (let i = 1; i < 10 && stopped.status === "not_ready"; i++) {
      stopped = check(outside, { ...fields, round_token: stopped.round_token }, opts);
    }
    expect(stopped.status).toBe("stopped");
    expect(stopped.check_report_token).toBeDefined();
    const debug = verifyCheckReportToken(stopped.check_report_token!, secret);
    expect(debug).toEqual(stopped.check_report);
    expect(JSON.stringify(debug)).not.toContain(reason);
  });
});
