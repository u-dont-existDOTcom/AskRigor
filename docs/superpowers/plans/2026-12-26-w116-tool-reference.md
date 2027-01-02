# W116 — tool reference text and understandable inputs

Base: accepted #830, `eed8926ac148b2f809e7b0697515bcc9d72e9062`. Source: #666, `ff1a3851f7b8d433c8a78260393f8f425589f869`. Draft only; no release, provider call, package addition, or account/configuration change.

## Checklist
- [x] Inventory ordinary, Claude, short and Gemini lists; compare exact current and #666 strings with the proposed strings, including where each removed requirement remains available before the relevant action.
- [x] Explain actual opaque input fields and their boundaries; retain old field names, accepted values and signature checking. Prefer informative descriptions over changing signed wire values. Never promise privacy properties not established by the encoding.
- [x] Resolve each waiting row on its existing evidence; leave unsettled feature switches off.
- [x] Implement account-scoped comparison, default off, with today's list bytes and versions preserved for every other account; preserve old clients and report the list version appropriate to the surface.
- [ ] Hosted synthetic tests for each surface, switch isolation, old input/receipt compatibility, truthful consent and refusal text, and saved-run failure signals; full hosted verification.
- [ ] Review and attack; report remaining questions and exact generated versions. Real-app comparisons and refresh need the owner's later decision.

The aim is plain, true reference text, not any attempt to influence an app's safety decision. A tool description may still state a requirement when the runtime cannot give it at the right moment. No real app interaction or safety-check experiment in this draft.

## A1. Catalogs and the origin of each changed line

The exact public lists from the accepted revision and the actual #666 before/after lists were read. The 17 changed description paths of #666 match today's retained ordinary and Claude descriptions exactly before the rewrite; Gemini had no #666 change and the short list did not exist in that draft. The current runtime has evolved underneath these retained schemas. The candidate is a **projection of the actual SDK tools/list**, not another runtime schema or a replacement for today's frozen files. Exact per-surface three-column tables:

- [Ordinary](w116-tool-reference/mcp.md)
- [Claude](w116-tool-reference/claude.md)
- [Short](w116-tool-reference/lean.md)
- [Gemini](w116-tool-reference/gemini.md) (final-check-on fixture; off is also tested)

No omitted order rests solely on the separate, off-by-default plain-guidance result switch. The following is the release attack plan; each row states the mechanism and observable comparison signal. Saved run comparisons are later owner work, not a claim of improvement here.

| #666 / short-list change | Where it remains available before the action or what was kept | What could worsen; saved-run signal |
|---|---|---|
| Atlas lookup first | Standard and short descriptions explicitly retain first lookup, same target, receipt and relation declarations. | First research call precedes Atlas lookup; missing atlas_lookup or entries in atlas_reuse; final-check refusal. |
| First-choice forum/Reddit | Both selection descriptions keep first-choice priority, read refusal and deidentified terms. | Other search used first, missed threads; attempted access after refusal; fewer recorded firsthand reads. |
| Treatment landscape | Describes check before a broad deep answer, receipt round coverage and provisional first pass. | Broad comparison without a coverage call or falsely final first pass. |
| Scout rediscovery | Follow-up after comment audit, short public leads, same target, no commenter details; pending token goes by itself. | No subsequent scout of named leads, wrong target or submitted commenter data. |
| Timed video claims | Public URL only; claims are what speaker says, checked independently and cited by time. | Claim quoted without timestamp, no corroborating source; extra text sent. |
| Final community and harm caveats | Check requirements retain exact caveats; the result states required caveats for the status. | Missing community rationale or unscreened-harm caveat; nonpassing check. |
| Final check timing, follow steps, limits | Short description says check exact draft before answering, not_ready lists required steps, unchecked line when not passed; full description retains every result state and lines; the runtime still refuses and returns next steps, limits and status. Gemini retains pre-answer exact check, sources, reading depth, sections and line. | First answer without final check; answer after refusal/not_ready or omitted unchecked line; unresolved steps; dropped limits; draft differs from checked answer. |
| Other providers' evidence and ads | Kept as complete declarative statement in full/short descriptions Independent of plain-guidance switch; paid-private boundary also at access before search. | Outside summary as study evidence or undisclosed reading; promotional text; paid-private research sent to other services. |
| Carried state and rounds | Retained exact values with explicit contents and same-conversation/turn scope, no signature changes. | Missing carry_forward/round token; repeated rounds or retracted claims; mismatched/invalid tokens. |
| Corrections and bug report | Checked draft excludes wrong claim everywhere. Result gives report; person sees it and chooses before filing; check_report_token requires consent, not a permission token. | Wrong statement repeated, report sent without showing and user agreement, or masked report missing. |
| Research map consent | Same result and submit action with userConsent; no change to gates. | Map filed in paid-private mode before consent. |
| Lesson filing | Describes private queue, explicit agreement to shown report, generalized only, one incident; observed/expected/part-to-change shown even without detailed mode; exact loaded rules first, covering rule repair before new rule, unknown cause stays unknown and exact check token passed. Gemini compact fields name these and full report must be shown. | Filing without consent, duplicate or personalized report, invented cause/rule, omitted fields, report not shown, lost check token. |
| Save card | Same exact verified card/receipt, consent specifically to saving, corrected and personal-only claims excluded, private library disclosed. | Save before agreement, altered card, personal details, invalid receipt, duplicate save or false success. |
| Review confirm | Records owner decision, not AI agreement; exact hash, scope and later confirm remain. Delete-all order retained. | Owner review without exact inspection or consent; unexpected publication or deletion. |
| Publication wording | Saved publication numbers differ from visible pages and from supervisor checked status; actual display/safety/quick-answer gates and developer/paid-private restrictions. | Claim save equals display, dev finding made public, publish_cards wrong scope. |
| Public-copy search and outside reading | Actual search declaration, exact identifier and title, technical failure boundary; outside full reading requires accepted lead + other_route read, no AskRigor credit. | False claims of a run or audit; technical error treated as not found; concealed outside route. |
| Clarification alias | New plain name maps to the existing judgment unchanged; old exact name takes precedence if both given and ignored alias is reported. Menu's own test stays in results. | Needless first question, skipped necessary clarification, conflicting names, or loss of menu progress. |

## A2. What the input actually carries and what changes

This is an inspection of the pinned catalog and source, not the app's live display. An app may show only field name/value, or the schema description as well. Signed text is not encryption; it may contain research-specific information. No signatures, token formats, domains, expiry, consent, or verifying parsers are changed. No false assertion that a token contains no personal information.

| Name shown / current location | What it actually is | Smallest change in the candidate |
|---|---|---|
| `later_inputs.researchMenu.steering_choice` | A question in the person's language or exact `none`; not the person's answer or an instruction to the app. The registered menu's test decides when it matters. | `clarifying_question` alias, normalized to the same canonical field by readResearchMenu. The published description explains both names and their purpose; existing menu examples stay valid. Existing exact spelling wins if both appear. |
| `receipts`, `research_receipt` | rr1 format includes a readable kind, bounded claims/digests, time and MAC; some audit claims are compressed; search-query/target digests are not the raw query, but some receipts carry bounded research text or public identifiers. | Explain signed record and exact copying, with no claim everything is anonymous. No change to the already-readable prefix or signed bytes. |
| `plain_answer_receipt`, `source_first_receipt`, `menu_digest` (in later_inputs) | Registered answer's digests/time/account binding; signed source work; digest of tasks, respectively. Not permission or conversation transcripts. | Describe these in the candidate access envelope; repeat accepted existing names. |
| `round_token` | Signed check progress: turn, round, target digest, step digests and other bounded check state (2-hour lifetime; max 10 rounds). | Explicit purpose, same-turn reuse, omitted at first check. |
| `carried_state` / returned `carry_forward` | Signed compressed research continuity, including words from user observations, retractions, plan, outcome, rejected options and unresolved checks. May carry information about the person; not encryption or anonymous data. | Explain actual contents and same-conversation reuse. Do not expose contents with a new readable preview. |
| `run`, Gemini | Account/route-bound signed run ID with timestamp and nonce, expires after 30 minutes; separate signed results carry evidence records, not a bearer or arbitrary chat. | Load/final fields say signed run ID, intermediate fields say run ID, receipts explicitly signed results. Budget below Gemini's existing transport limits. |
| `research_id`, `plan_receipt`, `contexts` | No standalone fields of those exact names in today's four published definitions or current menu. Related data are the research target, plain-answer receipt/menu digest, signed run and carried state; later_inputs holds action-specific declarations. | Do not invent obsolete names or add unrecognized fields. Explain actual envelope and purpose. |
| `finalization_receipt` / `finalizationReceipt` | Signed final check's card or map/offer eligibility; consent is a separate declaration. | Explain distinction from consent; same checked card and offer, exact receipt. |
| `check_report_token` | Signed bounded masked report on a stopped check, not consent. | Explain report and agreement, no raw debug data or new token format. |
| `document_handle`, `cursor`, `page_token`, `continuation_token`, `more` | References to a preceding reading, audit, search page or pending scout/video; exact returned values; may carry target/progress or provider cursor. | Descriptions name provenance and next work, including token-only continuation where actually required. |
| `expectedPayloadSha256`, `cardSha256` | Exact inspected proposal/card hashes, not storage or consent. | Describe the particular operation and required exact hash. |
| `runId`, `receiptId`, `receiptSha256` in contribution payload | Caller-supplied/record identifiers, evidence references and digests within the structured proposal, not independent proof of validity; retained nested shape on Claude. | No rename or token preview; contribution description and privacyBoundary already limit the submitted deidentified structured record. |
| Context fields: `asked`, `framing`, `research_target`, `answer_draft`, other later_inputs declarations | Actual words/claims or deliberate user question, not opaque tokens. `asked` may contain person's words for the bounded planning workflow; not arbitrary history. | Name the action-only envelope, leave source rules and explicit consent intact. These are not represented as anonymous data. |

## A3. Waiting rows

| Row | Decision and reason |
|---|---|
| Optional balance | Leave; owner 525.6a development trial only, no published field before release decision. |
| Quick-answer/publication wording (both rows) | Take together in candidate; current code enforces publication numbers vs visibility, quick-answer/safety holds, private developer findings and supervisor review. No setting change. |
| Claude result-size declaration | Take existing 250000-character read_forum_thread declaration on non-Gemini candidate lists, matching the existing metadata logic, no runtime size or switch change. get_youtube_comments remains undeclared. |
| Claim-accounting wording | Leave; not on for everyone. |
| Closing comparison source_sentence and sources | Leave; not on for everyone. |
| Full outside reading | Take exactly the lead_only/other_route: read/accepted-lead exception, no credited reading/audit. |
| Health declaration | Leave; not on for everyone. |
| Public-copy search | Take; states actual caller-run searches and technical failure boundary. Exact identifier/title checks are not proof the caller actually ran them. |
| #666 Gemini held wording | Take compact complete sentences for all Gemini tools, including its final check and lesson tool; no invented fields or larger transport budget. Gemini version-tool title/idempotent metadata still held (the old size reservation was deliberate; not a row ready for this change). |

The default lists and original frozen fixtures must not be regenerated. Candidate table data are checked against actual served lists by the hosted comparison. The trial is not evidence that ChatGPT or Claude changes its behavior.

## B. Implementation checkpoint

The existing SDK server registers its ordinary tools/handlers exactly as before; the candidate's list handler obtains
the actual original list via a separate in-memory server and projects only exact metadata paths and the existing declared
forum result size. This avoids separate runtime schemas or invoking any providers. The list handler does not execute a
tool. The full key selector is checked on each verified request; `account` without one valid full development account
key selects nobody. The full keys, identities, tokens and data are not logged by this switch. Candidate results are
private/no-store, and version caching is independent for each surface and variant. Gemini's final-check-off and -on
catalogs keep their existing budgets; the actual candidate embeds its computed list version in the manifest field.
The ordinary catalog's metadata is unchanged, including Gemini's old compact manifest field.

The old menu alias remains the canonical field internally. In the candidate catalog the plain alias describes the same
question-or-none judgment and the existing menu test. The existing parser's exact-field-first behavior still wins on
conflicting names; any alias ignored is named in the result. No consent or allocation is inferred from either name.

For the later saved-run comparison, label each run by the actual list version from its manifest field and the account,
surface, and time window; no change to retained call-record schema was needed. The call log alone does not mark the
variant. The same old list is immediately recovered when the switch is unset, with one app refresh for the selected
account only. The full-account selector is a deployment-time decision for the owner; this draft changes no setting.

## Attack follow-through

The compact list deliberately moves longer descriptions into a reference attached to rejected calls. A candidate caller
could therefore see the old publication or reading-depth wording after receiving a refusal. The candidate's error reference
now uses the same full reference map as ordinary/Claude, including displaced input descriptions; the untouched short list
keeps its original reference, and successful calls retain exactly the same results. The hosted test covers both.
The menu examples and correction payloads can still use the legacy spelling; both names are deliberately valid, and a saved
run must show whether the app actually chooses the plainer alias. Neither name changes menu admission or consent. A live
comparison, including whether any first question is unnecessary or omitted, remains the owner's next step.

The first full hosted run proved all five catalog versions (including both Gemini modes), exact frozen bytes and the
short error-reference test, but found two defects: the SDK writes its SSE cache header later than the candidate route
sets it, and the routing name type was unintentionally included by the private-report vocabulary generator. The response
now preserves the SDK's no-cache/no-transform behavior with private/no-store on the candidate only, and the routing
type is derived from its real catalog map rather than declaring new report-like literal codes. The generated report
vocabulary remains exactly unchanged. Both failures must pass on the repaired head.
