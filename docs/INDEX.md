# AskRigor documentation index

## Authority

1. Current explicit owner correction.
2. `../protocols/HRP_Full.xml` and
   `../protocols/Universal_Instructions.xml`: complete canonical protocol bytes.
3. `../packages/protocol/src/index.ts` and `../tests/protocol.test.ts`:
   byte-derived manifest/integrity behavior.
4. `../project/PROJECT_INSTRUCTIONS.md`: research router and completion gate.
5. `../project/FORUM_SIGNAL_MODULE.md`: firsthand/forum evidence contract.
6. `../packages/contracts/`, `../packages/sources/`, and
   `../apps/research-mcp/`: source-access truth model, adapters, and public MCP
   behavior, verified by current tests.
7. The release, review, and privacy records below.

`../README.md` is the repository entry point and command/source map. Manifests,
hashes, status records, release notes, plans, generated excerpts, and lesson
summaries are downstream receipts. None can replace, truncate, or amend either
complete XML protocol.

`design-decisions.md` is the quick reference of design decisions: what was
chosen, why, what wasn't, and when. Read it before redesigning anything. It
records decisions and their sources; it adds no authority to the list above.

For repository maintenance, follow [the agent map](../AGENTS.md) and
[development inheritance](../project/DEVELOPMENT_INHERITANCE.md). Only Codex
and ChatGPT Work read the [GPT worker rules](../project/GPT_WORKER_RULES.md).
Claude sessions skip them.

The [state archive](archive/README.md) holds superseded task and recovery records
for historical checks only.

## Active research records

- `research/users-guides-methodology-audit/`: ongoing critical comparison of the Users' Guides (2015), including a recovery note documenting that the earlier review had no verifiable GitHub artifact and is being reconstructed here; Borenstein's Introduction to Meta-Analysis (2nd ed.), Cochrane Handbook, GRADE Book, Causal Inference: What If, and current HRP/Universal. Includes source/version inventory, ROBINS-I/GRADE dispute, chapter-level crosswalk, treatment-response heterogeneity rule audit, random-effects/I² disagreements, and Hernán/Robins causal-inference crosswalk; detailed ROBINS-I/Core GRADE/pragmatic adaptation register, noninferiority/estimand appraisal gap analysis, a design-specific ROBINS-I/ROBINS-E/QUADAS tool map, a dependent-effect-size/unit-of-analysis gap audit, a synthetic regression test suite for individual-effect heterogeneity, noninferiority and meta-analysis dependence, an updated current-edition What If causal-identification crosswalk, an effect-size metric/conversion/precision review, a fixed-effect/fixed-effects/common-effect terminology clarification, an effect-size synthesis/Simpson's paradox/further-methods review, and a reporting/cumulative-analysis/criticism/software-COI review; the [multiverse analysis and analytic flexibility synthesis](research/users-guides-methodology-audit/17-multiverse-analysis-and-analytic-flexibility.md) separates target/estimand, analysis/specification, causal-assumption, DGP, analyst-discovery and corpus-selection spaces, and maps current AskRigor coverage and remaining gaps. Research branch only; no canonical protocol changes.

## Validation and release

After a successful deploy, use the released checkout and copy only public receipts into a
repository-local JSON file (see the [example inputs](../tests/release-record.test.ts)).
Run `npx tsx scripts/release-record.mts --inputs .artifacts/release.json` once. Write the
decisions, changes, quiet window, rollback, migrations, boundaries, other checks and follow-ups
by hand at the markers. Add the roadmap entry or quiet date, then run
`npx tsx scripts/release-record.mts --check <record>` on the printed path.

The [PostgreSQL workflow](../.github/workflows/postgres-acceptance.yml) runs contributor access and
dossier publications when a pull request or a push to `main` changes a listed path, including the
workflow itself. To run both checks on any pull request, add the `postgres-acceptance` label.
The coordinator must create that label in the repository before it can be used.

- [Developer-account Atlas publication and owner-review authorization](superpowers/plans/2026-12-12-developer-account-atlas-review.md): PR #684, private developer-card review, separate OAuth gates, migration 0049, production verification and the pending Auth0 admin check.


- [Retraction and author-dispute audit](superpowers/plans/2026-11-30-retraction-dispute-audit.md): claim-specific publication-integrity judgment, current-version history, author rebuttal assessment, regression tests and the ARL-0107 release boundary.
- [Forum reader build](superpowers/plans/2026-11-01-forum-reader.md): public-page and Reddit readers, signed thread/search receipts, privacy boundaries and release preparation; two added tools require one app refresh at release
- [Private-map leak check](private-map-leak-check.md): the exact pre-push check that refuses numbers and IDs from the
  owner's private comment maps (owner answers 175, 208b, 212b); its plan and history replay are
  [superpowers/plans/2026-11-03-private-map-leak-check.md](superpowers/plans/2026-11-03-private-map-leak-check.md)
- [Final-check scope](final-check.md): the blocking checks of owner answers
  193a, 195a and 217b, advisory notes, material limits and the folded passing-answer panel
- [Changes waiting for the next tool-list change](tool-list-changes-waiting.md): fixes that need the fixed tool list
  itself (owner answer 189a), with what holds meanwhile
- [Study checks across passages and tables](reviewed-study-checks.md) covers reviewer-selected operands, exact locations, missing responses, rounding and the development-only setting.
- [Table figures from named cells](table-facts.md) covers the development switch, percentage warnings, cell references, requested figures and limits. [Build plan](superpowers/plans/2026-12-10-table-facts-build-1.md).

- `forum-outlier-and-reddit-retrieval-playbook.md`: source-checked operational reference for strict outcome/dose/duration admission of forum cases and portable ChatGPT-native-web / connected-scraper Reddit retrieval fallbacks. It is not a deployed protocol or a substitute for the canonical `FORUM_SIGNAL_MODULE.md`.

- `askrigor-strict-runner.md`: personal local Codex runner enforcing a passing
  AskRigor final check against the exact displayed draft, bounded fixes,
  restricted tools, and private continuation state
- `audits/2026-08-14-codex-github-compliance.md`: repository compliance report,
  exact gates, hosted evidence, residual risk, and lesson closeout
- `audits/2026-08-18-gemini-youtube-discovery-evaluation.md`: isolated Gemini
  API comparison without paid Search grounding, covering planned discovery,
  validated URL generation, direct video summaries, transcript latency/access
  boundaries, and the recommended lazy-escalation architecture
- `audits/2026-10-01-bright-data-source-evaluation.md` and `.json`: measured
  Bright Data comparison against AskRigor's current video search, transcript
  and YouTube comment methods, plus Reddit, TikTok, Instagram, Facebook, X and
  blocked-forum access, with the frozen validation question, credit ledger,
  nonclaims, the session's assessment and the owner's decision (a paid feature
  on purchased credits; the owner uses it freely)
- `superpowers/plans/2026-10-01-pr246-production-release.md`: merge, build,
  deployment, acceptance and rollback plan for PR #246, with the notice v2
  hold and restore scripts and the gaps found while planning; awaiting the
  owner's approval
- `audits/2026-09-08-google-youtube-api-compliance-review.md`: Google review
  closeout covering current and historical project numbers, API-key-only
  authentication, exact public-data lifecycle, privacy remediation, credential
  restrictions, production evidence, and the response package
- `audits/2026-09-08-google-youtube-api-compliance-production-release.md` and
  `.json`: exact merged backend/site deployment, live page and YouTube request
  acceptance, plugin and promotion-scheduler synchronization, rollback, and
  protected-check receipts
- `audits/2026-09-09-comparison-interview-protocol-production-release.md`
  and `.json`: exact PR #198/#201 protocol release, independent evidence-schema
  review, immutable backend deployment and rollback, live protocol/MCP/provider
  acceptance, plugin synchronization, and promotion-timer receipt
- `audits/2026-09-09-mast-derived-clinical-gates-production-release.md`
  and `.json`: exact PR #205 clinical-gate release, immutable backend image and
  rollback, authenticated HRP 20.5.27 worker readback, benchmark-target-integrity
  boundary, plugin receipt, and promotion-timer acceptance
- `audits/2026-10-01-pr246-production-release.md` and `.json`: PR #246
  instruction-optimization backend release (HRP 20.6.8, Universal 20.5.33,
  32 tools), the unrecorded 2026-09-25 deployment it replaced, build, transfer,
  migration 0011, rollback state, live acceptance including the first live
  Reddit thread check, plugin receipts, the site wording release and the
  findings library's opening
- `audits/2026-10-10-full-text-owner-library-production-release.md`: release of #294, #287 and #296 (owner question 62):
  full-text route recovery with HRP 20.6.14, the owner library route, and the pending site install.
- `audits/2026-10-10-full-text-search-production-release.md`: release of #302 and #303: full-text search version 1,
  HRP 20.6.15, owner-library error codes, production acceptance and the Codex plugin refresh.
- `audits/2026-10-11-maintenance-production-release.md`: release of #304, #305, #306 and #308: dependency updates,
  bundled pdf.js fonts and character maps, lesson-lane status, production acceptance and unchanged plugin receipts.
- `audits/2026-10-12-read-depth-diminishing-returns-production-release.md`: release of #307, #315, #316, #314 and #317
  (owner question 75): lab preparation, Europe PMC failure detail, per-study read depth, tool-list currency and
  diminishing returns, with HRP 20.6.18, Universal 20.5.38, production acceptance and the Codex plugin refresh.
- `audits/2026-10-12-contested-evidence-production-release.md`: release of #321, #322, #312, #313, #318, #320
  and #319 (owner question 85): contested-intervention evidence, the bug-report question, research handoffs,
  review provenance and the accepted lessons, with HRP 20.6.21, Universal 20.5.41, production acceptance and the
  Codex plugin refresh.
- `audits/2026-10-15-claim-declarations-production-release.md`: release of #323 and #333 (owner questions 86 to 94):
  harm warnings, terms, reported figures, routes, recommendations, safest options first and lessons #22 to #29, with
  HRP 20.6.24, Universal 20.5.42, production acceptance, the Codex plugin refresh, the owner regressions (the final
  check passed in 2 of 19 cases, with the causes) and the stdin finding in the host procedure.
- `audits/2026-10-17-final-check-friction-production-release.md`: release of #341 (owner questions 103, 104, 107 and
  108): the final check's first call (exact shapes of the parts ChatGPT hides), receipt-bound study links, forum counts
  as one entry, the one-line panel, the correction-report question, and HRP 20.6.26, with production acceptance and
  the Codex plugin refresh, and the owner regressions (the final check passed in 12 of 21 cases; first-call schema
  rejections in 11 of 22 runs, from 19 of 20) with the findings for the next build.
- `audits/2026-10-30-owner-answers-201a-205a.md`: owner answers 201a (the scout's group-word check dropped; the person markers and de-identification screen stay, and a target in another language now passes when nothing matches them) and 205a (HRP 20.6.34: a passing check's answer states the limits that change what the person should believe or do, the panel lists them all, and every limit is stated when the check has not passed), built for #387.
- `audits/2026-10-29-lesson-51-and-uda-444-protocol.md`: lesson #51 and UDA #444 under owner rule 148a: HRP 20.6.33
  ends `HealthEvidenceRoleLedger` with whom each statement is about (a condition named in a question is the topic, not
  the asker's, unless they say so) and adds `LongDocumentCoverageAudit` outside the core (the current version, how much
  was read, the idea under other names, an honest status), with six stress cases, seven owner regressions including
  two controls, the new SHA-256 and tests; built for the build after #384, not yet released.
- `audits/2026-10-29-owner-answer-196a-dev-account.md`: the owner's email-and-password login listed as a dev account
  in production on owner answer 196a (one `runtime.env` line, `research-mcp` recreated on the same image, acceptance
  and rollback).
- `audits/2026-10-30-final-check-193a-production-release.md`: release of #384 (owner answer 197a): only five checks
  stop an answer, the low-calorie reports, HRP 20.6.32; a probe shows two of the five still block in production.
- `youtube-channel-registry.md`: the seed of the YouTube channel registry (owner's idea, 30 Oct): 74 channels by
  health category, confirmed through the API, with the kinds of value (methods, hard cases, outcomes, leads, critique,
  benchmark), cautions and where each came from; none checked yet.
- `youtube-subtitles-operator-runbook.md`: saving a public video's or playlist's captions on the operator's own
  computer with yt-dlp (AskRigor#484): the install check, the original-language track, an absolute folder, a slow pace,
  stopping at HTTP 429 and counting saved files against the playlist; a local fallback, never part of AskRigor's service
  or a store of transcripts, with the two captures #484 reports.
- `audits/2026-11-07-owner-answer-275a-production-release.md`: the site update of #423 and #429, the Support page's Bitcoin address and research-job requests and the privacy notice's new section (owner answer 275a, 7 Nov 2026).
- `audits/2026-11-09-owner-answer-285-production-release.md`: #435, HRP 20.6.41's `WordsAreNotSizes` (owner answer 282a), the all-journal search through OpenAlex with the owner's free key (283a), the timing runs' fixes (an emergency's action first, the menu's fields, measured times) and the form people use, with the privacy notice naming OpenAlex released first (owner answer 285a, 9 Nov 2026).
- `audits/2026-11-10-owner-answer-286-production-release.md`: #436, balanced asks before researching when the recommended tasks could take more than about 10 minutes or when the person's choices could steer the research (owner answer 284), with no app refresh (owner answer 286a, 10 Nov 2026).
- `audits/2026-11-12-owner-answer-292-production-release.md`: #437, an ask ends the turn and the server instructions name the menu step, a pass ends the checking, premises become checked claims, the call record keeps each menu's decision (owner answer 289a), GitHub Sponsors; the tool list unchanged, the server instructions changed, so each ChatGPT app refreshes AskRigor once (owner answer 292a, 12 Nov 2026).
- `audits/2026-11-12-pure-fixes-production-release.md`: #439, pure fixes released under the owner's standing permission of 12 Nov 2026: `plan_research` reads the menu in the AI's own names and refuses the rest with the call corrected, an ask hands over the "you decide" call, a menu the AI changes on its own asks again, the person's minutes kept as given, bounded `list_calls` and all-journals replies, Claude's own address on the Add AskRigor page; the tool list and the server instructions unchanged, so no app refresh.
- `audits/2026-11-12-dev-account-declarations-production-release.md`: #440, released on the owner's answers 294c and 295a, for dev accounts only: a short menu is planned only once the AI has said whether the person's choices could change the research, and an allocation is the person's answer only when the AI declares it (`person_answered`), after round 3 of the owner's ChatGPT runs showed the AI taking the handed-over "you decide" call for itself; `list_calls`' paging description names `before`; the tool list and the server instructions unchanged, the site not reinstalled; with the fourth round of the five test prompts on the new build.
- `audits/2026-11-13-greptile-fixes-question-named-production-release.md`: #441, Greptile's five findings and two smaller ones fixed for every account under the owner's standing permission (a research target that is not the registered one holds the tasks back; a full-text lead is no reading; a forum page's own later pages are found past 50 other links; a refused study audit says why in its structured content; a YouTube audit's continuation handle is released; a repeat pass gives one direction), `person_answered` required on every account, and, for dev accounts on the owner's answer 296b, a short menu names the one question the AI would ask or the word none; with the five test prompts run again on the build.
- `audits/2026-11-13-owner-answer-297c-production-release.md`: #442, owner answer 297c: on a dev account the AI is asked for its one question at the screen and a refused menu's example marks its place; a menu that names none has the answer say its reading first; live 12:19 UTC on 13 Nov, the site's What's new fold at 12:21; round 6 of the five test prompts (2 of 5 by the criteria, one refused call per first menu, the reading said first 2 of 2) and the offline try of a model call that plans.
- `audits/2026-11-13-owner-answer-298b-take-back-production-release.md`: #444, owner answer 298b: the question asked for at the screen is taken back and the reading said first stays; live 13:56 UTC on 13 Nov, no site change; the control in the owner's ChatGPT still got the menu, because the AI wrote `none_needed` and AskRigor reads only the exact word none (fixed in the next build); Greptile's app reviewed the pull request although `.greptile/config.json` was in the branch.
- `audits/2026-11-13-research-planner-production-release.md`: #446, owner answer 298b: AskRigor's own planning call on dev accounts (one Claude API call with two web searches at most, when the plain answer is registered; the plan handed back as a menu for `plan_research`), and a `steering_choice` that is neither none nor a question handed back on every account; live 14:57 UTC on 13 Nov with the key as a read-only file, USD 1.50 a day and 20 plans a day for an account; reviewed by Codex on four named risks, no Greptile credit; round 7 of the five test prompts on ChatGPT's Instant setting: the plan arrived in all five, the four open questions were asked the planner's question, no menu was refused, and after the go-ahead the low-effort AI did almost none of the tasks and no final check.
- `audits/2026-11-13-asked-as-a-list-production-release.md`: #447, a fix under the owner's standing permission: the person's words (`later_inputs.asked`) may come as a list of messages, after four of five chats in round 7 sent one and were refused once; live 15:30 UTC on 13 Nov, the key file not copied again; known limit: a restart starts the planner's count of the day's spend again.
- `audits/2026-11-13-replay-fixes-planner-state-production-release.md`: #448, fixes under the owner's standing permission: six of the seven defects Codex and Claude reported in a blind replay of old changes (a slow bot-challenge check and two other slow patterns in the forum reader, a forum page with a later page read as complete, a YouTube audit reply over the Action limit after its handle was used, a complete audit uncounted for a count difference, failed closing searches read as saturation, a cut sample labelled all), the planner's day counts kept across a restart (`ASKRIGOR_RESEARCH_PLANNER_STATE_FILE`, a writable mount), the person's words from this conversation only, and the hono update; Codex's review found two problems in the fixes, both fixed before the merge; live 17:40:25 UTC on 13 Nov 2026.
- `audits/2026-11-13-answer-review-production-release.md`: #450, owner answer 301a: AskRigor's own review of a draft at the final check on dev accounts (advice only, one note, once per question, medium effort after the API ran no search at low effort; the ceiling for all Claude API features USD 7 a day, the planner's and the judge's USD 3 unchanged); the menu's last line names the research styles; the planner's task lines say what each task finds out (AskRigor#451); carried from `main`: #452's lint of significance wording; the live probe's review note; the planner's day budget used up on the release day.
- `audits/2026-11-14-three-lanes-production-release.md`: #453, owner answer 302 (a and b together): AskRigor's own plan names a lane on dev accounts (step aside with a fixed first sentence and nothing checked; a light look-up with one task, one final check and no review; research as before); the plan asks less (#456, #457); the review's fifth point (#458); `@anthropic-ai/sdk` 1.8.0 and `jose` 6.2.17; the planner's daily cap USD 3; live 14 Nov 2026, 03:33:37 UTC.
- `audits/2026-11-14-holds-after-the-answer-production-release.md`: #466, a fix to #465 under the owner's standing permission: the AI is told to give each finding AskRigor holds after its answer, also when it does not answer the question itself, and to leave one out only when it is plainly about another thing; a step aside with something held says where it goes; no migration or settings change; live 14 Nov 2026, 22:36:04 UTC; the owner's ChatGPT, asked "How do I peel sweet potatoes?" two minutes later, gave both sweet potato findings after its answer, as leads not reviewed by a person, with their pages.
- `audits/2026-11-14-askrigor-holds-production-release.md`: #465, owner answer 306a: `register_plain_answer` hands over what AskRigor already holds for the question, for every account and in every lane: the Atlas's findings near it by subject and topic (at most three) and the owner's pointers (the runtime action `owner_pointer` gives one by id); no migration or settings change; live 14 Nov 2026, 22:04:46 UTC; the owner's ChatGPT, tested right after, left the findings out of a look-up's answer (fixed in #466).
- `audits/2026-11-14-go-on-follow-up-production-release.md`: #462, owner answer 304a: when the AI passes on more than one of the person's messages and the newest one tells it to go on, AskRigor's planning call says so, the menu carries a signed mark, and balanced research with no question goes on without asking for the menu's length (dev accounts, while the planning call is on); no migration or settings change; live 14 Nov 2026, 20:44:21 UTC.
- `audits/2026-11-16-owner-answer-307b-production-release.md`: #478, owner answer 307b: a saved findings card and its Atlas page may link a YouTube video that the person's own words named; free contributor notice v6 (material; migration 0036); privacy notice and terms effective November 16, 2026; the email to YouTube; build, stages A to C, site and rollback read;
- `audits/2026-11-16-inositol-dossier-production-release.md`: PR #479, comprehensive source-linked inositol Atlas dossier covering six forms, the restored seven findings and umbrella IP6 search, HRP 20.6.42, full release verification and retained rollback; generalized automatic long-form dossier persistence remains #477.
- `audits/2026-11-21-user-count-gemini-news-production-release.md`: #501 (merging #498, #499 and #500), owner answers 393b, 394a and 397a: the public user count shown now ("fewer than 10" for small numbers); Gemini's sign-in (migration 0039, the access role's grant, its setting and a secret made on the host; the Add page's Gemini section waits for a real Gemini link); Atlas news stage 1 in shadow (migration 0043, both role scripts); the privacy notice effective November 21, 2026; build, stages B to D (stage C's first promotion check failed on a timer catch-up, its rerun passed), the site release, acceptance and rollback.
- `audits/2026-11-21-owner-answer-399b-production-release.md`: #502, owner answer 399b: the planning call names a question only when the research needs the person's answer (dev accounts); the pause switch for a dev account's own planning call (`pause_research_planner`, held in memory only); on the balanced style a research's first menu no longer waits for its length; no setting, migration, role script, site or tool-list change; build, stages B and C, acceptance (the owner's `inspect` unchanged, no word of a pause), the connector probe and rollback.
- `audits/2026-11-21-release-b-atlas-person-mark-production-release.md`: #506 (merging #487, #493 and #494), owner answers 348a, 366b and 365: the research write-ups' public pages built and switched off (migration 0040), Atlas Release A (migration 0041) and Release B (migration 0042) with the "Unverified claim of ..." mark on claims about named people (health, sex-life and crime claims left out) and its reading call (USD 1 a day), the How to research page, the privacy and terms sections; build, stages B to D, the site release (the first run's check fault), acceptance, the reading's first refusals and rollback.
- `audits/2026-11-22-safety-limits-planner-retry-production-release.md`: #507 and #505, owner answers 400a and 401a: HRP 20.6.44's safety-limits sentence with `ASKRIGOR_SAFETY_LIMITS=on` (`finalize_research` lists the limits the AI or person reports) and the planning call's search retry; build, stages B to D, acceptance and rollback.
- `audits/2026-11-22-planning-menu-traditional-systems-production-release.md`: #508, #509 and #510, owner answers 402a and 404a: the menu never drops a task the person's own words asked for, the plan shown with minutes and a steer line, and HRP 20.6.45's traditional-systems rule; no setting, so no stage D; build, stages B and C, acceptance and rollback.
- `audits/2026-11-22-gemini-allow-referrer-policy-rolled-back-production-release.md`: #511, owner answer 405a: Gemini's sign-in pages set `Referrer-Policy: same-origin`; live 14:24:23 UTC and rolled back at 14:29:58 UTC because the proxy replaces that header, so its one check failed; why, what was kept and the way forward.
- `audits/2026-11-22-gemini-allow-behind-proxy-production-release.md`: #514 on #511, owner answer 408a: the consent form's same-site check also accepts `Origin: null` when the browser marks the request same-origin; the Gemini sign-in step log on (`ASKRIGOR_GEMINI_OAUTH_DIAGNOSTICS`); build, stages B to D, two acceptances and rollback.
- `audits/2026-11-23-options-from-living-traditions-production-release.md`: #515 (with #504's records and #512), owner
  answer 410b: HRP 20.6.46's `OptionsFromLivingTraditions` (traditional options in open "what can I do" research, the
  options checklist for every treatment question), the first-screen sentence and rubric 2026-11-22.3; the roadmap page;
  no setting, so no stage D; build, stages A to C, two acceptances around the site release, the plugin receipt and
  rollback; live 23 Nov 2026, 18:16:25 UTC.
- `audits/2026-11-23-atlas-news-stage1-fixes-production-release.md`: #517, the owner's "Yes, release 517" (23 Nov 2026,
  20:46:09 UTC) within his standing rule for pure fixes: Atlas news stage 1's five fixes (the finding's 24 words, the
  "none" comparison, the news quote rules, the PubMed fallback, the expiry reasons), after five rounds of Codex's review;
  no setting, site or migration change; build, stages A to C, one acceptance, the plugin receipt and rollback; live 23 Nov
  2026, 22:04:32 UTC.
- `audits/2026-11-24-quick-answer-note-gemini-step-log-production-release.md`: #519 and #516 (with #518's records), the
  owner's "Yes, release both" (24 Nov 2026, 13:19:44 UTC; 413a and 411b): the quick-answer note leads with what the research
  changed and closes with the rest; the Gemini step log after Allow (fixed names only) and the sign-in's exact addresses; the
  refresh notice names each app's steps; no setting, site or migration change; build, stages A to C (stage C stopped once at a
  laptop connection and ran again on the coordinator's word), one acceptance, the plugin receipt and rollback; live 24 Nov
  2026, 14:07:54 UTC.
- `audits/2026-11-25-server-fixes-gemini-allow-page-production-release.md`: #521 and #523 (with #522's records), then
  the site update #524; the owner's 417a (24 Nov 2026, 21:22:33 UTC), "Yes, include it" for #523 (21:44:36 UTC) and
  "417a with the Gemini fix" (25 Nov 2026, 01:20:53 UTC): a failed Europe PMC search answered from PubMed; a news card's
  quotes looked up in the official page it read; jit off on the evidence repository's connections, with a catalog
  failure's class in the log; one sentence read as a list of one; Gemini's Allow and Cancel go on from a page, not a
  redirect; no setting or migration change; build (the first stopped on the kit's own probe, which was fixed), stages A
  to C, one acceptance, the plugin receipt, the Claude connector probe and rollback; the site release (the privacy
  notice effective November 25, 2026, with the Gemini step log's sentence; the roadmap's 23 and 24 November sections)
  and a second acceptance; live 25 Nov 2026, 01:37:49 UTC (the site at 01:48:30).
- `audits/2026-11-27-owner-answer-429a-production-release.md`: #529, #526, #531 and #532 (with #524's and #525's), the
  owner's 429a (27 Nov 2026, 20:25:36 UTC): Gemini's own sign-in shows AskRigor's free-use notice to an account whose yes
  doesn't cover it (Accept records it, noted PERSON_SIGN_IN_PAGE; Decline records nothing); 419a's /account/terms page
  (503: its secret unset, its Auth0 Action not installed); migration 0044 and the access role's grant; the Atlas clock
  test fix; then the site update (the privacy notice effective November 27, 2026; the roadmap's 25 November, 15 November
  and 27 November 2026 sections).
- `audits/2026-11-28-owner-answers-436a-437a-production-release.md`: releases K and L together, the owner's 436a and 437a
  (28 Nov 2026, 17:51:38 UTC): #539 (the error log of failed and slow research calls, 433a's privacy words; migration
  0045, an UNLOGGED table and one nullable account column; a NOLOGIN reader role, no login), #550 (the unticked box at
  the notice), #540 (Gemini: AskRigor's name without version numbers, the report tool; 23 tools, Gemini users reconnect
  once), #541 (the Add page's Gemini steps), #549 (the support page's addresses and links), #551 (the full-protocol
  switch and #520's three, released off); #552 held for the next release; then the site update (the privacy notice
  effective November 28, 2026; the roadmap's 28 November 2026 section).
- `audits/2026-11-15-caller-readings-production-release.md`: #469, owner answer 310a: a `finalize_research` call marked `later_inputs.ai_readings` `caller` gets every rule check and no AI reading from the server, on any account (no review of the draft, no second reading, no meaning judge); the result, the receipt and the check line say who made the readings, and such a call saves no findings card (question 311); live since 14:14 UTC on 15 Nov 2026 after waiting for research in progress to end; one marked check on the owner's dev account passed in 0.9 seconds with the review's count unchanged; in production only the review of the draft is switched on among the check's three AI readings.
- `audits/2026-11-15-caller-cards-and-go-ahead-production-release.md`: #473, released on the owner's "release 473": owner answer 311a (a card from a check whose AI readings the app made is saved like any card, and each of its findings' Atlas pages says "AskRigor's server checked the sources. The app that ran the research made the AI readings.") and AskRigor#467 (the person's go-ahead in their own words answers the research's first menu); live since 22:52:55 UTC on 15 Nov 2026; a live plan_research with person_go_ahead all went on without asking; rollback hazard: the build before cannot read rows that hold ai_readings.
- `audits/2026-11-14-learn-mode-production-release.md`: #461, owner answer 303a: learn mode for a dev account's own menu choices (a switch, off by default; while on, the newest 20 choices with the person's reasons, read by AskRigor's planning call; off deletes them); the plan's lane in the call record; no step-aside on a plan made without a web search; migration 0035 and the access role's grants; live 14 Nov 2026, 10:15:55 UTC.
- `audits/2026-11-09-owner-answer-281-production-release.md`: #433, research the person can steer (stage 1), the content-free call record, how a free account's notice was accepted, words that are not sizes and people's reports first, with the privacy notice of November 9 released first (owner answer 281, 9 Nov 2026).
- `audits/2026-11-06-owner-answer-273a-production-release.md`: release of #422, how much of each study was read, closing questions and the findings that challenge the usual view, with the site update of 267b (owner answer 273a, 6 Nov 2026).
- `audits/2026-11-06-owner-answer-270a-production-release.md`: release of #421, the fixes from the owner-regression rerun (owner answer 270a, 6 Nov 2026).
- `audits/2026-11-06-owner-answers-262a-260a-production-release.md`: release of #414 and #418 (owner answers 262a and
  260a): HRP 20.6.40 (how each study was read, the study map, community leads), the owner's private page with its
  read-only maps mount and settings line, the site's Atlas referrer policy, and the plugin reinstall; 35 tools unchanged,
  so no app refresh; acceptance and the rollback.
- `audits/2026-11-06-owner-answers-247a-259a-production-release.md`: release of #413 and the Atlas stack (owner answers
  247a and 259a): migrations 0025 to 0029, notice v5, HRP 20.6.39, the site's privacy page, terms and robots.txt; 35 tools
  unchanged, so no app refresh; acceptance, what waits for the owner (notice v5, the scout counter), why the cards'
  context step wasn't run, and the rollback with its hazard.
- `audits/2026-11-04-owner-answer-242a-production-release.md`: release of #412 (owner answer 242a): the review queue for
  cards that weren't saved, HRP 20.6.38, lesson 54 and the kept pages; 35 tools unchanged, so no app refresh; acceptance, a
  refused card through the live final check, what isn't shown live yet, and the rollback.
- `audits/2026-11-04-owner-answer-241a-production-release.md`: release of #411 (owner answer 241a): the source line, HRP
  20.6.37, lessons 52 and 53, and saved cards that wait for the quick-answer test; 35 tools unchanged, so no app refresh;
  acceptance, a real paper through the source line, what isn't shown live yet, and the rollback.
- `audits/2026-11-04-owner-answer-240a-production-release.md`: release of #398 (owner answer 240a): "kept for AskRigor's
  research" (migration 0024), the regression fixes, the checked figures, the YouTube-comment hold and the named forum
  failures; 35 tools and HRP 20.6.36 unchanged, so no app refresh; acceptance, the rollback, and what moved to kept.
- `atlas-quick-answer-test.md`: how a saved AI-found finding reaches the Atlas's pages (owner answer 240a), and the
  separate judgment of whether it challenges the usual view, marked for `/atlas/challenges` (the owner, 6 Nov 2026).
- `audits/2026-11-02-owner-answer-215a-production-release.md`: release of #394 (owner answers 215a and 217b): the forum
  reader's two tools (35 tools; the apps need one refresh), HRP 20.6.36, the privacy page of 2 November, the folded panel
  and the quick-answer comparison as the sixth blocking check; the reader's read-only mount and settings, acceptance, the
  site, the plugin receipt, both connector probes and the rollback.
- `audits/2026-11-01-owner-answer-214a-production-release.md`: release of #393 (owner answer 214a): a passing check's caveats shown
  as written, the plain-answer note (210b), InfoAccess one request at a time; acceptance, both connector probes, the plugin receipt
  and the rollback; no site, migration, protocol or tool-list change.
- `audits/2026-10-31-owner-answer-209a-production-release.md`: release of #389 (owner answer 209a): the comment-audit
  fix, forum depth and the studies loop, the in-answer comment map, the regression run's findings, 205a's limit line
  and HRP 20.6.35; acceptance, both connector probes, the plugin receipt and the rollback; no site, migration or
  tool-list change.
- `audits/2026-10-30-owner-answers-200a-205a-production-release.md`: release of #387 (owner answer 204a): shared
  answers on with a key made on the host, the limits that matter (HRP 20.6.34), the scout's group-word check dropped,
  and the privacy page dated 30 October; acceptance, the site byte for byte, both connector probes and the rollback.
- `audits/2026-10-30-owner-regressions-judgment.md`: the owner regressions on #381's build `9e35397b`, #384's baseline
  (85 cases: 48 pass, 32 in part, 1 fails, 4 not judged; the 11 low-calorie runs apart: 5, 4 and 2 fail); question
  193's signals: 2 of 105 checks pass by their second call, 5 never pass, 121 calls fail on format.
- `superpowers/plans/2026-11-25-terms-at-sign-up.md`: accepting the free-use notice when the account is created (owner
  question 419; 419a chosen 26 Nov): AskRigor's page `/account/terms` between Auth0's post-login Action and Auth0's
  `/continue`, a yes there recorded as `PERSON_SIGN_IN_PAGE` (migration 0044), the Action kept in
  `../ops/auth0/actions/`, the Auth0 steps for the owner's yes, the rollback and a draft privacy sentence; and Gemini's
  own sign-in step showing the same notice before Allow (27 Nov, the owner's "gemini is still not working"); built on
  branches, not released.
- `superpowers/plans/2026-11-07-next-build.md`: the build after #429: every tool result's payload in text too, except
  for ChatGPT (lesson #59); the free-use notice asked again only when it collects or publishes more, the owner's
  own login accepting by standing instruction; and issue #431's fact-check repairs (repairable audit errors, claim
  coverage and citation-marker notes, one report per incident); built on `claude/next-build-20261107`, not yet
  released.
- `superpowers/plans/2026-11-04-review-queue.md`: the private queue for cards that weren't saved, why it's in the findings
  repository, what it keeps and leaves out, and GPT Pro's review of the lanes' message.
- `superpowers/plans/2026-11-04-what-people-want.md`: the source line, meaning judge job 5, HRP 20.6.37's draft wording
  and the reminder that names `OutputFormatting` (owner answer 237a); built on #398's branch, not yet released.
- `superpowers/plans/2026-11-03-atlas-kept-for-research.md`: findings kept for AskRigor's research but not shown (owner
  answers 229a and 231a): in the research lookup and at their own pages, on no list, topic, search or home page.
- `superpowers/plans/2026-11-01-forum-reader.md`: the plan for AskRigor reading forum threads itself (owner answer 211a),
  with a test of how many threads open to a plain request; waits for owner question 213.
- `superpowers/plans/2026-11-02-atlas-full-text-search-and-findings-map.md`: Atlas search over each finding's whole page
  text, in any language, the wording's matches first; and `/atlas/map`, the findings as circles by topic with a stated
  size rule that is not a treatment ranking.
- `superpowers/plans/2026-11-02-atlas-foundation-223-225.md`: the Atlas foundation the owner chose (223a, 224a, 225a):
  unreviewed findings kept out of search engines and labelled, risky ones held for review, numbers "out of 100" with a
  range, question pages with a bottom-line box, and "report a problem" in place of votes.
- `atlas-report-check.md`: how the AI check of people's reports runs (owner answer 229a): a Claude session on the
  owner's plan lists the received reports, judges each as untrusted text, researches the form's, and records publish,
  publish with an AI warning, hold for the owner, or refuse.
- `superpowers/plans/2026-11-03-atlas-reports-health-tree.md`: people's own reports of what worked for them (owner
  answer 229a: published once the AI checks pass, an AI warning where one is needed, the owner sees only what the
  AI can't judge), the research around each, the Health tree, and problem pages at a glance in the shape of the
  practitioner scorecard.
- `superpowers/plans/2026-11-05-atlas-owner-page.md`: the owner's private page on the Atlas (`/atlas/account/private`,
  the owner, 5 Nov: "i don't see my private pages"): the comment maps read from a file on the server, with their video
  links, and links to the owner's pages on GitHub, for the signed-in owner alone.
- `superpowers/plans/2026-11-05-atlas-research-behind.md`: "The research behind it" and "What people report" on each
  finding page (owner answer 252a): the papers' own sentences found word for word, how each source was read, the
  strongest thing against it, which study each figure comes from, and the forum signal with its counts, report quality,
  mechanism and relationship to studies; the card's later shape, signed lookups, publication v3; then 253a (notice v5:
  forum thread links), 254a (forum reading a verified basis) and 255a (the research kept with accepted versions).
- `superpowers/plans/2026-11-02-atlas-finding-pages-in-context.md`: each Atlas finding shown with the question its
  research answered, the usual answer, its card's other findings and its sources by title and year (owner, 2 Nov:
  "the cards seem kinda useless?"); `publish_cards` adds the context to older publications under their own numbers.
- `audits/2026-11-02-owner-regressions-393-judgment.md`: the owner regressions on #393's build `61215c0b` against
  question 193's signals (86 cases: 45 pass, 39 in part, 1 fails, 1 not judged; against #389's build 8 better, 6 worse;
  the low-calorie runs 6, 4 and 1 fails, 4 better; the new turmeric case of owner answer 216a in part): 111 of 113 checks
  pass by their second call, none never passes, 1 call fails on format; no pasted limits; the library route's errors
  from 43% to none; answers still changed after a passing check; three regression cards published when the account's
  saving was switched on from outside the run (owner questions 218 and 219).
- `audits/2026-11-05-owner-regressions-412-judgment.md`: the owner regressions on #412's build `bf3581aa`: the 41
  runs NCBI's PubMed outage spared (19 pass, 22 in part, none fails; 4 better and 1 worse than on #394's build),
  the two sleep apnea cases, and the forum reader's two faults, fixed in #413; the 61 outage runs wait for a rerun.
- `audits/2026-11-03-owner-regressions-394-judgment.md`: the owner regressions on #394's build `b9e658e2` against
  question 193's signals (85 cases: 40 pass, 44 in part, 1 fails; against #393's build 7 better, 12 worse, eight of
  them for the plain-answer note dropped after the check; the low-calorie runs 4, 6 and none fails, 1 not judged):
  108 of 111 checks pass by their second call, none never passes, 1 call fails on format, 33 cases pass twice in a
  row; the forum reader raised the median threads read from 3 to 7; its threads refused as key sources and its
  searches capped at 7; InfoAccess stuck from about 23:22 UTC; two runs lost to OpenAI's capacity, to be rerun.
- `audits/2026-11-02-meaning-judge-development.md`: the meaning judge of owner answer 221 (a Claude API call in the
  final check, for the owner's dev accounts only, notes only apart from holding findings drawn from YouTube comments),
  measured on #393's run as development data: 116 calls for USD 3.47, about USD 0.03 and 7 s a call; agreement with
  the judges' known cases 4 of 4 (YouTube comments), 33 of 35 (comparison backing), 13 of 14 (limits) and 5 of 5
  (findings that stand on their own); USD 16.30 in all for development; the rubric frozen for validation on #394's run.
- `audits/2026-11-04-meaning-judge-validation.md`: the meaning judge's frozen rubric (`2026-11-02.6`) on #394's run as
  validation: 111 calls for USD 3.20; against the judges' verdicts, read blind, comparison backing agrees on 68 of 90
  items (21 of 35 problems caught, 8 of 55 sound items flagged; 33 of 35 in development); 12 of its 16 limit flags
  hold, but it caught 1 of the 9 limits the judges named; the YouTube and stand-alone jobs had no labels (card saving
  off) and were read by hand; production's judge stays off; #394's run is now development data.
- `superpowers/plans/2026-11-05-next-build.md`: the build after #412: HRP 20.6.39 (owner answer 244a, the spread of
  individual results in a trial); then the YouTube scout's budget and failures, figures as images, the features on the
  account page, two final-check faults from the CPAP test, and the meaning judge's revision.
- `superpowers/plans/2026-11-05-study-map.md`: the study map (UDA item of 31 Oct, owner request): a small map of the
  studies behind a conclusion that combines them, checked only where the check is exact, as notes; the owner said yes
  to its HRP wording (answer 249a), and HRP 20.6.40 carries the rule.
- `superpowers/plans/2026-11-02-web-app-engine-trial.md`: the engine a web app would run on (owner answer 221): Claude
  Opus 5.5 through the Claude API drives AskRigor's tools, signed in as the dev account (owner answer 222a), refusing
  saves and account changes; the cases and the blind judging against ChatGPT's run; since the owner's question at
  23:15 UTC, the sample on Claude workers on the owner's Claude plan (`scripts/web-engine-worker.mts`), not the API.
- `audits/2026-11-02-web-app-engine-trial.md`: the trial's record: the 3-case pilot cost $13.00 (16.8, 5.8 and 18.8
  minutes, ChatGPT 15.8, 6.8 and 24.8), every check passed at its first call, Claude loaded almost none of the
  protocols, so the engine now carries the AskRigor skill and a guard; a free blind check judged Claude's answers
  better in all three; the sample runs in two stages (owner answer 226b) on the Claude plan, so API spending ends at
  $13.09. Stage 1 (3 Nov) answered all three and passed every check; two blind judges agreed only on `r376`, for
  ChatGPT's answer, where AskRigor's Reddit reader couldn't open a thread for Claude, so stage 2 didn't run and the
  trial ends about level.
- `audits/2026-11-01-owner-regressions-389-judgment.md`: the owner regressions on #389's build `ce7a664b`, with the
  outage's 23 cases rerun, against question 193's signals (85 cases: 44 pass, 37 in part, 3 fail, 1 not judged; the
  low-calorie runs 2, 8 and 1 fails; the four new cases all in part): 110 of 112 checks pass by their second call, none
  never passes, 2 calls fail on format, 40 cases pass twice in a row; the forum-depth note left the median at 2 threads
  read; the cause of the pasted limits, and what each finding comes to.
- `audits/2026-10-31-owner-regressions-387-judgment.md`: the owner regressions on #387's build `00e9b6de` against
  question 193's signals, all five met (85 cases: 49 pass, 34 in part, 1 fails, 1 not judged; the low-calorie runs 4,
  7 and none fail): every check passes by its second call, none never passes, no call fails on format, 40 cases pass
  twice in a row; 205a's limits, and what each finding comes to.
- `audits/2026-10-30-owner-regressions-384-judgment.md`: the owner regressions on #384's build `d8beec2d`, both runs
  against question 193's signals (85 cases: 45 pass, 38 in part, 1 fails, 1 not judged; the low-calorie runs 4, 7 and
  none fail): 103 of 108 checks pass by their second call, none never passes, 6 calls fail on format, and what each
  finding comes to, with the fixes built for the next build.
- `audits/2026-10-29-next-build-production-release.md`: release of #381 (owner question 194): the checked answer in
  the panel, a fixed tool list, the plain answer for free accounts, older cards under a topic, video and comment fixes.
- `audits/2026-10-27-next-build-production-release.md`: release of #380 (owner question 188): Atlas navigation, detailed bug
  reports, lessons naming existing rules, research building on the Atlas.
- `audits/2026-10-27-owner-regressions-judgment.md`: the owner regressions on #375's build `ddba2b79` (85 cases: 41 pass,
  40 in part, 3 fail, 1 refused by OpenAI's filter), with three recurring classes found at the mechanism level.
- `audits/2026-10-28-final-check-burden-diagnosis.md`: why the owner's bug reports keep coming back (owner answer
  192c): exact counts over the regression and lane runs since 15 Oct (fields per final-check call 19 to 39, a median
  of 5 calls to a pass, 9.6% of next steps asking for research, full passes flat at 36 to 41), the diagnosis, and the
  change put to the owner as question 193.
- `audits/2026-10-28-owner-regressions-judgment.md`: the owner regressions on #380's build `0a315a91` (85 cases: 41
  pass, 42 in part, 1 fails, 1 refused by OpenAI's filter); 51 of the 62 unmet criteria are the AI's own research, and
  five of the six stopped checks were the check's own fault.
- `audits/2026-10-20-carried-state-production-release.md`: release of #346 (owner questions 109 to 113, 117 and 120 to
  123, released on 124a): lessons #32 to #37 and carried state, with HRP 20.6.27, Universal 20.5.44, production
  acceptance and the Codex plugin refresh, and the owner regressions (13 of 30 cases met every criterion, none failed;
  the final check passed in 29 of 32); the case-by-case judgment is `audits/2026-10-20-owner-regressions-judgment.md`.
- `audits/2026-10-21-planted-error-test.md`: the planted-error test (owner answer 131c, UDA#371 method 6): 16
  runs through the owner's Codex with no paid model API, eleven invented study reports with one planted error each
  or none (tables, flattened tables, a supplement, a figure image, an embedded instruction), two with a table in
  AskRigor's own one-line form, and three real papers whose published correction names a table error; blinded
  two-reader scoring; fixtures, keys and held-out cases in `evaluation/planted-errors/`.
- [Long drafts and AskRigor’s own review, 9 December 2026](audits/2026-12-09-long-draft-review-test.md) compares how reviewers read six long answers and one reconstruction.
- `audits/2026-10-21-owner-answers-125-137-production-release.md`: release of #350 (owner answers 125 to 137 and
  128b, the book-review item): HRP 20.6.28, Universal 20.5.45, the final check's serious-harm screen, the October
  ledger reset (145a), production acceptance and the plugin reinstall, and the owner regressions run with the
  owner's personal Codex instructions off (50 cases: 21 met every criterion, 1 failed; the final check passed in 44);
  the case-by-case judgment is `audits/2026-10-21-owner-regressions-judgment.md`.
- `audits/2026-10-22-owner-answer-158a-dev-account.md`: the owner's account listed as a dev account in production on
  owner answer 158a (one `runtime.env` line, `research-mcp` recreated on the same image, acceptance and rollback).
- `audits/2026-10-22-owner-answers-138-154-production-release.md`: release of #358 (owner answers 138b to 154 and the
  fixes for AskRigor#354 to #357, released on 151a): HRP 20.6.29, Universal 20.5.46, migrations 0012 to 0015 and the
  review role's context grant, the privacy page of October 22, 2026, the October ledger at the owner's $18, production
  acceptance (the video read did not complete), the plugin reinstall, and the owner regressions after the owner's
  ChatGPT app refresh (65 cases: 23 met every criterion, 2 failed, 1 was refused by OpenAI's filter; the final check
  passed in 55); the case-by-case judgment, with the answers changed after their check, is
  `audits/2026-10-22-owner-regressions-judgment.md`.
- `audits/2026-10-22-owner-answers-149-163-production-release.md`: release of #361 on owner answer 162a, with
  163a's one-line acceptance fix. It holds Atlas phases 1 and 2, notice v3, owner answers 149a to 161a and the #359
  fixes, with HRP 20.6.31 and Universal 20.5.46. It covers:
  - migrations 0016 and 0017, and the review role's Atlas grants;
  - the Docker database tests;
  - production acceptance, with no video read (zero spend);
  - the Atlas review, switched on last;
  - the privacy page and the terms of October 22, 2026, and the plugin reinstall;
  - the owner regressions of 23 Oct, after the owner's ChatGPT app refresh and notice acceptance (79 cases: 38 met
    every criterion, 2 failed, 1 was refused by OpenAI's filter; the final check passed in 73); the case-by-case
    judgment is `audits/2026-10-23-owner-regressions-judgment.md`.
- `audits/2026-10-25-owner-answers-165-176-production-release.md`: release of #367 on owner answers 176a and
  "175: send": the Atlas (decision 171: notice v4, publishing at save, the public pages, sign-in, votes and comments
  built and off until the Auth0 secret is in, the regression runs' save switch), the held YouTube findings with no
  expiry (173, 175), Atlas phase 3 and owner answers 165a to 174a, with HRP 20.6.31 and Universal 20.5.46 unchanged.
  It covers:
  - migrations 0018 to 0023 and both roles' exact grants;
  - the Docker database tests and CI's database steps;
  - production acceptance, the pages switched on, and the privacy page and the terms of October 25, 2026;
  - the plugin receipt without a reinstall, the 217 test cards set aside, and the email to YouTube;
  - what waits: the move of cards 7, 12 and 209, the owner's app refresh and notice acceptance, the regressions, and
    the Auth0 secret.
- `audits/2026-10-25-security-updates-and-atlas-votes-production-release.md`: the evening of 25 October, on owner
  answers 177a and 178a: votes and comments switched on with the Atlas app's client secret moved to the server unseen,
  the move of cards 7 and 209's YouTube findings (card 12 left for question 179), and the release of #372 (zod 4.6.7,
  body-parser 2.4.0 and fast-uri 3.1.9 for Dependabot alerts 25 to 33, with zod 4.6's JSON Schema form), its
  acceptance, the plugin check and the regression poller on the new build; then the Atlas sign-in fix (#373), on
  owner answer 180a, and on 26 October card 12's move and the signed-in pages (#374, owner answer 181a).
  The owner regressions on #372's build (80 cases, 25 to 26 Oct: 36 met every criterion, none failed, 8 checks
  stopped, 2 runs ended without an answer) are judged case by case in
  `audits/2026-10-26-owner-regressions-judgment.md`, with the carried state's turn problem (finding 1).
- `audits/2026-10-26-regression-fixes-production-release.md`: release of #375 on owner answer 185b (26 October): the
  fixes for the judgment of the 25 to 26 Oct regressions (the final check's turn identity, steps no call can close,
  collapsed caveats and five small defects), `publish_cards` for the owner's cards saved before `public_value`
  (182a, then 27 findings published), and the regression list's five study-given cases (184a). No migration or
  site change; the plugin unchanged; the regression run waits for the owner's ChatGPT app refresh.
- `audits/2026-10-22-owner-answer-149-protocol.md`: owner answer 149a, from the 21 Oct regression case Responders
  (question 136): HRP 20.6.30 adds the core rule `CountsNeedTheirGroupSizes` (no percentage, difference or ratio from
  counts until their group sizes are reconciled), with the new size, SHA-256 and tests; built, not yet released.
- `audits/2026-10-22-owner-answer-161-protocol.md`: owner answer 161a, from lesson #49: HRP 20.6.31 adds the rule
  `SocialMediaWholeThreadAudit` to `SourceVerificationAndCitationAudit`, outside the core (a social-media post's
  claims are graded on the author's complete thread; inaccessible material leaves the audit incomplete), with the
  lesson's three cases as stress cases and owner regressions, the new size, SHA-256 and tests; built, not yet released.
- `audits/2026-10-16-report-identity-production-release.md`: release of #337 and #338 (owner questions 96 to 101)
  and #340 (questions 100 and 102): the final-check fixes from the 15 Oct regressions, protocol loading in one
  call, the owner's mobile notice (Universal 20.5.43), HRP 20.6.25 with `ProposeDiscriminatingTest` and lessons
  #30 and #31 (forum report identity, dosed comparisons, named communities, the check line), and the final
  check's MCP Apps panel, with production acceptance and two Codex plugin refreshes; the owner regressions
  follow the owner's app refresh.
- `audits/2026-10-09-product-identity-finalizer-production-release.md`: release of #288 and #290 (owner question 60):
  exact product identity, the final-check contract and HRP 20.6.13 / Universal 20.5.37, with the plugin refresh.
- `audits/2026-10-09-offline-access-production-release.md`: release of #289 and #291 (owner question 56):
  `scale_results`, sign-in asking for `offline_access`, and the owner's remaining Auth0 step.
- `audits/2026-10-07-buyer-review-production-release.md`: release of #285 (owner question 43): the final
  check requires the buyer-review lane for a product people buy.
- `audits/2026-10-07-consilience-production-release.md` and `.json`: release of #282 and #283 (owner
  questions 40 and 41): HRP 20.6.11 and Universal 20.5.35 (consilience), reworded write-tool descriptions,
  plugin refresh, and a deploy-script note on `docker compose run` and stdin.
- `audits/2026-10-07-connector-fixes-production-release.md` and `.json`: release of #280 and #281 (owner
  questions 37 and 39): refused calls explain themselves, YouTube comment repeats, Gemini credit errors.
- `audits/2026-10-04-release-production-release.md` and `.json`: release #277 (owner
  questions 34 and 35): 15 pull requests, HRP 20.6.10 and Universal 20.5.34, 33 tools,
  "check this video", ChatGPT's metadata-document sign-in, the version display; build,
  transfer, rollback state, the in-image probe, the privacy wording release and plugin receipts
- `audits/2026-10-03-check-this-video-live-acceptance.md`: pre-release live
  check of `extract_youtube_video_claims` on three public videos and one
  follow-up with the unbilled Gemini key: timings, claim counts, the Pacific-day
  ledger, Gemini's times checked against creator chapters (captions were
  unreachable), and the open privacy-notice and product-interface gates
- `audits/2026-09-11-longitudinal-evidence-production-release.md` and `.json`:
  exact PR #214 protocol/evidence-contract release, immutable backend image and
  rollback, authenticated Universal 20.5.23 and HRP 20.5.28 worker readback,
  installed-plugin continuity, OAuth Action projection, and promotion-timer
  acceptance
- `audits/2026-08-20-gemini-skill-upload-security-bisect.md`: exact-hash Gemini
  Spark upload controls, scanner nondeterminism, clause interaction bisect, and
  the clean-passing canonical v15 promotion boundary
- `audits/2026-08-21-gemini-candidate-comment-audit.md` and
  `audits/2026-08-21-youtube-rediscovery-packet.json`: first accepted compact
  Gemini handoff's three-pool AskRigor comment audit, terminal acquisition
  receipts, non-identifying rediscovery leads, and explicit incomplete-HRP
  boundary
- `audits/2026-08-21-unspecified-hip-pain-full-hrp.md` and
  `audits/2026-08-21-unspecified-hip-pain-source-ledger.json`: completed
  diagnosis-contingent hip-pain synthesis, formal and registry evidence,
  six-pool Forum Signal receipts, bidirectional transfers, evidence-frontier
  stopping audit, and creator-transcript access boundary
- `audits/2026-08-21-compact-claim-citation-display.md` and
  `custom-gpt-citation-display-regression-v0.1.0.json`: deterministic citation-
  density evidence and the compact reader-facing source-mapping regression
- `audits/2026-08-21-treatment-landscape-selection-lock.md`: validated narrow-
  selection failure, independent breadth/depth gates, deterministic controller,
  privacy boundary, regressions, and Universal lesson disposition
- `audits/2026-08-22-treatment-landscape-lesson-closeout.md`: immutable
  AskRigor source receipt plus exact Universal promotion, closeout, and
  post-merge verification receipts
- `audits/2026-08-24-hermes-worker-pilot.md`: pinned official Hermes runtime,
  held-out controller benchmark, repeated no-tools smoke receipt, fail-closed
  final-response guard, secret boundary, and explicit non-production limits
- `audits/2026-08-29-cumulative-living-evidence-prior-work.md`: bounded
  provenance, living-review, evidence-map, quality-framework, database, and
  provider-policy scan; explicit compose decision and external pilot baselines
- `audits/2026-08-29-second-account-plugin-acceptance.md`: fresh ordinary-Chat
  second-account plugin connectivity, repeated Universal-version rendering
  defect, bounded aspirin benchmark stall, and isolated full-text validator
  latency receipt
- `audits/2026-08-29-production-living-evidence-readthrough.md`: exact
  study-audit repository reuse, fail-closed compatibility gates, private VPS
  deployment and curated source-free seed, deterministic/real-PostgreSQL
  evidence, direct miss/drift/hit checks, installed-package receipt, and fresh
  primary-account ChatGPT reuse acceptance
- `audits/2026-08-30-research-frontier-ledger.md`: requested-versus-confirmed
  formal discovery coverage, append-only candidate/trail decisions, gap-aware
  delta state, zero-community persistence, deterministic derived views,
  real-PostgreSQL dump/wipe/restore evidence, protected merge, exact production
  migration/rollback, direct MCP reuse, installed-package, and fresh primary-
  account product acceptance
- `audits/2026-08-31-research-frontier-readonly-tool.md`: dedicated exact-
  selector frontier operation 22, partial-corpus evidence inclusion correction,
  HRP 20.5.24, real-PostgreSQL and full-gate receipts, byte-derived package and
  catalog identities, and separate local operational/scientific versus pending
  release adequacy
- `audits/2026-09-08-interview-evidence-information-gain.md`: prior overlap,
  recurrence/interview defects, Universal 20.5.22 and HRP 20.5.26 routing,
  frozen-v0.1 boundary, v0.2 evidence extension, human-interface requirement,
  supplied-method provenance, and migration/validation receipts
- `audits/2026-09-10-longitudinal-evidence-phenotype-etiology.md`: existing
  evidence-direction and patient-history overlap, the pre-differential
  longitudinal constraint gap, phenotype–etiology firewall, already-present-
  evidence correction classification, Universal 20.5.23 and HRP 20.5.28,
  frozen v0.1/v0.2 boundary, and v0.3 method/contract receipts
- `superpowers/plans/2026-08-31-research-frontier-catalog-discovery.md`:
  bounded read-only lexical topic/question discovery before exact frontier
  retrieval, with explicit no-match, partial/gap, currentness, privacy, and
  no-write boundaries
- `audits/2026-08-31-research-frontier-catalog-discovery.md` and its machine
  JSON: operation-23 local candidate, real-PostgreSQL catalog/restore evidence,
  24-tool standard versus capacity-bounded 22-tool Gemini catalogs, package and
  generated-artifact identities, and separate local versus release adequacy
- `audits/2026-08-31-research-frontier-catalog-production-release.md` and its
  machine JSON: PR #157 merge, immutable production image and rollback, direct
  24/22-tool acceptance, exact cachebuster reinstall, connector-schema refresh,
  and fresh primary ordinary-Chat product acceptance
- `audits/2026-08-31-pr148-release-boundary-closeout.md` and its machine JSON:
  issue #150 owner-source adoption, exact current-main production image and
  rollback, synchronized MCP/plugin/package/editor/protocol consumers, fresh
  primary ordinary-Chat operation-22 acceptance, and separate operational,
  bounded-scientific, release, and root-product states
- `audits/2026-08-31-issue150-synthetic-gap-loop.md` and its machine JSON:
  local-only synthetic prolactinoma gap page, provenance-first intake,
  equal-weight non-remission comparator, lifecycle propagation, linked research
  boundary, headless Brave acceptance, and separate operational, bounded-
  scientific, and no-public-release verdicts
- `directives/2026-09-02-mast-live-lineage-admission-narrow-port.json`,
  `directives/2026-09-02-mast-live-admission-credential-bootstrap.json`, and
  `audits/2026-09-02-mast-live-runtime-admission-accepted.json`: source-bound
  narrow Mission Control compatibility port, two-principal secret-safe ingest
  bootstrap, exact Node v24.18.0 deterministic and isolated gates, and live
  L1-L5 acceptance authorizing zero-spend MAST generation to resume at sequence
  15 without rerunning the first 14 responses
- `audits/2026-09-02-mast-blinded-evaluator-v2-packet-order-preflight-corrected.json`:
  mechanical retirement of two incomplete-input packet-QA runs with zero valid
  judgments, explicit canonical source option order in every v2 packet, and a
  fresh 96-packet/192-slot blinded preflight with the condition map still sealed
- `audits/2026-09-02-mast-blinded-evaluator-v2-unresolved-slot.json`:
  exact source-fixed halt after primary ordinal 30 exhausted two byte-identical
  `INVALID_JSON` attempts, with 29 valid judgments retained, no later dispatch,
  no unblinding or aggregation, and zero external spend
- `audits/2026-09-06-mast-post-gate-evidence-export-blocked.json` and
  `superpowers/plans/2026-09-06-mast-four-arm-base-post-gate-closeout.md`:
  source-bound deterministic post-gate closeout, exact private archive and
  manifest receipts, accepted browser attachment blocker, preserved private
  result boundary, zero external spend, and the new-directive reopening rule
- `audits/2026-09-06-mast-preserved-archive-delivered.json`:
  owner-restored file access, fresh source-bound authorization and admission,
  one submission of both preserved files, persisted provider attachment bindings,
  and a receiving-side matching-SHA-256 receipt; no payload inspection or spend
- `audits/2026-09-02-context-checkpoint-terminal-handoff-supervision-feedback.json`:
  automatic delivery of the worker-stop control defect to Mission Control and
  the provider-throttled, retry-required response state without evaluator content
- `directives/2026-09-02-zero-spend-chatgpt-mast-blinded-evaluator-v2-retry-extension.json`
  plus its source and runtime-admission receipts: exact Project Manager carry-
  forward directive, source identity, four-attempt mechanical completion
  ceiling, and Mission Control `mayExecute: true` for ordinal 30 attempt 3
- `audits/2026-08-30-openai-plugin-portal-readback.md`: current official public-
  submission requirements, signed-in individual/business verification labels,
  accessible empty plugin portal, no-action boundary, and publisher-identity/
  data-residency evidence at the time of observation
- `audits/2026-08-30-mayan-roots-publisher-alignment.md`: owner-selected
  AskRigor-product/Mayan-Roots-LLC-publisher split, official listing boundary,
  deployed public/plugin alignment, exact receipts, rollback, and still-open
  business-verification gate
- `audits/2026-08-30-primary-plugin-max-acceptance.md`: fresh primary-account
  ordinary-Chat AskRigor attachment on 5.6 Sol Max, exact live protocol/PubMed
  readback, Custom GPT missing-tool control, and second-profile access boundary
- `public-atlas/COMMUNITY-FORUM-SYNTHETIC-LAB-RECEIPT.md`: reconciled PR #142,
  pinned loopback-only Discourse acceptance, executable forum/lead
  contract-migration-service fixtures, exact deterministic verification, and
  separate synthetic-operational, scientific, and release verdicts
- `public-atlas/COMMUNITY-FORUM-PRIVACY-PROVENANCE-MATRIX-RECEIPT.md`: exact
  30-case hostile audit and synthetic closure of reidentification, minor,
  external/deleted-source, incomplete-hearsay, and paid-private-intake gaps,
  with migration 0007, 20-check PostgreSQL evidence, and no-release verdicts
- `synthetic-evidence-gap-lab.md`: local-only prolactinoma gap-to-research
  vertical slice, existing-service composition, provenance-first contribution,
  equal-weight non-remission comparator, correction/withdrawal propagation,
  headless Brave acceptance, and explicit no-recruitment/no-release limits
- `public-evidence-gap-intake.md`: smallest public self-serve evidence-gap form,
  partial-case retention, equal-value comparison recruitment, private encrypted
  narrative storage, recovery-key inspection/withdrawal, authenticated GPT
  review projection, and explicit deployment/privacy limitations
- `treatment-landscape-workflow.md`: living Mermaid map of broad discovery,
  separate selection coverage and per-video depth, bidirectional reopening, and
  bounded synthesis
- `external-study-evidence-sources.md`: internal Crossref publication-event and
  FORRT FLoRA relationships, Retraction Watch snapshots, the Phase D2-D5
  composite coordinator and formal/full-text/session enforcement, bounded
  content-addressed artifacts, signed structural receipts, typed method-audit
  references, provider/attribution boundaries, and non-production scope
- `optional-external-study-evidence-adapters.md`: disabled-live PubPeer and
  Epistemonikos authorized-provider contracts, bounded content/status rules,
  controller enforcement, activation prerequisites, and privacy boundary
- `gemini-spark-setup.md`: automated server-side Gemini Google-Search scout,
  protected paid-provider configuration, privacy/cost bounds, strict query-
  reconciled candidate packet, independent YouTube identity validation,
  provisional-summary boundary, removal path, and acceptance check
- `gemini-connector.md`: disabled-by-default sign-in for Google's Gemini app (owner answer 386b): AskRigor's own
  authorization server at `/oauth/gemini` for `/mcp/gemini`, its settings, Auth0 callback, release steps and rollback.
- `claude-connector.md`: disabled-by-default `/mcp/claude` surface for the
  Claude custom connector (own OAuth audience and client, transport-level 401,
  same functionality as `/mcp`), Auth0 setup, verification and rollback
- `live-validation-v3.md`: bounded live-validation procedure
- `release-evidence-v0.1.0.md`: current release evidence
- `public-review-checklist.md`: public-release review gate
- `public-review-cases-v0.1.0.json`: extended 6+3 machine-readable regression cases
- `forum-signal-routing-matrix-v0.1.0.json`: synthetic 15+9 Forum Signal
  applicability matrix; selected cases are pending fresh Custom GPT acceptance
- `treatment-option-space-matrix-v0.1.0.json`: synthetic 9+6 decision-breadth
  matrix separating broad treatment-pathway review from narrow intervention work
- `heterodox-discovery-weighting-matrix-v0.1.0.json`: synthetic eight-case
  matrix for YouTube candidate quality, intervention decomposition, decisive-
  comparator scope, transportability, and non-dismissive heterodox weighting
- `youtube-evidence-frontier-held-out-v0.1.0.json`: held-out synthetic
  popularity/clickbait/stage-mismatch/transcript-selection regression
- `public-submission-packet-v0.1.0.json`: exact 5+3 portal selection, listing
  handoff, 26-tool inventory binding, non-secret portal readback, and external-
  gate states
- `public-submission-demo-recording.md`: bounded privacy-safe reviewer recording
  script
- `public-review-automation.md`: bounded direct-MCP and Responses API review runner
- `tool-inventory-v0.1.0.json`: generated tool inventory
- `research-contributor-access.md`: reciprocal free-contributor versus
  entitled paid-private contract, pseudonymous identity, pending-proposal
  boundary, least-privilege runtime, and known limitations
- `research-contribution-promotion-scheduler.md`: hardened five-minute
  scheduling of the separate exact owner-accepted promotion runner, credential
  isolation, failure visibility, upgrade synchronization, and rollback
- `audits/2026-09-01-owner-review-promotion-candidate.md` and `.json`:
  owner-only exact-hash proposal disposition, function-only review role,
  one-shot idempotent promotion, real-PostgreSQL and complete-gate evidence,
  and separate operational/scientific/release adequacy states
- `audits/2026-09-01-owner-review-promotion-directive.json`,
  `audits/2026-09-01-owner-review-promotion-owner-source.txt`, and
  `audits/2026-09-01-owner-review-promotion-final-review.txt`: independent
  owner-source, corrected Extra High topology/tool-surface, and final PASS
  review receipts
- `superpowers/plans/2026-09-01-promotion-scheduler.md`: exclusive bounded plan
  for scheduling only the already owner-accepted one-shot promoter
- `audits/2026-09-01-promotion-scheduler-candidate.md` and its machine JSON:
  test-first hardened systemd candidate, exact one-item accepted-intent
  boundary, credential isolation, deterministic gates, and pending release state
- `audits/2026-09-01-promotion-scheduler-production-release.md` and its machine
  JSON: protected initial and repair merges, exact installed unit/image-selector
  bytes, safe failed-attempt recovery, manual and real timer-triggered
  acceptance, unchanged production runtime, and rollback evidence
- `audits/2026-09-01-owner-review-promotion-production-release.md` and its
  machine JSON: PR #161 merge, exact production image and rollback,
  function-only owner review, one-shot hash-bound promotion, 27-tool MCP and
  eight-file plugin synchronization, and fresh primary Extra High acceptance
- `audits/2026-09-01-reciprocal-research-access-candidate.md` and `.json`:
  exact local candidate verification, package receipt, and separate operational,
  scientific, and release-adequacy states
- `state/MAST-FOUR-ARM-BASE-PILOT-CURRENT-STATE.md`, its active lesson contract,
  `directives/2026-09-02-mast-runtime-admission-recovery.json`, and
  `audits/2026-09-02-mast-runtime-admission-unavailable.json`: source-bound
  zero-spend ChatGPT consumer MAST generation state, the no-evaluation embargo,
  14-response private freeze boundary, and the scoped live Mission Control
  admission-endpoint 404 blocker before sequence 15
- `mast-derived-clinical-management-regressions-v0.1.0.json`: sanitized
  DEVELOPMENT-only Neuro007, Derm001, Heme010, Endo002, and Pulm005 behavior
  checks for HRP 20.5.27 and benchmark-target integrity; frozen benchmark results
  and private clinical payloads remain outside this artifact
- `evaluation/governance/development/benchmark-target-integrity-reviews.json`:
  registered, executable development-only target-integrity assessments that keep
  benchmark conformity separate from clinical validity and fail governance
  verification when a review is incomplete or its expected decision drifts
- `../project/CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md`: dedicated compact source
  for the Custom GPT worker/display contract; complete research policy and
  completion authority remain server-side
- `custom-gpt-instructions.md` (repository path
  `docs/custom-gpt-instructions.md`): generated Custom GPT instruction
  artifact; Knowledge remains empty
- `custom-gpt-action-openapi.json`: generated four-operation controlled
  research Action schema plus the separately consequential lesson Action;
  low-level retrieval and Gemini scouting remain server-internal and MCP
  exposes the dedicated read-only frontier query as tool 22
- `custom-gpt-sync.json`: SHA-256 source/artifact synchronization ledger
- `custom-gpt-actions-setup.md`: exact editor, secret, enablement, rollback, and
  synthetic test handoff
- `custom-gpt-action-live-acceptance.md`: deployed direct production receipts
  for the 11-case synthetic matrix, including the current-protocol UI pass,
  lesson-consent safe failure, and remaining editor/UI fields retained as
  pending rather than inferred from server evidence


## Evidence-methods research (in progress)

- [Users' Guides / meta-analysis audit plan](superpowers/plans/2026-12-05-users-guides-methodology-audit.md): owner-directed critical comparison of the 2015 Users' Guides, the attached Borenstein et al. 2021 meta-analysis book, current Cochrane/GRADE resources, causal inference, and HRP/Universal; records the superseded planning-tool blocker and the successful AskRigor planning action. The audit is documentation only.
- [Evidence memo 01 — book inventory and ROBINS-I/GRADE dispute](research/users-guides-methodology-audit/01-evidence-and-contradictions.md): resource 4 inventory, chapter map, primary-source chronology, Guyatt/GRADE positions, ROBINS-I V1/V2 scope and misuse, provisional contradiction register.
- [Evidence memo 02 — current Cochrane/GRADE and meta-analysis conflicts](research/users-guides-methodology-audit/02-current-guidance-and-meta-analysis-conflicts.md): current version/access notes, dual GRADE pathways for NRSI, Borenstein versus Cochrane on model choice, ROB-ME, heterogeneity, thresholds, QUADAS-3 and resource 5 access.
- [Evidence memo 03 — Users' Guides chapter review and HRP crosswalk](research/users-guides-methodology-audit/03-users-guides-chapter-review-and-hrp-crosswalk.md): 18-chapter analysis, HRP strengths, tensions, stale tools and proposed but unapproved gaps.
- [Evidence memo 04 — individual-response spread rule audit](research/users-guides-methodology-audit/04-spread-of-individual-results-causal-audit.md): review of HRP SpreadOfIndividualResults against the didgeridoo RCT, potential-outcomes identifiability, and 2024 bounds on treatment-effect heterogeneity.
- [Evidence memo 05 — Introduction to Meta-Analysis detailed review](research/users-guides-methodology-audit/05-introduction-to-meta-analysis-detailed-review.md): chapter-level review of the attached second edition, including unlisted supplemental chapters 50–52, internal inconsistencies, model-choice and publication-bias cautions, dependent effect sizes, and HRP gaps.
- [Evidence memo 04a — treatment-response heterogeneity dispute](research/users-guides-methodology-audit/04-treatment-response-heterogeneity-and-hrp-rule-audit.md): balanced comparison of SD_IR, SD_D/potential-outcomes bounds, the 2025 critique and 2026 response/reply, and proposed HRP correction.
- [Evidence memo 05a — random-effects and heterogeneity guidance](research/users-guides-methodology-audit/05-random-effects-and-heterogeneity-guidance-conflicts.md): detailed Borenstein/Cochrane comparison, I², prediction intervals, meta-regression and current HRP alignment.
- [Evidence memo 06 — Hernán & Robins causal inference crosswalk](research/users-guides-methodology-audit/06-hernan-robins-causal-inference-and-hrp-crosswalk.md): source/version limitations, identification assumptions, target trials, and HRP comparison.
- [Evidence memo 07 — ROBINS-I, Core GRADE and pragmatic pathways](research/users-guides-methodology-audit/07-robins-i-core-grade-and-pragmatic-pathways.md): Guyatt's exact position, current GRADE dual pathway, ROBINS-I V2 draft and Penn CEP adaptation.
- [Evidence memo 08 — noninferiority appraisal gap](research/users-guides-methodology-audit/08-noninferiority-and-estimand-appraisal-gap.md): HRP gap analysis against Users' Guides Chapter 7, ICH E10, FDA guidance, ICH E9(R1) and CONSORT extension.
- [Evidence memo 09 — decision log and open questions](research/users-guides-methodology-audit/09-decision-log-and-open-questions.md): provisional retain/adapt/reject/defer decisions, cross-resource contradictions, source-access limits, and the AskRigor planning action that cleared the earlier blocker.
- [Recovery note 00 — prior review persistence](research/users-guides-methodology-audit/00-prior-review-recovery-and-persistence.md): records that the earlier Users' Guides review had no verifiable GitHub artifact and documents the reconstruction.
- [Evidence memo 09a — design-specific risk-of-bias tool map](research/users-guides-methodology-audit/09-design-specific-risk-of-bias-tool-map.md): routes intervention effects, exposure effects, diagnosis and prognosis to appropriate tools; compares ROBINS-I, ROBINS-E, Newcastle-Ottawa and QUADAS versions.
- [Evidence memo 10 — dependent effect sizes and unit of analysis](research/users-guides-methodology-audit/10-dependent-effect-sizes-and-unit-of-analysis.md): repeated outcomes/timepoints, multi-arm shared controls, clusters, crossovers and current Cochrane/HRP coverage.
- [Evidence memo 11 — effect-size metrics and precision](research/users-guides-methodology-audit/11-effect-size-metrics-conversion-and-precision.md): Chapters 3–9 of Borenstein, including conversion assumptions, OR/RR distinctions and precision versus validity.
- [Evidence memo 12 — fixed-effect terminology](research/users-guides-methodology-audit/12-fixed-effect-fixed-effects-terminology.md): distinguishes common-effect, fixed-effect, fixed-effects and random-effects estimands.
- [Evidence memo 13 — synthesis, Simpson's paradox and further methods](research/users-guides-methodology-audit/13-effect-size-synthesis-simpsons-paradox-and-further-methods.md): Chapters 36–43, p-value methods, rare events, Bayesian synthesis and psychometric methods.
- [Evidence memo 14 — reporting, cumulative analysis and software COI](research/users-guides-methodology-audit/14-reporting-cumulative-analysis-criticisms-and-software-coi.md): Chapters 44–49, synthesis purpose, reporting, cumulative evidence, meta-analysis criticisms and CMA financial disclosure.
- [Evidence memo 15 — synthesis without meta-analysis (SWiM)](research/users-guides-methodology-audit/15-synthesis-without-meta-analysis-SWiM.md): distinguishes unstructured narrative/vote counting from rigorous structured synthesis when quantitative pooling is inappropriate.
- [Evidence memo 16 — synthetic regression tests and current causal-inference crosswalk](research/users-guides-methodology-audit/16-synthetic-regression-tests-and-current-causal-inference-crosswalk.md): ten worked assertions, the current What If source boundary and the HRP causal-method crosswalk.
- [Evidence memo 17 — multiverse analysis and analytic flexibility](research/users-guides-methodology-audit/17-multiverse-analysis-and-analytic-flexibility.md): maps defensible analysis choices, dependence and inference, and AskRigor's current coverage and remaining gaps.

## Privacy

- `living-evidence-source-storage-policy.md`: approved isolated-pilot and
  curated production read-through boundary for complete AskRigor-authored
  analysis, explicit partial capture, source licensing, freshness, retention,
  and zero durable YouTube/community records
- `living-evidence-repository-threat-model.md`: persistence trust boundaries,
  append-only/versioning attacks, lossless-analysis controls, SELECT-only VPS
  read-through, private Railway gate, restore equivalence, and residual
  production requirements
- `../infra/living-evidence-production/README.md`: private VPS PostgreSQL,
  SELECT-only reader, curated stdin import, activation, acceptance, and rollback
  runbook for production study-audit read-through
- `privacy-data-map.md`: data classes, flows, exclusions, and handling
- `owner-regressions.md`: the owner's reported regressions as synthetic prompts with pass criteria, run at
  every release and reported in three stages (loaded, executed, finalized)
- `audits/2026-09-08-google-youtube-api-compliance-review.md`: source,
  production, and Google Cloud evidence for YouTube authentication, collection,
  transient/persistent storage, expiry, deletion, logging, and backups
- `research-session-resumability-threat-model.md`: encrypted bounded
  checkpoint assets, trust boundaries, hostile recovery cases, retention,
  deletion, backup, key-loss, and rollback rules
- `research-session-resumability-deployment.md`: fixed VPS paths, secret-safe
  configuration, staged private-interface activation, restart acceptance,
  failure recovery, and rollback procedure
- `private-research-orchestration.md`: disabled-by-default authenticated
  controller transport, minimal machine projection, strict limits, no-browser
  boundary, checkpoint composition, and Phase H non-activation scope
- `hermes-worker-pilot.md`: pinned official Hermes one-shot semantic worker,
  no-tools/no-memory isolation, server-only completion authority, configuration,
  fail-closed response guard, privacy boundary, and Phase I non-activation
- `n8n-control-plane-pilot.md`: pinned disposable n8n runtime, server-only
  directives, opaque execution data boundary, strict workflow/mutation guard,
  real permit/denial smoke, and Phase J non-activation
- `retraction-watch-snapshot.md`: fixed official source, strict CSV/header
  handling, verified local snapshot/index format, atomic activation/rollback,
  active/previous pruning, staleness semantics, coordinator boundary, and
  approved Phase G host-scheduled deployment boundary

## Plans

- [Optional analysis decision maps](superpowers/plans/2026-12-07-analysis-decision-map-prototype.md) and [draft status](state/2026-12-07-analysis-decision-map-prototype-CURRENT-STATE.md)

- `WORK-QUEUE.md`: durable owner-facing future product and architecture
  questions; currently includes the cumulative living evidence repository
  brainstorm and its freshness, provenance, privacy, retention, and
  source-licensing gates
- `superpowers/plans/`: implementation plans
- `superpowers/plans/2026-08-29-cumulative-living-evidence-pilot.md`: proposed
  single-topic PostgreSQL evidence-graph pilot with policy gates, fixture-only
  correction/freshness tests, generated Obsidian/Mermaid/RO-Crate views,
  export/wipe/restore acceptance, and separately gated Railway provisioning
- `superpowers/plans/2026-08-30-research-frontier-ledger.md`: owner-approved
  formal discovery-pass, candidate-decision, unresolved-trail, coverage-gap,
  delta-state, privacy, migration, derived-view, and release boundary
- `superpowers/plans/2026-08-29-public-mcp-full-text-chain-guard.md`:
  composition-boundary handle/hash continuity, exhaustion, release, ChatGPT
  refresh, and fresh product-acceptance gates
- `superpowers/plans/2026-08-27-spark-partial-frontier-fallback.md`:
  owner-corrected use of a nonempty independently validated Spark subset,
  explicit unresolved-identity and native-search gaps, durable-checkpoint
  migration, route liveness, and release gates
- `superpowers/plans/2026-08-27-youtube-identifier-terminal-boundary.md`:
  production restart-loop evidence, exact no-progress terminal-boundary
  contract, independent-work liveness regression, and release gates
- `superpowers/plans/2026-08-23-executable-research-orchestrator-and-study-audit.md`:
  owner-approved plan to replace prompt-only compliance with server-owned
  research state, automated high-recall scouting, accessible full-text study
  audits, claim-local inaccessible-source boundaries, and real Custom GPT
  product acceptance
- `superpowers/plans/2026-08-23-execution-control-phase-c-implementation.md`:
  selected-video transcript/community receipt state, automatic opaque-handle
  continuation, restart isolation, bounded retention, and hostile-test plan
- `superpowers/plans/2026-08-24-execution-control-phase-d2-implementation.md`:
  internal external-study evidence coordinator, deterministic bundle and
  signed receipt, bounded artifact-store abstraction, typed method-audit
  references, public-inventory freeze, and hostile-test plan
- `superpowers/plans/2026-08-24-execution-control-phase-d3-implementation.md`:
  controller-owned formal hypotheses/search, exact open-full-text depth,
  source-linked study/review/notice audit, signed external-evidence scheduling,
  linked-source execution, and claim-capability recalculation
- `superpowers/plans/2026-08-24-execution-control-phase-d4-implementation.md`:
  fixed-source Retraction Watch synchronization, exact manifest and compact
  identifier indexes, atomic activation/verified rollback, stale coverage,
  existing-coordinator composition, hostile tests, and deferred production
  retention/scheduling
- `superpowers/plans/2026-08-24-phase-e-bidirectional-treatment-finalization.md`:
  server-owned two-direction evidence transfer, formal/community reopening,
  session-derived treatment-landscape locking, bounded source gaps, and the
  final-completion audit without premature permit issuance
- `superpowers/plans/2026-08-24-phase-f-finalization-permit.md`:
  server-authorized comparative and bounded finalization, compact signed
  permit binding, state-derived reader limitations, privacy boundary, and
  hostile replay/tamper/protocol-drift tests
- `superpowers/plans/2026-08-24-phase-g-resumability-privacy-implementation.md`:
  owner-delegated encrypted local checkpoint, ephemeral raw-evidence boundary,
  restart reconciliation, public Retraction Watch scheduling, threat model,
  retention, deletion, and rollback plan
- `superpowers/plans/2026-08-24-phase-h-private-orchestration-interface.md`:
  private controller transport, semantic package binding, hostile interface
  tests, public-inventory freeze, and restart-safety prerequisite
- `superpowers/plans/2026-08-24-phase-i-hermes-worker-pilot-implementation.md`:
  reviewed-upstream reuse decision, bounded worker loop, exact-package
  validation, response guard, benchmark, and Phase I verification plan
- `superpowers/plans/2026-08-25-execution-control-phase-k2-implementation.md`:
  compact four-Action Custom GPT projection, signed bounded semantic-work
  transport, server-issued product acceptance, hostile tests, and deployment
  handoff
- `superpowers/plans/2026-08-26-phase-k-discovery-resilience.md`: fixed-product
  failure evidence, generic native-query bound, resumable Gemini background
  scouting, temporary-storage/deletion boundary, hostile tests, and acceptance
  recovery sequence
- `superpowers/plans/2026-08-23-automated-gemini-youtube-scout-integration.md`:
  no-transfer Gemini integration, privacy/cost/receipt enforcement, deployment,
  plugin/editor synchronization, live acceptance, and provider owner gate
- `superpowers/plans/2026-08-16-calibrated-discovery-phase-1-implementation.md`:
  TDD plan for the private deterministic calibrated-discovery benchmark; live
  providers and public v0.2 remain outside Phase 1
- `superpowers/plans/2026-08-16-custom-gpt-action-bridge-implementation.md`:
  test-driven implementation, deployment, rollback, and live-acceptance plan
  for the approved Custom GPT Action bridge
- `superpowers/plans/2026-08-18-youtube-transcript-evidence-frontier-repair.md`:
  historical universal creator-transcript, evidence-frontier discovery,
  held-out regression, privacy, and verification plan; its runtime path is now
  represented by the current deployment acceptance record
- `superpowers/plans/2026-08-21-gemini-candidate-comment-audit.md`: bounded
  protocol-governed audit of the first accepted compact Gemini handoff and
  privacy-safe rediscovery-packet persistence
- `superpowers/plans/2026-08-21-unspecified-hip-pain-full-hrp.md`: diagnosis-
  contingent formal, grey, community, bidirectional, option-space, safety, and
  completion plan for the de-identified hip research target
- `superpowers/plans/2026-08-21-treatment-landscape-synthesis-lock.md`: cross-
  repository implementation, recovery, verification, and Universal-promotion
  ledger for the breadth-before-depth repair
- `superpowers/plans/2026-08-22-treatment-landscape-deployment-installation.md`:
  exact production, plugin-synchronization, Custom GPT installation, rollback,
  and fresh product-acceptance ledger, updated to the generic candidate-quality
  release target
- `superpowers/plans/2026-08-22-spark-candidate-quality-repair.md`: generic
  specific-program discovery gate, high-recall Spark handoff, independent
  validation, release, plugin, and installation ledger
- `superpowers/specs/`: accepted design specifications and clearly labeled
  proposals
- `superpowers/specs/2026-08-29-cumulative-living-evidence-repository-design.md`:
  owner-approved isolated-pilot design for a canonical relational evidence
  graph, exact claim/source/assessment
  provenance, append-only correction propagation, freshness state machine,
  community-data minimization, and Railway-portable topology; production
  integration remains separately gated
- `superpowers/specs/2026-08-16-calibrated-discovery-research-runner-design.md`:
  approved private-v0.2 design for uncertainty calibration, Creative Tail
  Sampling integration, authorized treatment-experience evidence, and an
  AskRigor-owned bounded research runner; it does not change public v0.1
- `superpowers/specs/2026-08-16-custom-gpt-action-bridge-design.md`: approved
  design for a generated, bounded Custom GPT Action compatibility surface that
  preserves the frozen 17-tool MCP, exact protocol loading, community
  completion receipts, and the isolated consequential lesson write

## Architecture maps

- `architecture/living-evidence-repository-map.md`: canonical store, deployed
  study-audit read-through, implemented formal research-frontier loop,
  provenance, correction propagation, freshness, and topic/evidence maps;
  diagrams are derived control surfaces and never replace receipts or protocol
  authority

Current owner requirements and verified code/evidence outrank stale plans or summaries.

## Task-mode integration

- `superpowers/plans/2026-09-30-task-mode-integration.md`: portable task/capability routing, exact source preservation, and separate memory, source, and deployment boundaries.
