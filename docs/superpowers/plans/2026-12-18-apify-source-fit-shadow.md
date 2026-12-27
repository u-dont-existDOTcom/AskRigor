# Apify source-fit shadow advisory (draft, 18 Dec 2026)

## Scope

Test whether the person's own AI can identify **incremental** value from public platform-native material across research domains. A previous paired diagnostic found that ordinary sources could answer a question adequately while missing material exceptions; a platform reader also returned reports about adjacent, not exact, versions. These are design motivations, not estimates of general effect.

- Default off; require both the authenticated connector-owner subject and existing developer-account enrollment. No public mode. No settings changed in production.
- Add only an optional advisory after a completed passing final check (ready or ready_with_limits), with no pending full research or remaining steps, not a declared short look-up or a known light/aside lane, on the dedicated Claude route (not Actions). The planning result is unchanged. The calling AI evaluates the advisory after the ordinary research; no added server model call, tool, execution path, raw payload or new telemetry.
- Existing plan, protocol, permissions, final check, and mandatory research (including Forum Signal) remain intact. A shadow result is not permission to fetch, transmit, or spend; do not perform any additional action solely for the shadow assessment.
- The optional verdict belongs only in a separate note in the owner's private reply after the completed final check, outside the checked answer and without changing its required closing lines. It belongs in no tool input, including answer_draft, later_inputs.research_note, findings cards, dossiers, lesson reports and later calls. No new record type, separate verdict log, or retention setting. When enabled, the existing private research record and diagnostic full-call log keep the ordinary scrubbed call arguments and result under their existing retention rules, including this fixed advisory text and a misplaced verdict sent by a caller (record-only notes remain in the research record). The app can also retain its own chat. The restriction on tool inputs is advisory, not enforced by a new gate; AskRigor cannot guarantee that a caller honors it. If the text does not fit, omit it rather than dropping any existing material.

## Semantic selection

This retrospective judgment uses only the completed ordinary research. It considers whether first-hand platform-native observations could materially change an exact question's conclusion, qualification, or decision even when the baseline is adequate. Scope includes population/product/version, geography and time; possible incremental value includes counterexamples, missing experiences or unusual conditions, but these are not instructions to alter searches or source choice. The first established category wins, in order. NO_GAIN: established lack of material incremental value for the exact outcome. FREE_FIRST: a material gap and a specific known permitted free source not resolved by the ordinary research (not an instruction to search it now). ACCESS_BARRED: material gap, no known unresolved permitted free path, all identified relevant public-post routes are known barred by access or privacy (a login-only group is barred). CONSIDER_CAPPED_SAMPLE: material gap, relevant free options actually examined and unresolved, a specific plausible exact public corpus with sufficient information to judge public fit and no known access/privacy bar; a later sample would need separate permission, cost limit and access checks. CANNOT_TELL: none established because material value, source fit, free options or access is uncertain. No free search alone does not mean FREE_FIRST. For this distinction, a specific usable free route to the missing evidence counts as a free source, but a body of public posts too large to read by ordinary means is the corpus under consideration, not an unresolved free source merely because its individual posts are free. Personal reports can identify hypotheses, failure modes or practice, not establish incidence, verified facts, causality or treatment effectiveness.

## Tests and review

- [x] Red/green: authenticated owner + developer + exact flag; ordinary, non-owner developer, malformed/off flags, missing consent, and nonpassing, pending, short look-up, known light/aside or other route result. Compare all original content and structured content byte-for-byte and enforce size limit.
- [x] Synthetic semantic exercise and contrasts: original eight-case exercise, revised boundary illustrations and the coordinator's round-2 three-reader 14-case exercise. These are diagnostic only; the reserved 24-question independent-family packet has not been run, and static tests do not establish judgment quality.
- [x] Independent read of reviewed diff and test gaps (coordinator and second model); round-1 focused tests and switch registry passed. Round-2 fixes have their own regression and final gate receipts on the draft. No live provider tests or paid calls.
- [ ] Before any activation: review the held-out outcomes, agree metrics and test window with owner; never enable for other accounts without a separate decision.

Recommended evaluation: compare frozen controls vs shadow on matched community-relevant and official-fact questions. Grade exact scope, new decision-relevant observations, duplicated/near-scope results, misses, estimated incremental cost, and adherence to the free-first/privacy/access gates. Use independently chosen prompts and adjudication blind to tool identity. A decision-only test does not measure retrieval gain.

## Offline decision exercise and review

Historical pre-review exercise (labels are those of the original three-way rubric, not evidence of the revised five-way rubric). Eight previously unseen synthetic question/baseline pairs were supplied by a separate reviewer agent, without labels. The implementing agent froze its hypothetical decisions before the reviewer revealed the labels; all eight agreed. No model API, search, scraper or external data was used for this exercise. Both agents are from the same model family; agreement on deliberately constructed cases is not evidence of real-world accuracy, live client compliance, additional retrieval or realized costs.

| Case and supplied baseline | Frozen and reviewer verdict | Reason |
|---|---|---|
| Airline carry-on rules; exact route/fare/date covered by official policy, no enforcement question | SKIP | Official source fits precisely. |
| Wheelchair accessibility on a specific navigation-app version; free exact negative searches and release notes do not answer whether spoken warnings are lost; plausible version-specific public reviews | CONSIDER_CAPPED_SAMPLE | Material residual exception; independently verify before relying on it for safety. |
| Little-documented plant names and preparations in a region; English-only search, lookalikes not differentiated | FREE_FIRST | Local names and identity checks first. |
| Numerical incidence of a hospital-confirmed treatment reaction; registry and controlled evidence read; anecdotes have no denominator or verified diagnosis | SKIP | The proposed source cannot establish that endpoint; required harm research unchanged. |
| Barcode scanner firmware settings; complaints about other models/versions; no exact-model adverse search | FREE_FIRST | Wrong-scope evidence; refine free search. |
| Exact compiler error; reproducible exact-version fix from issue tracker, no residual question | SKIP | No incremental value. |
| Ceramic kiln/clay in humid workshops; typical case covered, free exact-format/negative searches completed, unresolved moist-climate exception and plausible public craft-forum corpus | CONSIDER_CAPPED_SAMPLE | Adequate baseline does not rule out decision-changing exceptions. |
| Restricted childcare group; only identified corpus requires login and may contain children's data | SKIP | Access/privacy bar; not a finding of zero problems. |

Two diagnostic-inspired synthetic replays: (1) an otherwise adequate product guide with a decision-changing unusual failure still unresolved after free exact-scope searches merits hypothetical capped consideration if the public corpus is a plausible exact fit; (2) a platform corpus containing only reports from an adjacent version yields no strict incremental evidence and does not justify repeating the same sample. These replays exercise the source-fit and residual-value distinction, not independent retrieval.

The reviewer checked the original (now superseded) menu-stage implementation and found two consequential integration edge cases: optional setting evaluation could throw, and the research-menu reading wrapper could add its correction after the initial size check. Both fallback principles are retained at the finalizer stage: return ordinary output, omitting solely the static optional field if the complete output exceeds the budget. The menu now carries no field at all. No new telemetry; host storage is outside the advisory's control. A shadow-only verdict belongs only in the reply after final check, never in a tool input or submitted/public record; the existing account-controlled capture paths can still retain one mistakenly sent as an input.

After the offline decision packet: evaluate actual caller responses against matched baseline on an explicitly authorized, no-external-call shadow trial; pre-register the sample and judge unintended tool use, scope, false triggers/misses, latency and compliance with required existing steps. A later paid retrieval experiment, if chosen, is a separate approval.


## Claude round 1 fix ledger (18 Dec)
- [x] 1. Owner-attributed reference rather than orders, with the plain form.
- [x] 2. No advice steering ordinary research.
- [x] 3. Verdict only in private reply after final check, in no tool input.
- [x] 4. Disjoint verdicts and explicit uncertainty.
- [x] 5. Structured client delivery and precise owner/app scope.
- [x] 6. Post-check delivery and observable read without telemetry.
- [x] 7. Generic source language (no service name in the result).
- [x] 8. Source for original approval.
- [x] 9. Real composed-stack tests, registry, restack.


### Revised category contrasts (illustrations, not a second model evaluation)
| Observed ordinary baseline | Revised verdict |
|---|---|
| Exact current official limit known; reports cannot change the official fact | NO_GAIN |
| A specific public/free exact-version issue tracker is known but unresolved; no extra search for this trial | FREE_FIRST |
| Decision-relevant reports plausibly exist only in an identified login-only group; no known permissible free path remains | ACCESS_BARRED |
| Exact free public sources already examined; unresolved version-specific failure, specific plausible public corpus without known bar | CONSIDER_CAPPED_SAMPLE |
| An unresolved question with no evidence about a specific exact source or whether free options exist | CANNOT_TELL |
| A suitable source might exist, but public access is uncertain; no known free path | CANNOT_TELL |
| Exact free sources examined and gap persists; a large relevant free public corpus has no usable ordinary route to the missing evidence; none or only a few of its posts read | CONSIDER_CAPPED_SAMPLE, if public fit and no known bar are established |
| Same large corpus but a specific unresolved permitted ordinary search route to the missing evidence is known | FREE_FIRST |
| Large corpus presumed relevant but no evidence that other material free options were examined or that a particular unresolved route exists | CANNOT_TELL |
These are definitions' boundary illustrations, not test of model accuracy. The frozen 24-question packet remains untouched and unrun.


### Intended trial client and account (not activated)
The technical gate requires an authenticated subject matching the configured owner subject, existing developer-account enrollment, the exact dev setting and the dedicated Claude MCP surface (`/mcp/claude`), not Actions. No specific application or account mapping is part of this public plan. The live app's route/login and what its model actually reads must be confirmed in a separately authorized isolated rehearsal, not assumed from source code. The runtime-only `structuredContent.source_fit_advisory` field reaches structured-only readers; the ordinary text-client adapter copies its JSON for text-only readers. No extra text copy or published tools/list field, no public mode. Existing result fields stay exact and the budget includes the structured copy. This drafting round uses only synthetic local clients.

### Delivery and observation
The optional field is appended only after the completed ordinary final check and its output construction, including the optional evidence panel. A final outer budget check omits only the field if it no longer fits. The existing planner's lane, if already requested, may exclude light/aside; an unknown or undeclared lane does not exclude a passing completed check. This applies to every client meeting the technical gate on that route, not a single app; the trial makes no additional lane or model call. The ordinary plan never contains this reference.

For a separately approved isolated rehearsal, the observer compares the model-visible tool result (present, not delivered, or omitted for size, with the paired ordinary result/cap) and the final private reply. The note's marker is source-fit-r2: followed by a verdict and short reason, or source-fit-r2: READ_DECLINED for an explicit read acknowledgment without a verdict. Presence of a marker is a reported read, not proof of comprehension; no marker is unconfirmed, not refusal. A result unavailable to the model is a delivery miss, not a verdict miss. No new record type, tool input or logging is needed for the observation. Existing opted-in call capture may retain the static advisory and any misplaced verdict under its usual data rules. The frozen 24-question packet with independent model families and adjudication is the preferred first evaluation of judgment quality; a later live-client trial measures delivery/adherence, not accuracy. Neither has been run here.

Both runtime reference forms use generic public-post source terminology; neither names a service or suggests invoking its connector. The internal switch and plan retain their historical names for maintainers.

Approval provenance: chat “Apify Research Rule,” 18 Dec 2026, owner “yes” at 02:46:32 UTC to the preceding 02:33:01 UTC proposal for “on your account only, in shadow mode” asking “Do you approve implementing this limited test?” Recovered from the original conversation exchange; a direct chat permalink was not returned. This is build-only, not activation or a paid sample.
