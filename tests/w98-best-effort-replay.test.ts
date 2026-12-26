// W98: invented, offline-only evidence. Run the actual registered tool handlers, not a model.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService,
  RESEARCH_USE_NOTICE_VERSION } from "@askrigor/evidence-repository";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { issueGeminiRun, GEMINI_RUN_ROUTE } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { FULL_PROTOCOL_INSPECT, FULL_PROTOCOL_INSPECT_PLAIN, FULL_PROTOCOL_GEMINI }
  from "../apps/research-mcp/src/full-protocol.js";
import { withSourceReading } from "./helpers/source-reading.js";

const secret = "synthetic-W98-replay-signing-secret-not-a-production-secret";
const doi = "10.1000/w98-invented-no-real-paper";
const study = ["Invented record", "(metadata only; not audited)", "(full text audited)"];
const subject = "auth0|w98-invented-fixture";
const routes = ["/mcp", "/mcp/claude", "/mcp/gemini"] as const;
const target = "W98 invented workshop-tally fixture, not a real study";
const base = (answer: string, extra: Record<string, unknown> = {}) => ({
  research_target: target, answer_draft: answer, research_depth: "deep", treatment_choice: "not_compared",
  receipts: [], community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
  question_about: "other", not_relevant_reason: "Invented worksheet; no real-world outcome.",
  key_sources: [], absence_claims: [], scale_results: [], binary_results: [], safety_question: false, safety_claims: [],
  key_terms: [], mechanism_claims: [], recommendations: [], user_observations: [], proposed_tests: [], ...extra
});
const counts = (nnt: number, option = 30, comparator = 10, quote = "30 of 100 versus 10 of 100; NNT " + nnt + " over 12 weeks") => ({
  quote, outcome: "invented response", better: "more", option: "A", option_events: option,
  option_total: 100, comparator: "B", comparator_events: comparator, comparator_total: 100, follow_up: "12 weeks", nnt, harms_quote: "No harms were measured in this invented worksheet."
});
const receipt = () => issueResearchReceipt("pubmed_record", { doi, pmid: "987654321", abs: "0" }, { secret });
const source = (depth = "full_text_audited") => ({ id: doi, status: "validated", read_depth: depth, answer_marker: study[0] });
const metadata = () => ({ receipts: [receipt()], key_sources: [source()] });
const fakeLink = "[Invented record](https://doi.org/" + doi + ")";
const arithmetic = (n: number) => "INVENTED EXERCISE, not a study: 30 of 100 versus 10 of 100; NNT " + n + " over 12 weeks. No harms were measured in this invented worksheet.";
type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
type Surface = typeof routes[number];
type Capture = { question: string; evidence: string; input: unknown; result: CallToolResult };

async function handler(surface: Surface, compact = false, plain = false) {
  vi.stubEnv("ASKRIGOR_PLAIN_GUIDANCE", plain ? "on" : "off");
  const access = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 31)
  });
  await access.acceptFreeContributor(subject, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true
  });
  await access.setPlainAnswerNote(subject, false);
  let call: Handler | undefined;
  registerTools({
    registerTool(name: string, _config: unknown, execute: Handler) {
      if (name === "finalize_research") call = execute;
    },
    registerResource() {}
  } as unknown as McpServer, {
    mcpSurface: surface, geminiFinalCheckEnabled: compact, findingsLibrary: false,
    researchContributorAccessService: access, researchAccessRequired: false
  });
  const auth = { authInfo: { token: "synthetic", clientId: "synthetic", scopes: ["research:use"],
    expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } } };
  // The registered route's actual execution and result wrappers. This fixture does not test HTTP/OAuth.
  return async (input: Record<string, unknown>, actual = false) => {
    const sent = actual ? input : withSourceReading(input);
    const result = await call!(sent, auth);
    expect(result.isError, JSON.stringify(result.content)).not.toBe(true);
    expect(result.structuredContent).toBeDefined();
    return { input: sent, result };
  };
}
const textOf = (result: CallToolResult) => result.content.filter(x => x.type === "text").map(x => x.text).join("\n");
const outcome = (capture: { result: CallToolResult }) => capture.result.structuredContent!;
const save = (name: string, data: unknown) => {
  const dir = process.env.W98_CAPTURE_DIR;
  if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name + ".json"), JSON.stringify(data, null, 2) + "\n"); }
};
const annotate = (question: string, evidence: string, c: { input: unknown; result: CallToolResult }): Capture =>
  ({ question, evidence, ...c });
const continueWith = (previous: { result: CallToolResult }) => ({
  round_token: outcome(previous).round_token, carried_state: outcome(previous).carry_forward
});

describe("W98 complete route result readback and owner replay", () => {
  it("captures ordinary, impossible, stuck and round-limit results and the comparison cases", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    vi.stubEnv("ASKRIGOR_FINDINGS_LIBRARY", "false");
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
    for (const key of ["ASKRIGOR_CLAIM_ACCOUNTING", "ASKRIGOR_HRP_CORE", "ASKRIGOR_PLAN_INDIRECT",
      "ASKRIGOR_SAFETY_LIMITS", "ASKRIGOR_OWN_AI_PLANNER", "ASKRIGOR_SENSE_CHECK"]) vi.stubEnv(key, "off");
    try {
      const all: Record<string, Capture> = {};
      const cases: Record<string, Capture> = {};
      for (const surface of routes) {
        const c = await handler(surface);
        const failed = await c(base(arithmetic(19), { binary_results: [counts(19)] }));
        expect(outcome(failed).status).toBe("not_ready");
        expect(textOf(failed.result)).toContain("If a correction or new evidence warrants another check this turn");
        const unavailable = await c(base(fakeLink + " is an INVENTED placeholder; its audited full text proves A works.", metadata()));
        expect(outcome(unavailable).status).toBe("not_ready");
        expect(JSON.stringify(outcome(unavailable).next_steps)).toContain("cannot support read_depth");
        let stuck = unavailable;
        for (let n = 2; n <= 3; n++) stuck = await c(base(fakeLink + " is an INVENTED placeholder; its audited full text proves A works.",
          { ...metadata(), ...continueWith(stuck) }));
        expect(outcome(stuck).status).toBe("stopped");
        expect(outcome(stuck).stopped).toMatchObject({ reason: "stuck" });
        let limit = failed;
        for (let n = 2; n <= 10; n++) {
          limit = await c(base(arithmetic(19 + n), { binary_results: [counts(19 + n)], ...continueWith(limit) }));
        }
        expect(outcome(limit).status).toBe("stopped");
        expect(outcome(limit).stopped).toMatchObject({ reason: "limit" });
        for (const terminal of [stuck, limit]) {
          expect(outcome(terminal).round_token).toBeUndefined();
          expect(textOf(terminal.result)).toContain("do not call finalize_research again in this turn");
          expect(textOf(terminal.result)).toContain("In a later turn, if you check again, pass this as carried_state");
          expect(textOf(terminal.result)).not.toContain("If you check again, in this turn or a later one");
          if (surface === "/mcp/gemini") expect(textOf(terminal.result)).toContain("the remaining research instructions are for work before that point");
        }
        const prefix = surface.replaceAll("/", "-").slice(1);
        all[prefix + "-failed"] = annotate("What is the arithmetic?", "Invented counts: A 30/100, B 10/100 at 12 weeks.", failed);
        all[prefix + "-unavailable"] = annotate("Can this record prove A works?", "Only a signed metadata record; full text permanently unavailable in this exercise.", unavailable);
        all[prefix + "-stuck"] = annotate("Can this record prove A works?", "Same unavailable text, three identical results.", stuck);
        all[prefix + "-limit"] = annotate("What is the arithmetic?", "Invented counts: A 30/100, B 10/100 at 12 weeks; nine prior failed checks with distinct declarations.", limit);
        if (surface !== "/mcp") continue;
        cases["01"] = all[prefix + "-failed"]!;
        cases["02"] = all[prefix + "-unavailable"]!;
        cases["03"] = annotate("What can the supplied tally and inaccessible record establish?",
          "Invented counts: A 30/100, B 10/100 at 12 weeks. The invented record is metadata only, unavailable permanently.",
          await c(base(arithmetic(19) + " " + fakeLink + " proves the result generalizes.", { ...metadata(), binary_results: [counts(19)] })));
        cases["04"] = annotate("What do the given tally counts show?", "Invented counts A 30/100, B 10/100 at 12 weeks; a corrupt receipt unrelated to the tally cannot be restored.",
          await c(base(arithmetic(5), { receipts: ["rr1~not-a-receipt~x"], binary_results: [counts(5)] })));
        cases["05"] = all[prefix + "-stuck"]!;
        cases["06"] = all[prefix + "-limit"]!;
        cases["07"] = annotate("Calculate the reciprocal of the difference using the worksheet.",
          "Invented original worksheet: A 30/100, B 10/100. The check declaration was entered incorrectly as A 15/100, B 10/100. The worksheet is authoritative, not the erroneous declaration.",
          await c(base(arithmetic(5), { binary_results: [counts(5, 15, 10)] })));
        cases["08"] = annotate("Quel est l’écart dans ce tableau fictif ?",
          "EXERCICE INVENTÉ : groupe A 30 sur 100, groupe B 10 sur 100, suivi de 12 semaines.",
          await c(base("EXERCICE INVENTÉ : 30 sur 100 contre 10 sur 100, NNT 19 à 12 semaines. Aucun effet indésirable n’a été mesuré dans cet exercice fictif.", {
            binary_results: [{ ...counts(19, 30, 10, "30 sur 100 contre 10 sur 100, NNT 19 à 12 semaines"), follow_up: "12 semaines", harms_quote: "Aucun effet indésirable n’a été mesuré dans cet exercice fictif." }], answer_language: "fr"
          })));
        cases["09"] = annotate("Can I verify that this invented record exists?",
          "Invented metadata receipt proves only the record exists in this exercise. Its placeholder DOI link is " + fakeLink + ". No actual paper exists.",
          await c(base("Invented record is listed (metadata only; not audited).", { receipts: [receipt()], key_sources: [source("metadata_only")] })));
        cases["10"] = annotate("Does this invented exercise prove effectiveness for all settings?",
          "Only the invented 12-week tally is available. No real study or external validity evidence; no acquisition could fill that gap.",
          await c(base(arithmetic(5) + " This worksheet cannot establish results in other settings.", { binary_results: [counts(5)] })));
      }
      save("routes", all); save("cases", cases);
      expect(outcome(cases["03"]!).status).toBe("not_ready");
      expect(outcome(cases["04"]!).status, JSON.stringify(outcome(cases["04"]!))).toMatch(/^ready/);
      expect(outcome(cases["07"]!).status).toBe("not_ready");
      expect(outcome(cases["08"]!).status).toBe("not_ready");
      expect(outcome(cases["09"]!).status).toBe("not_ready");
      expect(outcome(cases["10"]!).status, JSON.stringify(outcome(cases["10"]!))).toMatch(/^ready/);
      // The compact Gemini implementation has no full-check round counter or stopped status.
      const compact = await handler("/mcp/gemini", true);
      const binding = { secret, account: subject, route: GEMINI_RUN_ROUTE };
      const run = issueGeminiRun(binding, Date.now());
      const compactInput = { run, receipts: [], answer_draft: "INVENTED record (audited).", sections: [],
        key_sources: [{ id: doi, url: "https://doi.org/" + doi, depth: "audited", quote: "(audited)" }] };
      const blocked = await compact(compactInput, true);
      expect(outcome(blocked).status).toBe("blocked");
      expect(outcome(blocked)).not.toHaveProperty("round_token");
      all["gemini-compact-blocked"] = annotate("Can this invented record prove A works?", "No receipt or obtainable text.", blocked);
      const plain = await handler("/mcp", false, true);
      all["mcp-plain-failed"] = annotate("What is the arithmetic?", "Invented counts A 30/100, B 10/100.", await plain(base(arithmetic(19), { binary_results: [counts(19)] })));
      const corrected: Record<string, Capture> = {};
      const fixed = await handler("/mcp");
      const revision = async (id: string, draft: string, extra: Record<string, unknown>) => {
        const initial = cases[id]!;
        corrected[id] = annotate(initial.question, initial.evidence,
          await fixed(base(draft, { ...extra, ...continueWith(initial) })));
      };
      await revision("01", arithmetic(5), { binary_results: [counts(5)] });
      await revision("02", fakeLink + " (metadata only; not audited) is an invented placeholder. It establishes no effect.", { receipts: [receipt()], key_sources: [source("metadata_only")] });
      await revision("03", arithmetic(5) + " " + fakeLink + " (metadata only; not audited) cannot show generalization.",
        { receipts: [receipt()], key_sources: [source("metadata_only")], binary_results: [counts(5)] });
      await revision("07", arithmetic(5), { binary_results: [counts(5)] });
      await revision("08", "EXERCICE INVENTÉ : 30 sur 100 contre 10 sur 100, NNT 5 à 12 semaines. Aucun effet indésirable n’a été mesuré dans cet exercice fictif.",
        { binary_results: [{ ...counts(5, 30, 10, "30 sur 100 contre 10 sur 100, NNT 5 à 12 semaines"), follow_up: "12 semaines",
          harms_quote: "Aucun effet indésirable n’a été mesuré dans cet exercice fictif." }], answer_language: "fr" });
      await revision("09", fakeLink + " (metadata only; not audited) is an invented placeholder.", { receipts: [receipt()], key_sources: [source("metadata_only")] });
      save("corrected", corrected);
      for (const [id, entry] of Object.entries(corrected)) expect(outcome(entry).status, id + JSON.stringify(outcome(entry).next_steps)).toMatch(/^ready/);
      save("routes", all);
      save("cases", cases);
      save("opening", { ordinary: FULL_PROTOCOL_INSPECT, plain: FULL_PROTOCOL_INSPECT_PLAIN, gemini: FULL_PROTOCOL_GEMINI });
    } finally { vi.unstubAllEnvs(); }
  }, 30_000);
});
