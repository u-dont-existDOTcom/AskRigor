# Production release, 20 December 2026 (PR #752: exact zero-result searches and retained-card status)

Status: **released** 2026-12-20 at 17:19 UTC. The last release catalog check passed at 17:20 UTC, and both owner-approved Atlas replay cases were publicly checked by 17:26 UTC.

## Scope and approval

The owner explicitly approved merging, deploying and publishing the two retained findings after verification. This application-only fix accepts a source-free descriptive `nothing_found` entry only when every declared exact literature query has an authenticated, complete, zero-record receipt. The [24 December review of #752](https://github.com/u-dont-existDOTcom/AskRigor/pull/752#issuecomment-8015752616) found that a PubMed response containing an error or an unknown search field could also count as complete; the repair is in [draft #787](https://github.com/u-dont-existDOTcom/AskRigor/pull/787). It preserves that basis through the review and publication path. A retained unsaved-card reference must not be reported as a real save or publication. Receipt expiry, privacy gates, research methods, protocols, database migrations, and site/account settings were unchanged.

## Verified source and build

- PR [#752](https://github.com/u-dont-existDOTcom/AskRigor/pull/752), squash merge `17cde875139fdfeea571fb801fe1a0db116f7ed6`, parent `6f53f6e8faa4a5535ec5584795c36b9769e3adbf`, verified tree `cd60839ce075a7dd7fc19dd00b9e920b0636550a`.
- 254 targeted tests passed on the exact tested tree; build/typecheck passed. Hosted policy 50588970499, PostgreSQL 50588970524 and full deterministic 50588970481 passed. The earlier local full gate encountered one performance threshold and environment-dependent tests; the hosted complete gate passed.
- Exact git archive verified 5,242 paths, blobs and modes. Built image ID `sha256:6dd7e07f558f0d76f10ccf6ed31791e51e65a90f0c2dbff1e8d6ae9bd7a38274`, archive SHA-256 `4557ba1ccaa9141522dba4343a5696567fd1479f484e0d4ea155da73fdab7638`, 126,135,397 bytes. Runtime linux/amd64, `node`, `/app`. Confirmed the unchanged switch registry, both protocol bytes and all 58 migration files.

## Deployment and rollback

Staged on the authorized server after checksum verification. The first preflight correctly stopped because Compose's dry run required the new image to be present. Loaded the verified archive without changing the live service, checked the image ID, and repeated the full preflight successfully. The apply service additionally verified the same baseline and the quiet window (zero recent calls, pending sign-ins/codes or sign-in events), preserved the root-only rollback checkpoint, stopped the promotion timer, switched only the application revision, recreated the application and checked loopback/public health. `RELEASE_OK` and exit 0 at 17:19:36 UTC.

Previous image `sha256:d333c7536d3e6f413ba40abc568c4de60f94e6d0a4c4d21407c2908f52b0e6bf` remained available. Protected rollback checkpoint in the release staging directory contains the preceding runtime and selector bytes; the script restores them on a failed switch and disables the exact timer during rollback. The underlying database, site, security and account settings were not changed. Promotion selector bound to the new application image; hardened oneshot passed and timer returned to active/waiting, with future trigger verified. An additional successful oneshot applied the later, explicitly accepted finding; timer remained active, next scheduled 17:30 UTC.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=17cde875139fdfeea571fb801fe1a0db116f7ed6`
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

All settings above were verified by the existing application-release helper, with the build revision as the only changed setting. `ASKRIGOR_PUBLIC_DOSSIERS`, `ASKRIGOR_TABLE_FACTS`, `ASKRIGOR_EVIDENCE_EXPLORER`, `ASKRIGOR_OWN_AI_PLANNER`, `ASKRIGOR_PLAIN_GUIDANCE`, `ASKRIGOR_SENSE_CHECK`, `ASKRIGOR_DECISION_MAP`, and `ASKRIGOR_OPEN_WORK` remained unset. Present-only values and the other environment fields were kept unchanged; no credentials or account identifiers were read out.

## Acceptance

- Live HRP 20.6.57, SHA-256 `55e0611ebff9179d64257fdc05df7c21f4df47344b6d94b503032bdc40688a46`; Universal 20.5.50, SHA-256 `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`. Authenticated connector reported exact new build and accepted connection.
- Public catalog receipts: `/mcp` 35 tools (a1dbbc7c38bd74f7), Claude 35 (82bb63a8d377377c), Gemini 24 (fe05d881f42d591c), lean 35 (252da8e02929df87, anonymous/invalid token 401). All four frozen fixtures unchanged. No action-schema or Custom GPT instruction change; no refresh needed for this patch.
- Exact release plugin package digest `787cfcd3908c4d5acea793dac506f928db7a38671199de2c1a6810d8a5c8b7d0`, unchanged from previous build; installed source still `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2`. Cache unreadable and registration unavailable; package currency is not established. Under the owner's prior instruction, no reinstall was performed.
- Both original retained cases were rerun using fresh complete zero-record PubMed receipts. Each final check actually saved a card with a bounded-absence basis and no sources; each owner inspection passed source, privacy and other checks, each accepted intent completed, and public Atlas search returned both checked entries in their existing topics. The claims are limited to the exact queries, not evidence that the devices lack efficacy or that no other studies exist. The two deidentified search maps were filed for review. No private research content or raw receipt appears in this record.
- An additional planner issue surfaced during replay: a light lookup can advise no findings card even when the owner explicitly requests a save, and its SCENAR plan repeated the DENAS task. The explicit request was fulfilled through the ordinary receipt-validated save and review interfaces using the actual distinct SCENAR query. The planner has not been changed in this release.

## Lesson queue

Available: 105 open candidates, 3 needs review, 46 accepted not incorporated, 62 incorporated or closed, 5 deletion eligible. Zero unrecorded committed lane items; two unrelated open UDA PR items #500 and #504. No unrelated work added to this release.

## Switches report

Output of `npx tsx scripts/switches-report.mts docs/audits/2026-12-20-atlas-search-only-production-release.md`:

```text
## Still only for the owner's development accounts

26 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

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

The release record: docs/audits/2026-12-20-atlas-search-only-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 22 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
```
