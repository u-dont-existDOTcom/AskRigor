# The open discovery search: AskRigor#527 (owner answer 424a, HRP 20.6.48)

Authority: owner answer 424a (27 Nov 2026): "Yes to the rule as written. Build the fix now, and tell me when it's
fixed." Question 424 on the owner's private decisions page holds the five points, the paging finding, how a striking
uncontrolled result shows, and the rule's approved words; the words were copied from that page exactly (SHA-256 of
the rule text after its name and priority: `734b0083a705adb44228d919fe5b6b59644893f840a38c613ac909d6df5aaef5`).
Nothing else from that page is here. Scope: branch `claude/open-discovery-527-20261127` from local branch
`claude/hrp-20-6-47-lessons-81-83` (4678b304, HRP 20.6.47, owner answer 422a, not yet on GitHub); local commits only;
no push, pull request, deployment or paid API call. The release waits for the owner's yes naming its pull request,
since open questions may take a few minutes longer.

The fix names no condition or treatment anywhere in code, prompts, rubrics or rule text; the bug report's question and
the names its answer missed appear only in tests that check the outcome, and in the outcome test's record.

1. HRP 20.6.48 (`protocols/HRP_Full.xml`): OpenDiscoveryBeforeShortlist, word for word, right after
   TreatmentSpaceInventoryBeforeSelection in TreatmentLandscapeAndVideoSelectionGate, wrapped at 118 columns like its
   neighbours; the inventory rule's list of option kinds gains "emerging or investigational options" (its three lines
   rewrapped to four); a Revision entry first; version and date pins, the README, the instruction-layering profile and
   the regenerated check-report vocabulary. `tests/helpers/undo-open-discovery-527.ts` rewinds to every byte of HRP
   20.6.47 and runs first in `undoLessons81And83`, so the older exact-byte tests reach their baselines; the 20.6.47
   test reads the rewound file. Module index lines, the always-loaded core (39,983 bytes) and Universal are unchanged;
   the gate is 20,006 bytes, one page.
2. The planning call (rubric `2026-11-27.1`): step 3 puts first, for an open request for ways to address a health
   problem or goal, a study search seeded only by the condition, its stage and the outcomes that matter, never by an
   option's name, marked `discovery`, with its searches in `discovery_searches` (PubMed, Europe PMC, ClinicalTrials.gov;
   date, or citations in Europe PMC) and a follow-up task after it. Whether a request is open is the model's judgment;
   `researchPlanOf` keeps the first marked study or registry search, puts it first, keeps its searches (citations
   become date where the source can't sort so; at most six), makes such a plan research, and never adds one.
3. The menu: `planTaskSchema.discovery` (taught in RESEARCH_MENU_SHAPE), `researchMenuSchema.discovery_searches`
   (AskRigor's own plan only), always recommended outside a light look-up; plan_research's go-ahead (text and
   next_step) names the task and its searches and asks for the follow-up and the declaration; every account's screen
   and structured framing next step carry OPEN_DISCOVERY_AT_THE_SCREEN after the 410b sentence.
4. The searches: `later_inputs.discovery` and `later_inputs.sort` on search_pubmed, search_europe_pmc (both indexes)
   and search_clinical_trials; the adapters send the order (PubMed pub_date; Europe PMC `P_PDATE_D desc`/`CITED desc`,
   its echo checked; ClinicalTrials.gov `StudyFirstPostDate:desc`; OpenAlex `publication_date:desc`/`cited_by_count:desc`);
   an order the source can't give is said and not sent. Receipts sign `dv`, `so`, `pa` and `x`. No tool list changes.
5. The final check: `later_inputs.open_discovery` ({open, leads}), read by `reviewOpenDiscovery` in
   `open-discovery.ts`; notes and limits only (no discovery search for an open question; a discovery search that read
   only its first page; families not followed up by name). The six blocking checks stay six.
6. Docs: `docs/design-decisions.md`, `docs/final-check.md`, `docs/research-contributor-access.md`,
   `docs/privacy-data-map.md` (the order sent to the providers).

Tests: `tests/open-discovery-protocol-2026-11-27.test.ts` (the rule's bytes and place, the list, no other rule
changed, a tampering control, index lines and core), `tests/open-discovery.test.ts` (receipts, sort, notes and limits,
controls not widened, the plan's marks, the go-ahead, no condition or treatment named), and a registration-to-go-ahead
test in `tests/research-planner.test.ts`.

Outcome test (question 424's check before release): the planner's rubric and schema from this branch, run through the
signed-in `claude -p` on the owner's plan (no API key, no money; Opus 5.5 at low effort, two web searches at most, as
the API call has), with the harness of `/home/joel/askrigor-releases/20261124-measure-413a-p90/`; records in
`/home/joel/askrigor-releases/20261127-527-open-discovery/` (`questions.json`, fixed before any run, SHA-256
`0dbae8a9…`; each round's rubric, schema, raw replies under `runs/`, `plans.json` read by `researchPlanOf`, and
`discovery-searches.json`, the plans' discovery searches run through AskRigor's own adapters, two pages of 100 in
PubMed and Europe PMC and six of 100 in the registry). The open questions are the report's own and a rewording
without its abbreviation; the controls are question 424's three: two named drugs, an emergency, a look-up.

- Round 1, rubric `2026-11-27.1` (a429a958), 12 calls: the discovery search came first in 6 of 6 open plans, each with
  three searches, none naming an option; no control was widened (two named drugs: research, no discovery search;
  emergency: urgent care first, none; look-up: lane aside). But its queries were bags of words with study designs in
  them: PubMed found 0 to 8 records for five of them (433 for one), and Europe PMC ordered by citations listed old
  reviews first; the missed family showed only in the registry, newest first, at positions 149 and 575 of 600 for
  the original question and not in 600 for the rewording.
- Probes of the same free indexes (no model): groups of words joined by OR, the groups joined by AND (condition,
  stage, outcomes, treatment or therapy), over recent years in each index's own order, brought up the missed study's
  12-month follow-up at positions 14 to 35 in PubMed and the family at 24 to 74 in Europe PMC; ordered by date or
  citations, Europe PMC showed none of it in 200.
- Round 2, rubric `2026-11-27.2` (62ed02ee), 7 calls: the discovery search came first in 4 of 4 open plans, with
  queries in that form and no option named; the 3 controls were not widened. Every discovery search found the
  missed family: the 12-month follow-up in PubMed at positions 52, 103, 29 and 42; the whole-root case series in
  Europe PMC at 18, 42 and 38; the registry's trial of the missed drug at 154, 186 and 222 of 600 newest first. None
  stood in a first page of the tools' default 20, so the go-ahead asks for large pages (100; 50 in the registry,
  whose records are larger) and for reading past the first page.
- Round 3, rubric `2026-11-27.3` (d43bab93, with people's reports), 5 calls: in 4 of 4 open plans the literature
  discovery search came first and the discovery search of people's reports second (a Reddit and a YouTube search in
  people's own words, by condition, stage and outcomes), none naming an option; the control with two named drugs had
  none. Literature: the 12-month follow-up at 119, 87, 87 and 98 in PubMed; the case series at 22, 32 and 45 in Europe
  PMC (one search unreachable, a timeout); the registry's trial at 154 (and a second at 593) for the original
  question, but none in 600 for the rewording, whose plans put the stage word into the registry's query.
- 24 planner calls in all (about 15 were planned): the second round was needed because the first round's queries
  could not find the missed family in the literature indexes, the third for people's reports. claude -p reported
  USD 1.43 equivalent in all, which is plan usage, not money. No reply needed the no-search retry; no refusal.

People's reports (the owner's addition, Inbox reply on question 424, 27 Nov 16:08 UTC: the loop between forums
and research "has never worked?"). Cause, from the rules' own words (the original run's transcript isn't available):
every place that sends the AI to people's reports frames them around a named intervention. HRP ScopeAxesBeforeSampling
defines the forum estimand by the intervention before reports are collected; ForumSignalDefaultTrigger speaks of
whether an intervention works; the screen's PEOPLE_FIRST_WHEN_USED and PEOPLE_TASK_MISSING, and the planning call's
step 3, ask for "what people who used it report". An open question names no option, so the reports read were those
about the options the AI already knew, and the loop to studies (`community_leads`, CommunityToFormalHypothesisTransfer)
had nothing new to carry. Only the YouTube scout's first round searches by a population target by design, and it runs
in the video lane. The guess that community searches are seeded by the shortlist holds for forums and for YouTube
searches beyond the scout's first round; it is not a rule's words but the intervention framing around them. Changed,
no HRP words: rubric `2026-11-27.3` (a reddit and a youtube discovery search in people's own words, the reports' task
marked too and kept second); `later_inputs.discovery` on search_reddit_threads, search_youtube and
survey_youtube_community, signed `dv` (the scout's first round counts by its population target); the go-ahead, the
screen and the search results say the same; the final check makes a missing discovery of people's reports a limit when
community evidence was researched for an open question; the families the reports discuss go to `community_leads`.

The outcome test for people's reports (round 3's plans; records in `round3/community/` of the release folder): the
plans' Reddit searches through the reader AskRigor's search_reddit_threads uses gave Reddit's first page of seven
threads each, none titled with the missed family; a thread they found had comments naming only another member of its
wider class. AskRigor's own YouTube search (the API's order, two pages of 50) listed a video on the missed family at
37 and 82 for two of the four plans' searches, none in the first 20; YouTube's website search, not AskRigor's path,
showed none in 20 (one at 20 of 20 limited to the past year). The loop to studies: by the class member's own name
PubMed held none of the missed studies; by the class's name the missed 12-month follow-up came first in PubMed and
seventh in Europe PMC. So the go-ahead now asks for large pages past the first in people's reports too (page_size 50
on YouTube), and the follow-up, in the go-ahead and in the search's note, searches a family by its own name, not only
by the one option a record or report named. The YouTube scout (a Gemini call) was not run in this test. The searches
name no option; the family's name comes from what the reports discuss.

What the outcome test does not show: that a person's AI then follows the go-ahead, reads past the first page, names
the family in its answer as a research priority beside the studies tested against a comparison group, and declares it
at the final check. That is the full regression of `docs/owner-regressions.md` (PR #528), run after the release.
