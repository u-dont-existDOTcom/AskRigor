# Development-account relevant instructions — production release, 21 December 2026

At 04:18 UTC the exact release returned success and the separate host verification passed. This is the owner-approved staged pilot only, not a general rollout or experimental practical-advice change.

- PR [#759](https://github.com/u-dont-existDOTcom/AskRigor/pull/759), reviewed head `a3fdc58e8aad0c8ac605111aaadf31b98b85b557`, exact squash merge `cd1f6f5e8cfcfc71d739ae6ecb3457b7f9a75644`, tree `1dfff27fc832a5d1ad86aa1364271cc2da932a2e` (equal to the reviewed head).
- All nine exact-head GitHub checks passed, including complete deterministic verification with canonical Node 24.18.0, workflow policy, PostgreSQL acceptance and CodeQL. Independent source review passed. Prior native fixture acceptance: [pilot audit](2026-12-21-relevant-instruction-pilot-acceptance.md).
- No schema, migration, site-install, protocol XML, published catalog, installed package, account enrollment, Atlas permission, or practical cue change. #748/#762 have not been released. The joined trial [#763](https://github.com/u-dont-existDOTcom/AskRigor/pull/763) remains a blocked draft; #753/#758 explicitly required Claude's independent review, but the existing nonmetered subscription returned its weekly limit, resetting 22 December 14:00 Africa/Nouakchott, before any verdict. #757 requires #753 alongside or earlier. No credit purchase or paid API fallback. These are not ready for today’s regular release.

## Build and apply

- Prior build `17cde875139fdfeea571fb801fe1a0db116f7ed6`, image `sha256:6dd7e07f558f0d76f10ccf6ed31791e51e65a90f0c2dbff1e8d6ae9bd7a38274`. All tracked source file paths, blobs and modes were verified from the exact new merge. Source archive SHA-256 `85903dcbddcdf4c94e7f46cb4ff4c6a70e3a4b404766756df7f20e3d462b59a4`; image SHA-256 `2e0c3dd4190e94e62277cef81cf5f38f23a7d26b37977ebcb576fe5e51b7f135`; image archive SHA-256 `15ce0401d814bd06335f86055e9cfb962940ce888995958fc9fc840a752ba1ef`. Built linux/amd64, non-root node, /app, exact OCI revision; manifests, registry and 58 migration files verified against source and baseline migration file list unchanged.
- Independent operator and fixture rehearsal (including malformed settings, unrelated drift, successful apply, stale baseline during image load, corrupt checkpoint, failure rollback) passed. Final operator SHA-256 `0a46d6650371e741e452276889e5c82ae98076b3d509583df5e057365c6fab04`. First target dry-run correctly stopped because Compose --pull never cannot dry-run a missing image; confirmed no such image. The repaired operator preserves mandatory pre-load protected archive/baseline/render and quiet check, followed by load, exact identity and full Compose dry-runs before any setting mutation.
- Protected staged target kit `/root/askrigor-release-cd1f6f5e8cfc` (700, root), all staged checksums passed. Exclusive release lock; fresh quiet counts zero at each of three checks (five-minute calls, pending interactions/codes, ten-minute sign-ins). Rollback checkpoint protected exact old runtime, selector, image and environment fingerprint. Applied only BUILD and the new dev setting; healthy exact image and manifests through loopback and public Caddy, unchanged Caddy. Lean anonymous/invalid bearer rejection preserved. Promotion timer stopped; new exact image selector bound; hardened manual promotion oneshot returned no pending contribution or Atlas findings; timer re-enabled, future trigger 04:20 UTC. Healthy exact new build and both manifests rechecked after timer. Apply exit 0; independent target verify passed, also confirmed checkpoint and next trigger. No reinstallation or site deployment.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=cd1f6f5e8cfcfc71d739ae6ecb3457b7f9a75644`
- `ASKRIGOR_FULL_PROTOCOL=on`
- `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled`
- `ASKRIGOR_FIRST_LOOK=enabled`
- `ASKRIGOR_GEMINI_FINAL_CHECK=on`
- `ASKRIGOR_CLOSING_COMPARISON=dev`
- `ASKRIGOR_INSPECT_REMINDER=enabled`
- `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`
- `ASKRIGOR_SAME_DEPTH=trial`
- `ASKRIGOR_HEALTH_DECLARATION=trial`
- `ASKRIGOR_LEAN_CHATGPT=dev`
- `ASKRIGOR_RESEARCH_DOSSIERS=enabled`
- `ASKRIGOR_DOSSIER_PRIVACY_READING=on`
- `ASKRIGOR_RELEVANT_INSTRUCTIONS=dev`

Unset/off verified: public dossiers, table facts, evidence explorer, own-AI planner, plain guidance, sense check, decision map, open work. All unrelated runtime bytes unchanged, including complete dev list (two references; no references exposed). Both scope delivery and dev eligibility resolved per request; unset/invalid retains legacy. No consent, ordinary-account or privacy workflow changed.

## Acceptance

- Live public and in-image catalogs exact, unchanged: MCP 35 `a1dbbc7c38bd74f7`, Claude 35 `82bb63a8d377377c`, Gemini 24 `fe05d881f42d591c`, lean 35 `252da8e02929df87`. HRP 20.6.57 SHA-256 `55e0611ebff9179d64257fdc05df7c21f4df47344b6d94b503032bdc40688a46`; Universal 20.5.50 SHA-256 `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`. No app catalog refresh needed.
- Protected actual container probe: expected deployed modes, decision-map off, exact catalogs, legacy behavior and narrow projection passed. In isolated image and actual registered server projection, legacy HRP/Universal core bytes 39,995/29,883; development pilot 355/2,180; same manifests/catalog, different scoped digests, legacy plan refused, exact dual-protocol planned loads complete. Exact-head native HTTP fixture used separately authenticated synthetic development and ordinary accounts (ordinary unchanged, legacy plan refused, invalid flag and rollback tested); this is not a signed ordinary live account.
- Both installed regular and lean connectors signed in as the same active development account, exact new build returned in HRP and Universal manifest calls. Both core byte counts and digests match canonical load; guide present. Synthetic clinical/precaution joint selection returned two call plans but no loaded text; exact requested HRP 30,979 bytes and Universal 3,903 bytes loaded in one page each with verified scope SHA-256. Lean used the development-account decision declaration too. No research, Atlas reads, consent change, finalization, saving or paid model calls. Ordinary signed live account unavailable; no actual ordinary-account proof claimed.
- Package inventory receipt across all eight declared members: source package remains `787cfcd3908c4d5acea793dac506f928db7a38671199de2c1a6810d8a5c8b7d0`; installed-source package `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2` matches prior receipt, not repo package. This preexisting mismatch remains; prior cache/registration unreadable/unverified. No reinstall or false package-currency claim. The staged server change does not alter package bytes.
- Laptop protected release kit: `~/askrigor-releases/20261221-759-relevance`. Apply log SHA-256 `2033d9efb7462bb7b572509bc6625e0b73e9cf3653abd03434443f9b5fc57d9f`; target verify `41bb492d99f1ae2501d14b7438c95bbc33e0ed26bc8301411ae42a6cd8ca249e`; actual image probe `08d2984862b5ae1d50f0a1948dac38cca31ad5276f20dbade24603a0b7e5f612`; actual synthetic projection `218ad35fa00d25a189507a7d35fa315a6a6f1024e3f17a578c69929325507b23`; public catalog receipt `6529d8ce0c67f1c6272269f66847c401c9a52f40c6100ffb14603f7e21c8b555`; redacted regular signed connector receipt `24ffef6d3251d0a44400c454d8351c94fcb7cf301e572480ba07574394556dd4`; lean signed connector receipt `67e5d2cd83c6e3d5e601686f3fa9c0755380622a4b4b80d61abfead34c20123e`.

## Rollback and follow-ups

Exact bound operator's rollback restores old settings/selector/image from protected checkpoint; rollback disables promotion timer and verifies prior exact health, then separately restore approved timer state. No new migration or public consent state to reverse. No ad hoc environment edits. Start a fresh research run after any pilot switch; differences between old and new scope receipts must not be treated as coverage. Watch pilot runs before wider adoption, obtain a genuine ordinary signed account test, reassess practical advice with independent open-web answer tests, and decide on package synchronization separately. Keep experimental practical guidance and #748/#762 consent inactive until owner review. Do not close #477 without the required publication proofs.

Lessons checked before release: 105 open candidates, 3 need review, 46 accepted not incorporated, 62 incorporated/closed, 5 deletion eligible; zero unrecorded suggested-fixes lane items/pull requests. No unrelated lesson work expanded this release.

## Still only for the owner's development accounts

27 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

- **relevant-instructions** (`ASKRIGOR_RELEVANT_INSTRUCTIONS`): Only verified development accounts receive task-specific rule selection and a narrow core, with canonical rule bytes and the existing final checks.
  Since: docs/audits/2026-12-21-relevant-instructions-production-release.md#deployed-settings. Finished: no. Paid: no.
  Next step: Signed development-account load-only smoke and synthetic ordinary wire acceptance passed. Obtain live ordinary-account acceptance and measure practical answer quality before considering wider adoption.
- **lean-chatgpt** (`ASKRIGOR_LEAN_CHATGPT`): The separate /mcp/lean connector serves short descriptions to verified dev accounts.
  Since: docs/audits/2026-12-18-owner-answer-537a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no.
  Next step: The owner adds a second AskRigor connector at https://mcp.askrigor.com/mcp/lean in his ChatGPT, signed in with his development account; then compare the same questions blind in both ChatGPT connections, including first-call errors and total cost (docs/audits/2026-12-18-owner-answer-537a-production-release.md#follow-ups).
- **research-planner** (`ASKRIGOR_RESEARCH_PLANNER`): Right after the quick answer is registered, AskRigor's own call to Claude plans the research: what the question is about, the one question to ask first or none, and the research tasks.
  Since: docs/audits/2026-11-13-research-planner-production-release.md#planner-settings. Finished: yes. Paid: 6 to 9 US cents and 10 to 22 seconds a plan on the test questions (docs/design-decisions/research.md#research-planner); at most USD 1.5 a day and 20 plans a day per account (docs/audits/2026-11-13-research-planner-production-release.md#planner-settings).
  Next step, awaiting owner date: The owner's question whether it goes to every account, which needs a spend ceiling and the notice to say the question goes to Anthropic (docs/design-decisions/research.md#research-planner).
- **research-reviewer** (`ASKRIGOR_RESEARCH_REVIEWER`): At the final check, AskRigor's own call to Claude reviews the draft against the person's words and gives advice only; it never stops an answer.
  Since: docs/audits/2026-11-13-answer-review-production-release.md#reviewer-settings. Finished: yes. Paid: 7 to 10 US cents and 23 to 39 seconds a review, measured 13 Nov 2026 (apps/research-mcp/src/research-reviewer.ts#ASKRIGOR_RESEARCH_REVIEWER_EFFORT); at most USD 3 a day (docs/audits/2026-11-13-answer-review-production-release.md#reviewer-settings).
  Next step, awaiting owner date: The owner's question whether it goes to every account (docs/design-decisions/research.md#draft-reviewer).
- **meaning-judge** (`ASKRIGOR_MEANING_JUDGE`): Once a final check passes, a second model reads the answer and its findings card for what exact checks can't judge, and adds notes only.
  Since: no release record on main switched it on. Finished: no. Paid: USD 0.029 a call on average, at most USD 0.069, over 111 calls (docs/audits/2026-11-04-meaning-judge-validation.md#what-was-measured).
  Next step: Revise job 2's rule and validate on a regression run nothing has read; switching it on, even for the dev accounts, stays the owner's decision (docs/audits/2026-11-04-meaning-judge-validation.md#what-it-comes-to).
- **findings-ledger** (`ASKRIGOR_FINDINGS_LEDGER`): The final check keeps a signed ledger of each problem it reports, so a later check can tell a problem that was fixed from one that was only answered.
  Since: docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md#settings-after-release. Finished: not tested yet. Paid: no.
  Next step: Record how it is tested on the owner's runs, then the owner's question whether ASKRIGOR_FINDINGS_LEDGER_ACCOUNTS becomes all.
- **health-declaration** (`ASKRIGOR_HEALTH_DECLARATION`): The AI declares whether this research target touches health or physical safety. A usable outside declaration at the final check omits health-only requests and keeps the six blocking checks.
  Since: docs/audits/2026-12-17-owner-answer-532a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no additional call.
  Next step: A real try in a test window on the owner's development accounts, then the owner's short question whether it goes on for every account (docs/audits/2026-12-17-owner-answer-532a-production-release.md#follow-ups).
- **closing-comparison** (`ASKRIGOR_CLOSING_COMPARISON`): The note that closes a checked answer counts what was read of each study and says how, and shows the paper's own sentence where AskRigor finds it.
  Since: docs/audits/2026-11-29-owner-answer-442-production-release.md#dev-account-settings. Finished: yes. Paid: no: no model call; the replay on 8 saved answers cost $0 (docs/audits/2026-11-29-owner-answer-442-production-release.md#evidence-before-release).
  Next step, awaiting owner date: None decided: on 10 Dec 2026 the owner chose to keep it only for his dev accounts (owner answer 486 1b, docs/design-decisions/research.md#study-reading-counts); when it is next reviewed waits for his date.
- **claim-accounting** (`ASKRIGOR_CLAIM_ACCOUNTING`): The research menu accounts for each point of the quick answer a person would act on: a task covers it, or it is left out with a reason.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The measurement, before any release question (docs/design-decisions/research.md#register-actionable-claims).
- **hrp-core** (`ASKRIGOR_HRP_CORE`): Registering the quick answer hands over HRP's core, the exact text load_protocol serves, and the final check notes when no receipt shows it.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test before and after in the owner's ChatGPT; a release question only if answers improve (docs/design-decisions/research.md#deliver-hrp-core).
- **same-depth** (`ASKRIGOR_SAME_DEPTH`): The plan covers downsides and alternatives. The final check shows how many sources on each side were read in full.
  Since: docs/audits/2026-12-17-owner-answer-532a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no extra model calls.
  Next step: Measure the trial against the two controls before a release decision.
- **plan-indirect** (`ASKRIGOR_PLAN_INDIRECT`): AskRigor's own plan reaches for evidence one step away where its searches found little direct evidence, and says it is indirect.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: it changes the planning call's rules, not its number.
  Next step: Test it: docs/design-decisions.md rules out shipping it untested (docs/design-decisions/research.md#indirect-evidence-search).
- **first-look** (`ASKRIGOR_FIRST_LOOK`): AskRigor's own planning call can give a question that needs the person's answers before research a first look: danger signs and one to three questions.
  Since: docs/audits/2026-12-02-owner-answer-460a-production-release.md#first-look. Finished: not tested yet. Paid: no call of its own: it is part of the planning call's reply (apps/research-mcp/src/first-look.ts#FIRST_LOOK_RUBRIC).
  Next step: Record how the trial is judged, then the owner's question about other accounts (docs/design-decisions/research.md#first-look).
- **decision-map** (`ASKRIGOR_DECISION_MAP`): An ordinary validated audit result tells the AI that material analysis choices can be mapped; routine audits need no map.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Compare otherwise identical development calls with the invitation on and off before deciding whether to release.
- **evidence-explorer** (`ASKRIGOR_EVIDENCE_EXPLORER`): The final-check panel previews a filterable evidence explorer of each source's reading record and the quotes the check found.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's question whether to switch it on for the dev accounts.
- **own-ai-planner** (`ASKRIGOR_OWN_AI_PLANNER`): Inside a dev account's own test window, the person's AI can submit the research plan itself instead of AskRigor's paid planning call, for a comparison.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: that arm makes no paid planning call (docs/design-decisions/spending.md#own-ai-planner-trial).
  Next step: The comparison, on the owner's yes (docs/design-decisions/spending.md#own-ai-planner-trial).
- **own-ai-plan-additions** (written into the code): In the own-AI arm of a dev account's test window that also sets ownAiPlanAdditions, after AskRigor accepts the plan the person's AI submitted, the paid planner proposes up to four tasks the plan is missing, marked as its additions and run on top of the AI's own tasks.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: yes: one paid planner call per registration, within the research planner's caps; about 4 to 9 US cents a call, not yet measured for this use (docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md#what-the-third-arm-adds).
  Next step: The owner's maximum extra time (his question 506), then the comparison on his yes (docs/design-decisions/spending.md#own-ai-planner-trial).
- **plain-guidance** (`ASKRIGOR_PLAIN_GUIDANCE`): AskRigor's results say what a tool does and whose rule or setting applies, instead of giving the AI orders in the tool's own voice.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's yes to the words in the release question, then one research in his ChatGPT and one in his Claude with it on (docs/design-decisions/research.md#tool-result-explanations).
- **sense-check** (`ASKRIGOR_SENSE_CHECK`): The person's own AI has a fresh reader and a reader from another AI company check that its finished answer makes sense, and AskRigor checks their declared readings in code and sorts the flagged problems into items to fix and notes.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: AskRigor makes no API call for it; the person's own AI runs both readers. Each submission reruns the ordinary final check, whose own readers, where they are on, can make a call (apps/research-mcp/src/sense-check.ts#SenseCheckMode).
  Next step: The owner's decision on which flagged problems must be fixed, the open points before the switch is set (docs/superpowers/plans/2026-12-10-w17d-sense-check-own-ai.md#before-enabling-sense-check), then a trial on the owner's development accounts.
- **table-facts** (`ASKRIGOR_TABLE_FACTS`): AskRigor warns when a printed percentage disagrees with its count and computes other figures when the AI names the cells and declares their roles.
  Since: no release record on main switched it on. Finished: no. Paid: no.
  Next step: Review the named-cell build and its reading-result sizes before a development-account trial.
- **learn-mode** (written into the code): Learn mode, which the person turns on by saying so, keeps the account's own answers to the menu of next tasks to inform its later plans, while AskRigor's own planning call is on.
  Since: docs/audits/2026-11-14-learn-mode-production-release.md#learn-mode. Finished: not tested yet. Paid: no.
  Next step: The owner's question about every account (docs/design-decisions/research.md#learn-mode).
- **named-question** (written into the code): The research menu names the one question to ask the person before research, or none, and a refused menu comes back with that place marked.
  Since: docs/audits/2026-11-13-greptile-fixes-question-named-production-release.md#named-question. Finished: no. Paid: no.
  Next step: The owner's question whether the menu's named question stays for the dev accounts now that AskRigor's own planning call names it (owner answer 298b).
- **keep-failed-searches-dev** (written into the code; development accounts start on, other accounts can turn it on): The 30-day error log keeps the search words of failed searches for a dev account unless it turned that off; every other account starts off and can turn it on.
  Since: docs/audits/2026-11-28-owner-answers-436a-437a-production-release.md#error-log. Finished: yes. Paid: no.
  Next step, awaiting owner date: Each release record confirms the developer-account default stays as owner answer 434a decided.
- **research-record-dev** (written into the code; development accounts start on, other accounts can turn it on): The private research record saves a dev account's research steps unless it chose off, and a dev account keeps its record when it leaves active status; every other account starts off and can turn it on.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: not tested yet. Paid: no.
  Next step: none recorded.
- **full-call-log-dev** (written into the code; development accounts start on, other accounts can turn it on): The private 30-day full call log keeps a dev account's tool calls unless it chose off; every other account starts off and can turn it on.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: not tested yet. Paid: no.
  Next step: none recorded.
- **developer-findings-review** (written into the code): A designated developer account's findings card remains private until a real hash-bound supervisor acceptance or edit; developer enrollment never marks it checked.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: yes. Paid: no.
  Next step, awaiting owner date: Verify the private-to-reviewed path on a real developer card: it stays private when saved, an acceptance or edit publishes it as checked, a rejection publishes nothing (infra/living-evidence-production/README.md#verify-developer-findings).
- **open-work** (`ASKRIGOR_OPEN_WORK`): A passing final check can list unfinished research tasks, repeated notes and earlier findings to review.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test whether an AI acts on the list in development chats before deciding on release.

## Off for everyone

The release record: docs/audits/2026-12-21-relevant-instructions-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 22 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
