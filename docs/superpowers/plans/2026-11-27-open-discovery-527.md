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
signed-in `claude -p` on the owner's plan (no API key, no money), with the harness of
`/home/joel/askrigor-releases/20261124-measure-413a-p90/`; records in `/home/joel/askrigor-releases/20261127-527-open-discovery/`.
Results are added below when the runs finish.
