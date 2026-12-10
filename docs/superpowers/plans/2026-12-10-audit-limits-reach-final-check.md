# W49: the study audit's own limits reach the final check (bug reports 103, 119, 134)

Status: built on a local branch, 10 Dec 2026 (UTC), not merged, not released. The release needs the owner's yes,
because it changes what people see (the panel's limits and the notes).

## The cause

AskRigor's study audit (`validate_study_method_audit`, `apps/research-mcp/src/actions/study-method-audit.ts`) makes the
AI mark 13 areas of a study, each `adequate`, `limitation_identified`, `unclear` or `not_applicable`, with source blocks.
The signed `study_audit` research receipt (`apps/research-mcp/src/register-tools.ts`, `openFullTextResearchReceipt`,
L5397-5485 on main `578cc6fd`) carries none of these marks: only the source's identifiers, its handle, the audit status
and the figures check (`studyFigureClaims`). So `finalize_research` never sees what the audit found. Meanwhile the
reading-depth check (`research-finalization-gate.ts`, the source-reading block, L3509-3623) requires the answer to say
"full text read, methods audited by AskRigor" beside an audited study, and nothing asks what the audit found. Three bug
reports (#103 of 29 Nov, #119 of 2 Dec, #134 of 10 Dec) describe answers where a study's label stood in for what its
methods show; two of them (#103, #119) say the audit had recorded the limit.

A second, smaller cause found on the way: the figures check keeps each study's latest audit by
`typeof claims.t === "number" ? claims.t : 0` (gate L3228). A verified receipt's claims are strings, so that is never a
number, every audit's order is 0, and the last audit passed wins, not the last issued.

## The design

This build carries the marks the AI's own audit already records to the final check. It adds no rule text, no blocking
check and no tool-list change.

1. **Codes and labels** (`apps/research-mcp/src/audit-limits.ts`). A frozen map from each audit area to a short code
   (`src`, `reg`, `pop`, `int`, `cmp`, `alb`, `den`, `out`, `res`, `harm`, `fund`, `data`, `rep`), never reused, and
   a fixed plain-English label for each area, which the panel shows. `auditLimitMarks` reads the audit receipt the
   validator returns: `limited` (areas marked `limitation_identified`), `unclear` (areas marked `unclear`) and
   `undescribed` (`intervention`, `comparator` or both, when that program's `components` include the exact literal
   `program not described`, the audit's own server-owned value). Lists keep the areas' fixed order.
2. **The receipt signs them.** A `study_audit` receipt adds `lim` and `unc` (lists of codes, always present, `+` when
   empty) and `pnd` (`int` and/or `cmp`, only when not empty), read from `output.audit_receipt`. The fresh validation and
   the repository-reuse route both go through `openFullTextResearchReceipt`, so both sign them. Review audits, full
   readings, leads and route failures are unchanged. A receipt without `lim` is one from before this build; it decodes to
   nothing and changes nothing. Unknown codes are ignored.
3. **The audit result says it once.** A study audit whose receipt has any `lim`, `unc` or `pnd` adds one sentence, built
   from the receipt it just signed: the areas with limits, the areas it could not establish from the paper, the program
   the paper does not describe, and the ask to say each beside the result that rests on it (or why it does not bear on
   it) and give `later_inputs.audit_limits` an entry `{source, area, quote}` for each. On Gemini, whose catalog has no
   final check, it stops after "or say why it does not bear on that result."
4. **The final check.** `later_inputs.audit_limits`: a strict list of at most 60 `{source, area, quote}` (source at most
   300 characters, area one of the 13 area names, quote at most 1,000 characters copied from `answer_draft`). The check
   keeps each study's marks from its latest-issued audit (`receiptOrder`), per normalized identifier, and looks each key
   source up as the figures check does (its own id, then a PubMed record's DOI). Owed areas are the limited and unclear
   ones, plus `intervention_program_and_fidelity` for `pnd` `int` and `comparator_program_and_competence` for `cmp`.
   - Every key source with owed areas gets one limit, naming the study as other key-source limits do:
     "AskRigor's method audit of <name> in this research recorded limits in: <labels>. It could not establish from the
     paper: <labels>. The paper does not describe <the treatment given / the comparison given>." Empty parts are left
     out.
   - A key source the draft cites gets notes: one per study listing its owed areas with no entry whose quote the draft
     shows; one for each owed area's entry whose quote the draft does not show (copy it exactly or leave it out); and a
     declaration note for an entry naming a source `key_sources` does not list. An entry for an area that is not owed is
     accepted with no note. Quotes are matched exactly, as the check's other declared quotes are, with no tie to the
     paragraph citing the study (the final check dropped that for reading words on 5 Nov 2026).
   - None of it calls `addBlockingStep`, adds a next step or counts a round. Whether the words say the limit is the
     model's declaration; the meaning judge is asked nothing new.
5. **The figures check's order.** The figures map uses `receiptOrder(receipt)`, so the latest-issued audit's check is
   used whatever order the receipts are passed in.
6. **Funding.** Draft #631 (the funder rule) gives each key source its own funding declaration and block. This build
   treats `funding_conflicts_and_analytic_control` like any other area. Whichever of the two merges second decides
   whether that area's note duplicates the funder rule's.

## Not done

- Rule text of any kind: neither `protocols/HRP_Full.xml` nor `protocols/Universal_Instructions.xml` changes. The new
  sentences name the audit's own areas and ask the answer to say them; they never say what blinding, units, delivery or
  any area requires. What an audit should conclude about those is an open owner question.
- A blocking check (owner answers 193a, 195a and 217b): every new finding is a note or a limit.
- Review audits, Gemini's final check (`gemini-final-check.ts`), the findings card and the Atlas.
- The external-evidence audit route, and any change to what the audit asks.
- Any tool-list change: the new input is a later input, and `tests/fixtures/frozen-tool-lists/*.json` stay
  byte-identical.

## Drafts it overlaps

Draft #631 (the funder rule) changes the same key-source loop, `limits`, the material-limits filter and later inputs.
Drafts #589, #587, #651, #654, #660, #661, #662, #530 and #566 change nearby lines. The gate's new code is one block
that calls the new module (after the source-reading block), plus one line in the loop over verified receipts and one
declaration beside the figures map, so either can merge first. None of their features is edited.

## Counts

Filled in at the end of the build (point 7).
