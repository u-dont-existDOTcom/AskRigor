# Question-specific protocol delivery

A fixed combined instruction packet is a poor control for a research assistant that can select modules. A run needs the rules that govern its current work, including mandatory safety and evidence checks. A lookup should not acquire treatment advice just because that advice appears in the same source file.

- [x] Use one delivery index for explicit protocol loads, registration, delayed plans and coverage checks. Keep the canonical XML, exact byte ranges, revision history, and explicit full-file requests intact.
- [x] Show clients how to select by meaning at each step, including safety and scope changes. Exercise the real tool handler with unrelated, mixed, and safety-sensitive questions. Test stale receipts, pagination and held-core behavior.
- [x] Compare fresh difficult evidence packets against a plain baseline. Use the same questions and evidence. Keep all retrieval disabled. Record the delivered bytes and separately count fixes and regressions.

This is a delivery change. Model selection is semantic. The server can check a declared selection and the bytes it supplied. It cannot infer the user's intent from a list of words or prove the client applied the text. The comparison measures answer quality under the selected instructions, not all research operations or clinical safety. Review the change to automatic delivery before release.

## What the comparison measured

All 18 new cases had fixed evidence, four integer answers and a scoring key checked independently before model calls. Twelve involved evidence reconstruction, quantitative inference or evaluation of a research system. Six tested interpretation. A separate reader chose rules from the server's index and rule directory without the keys. Each model got the same selection for a given case. The only difference in each pair of answer prompts was the exact XML returned by the draft server. No Atlas or web retrieval was available. The answer prompts and the served bytes replayed with matching hashes.

The initial HRP request returned 355 bytes and the Universal request 2,180. The median instruction text including selected rules was 5,808 bytes across 18 distinct packets, with a range of 4,506 to 7,808. The previous combined starter was 69,865 bytes. These counts exclude discovery. Asking for all the indexes and directories anew is expensive. Reuse the current index and ask for individual sections' rule names when needed.

| Model | Plain fields out of 72 | Selected fields out of 72 | Corrected | Lost | Fully correct cases, plain to selected |
| --- | ---: | ---: | ---: | ---: | ---: |
| GPT-6.2 Sol | 69 | 72 | 3 | 0 | 16 to 18 |
| GPT-6.3 Astra | 69 | 63 | 0 | 6 | 16 to 14 |
| GPT-6 Luna | 16 | 19 | 4 | 1 | 2 to 3 |
| DeepSeek V4.1 Flash | 48 | 52 | 4 | 0 | 12 to 13 |
| Qwen 4 35B A3B | 32 | 36 | 4 | 0 | 8 to 9 |

The GPT comparison used fresh isolated sessions after the first batch showed unrelated setup instructions. A pair with a tool event was replaced in both conditions. The two hosted models each used the same provider in both conditions, a 12,288-token limit and low reasoning effort. Empty and truncated answers counted as misses. In each hosted model the gain came from finishing one extra problem. Both arms answered those two problems correctly in a separate replay with a 32,768-token limit. Qwen also finished below the original limit in that replay, so run variation matters. Turning reasoning off in a separate diagnostic left neither model above 14 of 72.

## Release considerations

The server can verify what it sent. A signed starting rule cannot establish that the model chose every applicable safeguard. In a separate selection check, some clients missed one protocol's health safeguards or the AI evaluation check. A full batch and one question at a time also had different completion rates. A model that answers correctly with modules chosen by another reader cannot be assumed to choose those modules reliably. Check selection and delivery separately before deploying. Keep the existing release live pending review.

The 18 questions are the paired observations. Four answers from one question are related. These single runs do not establish a consistent advantage or measure end-to-end research quality.

## Follow-up on selection and individual rules

- [x] Let a client declare needs once. Resolve both protocols, give exact loads, keep plans separate from proof of delivery and test failures.
- [x] Check the previously missed combinations and new questions against actual server replies. Include a client that previously missed a safeguard.
- [x] Measure individual rules on fresh open answers with source choice, a fixed-evidence check and blind review. Keep Atlas out.

A missed declaration, an incomplete load and a poor answer are three different failures. Test them separately. Preserve direct named requests and receipt provenance. Compare the same model with and without each rule, and report any disagreement between judges and any loss in answer quality. Keep private test materials out of the public tree.

### What the planner does

On the MCP surface call load_protocol with section "select" for the short guide. Declare needs and exact names once, for example "select,@ai,@validation". Follow each returned load and its pages. Hold the core separately. "select,@none" gives an empty list when nothing further applies. At a signed coverage check, split returned sections on commas and supply individual names. A plan has no XML or signed ranges. The second protocol is never credited on the strength of the first.

Explicitly requesting a rule that exists in both protocols still requires its protocol. Later exact requests and scope changes are supported. A client can skip a step or misunderstand intent. Existing safety sections still include their mandatory subchecks and can be substantial. Narrow requests do not replace these sections where required.

### Selection probes

A model read the short guide and one question at a time, with no tools. The harness executed its declarations through the MCP handler and checked every page and scope hash. A pass required the specified controls and no unwarranted health or safety sections. This threshold allows other superfluous names. It does not prove the model itself called each tool or applied every rule.

The first 16 prompts found a missed injury comparison and confusion between missing records and absent harm. On these 16 the initial guide yielded 15 passes for Sol and 11 for Luna. The revision distinguishes human safety, injury risk, calculations and missing group sizes. It keeps the previous safety declaration as an alias. Replays passed 16 and 15 respectively. On 12 new prompts both passed the stated minimum. Luna still asked for an AI performance rule while alphabetizing headings, and Sol requested some extra rate checks. This small diagnostic cannot certify relevance or clinical safety.

### Signed follow-through

When a signed Gemini run includes a plan receipt, the final coverage diagnostic takes required names from the server's resolved plan as well as the client's final list. Omitting the second list at the last step cannot clear a missing-page note. The plan has no byte ranges and conveys no credit by itself. The existing diagnostic stays advisory. This does not establish compliance for a missing receipt or for a client that never asked for the plan.

### Individual rule test

Thirty new fictional decisions let Sol open three of six documents by title before answering. Each topic had six questions and two candidate rules. The five conditions were plain, each rule alone, both rules, and both only during writing with exactly the plain run's documents. The writer saw only its assigned XML, brief and opened records. No Atlas, web, command or other tools. Two blinded model judges checked the answers against a fixed eight-point key. They agreed on 1,152 of 1,200 binary assessments. They disagreed most on whether published delivery rates supported projections despite absent trial group totals. The scores below retain both judgments.

Sol scored 183/240 plain, 198 with two rules during both steps, and 186.5 with the same sources as plain. In the comparison of both rules with plain, 14 questions gained points, seven lost points and nine tied. All designated key documents were opened on 23 questions with no rules and on 26 with both rules. Identical writing prompts occurred for 19 questions across the two conditions using both rules and eight of those pairs still scored differently. Usefulness was almost at ceiling and none of the 150 answers triggered the specified worst error. This test measures completeness more readily than practical harm or benefit.

| HRP rule | Solo change from plain, out of 48 | Change when added to the other rule |
| --- | ---: | ---: |
| CitationChainAudit | +0.5 | +2 |
| DuplicateAndDataLineageAudit | −0.5 | +1 |
| CountsNeedTheirGroupSizes | −1 | +3 |
| AbsoluteImpact | −0.5 | +3.5 |
| AllEventsBeforeRelatednessFiltering | +4.5 | +4 |
| PostDiscontinuationAndAttritionCapture | 0 | −0.5 |
| InferentialContrastBeforeInterpretation | −0.5 | +1.5 |
| ComponentBundleProgramCongruence | +4 | +6 |
| AIPerformanceClaims | +1.5 | +3 |
| BottomLineEvenWhenUncertain | −1.5 | 0 |

The all-events check gained points on five of six questions. The component check's solo advantage depended on one question about a theatre-wide policy. Removing that question changes the solo difference from +4 to −1.5. The adverse-event checks were tested on service and follow-up problems by analogy. Do not change clinical guidance or drop rules based on these six-case comparisons. Carry the measure of source choice into future evaluations and use unseen tasks for confirmation.

The same revised selection probes run on two hosted clients gave 26 of 28 minimum passes for each. In a secondary blind check for clearly unrelated declarations, Sol passed 28, DeepSeek 26, Qwen 24 and Luna 21. The review allowed plausible borderline choices and did not assess every clause of the XML. This does not authorize a release.

## Practical intent and actual client adoption (owner follow-up)

- [ ] Evaluate fresh evidence-backed decisions, research-only questions and mixed requests, including genuinely urgent and nonurgent cases. Sol only for answers, no Atlas, no paid API calls. Freeze materials and score for intent, factual support, feasible action, proportionality and under- or over-escalation separately.
- [ ] Reuse the existing primary-task, clinical action-map, patient-specific intervention, and precaution tradeoff rules. Add explicit scoped declarations; test that these resolve across the actual server without dropping mandatory clinical checks or loading clinical modules for ordinary nonmedical decisions. Compare with plain Sol and prior selection guidance.
- [ ] Update MCP startup and installed skill guidance to execute the joint plan, reassess when scope changes, preserve access, source, forum, finalization and safety requirements. No automatic expansion into irrelevant advice for research-only questions.
- [ ] Trace the controlled Custom GPT/Hermes full-policy input contract separately. Do not weaken its validated v1 integrity contract. A follow-on versioned selective contract needs both worker and server verification.
- [ ] Verify draft against real registered handler and updated client instructions; distinguish test deployment, released backend and installed client. Keep production unchanged pending explicit owner approval of reduced automatic context and consequential advice changes.

This follow-up tests whether practical usefulness improves without equating blanket referrals with safety or skipping genuinely time-sensitive care. Real-life tasks span both kinds of intent; fixed public-source packets allow equal access and independent replay, but are not an open-web or live clinical validation.

### Integration state

- The common MCP `load_protocol` handler serves the selector on ChatGPT, Claude, Gemini and the gated lean endpoint. The installed skill now requests a joint plan and its pages before use, and reselects when the task changes. The bounded startup handoff points to the scope guide without duplicating the larger guide into the result-size budget.
- `@decision` resolves PrimaryTaskFirst and ModuleBudget. `@clinical` adds the existing clinical action-map and patient-specific intervention gates, and implies @decision and @health. `@precaution` resolves PrecautionaryAdviceTradeoff. These are declarations based on the actual task, not symptom-keyword matching. A direct clinical declaration expands its local dependencies too, but use the joint plan to get both protocols. Material later precautionary advice can trigger selection at drafting. All pre-existing research triggers remain.
- The signed Gemini receipt regression verifies both an unfinished clinical selection and retrieval of all selected pages. These notes are advisory and cannot prove that the reader chose every applicable rule or used the result.
- Controlled Custom GPT and Hermes v1 policy packets still transport the full documents. Preserve their versioned integrity contract; [#761](https://github.com/u-dont-existDOTcom/AskRigor/issues/761) tracks the separate server/worker/product integration and acceptance. Legacy full-protocol Actions retrieval is unchanged.
- Local focused suite: 106 tests passed in 7 files, plus the new signed clinical coverage regression. No production or installed-client change has been made. Release must recheck current main, overlapping lanes, full verification, actual client package and scope of owner approval.
