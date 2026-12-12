# W49: the study audit's own limits reach the final check (bug reports 103, 119, 134)

Status on 12 Dec 2026 (UTC). Owner answer 507a is built in the draft. Merge and release are pending.
Release still needs the owner's approval because the notes and panel change what people see.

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
3. **The audit result.** The text and `audit_limits_guidance` name the areas with limits, areas left unclear
   and programs the paper did not describe. The AI explains the most important problems beside the result,
   with more detail for a study central to the answer. For every other marked area it gives AskRigor a short
   reason in the answer's language. On Gemini the study audit's sentence is unchanged from before: the answer says
   each marked area beside the result, or why it does not bear on it. Gemini's final check cannot take reasons and
   has no panel for them.
4. **The final check and panel.** Use one `later_inputs.audit_limits` entry for each marked area of a cited key
   study. Give the source id from `key_sources` (up to 300 characters) and one of the 13 area names.
   - A `quote` copies up to 1,000 characters from the draft. The check matches whole words and numbers in visible
     text, including link labels. The AI decides which area the words address.
   - A `reason` explains why the area does not affect the result. It must be nonempty text after trimming, up to
     160 Unicode code points. This allows a short sentence in any script. AskRigor checks only its form.
   - Each marked key study gets one limit naming all its areas. The limit states only what the audit marked; the
     guidance stays in the audit's result and the note. Under a passing answer, the existing panel also
     shows the AI's own reasons, grouped by study and labelled as unchecked. They travel in the result field
     `audit_limit_reasons`. The meaning judge keeps its existing inputs. AskRigor does not store the reasons.
   - A cited study's note names the areas with neither a shown quote nor a usable reason. Bad entries get
     declaration notes. Both fields in one entry, or neither, make the entry unusable. A well-formed entry for an
     unmarked area adds nothing. The check keeps the first 60 usable entries. Areas left without an entry stay
     in the note, including when the cited studies have more than 60 marks. These notes add no steps or rounds.
5. **The figures check's order.** The figures map uses `receiptOrder(receipt)`, so the latest-issued audit's check is
   used whatever order the receipts are passed in.
6. **Funding.** Draft #631 (the funder rule) gives each key source its own funding declaration and block. This build
   treats `funding_conflicts_and_analytic_control` like any other area. Whichever of the two merges second decides
   whether that area's note duplicates the funder rule's.

## Not done

- Rule text of any kind: neither `protocols/HRP_Full.xml` nor `protocols/Universal_Instructions.xml` changes. The new
  sentences name the audit's own areas and ask the AI to account for them; they never say what blinding, units, delivery or
  any area requires. What an audit should conclude about those is an open owner question.
- A blocking check (owner answers 193a, 195a and 217b): every new finding is a note or a limit.
- Review audits, Gemini's final check (`gemini-final-check.ts`), the findings card and the Atlas.
- The external-evidence audit route, and any change to what the audit asks.
- Any tool-list change: the new input is a later input, and `tests/fixtures/frozen-tool-lists/*.json` stay
  byte-identical.

## Changed in GPT's fix round (12 Dec 2026)

GPT reviewed the draft (owner decision 502b) and made one fix round, commit `70d31b41`. The following records that earlier round:

- Design point 4, the lookup: a study's marks, and its figures check, come from the latest-issued audit of the paper
  across every identifier that receipts tie together (its DOI, PMID and PMCID, and a page that is one paper's alone),
  not from the key source's own id and then a PubMed record's DOI.
- Design point 4, the quotes: an entry's quote is matched as whole words and numbers in the text the reader sees, link
  labels included; a link's hidden address no longer counts.
- Design point 3: the audit result gives its sentence in the structured result too (`audit_limits_guidance`), and says
  what to do when the cited studies have more than 60 marked areas in total (any 60 entries, the rest in the answer);
  the final check's note says the same when that happens.
- The receipt: a marked study audit whose claims would not fit 2,048 characters once the page address is left out is
  signed with its claim list compressed (`!` and base64url text in place of the readable claims).
- The reporting rule was still open in that round. Owner answer 507a settled it on 12 Dec 2026.

## Changed after Claude's review of the fix round (12 Dec 2026)

- The quotes: a link in an entry's quote counts by its label, as `quoteLocator` compares a quote by its text, and a
  link's edges are word boundaries too, so a sentence copied exactly with its study's link, or a quote ending where a
  citation link is glued to its last word, is found. Words only in a link's address are still refused.
- Design point 3: the audit result no longer says what to do past 60 marked areas; only the final check's note says
  it, when the cited studies have more than 60 marked areas in total.

## Drafts it overlaps

Draft #631 (the funder rule) changes the same key-source loop, `limits`, the material-limits filter and later inputs.
Drafts #589, #587, #651, #654, #660, #661, #662, #530 and #566 change nearby lines. The gate's new code is one block
that calls the new module (after the source-reading block), plus one line in the loop over verified receipts and one
declaration beside the figures map, so either can merge first. None of their features is edited.

## Counts

Measured at the end of the build, 10 Dec 2026 (UTC).

The receipt-size test's large but realistic study-audit receipt (all 13 areas marked, `pnd` both, a 100-character DOI
as id and doi, a PMID and a PMCID, an AI's-copy host, 20 `figv` values and 3 `imp` values of 40 characters) is 884
characters, within the 2,048 limit. No existing test pinning a study-audit receipt's exact claims changed.

Limits and notes this build adds to each invented case of `tests/finalize-audit-limits.test.ts`, against the same call
with receipts signed as before it:

| Case | Limits | Notes |
|---|---|---|
| 119, scent: blinding unclear, comparison group limited, no words on either | 1 (both areas) | 1 (the study and both areas) |
| 119, repaired: words beside the result and two entries | 1 | 0 |
| 103, fixed dose: three cited trials, intervention limited | 3 | 3 |
| 103, negative control: intervention adequate | 0 | 0 |
| 134, generic program with "program not described" | 1 | 1 (intervention area) |
| 134, "placebo-controlled" against a differing dummy cream | 1 | 1 (both areas) |
| Japanese school study, quote matched exactly | 1 | 0 |
| Japanese school study, one character changed | 1 | 2 (copy exactly; the area still owed) |
| Every area adequate or not applicable | 0 | 0 |
| Receipt from before this build | 0 | 0 |
| Review audit | 0 | 0 |
| A key source the draft does not cite, beside one it cites | 2 | 1 (the cited one's) |
| An entry for an area not owed | 1 | 0 |
| An entry naming a source not in key_sources | 1 | 2 (declaration; the area owed) |
| A malformed entry (unknown area) beside a good one | 1 | 2 (the entry dropped alone) |
| `audit_limits` not a list | 1 | 2 (dropped alone; the area owed) |
| Two audits passed in reverse issue order | 1 | 1 (the later-issued marks) |
| With and without the build, with a findings card | 1 | 1 |

In every case `next_steps`, `next_step_kinds`, the round and the findings card's status are the same with and without
the build. Besides limits and notes, only what is made of them differs: the finalization receipt's count of limits, and
the carried state's record of the notes the turn has given. A key source the draft does not cite only occurs in a check
already held back for its link (rule 1), so its limit stands in a check that is not ready either way.
