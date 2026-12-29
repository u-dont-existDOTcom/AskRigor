# Production release, 20 December 2026 (second checks for verified dossier privacy errors)

Status: **released** 2026-12-20 at 05:26 UTC (`RELEASE_OK 6f53f6e8faa4a5535ec5584795c36b9769e3adbf`). Live checks finished at 05:26 UTC. The site remains on the [18 December install](2026-12-18-owner-answer-537a-production-release.md#site-deployed) from 02:19 UTC.

## The owner's decisions

On 20 December the owner asked to correct two false alarms and let the same research be checked again, with regression tests for all three cases. The owner approved release after verification, including the change that lets the existing Anthropic privacy reader see an ambiguous description of a relationship in a qualifying study. See the [decision](../design-decisions/atlas.md#dossier-privacy-recheck).

## What the release carries

[PR #750](https://github.com/u-dont-existDOTcom/AskRigor/pull/750) corrects three parts of the private dossier save.

- A numeric `EXT_ID` operand in a signed Europe PMC query is treated as a paper identifier for screening only when the paper ID is also backed by a receipt. The stored search preserves the exact signed text.
- A family relationship may belong to a character in a scene shown to study participants. When the dossier uses a human study and a receipt confirms that the AI read it, the privacy reader can resolve that ambiguity in the study design or the explanation for including the study. The reader must approve the original text. The local screen still looks for other personal details throughout the field.
- A privacy refusal blocks that submission. After verifying a false positive against the source and correcting the public description or the screen, a new final check can save the dossier. Every check runs again. No automatic retries. The separate YouTube exclusion was intended to apply to the research as a whole. A [later review of #750](https://github.com/u-dont-existDOTcom/AskRigor/pull/750#issuecomment-7976004447) found cases where another privacy rule named the field first and the YouTube refusal was then not final. The repair is on main in [#778](https://github.com/u-dont-existDOTcom/AskRigor/pull/778), which incorporates #770; that merge is not a deployment receipt.

The merge has source tree `7e4606852b4369abade8fa627c762ce1c065d2b6`, identical to the tested head `bf6754c8c669f653a0abebfe419240e8a4e42857`. It also includes the prior release record (#732) and the study checks from #733. The table checks remain off. The Atlas map snapshot test now renders at its fixture date to keep a rolling 30-day window stable.

## Protocol bytes

Unchanged: HRP 20.6.57 (2026-12-17, `55e0611ebff9179d64257fdc05df7c21f4df47344b6d94b503032bdc40688a46`) and Universal 20.5.50 (2026-12-17, `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`), checked in the image and served live.

## Server

- **Image.** `askrigor-research:6f53f6e8faa4a5535ec5584795c36b9769e3adbf`, ID `sha256:d333c7536d3e6f413ba40abc568c4de60f94e6d0a4c4d21407c2908f52b0e6bf`. Built on the laptop from an exact `git archive` of the merge. Archive `image.tar.gz`: 126,130,753 bytes, SHA-256 `a52879008be865aeaa480ac5179371f3a416804cbe9881af103ecc2e7ab37d0a`. Staged with 3 checksum lines passing.
- **Before.** The server ran `3fca76b5` (image `sha256:ff428e5ed79d81b077b9db1f083a20512ccbba0c5580426c30dea4a42d9b9060`).

## Quiet window

The first dry run stopped because Compose could only use local images and the new one had yet to be loaded. After verifying the archive, loading it and checking the image identity, both dry runs passed. The release waited for the five-minute quiet period after a recent research call and checked the baseline again before the switch. Both quiet checks passed with zero calls in five minutes, no pending sign-ins or codes and no sign-in events in ten minutes.

## Rollback

The protected checkpoint contains the previous runtime settings, image selector and baseline. The previous image remains available. The deployment script would restore the prior image and files on a failed switch. To revert this release, run `python3 -IB release.py rollback` in the protected release directory for `6f53f6e8faa4` after checking the operator checksums. The script refuses to overwrite independent changes to the settings or a different running image. It disables the promotion timer and preserves research data. Run the hardened oneshot successfully before re-enabling that timer. Simulated failures exercised the rollback logic. Production did not need a rollback.

## Migrations

No migration ran. The image's migration checksums match the previous release, through 0062. The database schema, roles, grants and retention settings are unchanged.

## Boundaries

The service still saves dossiers for private review. The public dossier switch is unset. No site, proxy, login, provider configuration or access list changed. The existing privacy reading must succeed for an ambiguous study relationship. A missing reader blocks the phrase locally. A refusal or unavailable reading creates no dossier version. Separate research records and diagnostic logs retain their existing rules.

Only the build assignment in the runtime file and the image selector changed. The release checks compared the rest of the running environment without printing it. The following assignments were checked both in the settings file and in the container.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=6f53f6e8faa4a5535ec5584795c36b9769e3adbf`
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

## Acceptance

- **In-image probe.** `IN_IMAGE_PROBE_OK`, 46 `ok` lines.
- **Catalog.** `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `a1dbbc7c38bd74f7` (was `a1dbbc7c38bd74f7`); `/mcp/claude` 35 tools, `82bb63a8d377377c` (was `82bb63a8d377377c`); `/mcp/gemini` 24 tools, `fe05d881f42d591c` (was `fe05d881f42d591c`).

## Other acceptance

- The [verification run](https://github.com/u-dont-existDOTcom/AskRigor/actions/runs/50584266365) passed with 9,601 tests passing and 10 skipped. The PostgreSQL, workflow policy and CodeQL checks passed. The initial build rehearsal caught a source directory permission error. Both rebuilt images passed their isolated probes as the service account.
- The running container passed a separate in-memory save test using synthetic records and a controlled privacy reader. The test checked the original signed query text and study description at readback. No reader, a refusal and an unavailable reading produced no saves. A fresh approval saved one version. A duplicate returned that same version. A personal statement still stopped before the reader.
- The build and both manifests matched via loopback and public HTTPS. The active proxy configuration stayed unchanged. The selector points to the reviewed image. The hardened promotion job returned `no_pending_promotion` for both queues. The timer was restored and its next trigger was verified for 05:30:09 UTC.
- The live ChatGPT connector returned the deployed commit and both expected protocol hashes with no stale-list notice. The main and Gemini catalogs matched their fixtures over HTTP. The in-image check also verified the protected Claude and lean lists. The fourth list, `/mcp/lean`, still has 35 tools at `252da8e02929df87`. Anonymous access to both protected routes and an invalid lean bearer received the expected challenges. The public Action schema still exposes only the two lesson routes. No Custom GPT instructions or Action schema changed.
- The package inventory and contents are unchanged from 18 December (digest `787cfcd3908c4d5acea793dac506f928db7a38671199de2c1a6810d8a5c8b7d0`). The local Codex source still has the older digest `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2`. Its cache could not be verified and the expected personal registration was absent. The prior package remains in place.

## Follow-ups

The roadmap line can go out with the next site install. No app refresh is needed. A Codex reinstall remains a separate owner decision under [537 1a](2026-12-18-owner-answer-537a-production-release.md).

The pre-release lesson check found 105 open candidates, 3 needing review, 46 accepted pending incorporation, 62 incorporated or closed and 5 eligible for deletion. No unrecorded lane files. Two unrecorded lane pull items (#500 and #504) were outside this change.

## Switch report

The output of `npx tsx scripts/switches-report.mts docs/audits/2026-12-20-dossier-privacy-production-release.md` after this release:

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

The release record: docs/audits/2026-12-20-dossier-privacy-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 22 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
