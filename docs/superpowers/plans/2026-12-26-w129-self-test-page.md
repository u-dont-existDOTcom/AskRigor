# W129 — approved self-test guide, answer ending and eligibility

Owner decision 585a (26 December 2026), exact approved page including the example table, 21 numbered notes, and the complete safety exclusions. Source-only draft stacked on #846 at `9eeadb5c0ea0714ac587ba768fd852cd30a265f1`. No release, live switch, provider call, charge or package change. HRP candidate **20.6.63**: the starting version is 20.6.60; another draft (#829) has already taken 20.6.62. Universal unchanged.

## Attack before implementation

1. **Reader starts in an answer, skips the exclusions.** A page link cannot be the safety gate. Keep the original short first look only for low-risk questions that fit the whole page: steady problem, unchanged health/treatments, measurable result, known fast onset and offset, and none of the exclusions. In the answer include the existing stop rule, with an immediate stop and appropriate help for worsening, worrying effects or treatment/health changes. No link inviting a test where these conditions are not established.
2. **Answer offers a test for a remedy that the guide excludes.** Prescribed medicine, injections/procedures, possible harm from stopping/skipping/switching, new/worsening/unexplained illness, uncertain need for care, or safety not confirmed with a pharmacist/doctor when someone has a medical condition or takes medicine: no self-test recommendation or invitation link. Existing severe-illness, pregnancy, frailty, child and irreversible-harm exclusions remain. A slow, cumulative/preventive aim cannot be assessed by short on/off periods; give a single line explaining that rather than a test or link. Treat unknown onset/offset as ineligible, not as evidence of rapid action. These are semantic criteria for the answering AI, not keyword checks.
3. **A visitor reads the page alone.** The approved example is an example, not a prescription; approved warnings contain the gate. Do not change a word, truncate a note, or link straight to Steps. Use visible headings, a distinct readable exclusion section before the steps, a real table that fits at 375 px, and anchor each citation occurrence to the note and back. Ordinary links enter at the top.
4. **The ending grows longer.** Preserve the existing four short components, append exactly the one approved sentence in English or its faithful translation in the reader's language, link label translated; target remains the English guide. No second explanation, no extra full trial recipe, no shorthand. For slow aims just the reason, not a test.
5. **The link line appears twice.** Put it in the canonical TestItYourselfEnding only, after the existing first-look ending and once in the draft before checking. Check for any other existing instruction that asks for a self-test and have it refer to that rule, not repeat the link. Declared proposed_tests applies to eligible offers only; do not add a mandatory final-check blocker or new tool fields. Distinguish mechanical exact-text tests from unmeasured model compliance.

## Build checkpoints

- [x] Page and discovery: existing site frame, exact approved content and source hrefs, note jumps and back links, responsive table, contextual links at Home, How to research and Support where people look for evidence and sharing results. Update site serving/validation/route documentation and public review checklist. Preserve prior content except explicit link additions.
- [x] Answer line: one approved sentence, reader language, English target, one occurrence, no shorthand in visible guidance. Protocol revision record; exact fixtures/unchanged checks where necessary.
- [x] Eligibility: align canonical design, exclusions and ending with the approved page; keep existing higher-risk exclusions. Test structural and case contract including slow aims and duplicate prevention. No new safety classification or model call.
- [x] Hosted static captures at 375 and 1280; reviewed nine JPEGs and confirmed manifest hashes, including the full mobile table.
- Final hosted deterministic and PostgreSQL check conclusions are recorded on the draft for the clean final head; external link/behavior verification limitations are reported separately.

The page's words, source notes, table and steps are locked; no changes without a DISAGREE first. Current outcome is source candidate: owner has approved the page text, not authorized release.

## F19 takeover

At 20256de3c, independently compared the approved source with the checked-in fixture (identical bytes) and page: 71 visible content blocks, 10 external link occurrences, 27 reference/return pairs all match. No page wording change. The previous hosted capture confused the vertical scrollbar with horizontal overflow; measure against client width, verify table edges, and retain both viewport widths as hosted review pictures. The pre-build rule attack is recorded in the draft discussion.

The standalone picture job could not start; reuse the already functioning pull-request workflow with the isolated static capture, then remove the capture code before final verification. No new package or service.

The capture step completed successfully in hosted run 51925503398, job 160542446728, using the static site and loopback-only network. The temporary capture step and script are removed from the source candidate; final checks must run on the clean head. Picture inspection and final test conclusions are recorded in the draft discussion, not inferred from the capture step alone.

The review-only pictures are preserved at commit a3b430db45cc95f02bd37f5a8682369c4884e75f. All nine JPEGs match their hosted manifests. At 375 CSS pixels the document and content viewport are 360 px, the table spans x=16–344, and the complete table is in the viewport (y=72–326). At 1280 CSS pixels, the document and viewport are 1265 px, table x=266–999. Both show the distinct safety section before Steps. The separate mobile table capture corrected a crop that had missed the top of its header. No changes to the approved words or layout were needed. The picture files and temporary capture code are absent from the final source diff.

Outcome, 29 Dec 2026: the tested static guide went live with #861. The first-look link is available only in the existing eligible first-look path.
