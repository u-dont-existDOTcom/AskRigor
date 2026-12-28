import { describe, expect, it } from "vitest";
import { claimCompletenessFor, validateClaimPacket, normalizeClaimPacketReferences, CLAIM_COMPLETENESS_GUIDANCE, type ClaimPacket } from "../apps/research-mcp/src/claim-completeness.js";
import { subscriptionAuthOK, reviewWithClaude, CLAUDE_READER_ARGS } from "../scripts/lib/claim-completeness-claude.mjs";

const packet = (): ClaimPacket => ({
  question: "Did the training improve recovery and change practice?",
  sources: [{ id: "A", text: "Recovery was unchanged. Staff practice changed." }],
  claims: [
    { id: "c1", claim: "Recovery unchanged", material: true, state: "supported", evidence: [{ source_id: "A", passage: "Recovery was unchanged." }], reason: "" },
    { id: "c2", claim: "Staff practice changed", material: true, state: "supported", evidence: [{ source_id: "A", passage: "Staff practice changed." }], reason: "" },
    { id: "c3", claim: "Long-term harm", material: true, state: "not_researched", evidence: [], reason: "Not assessed." },
  ],
  answer: "Recovery did not improve. Staff practice changed. Long-term harm was not assessed.",
  review: { coverage: "complete", rows: [
    { id: "c1", disposition: "covered", answer_quote: "Recovery did not improve.", reason: "Matches null result" },
    { id: "c2", disposition: "covered", answer_quote: "Staff practice changed.", reason: "Matches second outcome" },
    { id: "c3", disposition: "unresolved_disclosed", answer_quote: "Long-term harm was not assessed.", reason: "No inference from absent data" },
  ], unsupported_or_omitted: [] },
});
describe("claim completeness local structural check", () => {
  it("recognizes an exact complete packet without claiming semantic validation", () => expect(validateClaimPacket(packet())).toEqual({ status: "structurally_complete", problems: [] }));
  it.each([
    ["omitted important finding", (p: ClaimPacket) => { p.answer = p.answer.replace("Staff practice changed. ", ""); }],
    ["deleted review row", (p: ClaimPacket) => { p.review.rows.splice(1, 1); }],
    ["unresolved presented as supported", (p: ClaimPacket) => { p.review.rows[2]!.disposition = "covered"; }],
    ["invented source passage", (p: ClaimPacket) => { p.claims[0]!.evidence[0]!.passage = "Recovered faster."; }],
    ["partial review", (p: ClaimPacket) => { p.review.coverage = "partial"; }],
    ["unsupported conclusion", (p: ClaimPacket) => { p.review.unsupported_or_omitted.push("Unsupported cause."); }],
    ["duplicate ID", (p: ClaimPacket) => { p.claims.push(p.claims[0]!); }],
    ["unknown ID", (p: ClaimPacket) => { p.review.rows.push({ ...p.review.rows[0]!, id: "unknown" }); }],
    ["unknown source", (p: ClaimPacket) => { p.claims[0]!.evidence[0]!.source_id = "unknown"; }],
    ["unresolved missing reason", (p: ClaimPacket) => { p.claims[2]!.reason = ""; }],
    ["stale draft quotation", (p: ClaimPacket) => { p.review.rows[0]!.answer_quote = "Recovery improved."; }],
  ] as const)("%s stays incomplete", (_name, mutate) => { const p = packet(); mutate(p); expect(validateClaimPacket(p).status).toBe("incomplete"); });
  it("normalizes unique ID typo explicitly without changing original or answer", () => {
    const p=packet();p.claims[0]!.evidence[0]!.source_id="A-opaque-typo";const original=structuredClone(p);
    expect(validateClaimPacket(p).status).toBe("incomplete");const n=normalizeClaimPacketReferences(p);
    expect(n.status).toBe("normalized");expect(n.validation.status).toBe("structurally_complete");
    expect(n.bindings[0]).toEqual({claim_index:0,reference_index:0,status:"remapped"});
    expect(n.packet?.claims[0]!.evidence[0]!.source_id).toBe("A");expect(n.packet?.answer).toBe(original.answer);
    expect(p).toEqual(original);expect(validateClaimPacket(p).status).toBe("incomplete");
  });
  it("leaves ambiguous and absent passages incomplete", () => {
    const p=packet();p.claims[0]!.evidence[0]!.source_id="unknown";p.sources.push({id:"B",text:"Recovery was unchanged."});
    let n=normalizeClaimPacketReferences(p);expect(n.status).toBe("incomplete");expect(n.bindings[0]).toMatchObject({status:"unresolved",reason:"ambiguous_passage"});
    p.claims[0]!.evidence[0]!.passage="Invented quote.";n=normalizeClaimPacketReferences(p);expect(n.status).toBe("incomplete");expect(n.bindings[0]).toMatchObject({status:"unresolved",reason:"passage_not_found"});
  });
  it("does not echo private packet text on a malformed input", () => expect(JSON.stringify(validateClaimPacket({ secret: "do not repeat" }))).not.toContain("do not repeat"));
  it("gates development instructions and does not assume an installed cross-provider reader", () => {
    expect(claimCompletenessFor(true, {})).toBe(false);
    expect(claimCompletenessFor(false, { ASKRIGOR_CLAIM_COMPLETENESS: "dev" })).toBe(false);
    expect(claimCompletenessFor(true, { ASKRIGOR_CLAIM_COMPLETENESS: "on" })).toBe(false);
    expect(claimCompletenessFor(true, { ASKRIGOR_CLAIM_COMPLETENESS: "dev" })).toBe(true);
    expect(CLAIM_COMPLETENESS_GUIDANCE).toContain("existing six checks");
    expect(CLAIM_COMPLETENESS_GUIDANCE).toContain("specific permission");
  });
});
describe("Claude CLI admission", () => {
  const auth = { loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty", subscriptionType: "max" };
  it("requires exact subscription and rejects API credentials/overrides", () => {
    expect(subscriptionAuthOK(auth, {})).toBe(true);
    expect(subscriptionAuthOK({ ...auth, apiKeySource: "env" }, {})).toBe(false);
    expect(subscriptionAuthOK(auth, { ANTHROPIC_API_KEY: "" })).toBe(false);
    expect(subscriptionAuthOK(auth, { ANTHROPIC_BASE_URL: "x" })).toBe(false);
    expect(subscriptionAuthOK({ ...auth, apiProvider: "alternate" }, {})).toBe(false);
    expect(subscriptionAuthOK({ ...auth, subscriptionType: "unknown" }, {})).toBe(false);
    expect(reviewWithClaude({}, false)).toEqual({ status: "unavailable", reason: "specific_transfer_and_subscription_consent_required" });
    expect(CLAUDE_READER_ARGS).toContain("--no-session-persistence");
    expect(CLAUDE_READER_ARGS[CLAUDE_READER_ARGS.indexOf("--tools") + 1]).toBe("");
  });
});
