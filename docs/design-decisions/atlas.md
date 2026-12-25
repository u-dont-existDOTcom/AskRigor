## The Atlas and cards

<a id="dossier-youtube-use"></a>

**23 December 2026 · Check declared YouTube use before saving a dossier.**

The owner chose to require this step before releasing the dossier changes.
The AI declares what each conclusion used, however obtained. A signed result
showing material makes a declaration due even when it led only to a paper.
Using the independently read paper alone permits “none”. Any declared use
refuses the dossier, including a conclusion about what remains unknown.
The evidence rules still apply. Keep the spelling screen and signed comment
holds alongside this check. No word list decides what a paraphrase means.

<a id="owner-dossier-publication"></a>

**20 December 2026 · When the owner asks to save research to the Atlas, publish the full deidentified dossier with the findings.**

The owner clarified that “save it to the Atlas” includes the supporting
research. This also applies to an explicit request after a private save. The
owner has already reviewed the answer. Carry that decision through for the
exact matching version and verify both the findings and the dossier on the
public pages. Leave open leads as leads.

The owner can publish only their own dossier through this path. Keep the
general notice unchanged. A background save or a reviewer login on its own
never authorizes publication. Retain the checks for personal details, claims
about named living people, group sizes and conflicts. Report a hold and its
reason. A private save receipt cannot confirm that a public page exists.

<a id="dossier-privacy-recheck"></a>

**20 December 2026 · A verified false privacy alarm can be checked again.**

The owner requested a fresh save after two public study details were flagged.
This replaces the instruction to abandon the dossier for the whole research
run after any privacy refusal. Compare the field with its public source. If
the public description or the screen has been corrected, a new final check
may be made for that purpose. No automatic resubmission, privacy override,
or retention of refused content is allowed. A successful retry goes through
the same consent, evidence, privacy, duplicate and readback checks. YouTube
exclusions and any later decision about a public copy remain in force.

A signed Europe PMC query can contain a numeric EXT_ID that a separate paper
read or a search result confirms as a PMID. Only the privacy screen sees it
in PMID form. In a read human study, a relationship between characters may
describe what participants saw. The existing privacy reader must resolve that
ambiguity in the original study description before storage. Without a reader
the local screen still refuses it. No word such as “film” grants an exemption.

<a id="preserve-in-depth-research"></a>

**16 Nov 2026 owner update: preserve unusually time-saving, connected, well-sourced in-depth research, even when some individual findings are mainstream. This supersedes the novelty-only Atlas publication test for qualifying research dossiers.**
Why: the inositol research involved multiple high-effort comparisons and separately verified harms, but its seven published records were scattered over three topics, marked kept for research and unavailable to public site search; the broad research was not preserved as a coherent whole. A later reader should not have to redo the retrieval, comparisons and evidence screening.
New second value test: when a consented multi-source research synthesis materially exceeds the breadth and source checking of an ordinary single-turn ChatGPT Medium/High answer, preserve the deidentified linked findings and full structured research map even if individual facts are well known. Prioritize unusual or decision-changing claims, then include the mainstream comparators, quantitative effects, null evidence, negative reports, adverse effects and uncertainty needed for a balanced interpretation. A shallow unsupported finding does not qualify just by length.
The older novelty test remains useful for standalone short claims. All prior privacy, public/paid-account consent, source-identity, YouTube, human-supervisor and anti-duplication controls remain. A findings card is not a complete long-form research archive.
Already executed: show_on_pages for the seven inositol publications and verified actual website search and topic pages now return them. A curated inositol family overview and umbrella query are in a feature branch; not yet deployed. Still needed: generic typed long-form dossier persistence and automatic finalization-to-archive admission, source-linked source readback, and live release acceptance.

<a id="atlas-layers"></a>

**The Atlas has two layers: research AskRigor keeps and reuses, and public pages that show only what's high value and hard to find; every research answer looks up the Atlas first and says how it builds on each finding.**\
Why: the owner: the Atlas stores answers AskRigor can draw from "to not redo research that was already done", but the public display "should not just be all the stored research".\
Not done: withdrawing weak findings to tidy the pages, which also removes them from research; they are "kept for AskRigor's research" instead. · Decided: 26 to 27 Oct 2026 (research builds on the Atlas); 3 Nov (owner answers 231a, 234a).

<a id="independent-quick-answer-test"></a>

**A finding from AI research stays off the pages until a separate AI's quick-answer test shows that it would change someone's mind about something important.**\
Why: an AI can't fairly judge its own card, and 9 of the 13 findings the research lanes had published repeated a quick answer.\
Not done: publishing cards as soon as they're saved (24 Oct, 168a, replaced); test questions that name the option, which find its paper almost every time. · Decided: 4 Nov 2026 (owner answers 240a, 241a); the bar, 5 Nov (the owner).

<a id="publish-checked-findings"></a>

**17 Nov 2026 owner update: a saved finding that passed AskRigor's checks shows on the pages at once, unreviewed and labelled "Not checked by supervisors yet", behind the setting `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`; it replaces the entry above for the save path while the setting is on, except for a finding tied to a declared safety claim (10 Dec 2026, owner answer 490a with 2b: the next entry).**\
Why: the owner, 17 Nov 2026: "show all the findings automatically when they pass quality checks like this one, i shouldn't be reviewing everything i already told u that before". Until a release turns the setting on, sessions ran `show_on_pages` by hand for each passing card.\
What stays: held findings (contact details, a card reference, a YouTube link) stay held; findings drawn from YouTube comments, paid private cards and earlier-notice cards are never published at the save; the owner's `keep_for_research`, `show_on_pages` and unpublishing work as before, except that every `show_on_pages` and `publish_cards` now says who acts (`later_inputs.shown_by`: `owner`, or, for `show_on_pages`, `quick_answer_test` with its verdict), since the owner and the scheduled test share one login, and the owner's own showing or publishing is stored as his decision, apart from the latest showing, which no save, keeping or showing of the test's changes (Codex's fourth review of 17 Nov 2026, and its red team of 19 Nov 2026). With the setting on, being shown no longer means the quick-answer test showed a finding: each finding the save shows at once is stored as such (`shown_by`, migration 0041; Codex's review of 17 Nov 2026, finding 4), and so are the owner's publishing and the quick-answer test's showing (`owner_action`, `quick_answer_test`; its re-review), so a page says what the test found only from a recorded test showing or a challenge mark's stored verdict (`atlas/pages.ts`, `quickAnswerWords`), whether the setting is still on or not, and the home page says each finding was published by the owner, shown after the test, or shown automatically once it passed AskRigor's checks; the daily test reads the shown findings as well (`docs/atlas-quick-answer-test.md`). Changed 10 Dec 2026 (owner answer 490a with 2b, the next entry): until then the daily test found nothing waiting in `list_kept`; now a finding tied to a declared safety claim, and every finding of a card whose receipt is from before the tie, is still kept for it there with the setting on. Findings that name a living person are shown like any other (the owner, 19 Nov 2026, 352b), so nothing holds them; an unconfirmed claim about a named person is to be shown with the mark "Unverifiable" (353b, 356a), which a later release adds, and the setting stays off until that release has shipped and read the findings already shown (the design of 19 Nov 2026). That release shipped on 21 Nov 2026 (`docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md#first-readings`), and a newly published finding shows only once its reading has read it.\
Not done: turning the setting on in the code's default (a release does it in `runtime.env`). · Decided: 17 Nov 2026 (the owner); built 17 Nov; switched on in production 15 Dec 2026 (owner answer 525.1a, `docs/audits/2026-12-15-owner-answer-525-1a-settings-production-release.md`).

<a id="safety-claim-quote-check"></a>

**10 Dec 2026 owner update: with the setting on, a finding the AI declares as a safety claim waits for the daily quick-answer test; every other finding that passed AskRigor's checks shows at once, benefit and harm alike.**\
Why: owner answer 490a with 2b, 10 Dec 2026: switch on the 17 Nov setting with the next release, and "a finding the AI declares as a safety claim (safe or unsafe, for a use or a group) waits for the daily quick-answer test, as every finding does today".\
The final check compares each occurrence of a finding’s quote with whole-word occurrences of declared safety quotes in the displayed answer. It signs the places of tied findings in the receipt (`sfy`, numbered from 1). The save maps those places to the stored card. With show-at-once enabled, publication and the initial wait for the daily test take effect together. Every finding waits if a safety quote is missing, there is no draft, the receipt predates `sfy`, or the declaration isn't complete. It is complete only when the call's top-level `safety_claims` is a list, every entry of it was kept (none dropped, the list not cut at its limit of 20), and `later_inputs` is absent, null or an object without a `safety_claims` of its own; a `later_inputs` sent as text or as a list makes the card wait too. An empty top-level list, so given, declares no safety claims.\
When the AI leaves out the safety list (not sent empty), every finding of the card waits for the daily test, as built: owner answer 525.1a, 15 Dec 2026, chose this over showing them at once (525.1b), and the setting went on that day. Where a paragraph’s two renderings can’t be lined up (nested links), a finding found there with a safety quote waits; quotes found only in different link forms and clearly apart don’t tie (a rule that held them was removed after Claude’s review of 12 Dec 2026).\
Not chosen: a per-finding mark the AI sets (it would need a new input); holding every harm finding (2b treats benefit and harm alike); a word list; a new reviewer. · Decided: 10 Dec 2026 (owner answer 490a with 2b); the left-out list, 15 Dec 2026 (owner answer 525.1a); built 10 Dec (plan `docs/superpowers/plans/2026-12-10-show-at-once-safety-claims-wait.md`), released 13 Dec and switched on 15 Dec 2026 (`docs/audits/2026-12-15-owner-answer-525-1a-settings-production-release.md`).

<a id="whole-picture-cards"></a>

**A shown card carries the whole picture (what's known and not, the options, safety, research and people's reports), with the new parts highlighted.**\
Why: the owner, 5 Nov: a card with only what beats the quick answer "wouldn't be enough to base a decision on".\
Not done: showing a finding on a test pass alone; none is shown until cards can hold the whole picture. · Decided: 5 Nov 2026 (the owner).

<a id="replacing-cards"></a>

**A later card replaces an earlier one only when it answers the same question.**\
Why: a lane's next pass withdrew the card with its best find, because every new card replaced all earlier cards under one research target.\
Decided: 4 Nov 2026 (owner answer 240a).

<a id="rank-findings"></a>

**Rank findings by how strong and unusual they are, check the strongest hardest, and label what no person has reviewed (kept out of search engines).**\
Why: the owner wants "high quality useful information especially that is hard to find", and "the stronger the claim is, the higher it ranks, but the more it needs checking"; unreviewed AI pages also risk spam penalties and expected EU labelling rules.\
Not done: holding findings for naming a product, a harm, inhaled use or a serious illness (dropped 2 Nov). · Decided: 2 Nov 2026 (the owner's rule; owner answer 224a for the label).

<a id="corrections-and-removals"></a>

**A published finding stays while it is valid: corrected with a dated note, taken down when someone shows it is wrong, rewritten if it could identify anyone; a contributor can cut every tie to a card at any time, with no reason needed.**\
Why: the owner: a person deleting a card "can't remove valid findings, only if they realized the findings were invalid".\
Not done: deleting valid findings on request (only the person's link to them goes). · Decided: 22 Oct 2026 (owner answers 159, 162a).

<a id="free-and-private-saves"></a>

**Free research shares its checked findings with the Atlas; paid private research saves only when the person says yes for that answer; research the AI declares personal only is never saved.**\
Why: free use is paid for by sharing what its research finds, while paid users decide answer by answer.\
Decided: 1 Sep 2026 (free and paid modes); 30 Sep (automatic free saves, owner answer 11); 22 Oct (156a).

<a id="research-behind-findings"></a>

**Each finding page shows the research behind it: the papers' own short sentences (found word for word in text AskRigor fetched itself), how each paper was read, the strongest thing against it, and what people report beside it.**\
Why: the owner: "we need all the research that backs the interesting finding right there for people to inspect".\
Not done: quotes from the owner's library copies or from text the AI supplied; anything drawn from YouTube comments. · Decided: 5 Nov 2026 (owner answers 252a, 255a).

<a id="atlas-news"></a>

**Atlas news is checked news that publishes itself: sorted by impact with the verdict in the title, beside a list of "science news not worth reading", after a shadow period that shows nothing; each day is stored whole or not at all, never after the run's deadline.**\
Why: the owner, 17 Nov: "make sure these are auto-published on the site's atlas news section, and rank them by default by how usable the news is, with sortability, searchability", and "i shouldn't be reviewing everything"; 18 Nov: "news sorted by impact with the verdict in the title and a list of "science news not worth reading"".\
Not done: the writer's prose on the pages (only the check's own signed card); a page before a clean shadow period and its own release; word lists on the server for advice in the text (a model reads it, in any language). · Decided: 17 and 18 Nov 2026 (the owner); design v4, 20 Nov; stage 1 (shadow) built 21 Nov (plan `docs/superpowers/plans/2026-11-21-atlas-news-stage1.md`).

<a id="verify-official-news-quotes"></a>

**A news card's quote from an official page is looked up in that page: AskRigor's server reads the page its check read again, and the quote counts only when the page's text is the one the read's receipt signed. It backs an official action and what the notice itself says, never a paper's figures or who paid for it.**\
Why: an official notice has no paper, so its card was always kept back (N-1001 on 22 Nov, N-1013 on 24 Nov: `official_action_quote_not_found`), although the check had read the page whole with `read_forum_thread`. Nothing holds a page's text, and nothing should, so the page is read again and the receipt now signs a digest of the text it returned (`tx`; its other digests are of links). Of the text, not the bytes, which change at every request: the five official pages those two cards quote read the same, character for character, from another place hours or two days later. The tool's own reader reads it (its limits, its own name, robots.txt, never Reddit, no way around a bot check), at most three pages a check, the ones the day call asks for first, each answer used only within the lookups' eight seconds and apart from the papers' lines (the read is raced, not aborted, so a request already sent may finish), and only for the owner's own news check (a dev account's call, marked off). A source whose address names a paper (a DOI, PMID or PMCID), or that a paper's receipt names, has no page. Its lines run on within a section, as an HTML paper's do, and a known heading's line starts a section only after a sentence's end, so no part of a sentence is found as a whole one. The day call counts such a find (`web_page`) for an official action, and for How much and who paid only on an official notice's own card, from the whole host its action was found on, and never in place of a paper the card quotes. Accepted limit: a journal's own article page whose address holds no identifier can't be told from another site's, so a paper's card wrongly declared an official notice could take its action and figures from it; the meaning reading stands behind that.\
Not done: keeping a page's text; looking any other line up in a page (source lines, findings cards, the study map); a list of official hosts; a page whose text changed since. · Built: 24 Nov 2026; not yet released.

<a id="review-failed-cards"></a>

**Cards that fail on a technicality are kept privately for review, never published; rescuing one means rereading the paper and sending a corrected card through the final check.**\
Why: the owner, 4 Nov: "so we don't lose findings on technicalities".\
Decided: 4 Nov 2026 (owner answer 242a).

<a id="atlas-guidelines"></a>

**Atlas guideline recommendations. 8 December 2026, decision 477 (1c and 2b).** Show every checked recommendation in the pilot. A mark requires two documented whole-panel No answers about personal health industry payments in any field during the declaration period and running or funding a study weighed by the recommendation, plus ten documented process checks or reasoned exceptions. Show conflicts by recommendation, with a named and numbered five-step scale and a separate grey “Can't tell”. The owner wrote “everyone must decide for themself, and with their own chosen doctor, what tofollow” and “make sure we explain the COIs to people, not just like a check or no check”. Every step carries the medical-advice explanation alongside it. A red or grey step prevents the mark. Documented direct or indirect ties take their step even when other records are incomplete. A publisher-wide score, a mark from general disclosure assurances and a colour-only display were considered and declined. The threshold alternatives and publication remain for the owner after the [pilot previews](../research/trustworthy-guidelines/pilot/README.md).

Publication gate (25 December 2026): The owner approves the shared wording and each recommendation separately, after reviewing the exact rendering and report options. The tracked `apps/research-mcp/src/atlas/guidelines/published.json` starts empty; the COVID page is held. The owner alone may record the shared fingerprint and a slug's entry-byte and page fingerprints, each approval with the date of the owner's yes (`approved`, YYYY-MM-DD) and a short public reference to that yes (`ownerSaid`). The shared object has a `fingerprint` field; each slug has `entry` and `page` fields. The hashes are printed by `tsx scripts/render-guideline-entries.mts --hashes <slug>`. Review the shared text, detail, list row and report options with `--review <slug>`. Neither command writes an approval. A changed or removed entry or page must be approved again; a change to shared wording requires a new shared approval. Remove one slug to hold that page on the next deployment. Every public route and export uses the same approved set; no filter or count includes a held page. Fixed overdue and report-status templates do not expire approval; owner-written public report replies are dated and escaped in the history only. Both switches must still be enabled. The committed individual Markdown files remain review previews, not publication decisions; their index lists only published entries.

<a id="guideline-step-two-results"></a>

**Guideline recommendation scale — what was found and how complete the records are (23 Dec 2026).**

Chosen: related company payments declared on the recommendation's interests statement without dates count as direct links unless contrary timing is established; disclosure of missing dates and a counterfactual without those links keep the presumption visible. A missing date must not earn a milder step. Every recommendation and list row shows what links were found separately from completeness, and incomplete records identify what the maker did not publish, what AskRigor did not check or could not open, and register-coverage gaps. A missing record does not mean no link. An interest in setting up or owning a health company in the recommendation's field counts directly when overlap is known or the records are too vague to rule it out; a known different product or no personal stake is indirect. Earlier recorded positions move off the money/research scale onto a separate, conspicuous line. Society offices and research roles without a recorded position are not reclassified as stances. These choices address the reader's recurring objection to equal numbers for unlike links and different results for equally incomplete searches.

Not chosen:
- Keep undated declared fees unplaced and only show a possible worse step — leaves a disclosure-date loophole.
- Show a range of steps — loses the single at-a-glance concern colour.
- Keep no assigned step for nothing-found incomplete entries — makes equally incomplete cases look dissimilar.
- Rename only the nothing-found entry — hides completeness gaps on pages with steps.
- Treat a venture as indirect unless payment or ownership is proved — undervalues the declared act of setting up a company in the related field.
- Record a venture but never let it count until more is known — leaves the same gap.
- Keep related guideline work at step 3 — puts a prior position beside financial links with the same meaning and colour.
- List earlier positions only lower down — can hide a predominantly previously committed panel from a reader’s first view.
- Retain one colour and qualify the label by link kind — still implies unlike links have the same scale weight.

The six implementation extensions beyond these four choices are isolated for release review; the pilot stays off and no release is authorized by this decision.
