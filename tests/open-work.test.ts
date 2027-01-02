import { describe, expect, it } from "vitest";
import { findingWork } from "../apps/research-mcp/src/open-work.js";
import { carriedStateSchema, issueCarriedState, verifyCarriedState, type CarriedState } from "../apps/research-mcp/src/carried-state.js";
import { expectedPlainOutcomeWording } from "./helpers/closing-comparison-cases.js";
import { finalizeResearch, type FinalizeResearchInput } from "../apps/research-mcp/src/research-finalization-gate.js";
import { discoveryQueryDigest, issueResearchReceipt, researchTargetDigest }
  from "../apps/research-mcp/src/research-receipts.js";

const secret = "synthetic-open-work-signing-secret-0123456789";
const now = () => new Date("2026-11-20T12:30:00Z");
const account = "synthetic";
const target = "Résultat inventé";
const registration = (plan: string[], acct = account) => issueResearchReceipt("plain_answer", {
  t: 1, acct, target: researchTargetDigest(target), claims: ["unused"], plan
}, { secret, now });
const query = discoveryQueryDigest(["exemple"]);
const search = (q: string) => issueResearchReceipt("literature_search", {
  t: 2, src: "pubmed", dv: "1", q, ret: 0, ids: []
}, { secret, now });
const check = (overrides: Partial<FinalizeResearchInput> = {}, openWork?: boolean) =>
  finalizeResearch({
    receipts: [], research_target: target, research_depth: "deep", treatment_choice: "not_compared",
    community_evidence: "not_relevant", not_relevant_basis: "emergency_before_triage",
    not_relevant_reason: "Synthetic fixture", key_sources: [], answer_draft: "Aucune différence.",
    absence_claims: [], scale_results: [], binary_results: [], safety_claims: [], safety_question: false,
    key_terms: [], mechanism_claims: [], recommendations: [], user_observations: [], proposed_tests: [],
    ...overrides
  }, { secret, now, plainAnswer: { note: false, account }, ...(openWork === undefined ? {} : { openWork }) });
const guidance = "Before giving a full conclusion, reconcile each required research step and earlier finding with " +
  "work you completed, a specific reason it does not apply, or an access limit and what it leaves uncertain. " +
  "A planning estimate does not close promised work.";
const pending = (result: ReturnType<typeof check>) => result.notes?.find((line) => line.startsWith(guidance));

describe("the optional list on a passing check", () => {
  it("matches the default passing result byte for byte with the switch off", () => {
    // Captured using this exact synthetic input on main ea093f398474158a8b30827cc3307b3414a3d41d.
    // Fixed signed tokens preserve the same turn and carried state; this is the byte-for-byte baseline
    // from that main capture except for the approved check-line and W259 tool-list-refresh wording changes.
    const input = {"round_token":"cr2~eyJ2IjoyLCJuIjoxLCJiaW5kIjoiYzlmZjE3N2RjZDkwNjY1OTdmZjVjZmFmZjhiZWU3OGYiLCJ0dXJuIjoiZDk2NDU4MTFkNjVmMThjNyIsImF0IjoiMjAyNi0xMS0yMFQxMjozMDowMC4wMDBaIiwic3RlcHMiOltdLCJzdHVjayI6W10sInBhc3NlZCI6dHJ1ZSwiY29tcGFyaXNvbiI6eyJzY29wZSI6ImRmNGI3YWY3NjI0NTQzYzkiLCJkcmFmdCI6IjFkZjU0NGNhZmU2ZmE1MzciLCJyZXNlYXJjaF9yZWNvcmRzIjoiZDFjNDQ0YWYwNDJhYzYxNSIsImRlY2xhcmF0aW9ucyI6Ijk1MzdiMmY0MWViZDA3NDMiLCJsaW1pdHMiOiJlYThlNDRmZjRhOTMxNWRmIiwiYWNjZXNzIjoiMjZiODY1MDNmNjQ5ODIzMiJ9fQ~zj4IOpT1wOdpZ0KOFx_yrw","carried_state":"cs2~dYzBigIxEAX_5Z3jksSdUfMdnlyWECc9GHEy0N2ZZVn230VUPHksqKo_LAjeoIg0yjEpArz1_cq5lbd758PaBms_rLUHGMxHIV6SlrkKwte3AZNyGpTyE8_0opomynGYp6nVooUezdCYqWrUxjW-cS5JNIombYIAppR_40_RU7yUqajA4FYjIO_6z27rXO670W2HDQzGwnK_Iyg3-r8C~DHiaa2B9YxzEGiczRym1bA","receipts":["rr1~plain_answer~acct=synthetic,claims=unused+,plan=study_search.1+,t=1,target=c0d11b5230e3~1795177800~Gr1N9amwzpx5zbI5B-2Nlg"]};
    const mainResult = "{\"contract\":\"2026-10-07\",\"status\":\"ready_with_limits\",\"notes\":[\"Give plain_answer_comparison: for each of the 1 claim of the plain answer registered before this research, copied exactly as manage_research_access listed it, whether the research confirmed, corrected or qualified it, or did not check it (outcome); a confirmation, correction or qualification also gives the answer's sentence stating it (answer_quote) and what backs it (sources). Without that field, leave the plain answer's research_receipt out of receipts: the answer then ends without the note.\",\"If this chat's AskRigor tool has no such field, its tool list is outdated: tell the user, in their language, that AskRigor has been updated since this app loaded its tools, and that refreshing AskRigor in the app's settings and starting a new chat loads the current list. If it has the field, this step needs no refresh: give the field.\"],\"checked_answer\":\"Aucune différence.\",\"next_steps\":[],\"next_step_kinds\":[],\"round\":{\"number\":1,\"limit\":10},\"round_token\":\"cr2~eyJ2IjoyLCJuIjoxLCJiaW5kIjoiYzlmZjE3N2RjZDkwNjY1OTdmZjVjZmFmZjhiZWU3OGYiLCJ0dXJuIjoiZDk2NDU4MTFkNjVmMThjNyIsImF0IjoiMjAyNi0xMS0yMFQxMjozMDowMC4wMDBaIiwic3RlcHMiOltdLCJzdHVjayI6W10sInBhc3NlZCI6dHJ1ZSwiY29tcGFyaXNvbiI6eyJzY29wZSI6ImRmNGI3YWY3NjI0NTQzYzkiLCJkcmFmdCI6IjFkZjU0NGNhZmU2ZmE1MzciLCJyZXNlYXJjaF9yZWNvcmRzIjoiZDNmOGU5ZDRjYzY5OWM4MSIsImRlY2xhcmF0aW9ucyI6Ijk1MzdiMmY0MWViZDA3NDMiLCJsaW1pdHMiOiJlYThlNDRmZjRhOTMxNWRmIiwiYWNjZXNzIjoiMjZiODY1MDNmNjQ5ODIzMiJ9fQ~e_wkX1FIAdnLAeEj47OWIw\",\"limits\":[\"No study's methods were checked in full text for this answer.\"],\"caveats\":[],\"must_report\":[],\"check_line\":\"AskRigor checked a draft of this answer, with the limits it found.\",\"receipts_verified\":1,\"receipts_rejected\":[],\"community\":{\"decision\":\"not_relevant\",\"surveys\":0,\"discovery_rounds\":0,\"saturated\":false,\"depth\":\"deep\",\"first_pass_complete\":false,\"open_leads\":[],\"audited_videos\":[],\"material_videos\":[],\"principal_communities\":[],\"communities_searched\":[]},\"sources\":{\"validated\":[],\"lead_only\":[]},\"answer_checked\":true,\"findings_card\":{\"status\":\"absent\",\"problems\":[]},\"plain_answer\":{\"status\":\"note_off\",\"claims\":1,\"reason\":\"This account has turned off the note comparing the answer with its plain answer, so the answer ends without it; manage_research_access with action set_plain_answer_note turns it back on.\"},\"carry_forward\":\"cs2~dYzBasMwEAX_5Z2VspIb19F35NQShCKtqUosw2qVUkL-vTRJ6anHgZm54AzvDEprnXOICg9HbtxYu3G0t84P5ImeiOgVBuuxsZyjlrU2-LeDgbBKTMr5Fz_4j2pcOIe0LkuvRQs_mtRFuGrQLjX845xi09A0am_wEI75K3wWfQ-nshRtMPip4ZF34_N2sjaP29lO6QUGc5F2v8OrdL67oa56u-M40LBzcXKzTThcvwE~oj3j1jiuntio3hzG8fBETQ\",\"carried\":{\"v\":2,\"issued_at\":\"2026-11-20T12:30:00.000Z\",\"observations\":[],\"retracted\":[],\"rejected\":[],\"named_communities\":[],\"current_turn_named_communities\":[],\"last_status\":\"ready_with_limits\",\"turn\":\"d9645811d65f18c7\",\"first_turn\":true,\"turn_notes\":[\"b30392a82f1c\"]},\"finalization_receipt\":\"rr1~finalization~answer=355e4c36c592ca8bc206e38c03f569cb651166a0972c2f4c6fb8bee11e6952ae,community=not_relevant,coverage=none,depth=deep,leads=0,limits=1,open_leads=0,receipts=0,status=ready_with_limits,target=c0d11b5230e3,unverified=0,validated=0,videos=0~1795177800~O2orOMlbYAGjWfIZXrgBYA\",\"check_delta\":{\"inputs_changed\":[\"research_records\"],\"checks\":{\"added\":0,\"resolved\":0,\"unchanged\":0},\"limits_changed\":false,\"recorded_access_limits\":0,\"access_changed\":false,\"summary\":\"Changed since the previous check: research records. The required fixes and limits are unchanged. Required fixes: 0 new, 0 resolved, 0 unchanged.\"},\"turn_already_passed\":true}";
    // The continuity advisory accompanies a signed state regardless of the open-work setting.
    // Keep the original capture. The new exact comparison request changes its own note digest and carry
    // signature, not the round token or any other field. Authenticate the captured state before re-signing it.
    const captured = JSON.parse(mainResult) as Record<string, unknown>;
    expect(verifyCarriedState(captured.carry_forward, { secret })).toEqual({ ok: true, state: captured.carried });
    const expected = expectedPlainOutcomeWording(captured);
    expected.carry_forward = issueCarriedState(carriedStateSchema.parse(expected.carried), { secret });
    for (const result of [check(input, false), check(input)]) {
      const { carry_forward_note, ...original } = result;
      expect(carry_forward_note).toBe(
        "The information supplied to carry the conversation forward has a valid AskRigor signature. An AI in the same signed-in chat uses the state returned in this chat, never from another. A client carrying state between requests must verify the signed-in account and conversation match. If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. If the supplied state belongs to this conversation, pass the carry_forward value returned here as carried_state in this conversation's next permitted finalize_research call, in this turn or a later one. An answer check and a continuation check each report their own result.",
      );
      expect(JSON.stringify(original)).toBe(JSON.stringify(expected));
    }
  });
  it("uses only the signed registration for this account and target, and the signed search query", () => {
    const plan = ["study_search.1.pubmed-" + query, "full_text.1"];
    const receipts = [registration(plan), search(discoveryQueryDigest(["autre"]))];
    const off = check({ receipts }, false);
    const result = check({ receipts }, true);
    expect(result.status).toBe(off.status);
    expect(result.round).toEqual(off.round);
    expect(result.next_steps).toEqual(off.next_steps);
    expect(result.finalization_receipt).toBe(off.finalization_receipt);
    expect(pending(result)).toBe(guidance + "\nTask 1 (study_search) lacks a matching discovery search receipt." +
      "\nTask 2 (full_text) has no matching reading receipt.");
    const read = issueResearchReceipt("full_text_read", { t: 3, id: "10.0000/example" }, { secret, now });
    expect(pending(check({ receipts: [registration(plan), search(query), read] }, true))).toBeUndefined();
    expect(pending(check({ receipts: [registration(plan, "other")] }, true))).toBeUndefined();
    expect(pending(check({ research_target: "Autre", receipts }, true))).toBeUndefined();
    expect(pending(check({ receipts: [registration(plan) + "X"] }, true))).toBeUndefined();
  });
  it.each([["study_search", "pubmed", "pubmed"], ["trial_registry", "ctgov", "clinical_trials"]] as const)(
    "does not count a discovery-only %s row or its marked receipt as follow-up work", (kind, src, source) => {
      const laterQuery = discoveryQueryDigest(["another invented query"]);
      const named = issueResearchReceipt("literature_search", { t: 2, src, dv: "1", q: query, ret: 0, ids: [] }, { secret, now });
      const follow = issueResearchReceipt("literature_search", { t: 3, src, q: laterQuery, ret: 0, ids: [] }, { secret, now });
      for (const count of [1, 3]) {
        const token = registration([`${kind}.${count}.${source}-${query}`, `${kind}.1`]);
        expect(pending(check({ receipts: [token, named] }, true))).toBe(
          guidance + `\nTask 2 (${kind}) has no matching search receipt.`);
        expect(pending(check({ receipts: [token, follow] }, true))).toBe(
          guidance + `\nTask 1 (${kind}) lacks a matching discovery search receipt.`);
        expect(pending(check({ receipts: [token, named, follow] }, true))).toBeUndefined();
      }
    });
  it("requires reading the reports after a discovery search", () => {
    const token = registration(["forum_thread.1.reddit-" + query]);
    const found = issueResearchReceipt("forum_search", { t: 2, q: query, dv: "1" }, { secret, now });
    expect(pending(check({ receipts: [token, found] }, true))).toContain("Task 1 (forum_thread) has no matching reading receipt.");
    const page = issueResearchReceipt("forum_thread_read", {
      t: 3, u: "synthetic-discovery-thread", v: "reddit", pv: "0", pa: "0", e: "1"
    }, { secret, now });
    expect(pending(check({ receipts: [token, found, page] }, true))).toBeUndefined();
  });
  it("credits the scout's population-only discovery, not an unmarked later round", () => {
    const q = researchTargetDigest(target);
    const token = registration(["video_comments.1.youtube-" + q]);
    const scout = (query: string) => issueResearchReceipt("youtube_scout", { t: 2, q: query, target: q, videos: [], open: 0 }, { secret, now });
    const read = issueResearchReceipt("youtube_comments_read", { t: 3, video: "synthetic-video" }, { secret, now });
    expect(pending(check({ receipts: [token, scout(discoveryQueryDigest([target, "lead"])), read] }, true)))
      .toContain("lacks a matching discovery search receipt");
    expect(pending(check({ receipts: [token, scout(q), read] }, true))).toBeUndefined();
  });
  it("requires distinct abstracts and a complete thread, not just the last page", () => {
    const token = registration(["abstract_screen.2", "forum_thread.1"]);
    const pubmed = (pmid: string, abs: string) => issueResearchReceipt("pubmed_record", { t: 2, pmid, abs }, { secret, now });
    const page = (pv: string) => issueResearchReceipt("forum_thread_read", {
      t: 3, u: "synthetic-thread", v: "page", pv, pa: "0", e: "1"
    }, { secret, now });
    const first = pubmed("synthetic-a", "1");
    const missing = pending(check({ receipts: [token, first, first, pubmed("synthetic-b", "0"), page("1")] }, true));
    expect(missing).toContain("Task 1 (abstract_screen) needs review.");
    expect(missing).toContain("Task 2 (forum_thread) has no matching reading receipt.");
    const covered = check({ receipts: [token, first, pubmed("synthetic-b", "1"), page("0")] }, true);
    expect(["ready", "ready_with_limits"]).toContain(covered.status);
    expect(pending(covered)).toBeUndefined();
  });
  it("reports a repeated note by its signed place, drops resolved notes and ignores a different turn", () => {
    const first = check({ user_observations: undefined }, true);
    const same = { carried_state: first.carry_forward!, round_token: first.round_token! };
    expect(pending(check({ ...same, user_observations: undefined }, true))).toMatch(/Note \d+ .*user_observations is missing/u);
    expect(pending(check(same, true)) ?? "").not.toContain("user_observations is missing");
    expect(pending(check({ carried_state: same.carried_state, user_observations: undefined }, true))).toBeUndefined();
    expect(pending(check({ ...same, carried_state: same.carried_state + "X" }, true))).toBeUndefined();
    expect(pending(check({ ...same, user_observations: undefined }, false))).toBeUndefined();
  });
  it("returns no list for an empty check, caps a list at eight and never adds it to a failing result", () => {
    expect(pending(check({}, true))).toBeUndefined();
    expect(pending(check({ receipts: [registration(["other.1"])] }, true))).toBeUndefined();
    const receipts = [registration(Array(12).fill("full_text.1"))];
    const result = check({ receipts }, true);
    expect(pending(result)?.split("\n")).toHaveLength(10);
    expect(pending(result)).toMatch(/\nand 4 more\.$/u);
    const failed = check({ receipts, key_sources: [{ id: "10.0000/missing", status: "validated" }] }, true);
    expect(failed.status).toBe("not_ready");
    expect(JSON.stringify(failed)).not.toContain(guidance);
  });
});

describe("bounded finding quote scans", () => {
  it("checks a 60,000-character draft with twenty earlier marks in under 100 ms", () => {
    const forms = (quote: string): [string, string] => [quote, quote.replace(/é/gu, "e")];
    const blocks = (draft: string): [string, string][] => [forms(draft)];
    const quotes = Array.from({ length: 20 }, (_, i) =>
      `Synthetic quote ${String(i).padStart(2, "0")}: ${"é".repeat(i + 10)}.`);
    let carried: CarriedState = { v: 2, issued_at: now().toISOString(), observations: [],
      retracted: [], rejected: [], named_communities: [], current_turn_named_communities: [] };
    for (let i = 0; i < 4; i++) {
      const turn = i.toString(16).padStart(16, "0");
      const result = findingWork(secret, account, target, turn, carried, quotes.slice(i * 5, i * 5 + 5),
        undefined, [], forms, blocks);
      carried = { ...carried, turn, work_findings: result.marks };
    }
    const first = quotes[0]!, middle = quotes[7]!, last = quotes[19]!;
    const left = "x".repeat(30_000 - first.length), right = "y".repeat(30_000 - middle.length - last.length);
    const draft = first + left + middle + right + last;
    expect(draft).toHaveLength(60_000);

    const scan = () => findingWork(secret, account, target, "0000000000000004", carried, [], draft, [], forms, blocks);
    scan(); // Untimed warm-up on the shared runner.
    const timed = Array.from({ length: 3 }, () => {
      const started = performance.now();
      const result = scan();
      return { result, elapsed: performance.now() - started };
    });

    for (const { result } of timed) {
      expect(result.marks?.prior).toHaveLength(20);
      expect(result.lines).toEqual(["17 earlier checked findings have no matching quote. Check for a paraphrase, an omission or a statement taken back."]);
    }
    expect(Math.min(...timed.map(({ elapsed }) => elapsed))).toBeLessThan(100);
  });
});
