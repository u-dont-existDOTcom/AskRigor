import { z } from "zod";
import { resolveEvidenceReference } from "./targeted-claim-review.js";

/** Experimental caller-owned evidence ledger. No server-side model, storage or new stopping rule. */
export function claimCompletenessFor(devAccount: boolean, env = process.env): boolean {
  // switch: claim-completeness
  return devAccount && env.ASKRIGOR_CLAIM_COMPLETENESS === "dev";
}

export const CLAIM_COMPLETENESS_GUIDANCE = [
  "Claim completeness (development trial; for substantial research, not a quick lookup or emergency response). Keep the following ledger in your own conversation or local workspace, never in a research receipt, findings card, dossier, lesson or extra tool input.",
  "1. Before searching, split the person's actual questions and materially distinct claims into stable individual IDs. As each source is actually read, add important findings discovered along the way (including null results, harms, limitations, counterevidence and population/comparator/time differences). Do not limit the ledger to the quick answer. For each ID keep its exact question or proposition, materiality, status (supported, qualified, contradicted, unresolved, not_researched or out_of_scope), source identifier and exact relevant passage for evidence-backed statuses, or reason for a gap. Distinguish a planned search from a completed one; a search result or receipt is not a full reading. Do not delete an unresolved material ID.",
  "2. After the authorized research is finished, write the complete answer. Before calling finalize_research, ask ChatGPT (prefer a fresh same-provider reader with the original question, exact draft, ledger and relevant actually read evidence; otherwise do the structured check yourself and do not call it independent). Separately check each material ID against the evidence and the literal draft: covered, missing, misrepresented, or unresolved and disclosed. Check the reverse direction too: every material claim in the draft must be supported at the declared reading depth; flag changed quantities, directions, qualifiers, uncertainty, unsupported additions and gaps. Return each ID with an exact answer quote or a missing/misrepresented reason, then the complete repaired answer. For an executable local record use question, sources [{id,text}], claims [{id,claim,material,state,evidence:[{source_id,passage}],reason}], answer (exact revised draft), review {coverage: complete or partial, rows:[{id,disposition,answer_quote,reason}], unsupported_or_omitted:[remaining material issues]}. Distinguish not_material only for nonmaterial claims. Check the revised answer against the rows, not just the writer's assertion; no unearned certainty and no filler. Unresolved or not-researched material claims must be described as such, not silently dropped. If the evidence is incomplete, say what is unresolved; do not invent a result or extend an unapproved research budget.",
  "2a. Development follow-up alternative: for a sound existing direct draft, prefer one focused omission/contradiction check on the exact question, actually read evidence and frozen draft. Return only materially necessary corrections as exact unique draft anchors with minimal insert_after or replace text, exact source passage and source ID, and reason; retain already-correct text. Use coverage complete or partial, edits [{kind,anchor,text,evidence:[{source_id,passage}],reason}], unresolved [remaining gaps]. Bind a mistyped source ID only when its unchanged passage occurs verbatim in exactly one supplied source; leave absent or ambiguous references unresolved. Reconcile corrections against the source rather than blindly applying them. Never rewrite an otherwise sound answer or claim complete review when unresolved. This is a caller-local optional diagnostic, not a new finalization gate.",
  "3. GPT is the primary structured checker on ChatGPT. On another caller use its own AI when ChatGPT is unavailable or transfer is not authorized. Only for a consequential conflict, safety issue, complex evidence or unresolved material disagreement, optionally ask a fresh Claude CLI reader to independently check the same evidence packet and draft, without the first reader's verdict. Do not transfer any material without the person's specific permission for that provider and data. Before feeding any text, verify claude auth status --json with empty stdin using the same executable, workdir, settings and environment: exit 0, loggedIn true, authMethod claude.ai, apiProvider firstParty, recognized subscriptionType and no apiKeySource, and confirm extra usage will not incur charges; reject ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, ANTHROPIC_BASE_URL, CLAUDE_CODE_USE_BEDROCK, CLAUDE_CODE_USE_VERTEX or other provider overrides. Use a fresh no-tools read-only context and no API fallback. Skip an unavailable or unauthorized reader, never report a clean result for it. No paid inference, no extra server request.",
  "4. Reconcile any substantive second-reader finding against the original evidence, not model identity. Make one focused repair and verify the actual revised text, preserving qualifications and scope. Give finalize_research the exact complete revised answer, ordinary declarations and existing receipts. Finish authorized research first; the existing six checks and round limits stand. Do not show substantive changes after a passing check unless the existing permitted recheck has checked them; preserve its required caveats and closing lines. If coverage is partial or the reviewer is unavailable, do not claim independent or complete verification. This trial adds no server-side attestation or mandatory extra round.",
].join("\n\n");

export const CLAIM_COMPLETENESS_PLAN_REMINDER =
  "Claim completeness trial: maintain individual source-bound material claim IDs as you research, including newly discovered findings and unresolved claims. Before the first final check, do the structured source-to-draft and draft-to-source ChatGPT review from inspect, or the optional targeted omission/contradiction alternative for a sound frozen direct draft; if an independent reader is unavailable, do the applicable structured check yourself. Keep the ledger in your own context. Review before, never after, submitting the revised exact draft. Claude CLI is optional only with specific transfer permission and verified subscription (including no paid overage); no extra tool call or paid fallback.";

// Local structural validation only. The model—not this code—judges meaning, relevance and completeness of the source set.
const id = z.string().min(1).max(80);
const text = z.string().min(1);
const source = z.strictObject({ id, text });
const reference = z.strictObject({ source_id: id, passage: text });
const state = z.enum(["supported", "qualified", "contradicted", "unresolved", "not_researched", "out_of_scope"]);
const row = z.strictObject({
  id, claim: text, material: z.boolean(), state, evidence: z.array(reference), reason: z.string(),
});
const verdict = z.strictObject({
  id, disposition: z.enum(["covered", "missing", "misrepresented", "unresolved_disclosed", "not_material"]),
  answer_quote: z.string(), reason: text,
});
export const claimPacketSchema = z.strictObject({
  question: text, sources: z.array(source), claims: z.array(row).min(1),
  answer: text, review: z.strictObject({
    coverage: z.enum(["complete", "partial"]), rows: z.array(verdict),
    unsupported_or_omitted: z.array(text),
  }),
});
export type ClaimPacket = z.infer<typeof claimPacketSchema>;

/** Checks the supplied exact candidate, not whether the answer is true or the reviewer was independent. */
export function validateClaimPacket(raw: unknown): { status: "structurally_complete" | "incomplete"; problems: string[] } {
  const parsed = claimPacketSchema.safeParse(raw);
  if (!parsed.success) return { status: "incomplete", problems: ["Invalid claim packet shape."] };
  const { sources, claims, answer, review } = parsed.data;
  const problems: string[] = [];
  const sourceMap = new Map(sources.map(s => [s.id, s.text]));
  const claimMap = new Map(claims.map(c => [c.id, c]));
  const reviewMap = new Map(review.rows.map(r => [r.id, r]));
  if (sourceMap.size !== sources.length) problems.push("Duplicate source IDs.");
  if (claimMap.size !== claims.length) problems.push("Duplicate claim IDs.");
  if (reviewMap.size !== review.rows.length) problems.push("Duplicate review IDs.");
  if (review.coverage !== "complete") problems.push("The reader reported partial coverage.");
  if (review.unsupported_or_omitted.length) problems.push("The reader reported open substantive issues.");
  for (const [index, c] of claims.entries()) {
    const label = "Claim " + (index + 1); // No raw research text or user-selected IDs in diagnostics.
    const resolved = c.state === "supported" || c.state === "qualified" || c.state === "contradicted";
    if (resolved && c.evidence.length === 0) problems.push(label + ": evidence missing.");
    if (!resolved && !c.reason.trim()) problems.push(label + ": gap reason missing.");
    if (c.material && c.state === "out_of_scope") problems.push(label + ": material claim marked out of scope.");
    for (const ref of c.evidence) {
      if (!sourceMap.get(ref.source_id)?.includes(ref.passage))
        problems.push(label + ": source passage not found in the supplied exact source.");
    }
    const r = reviewMap.get(c.id);
    if (!r) { problems.push(label + ": review row missing."); continue; }
    if (!r.reason.trim()) problems.push(label + ": review reason missing.");
    if (c.material && (r.disposition !== (resolved ? "covered" : "unresolved_disclosed")))
      problems.push(label + ": material claim not reconciled.");
    if (r.disposition === "covered" || r.disposition === "unresolved_disclosed") {
      if (!r.answer_quote.trim() || !answer.includes(r.answer_quote))
        problems.push(label + ": quoted answer passage not found in the supplied exact draft.");
    }
    if (r.disposition === "missing" || r.disposition === "misrepresented")
      problems.push(label + ": reader identified a remaining defect.");
  }
  if (review.rows.some(r => !claimMap.has(r.id))) problems.push("Review contains an unknown claim ID.");
  return { status: problems.length ? "incomplete" : "structurally_complete", problems };
}

/** Explicit opt-in binds only unchanged exact source passages. The supplied raw packet is never mutated. */
export function normalizeClaimPacketReferences(raw: unknown) {
  const parsed = claimPacketSchema.safeParse(raw);
  if (!parsed.success) return { status: "invalid_packet" as const, bindings: [], validation: validateClaimPacket(raw) };
  const packet = parsed.data;
  const bindings: { claim_index: number; reference_index: number; status: "exact" | "remapped" | "unresolved"; reason?: string }[] = [];
  for (const [claim_index, claim] of packet.claims.entries()) for (const [reference_index, ref] of claim.evidence.entries()) {
    const result = resolveEvidenceReference(packet.sources, ref);
    if (result.status === "unresolved") bindings.push({ claim_index, reference_index, status: result.status, reason: result.reason });
    else {
      bindings.push({ claim_index, reference_index, status: result.status });
      claim.evidence[reference_index] = { ...result.reference };
    }
  }
  const validation = validateClaimPacket(packet);
  return { status: validation.status === "structurally_complete" && !bindings.some(b => b.status === "unresolved") ? "normalized" as const : "incomplete" as const, packet, bindings, validation };
}
