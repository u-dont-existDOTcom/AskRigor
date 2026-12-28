## The Atlas and cards

<a id="crisis-help"></a>

**25 December 2026 · Every Atlas page has a crisis help line (owner answer 576a).**

The owner chose the same quiet help box below the main content and above the footer
on every Atlas page, including errors, with “Crisis help” last in the header
navigation. The link jumps to the box and moves focus to it; the box links to
IASP's helpline page in the same tab without a referrer. No country or number is
named. Owner answer 577 (3a, 25 December 2026) changes only the link text to
"look for a helpline in your country": the linked page cannot promise a free
helpline everywhere. The address, link settings and the rest of the box stay.

Why: help must be reachable even if a finding is not marked as being about suicide
or self-harm. It must also be reachable from lists, the map and changes pages,
which can mention a finding without being about it.
Not chosen: a tick on a finding, a declared topic field, or matching words in
the text. Those approaches can silently omit help, including when the content
or its language changes.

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

<a id="atlas-reader-pages"></a>

**A finding's page leads with the finding said for a reader: the takeaway as the title, how much in people out of 100, how sure and why, whom it applies to, what was studied, what it shows and doesn't, and what would change it; the research record stays below. Lists show the takeaway.**\
Why: the owner, 18 Nov 2026 (340c): "people want to see at a glance a title that tells them basically what they need to know", "HOW MUCH DOES IT HELP?"; and 1 Dec 2026, that the finding pages "aren't readable or useful" and don't follow AskRigor's own reporting protocol (HRP's CountsOutOf100WithEvidenceGrade, BottomLineEvenWhenUncertain, PlainLanguageThenTechnicalNuance). The research AI writes a finding for researchers while the papers are open; nothing turned it into words for a reader.\
How: reader texts are reviewed in Git (`atlas/reader-texts.ts`), each written from the papers and checked sentence by sentence by a model from another company, with a blind glance test; the program checks only exact things (lengths, the page guard, contact details, numbers in the title also in the how-much line). Sites that already track a topic's research (c19early.org, IPAK-EDU's Live Culture Evidence Map; the owner, 6 Nov and 1 Dec 2026) are linked on the topics he named, as leads to studies, not as verdicts.\
Not done: rewriting a finding's own claim (it stays as the research record); a pooled result across study designs, as c19early shows; a reader text for a finding with person marks. · Decided: 18 Nov 2026 (owner answers 340c, 350a); built 1 Dec 2026 behind `ASKRIGOR_ATLAS_READER_PAGES`, not yet released.

<a id="atlas-reader-finding-review-words"></a>

**Proposed 28 December 2026 (W291; not yet approved by the owner): the new reader layout says who reviewed the finding, not who checked the page or its later summary.** The checked badge says “Finding checked”; “Not checked by supervisors yet” stays. The line begins “AskRigor’s reviewers, AI included, accepted this finding on [date].” It ends “That doesn’t make the result certain.”, “A newer finding replaces it.”, or “Another accepted finding disagrees.” as appropriate. A lead says “AskRigor’s reviewers, AI included, looked at this finding on [date] and kept it as a lead.” The date is the finding's recorded acceptance date, with the existing fallback to the publication's state-change date. The summary's own review declaration stays separate. The original layout, warnings, links, finding and reader words, grades and switches are unchanged. The acceptance record does not identify individual human or AI reviewers; before enabling this wording, the owner should confirm that “AI included” applies across the catalogue, not just to the review process in general. This is a proposed display change only; no source-record exception is introduced.

<a id="atlas-reader-study-charts"></a>

**A study chart draws a mark for every study it lists, or for none: a study whose number the page doesn't hold is never shown blank beside one that has a mark. Results on a finding's page carry a fixed word for how sure: none when high, "probably" when moderate, "possibly" when low, "unclear" when very low.**\
Why: the owner, 1 Dec 2026 (451c), asked for evidence maps people can see at a glance, like c19early's; his vaccine rule (21 Nov 2026) is "balanced or not at all". The first mockup drew the US asthma study's results for P-1284 and nothing for the Danish study four times its size that found no link, because the page held only that study's conclusion: the eye reads a blank row as no evidence. The fixed words follow Cochrane's plain-language summaries, so a reader learns one word per grade instead of each text's own hedges.\
How: `studiesSection` in `atlas/pages.ts` draws marks only when every row has a number, and otherwise lists every study in words with its size; every number in a chart row must also be in the reader text's own sentences (`readerTextProblems`), and numerical study rows label the estimate, show the reported interval and explain whether it includes an increase, a decrease or no change, without treating any estimate as certain. Interpret practical importance in the reviewed prose using a justified threshold when available; do not invent a threshold or editorial verdict in the renderer. The page also leads with one big how-much line, links to each part, the day of the research at the top, and folds the research record; a finding's own counts are drawn as bars out of 100 with the difference and its range, up front only when its reader text gives the same numbers (otherwise folded as the counts the research recorded, since a stored table can read the paper differently, as P-1238's raw counts against its 13-year risks).\
Not done: pictures of people (squares out of 400) for low-certainty links, the category tree, the research AI recording study results, and the Vaccines page's framing, all waiting for the owner's question 453; a pooled number; p-values. · Decided: 2 Dec 2026 (the reviewer's design choice, under the owner's 451c and his vaccine rule); built behind `ASKRIGOR_ATLAS_READER_PAGES`, not yet released.

## How readers find Atlas items

<a id="atlas-reader-tree"></a>

**Let readers browse Health by problem or by kind.** Someone looking for a vaccine should find it under Vaccines, even when the finding’s home is a health problem. An item has one home and up to two more places. Keep the home in the trail. The first place in each group lists the item with its own findings or reports. Further places in that group list it under “Also about this, filed elsewhere”. Society and history stands on its own outside Health.

The owner chose the two ways in on 2 December 2026 (453 1a). The new places include Vaccines, Lungs, breathing and allergies, Cancer, and a place for findings outside Health. Vaccines follows the same rules as other categories (4c). Use pictures of people only at moderate or high certainty (2a). The research AI will record each study’s results for every finding in a later release (3b).

On 8 December 2026 at 19:54 UTC the owner approved the reader wording with three changes (475 1b). The Health description reads “Health findings and people’s own reports in the AskRigor Atlas, by problem or by kind of treatment, test or exposure.” The Atlas home links to “See the findings about society and history”. “Also in:” separates places with a middle dot so commas can remain in their names. Keep reports and findings under separate headings, including when filed elsewhere.

Keep Home and environment and Hospital care under By problem (2a). Show Weight at the existing Diet and weight address (3b). Sort the problems A to Z in English. Keep the kinds in the chosen order of Vaccines, Supplements, Medicines, Herbs and plants, Food and diet, Practices and therapies, Tests and screening, then Toxins and exposures (4c). These changes apply only with `ASKRIGOR_ATLAS_READER_PAGES` enabled.

Placing items waits for the protocol the owner requested on 8 December. He asked for a coherent rule to choose the best categories whenever someone saves an item, without asking him each time. This draft covers browsing. Automatic placement remains separate.

<a id="atlas-automatic-places"></a>

**A finding's home is its problem page; when no problem applies, its kind page.** (Owner answer 567a, approved 24 December 2026.) Its saving AI may declare one problem and one kind and, where justified, one more place. An absent or faulty declaration does not stop the save. The reason and any suggestion remain private; only the live place keys of visible findings are shown. A reviewer's choice, including clearing the places altogether, wins over the declaration. The reader-page switch enables this projection, not ingestion; a new card saved while the switch is off can use its stored declaration once it is on. No existing findings are classified in this draft.

Migration 0079 stores these declarations and the optional tag names and alternate names alongside the old card and publication, keyed by the checked card digest and kept finding number. It does not widen the strict JSON records. The review list shows declarations and structural faults in a bounded date-ordered list. The AI gets the full instruction on the first eligible saving plan, not on inspect. A missing declaration never calls for another final check. Draft 1 only: tags are private and not searched or displayed. Later tag visibility must use the same authoritative visibility query as the findings; measure before adding an extra visibility counter. No report or glance-row classification here, no release.

<a id="atlas-shared-tags-and-report-places"></a>

**Shared topic tags help readers find findings by their other names; reports and rows at a glance can be placed in the new reader tree too.** Draft 2 (#792, migration 0080) shows shared topic tags from eligible visible findings. Search also matches their other names as whole words; findings found only by another name come last and show the name that matched. A reviewer's correction wins, and the same visibility changes invalidate the kept tag index. Draft 3 (#793, migration 0081) gives people's reports and curated rows their new reader places without changing their legacy keys. A report can appear at its home and a second place without being duplicated at its old home; a row uses its new problem when one is assigned, otherwise its old one. Existing legacy placements remain when the reader pages are off.

These changes are built and tested in the stacked drafts, not a decision to publish tags. Public tag display and search await the owner's release question. No automatic reclassification of existing items or change to the live setting is authorized here.


<a id="atlas-topic-tags-person-reading"></a>

**Topic tags are read too (W57, draft only).** An ordinary reading with reader pages on may send the exact
list of topic names and grouped other names to the same reader; its separate whole-list verdict is saved with
the sentence labels and body digest in the existing reading row. Any person, organization accusation or uncertain
list stays out; a malformed list verdict does not invalidate good sentence labels. A body-only save keeps the
verdict at the same digest and drops it at another digest. A report at the same digest never sends a list again
after clearance or if the declared list matches a held list; a different declaration after a held list may go along.
One combined attempt, then three ordinary attempts after a failure or crash, use the existing claim, cap and lease.
A finding read before reader pages are switched on shows no AI-declared tags until it is read again. A later nonempty
AI declaration leaves the previously cleared list visible until the body digest changes, a taken-off name matches,
the newest declaration is explicitly empty, or a reviewer overrides it. That cleared list may show again if the AI
later declares a nonempty list. Tag changes alone never cause readings.
An eligible reviewed list needs no further model reading; a matching taken-off name is allowed only when its
correction is newer than the removal. Mark off or held body means no public tags. One gate governs every tag
origin, partner, filter, alias, search and lookup. A tag-read failure leaves ordinary work, finding pages and
ordinary search available without tags; a failed tag-filtered list answers 503, not a cached empty list.
The existing cache can hold a previous snapshot for 60 seconds. The owner can inspect the held
list and verdict privately. No setting change or release is authorized by this draft.

<a id="reviewer-checked-claim-source"></a>

**A reviewer may name sources that confirm an exact sentence that the Atlas's reading still marks unverified.**\
Why: the reading only sees the evidence kept with the finding; a declaration or a register may confirm a sentence without being in that evidence. Only the main reviewer records one to four sources, confirming every claim in the sentence and never an accusation of wrongdoing. The records do not change the verdict, reading, digest, removal, noindex, hidden topic or exclusion of a person's sentence from lookup. The note is limited to the seven main text fields; a repeat outside them voids it.\
Not done: auto-checking the source, new verdict kind, or treating a source recorded by reviewers as the same as a source supported by the stored reading. A removal anywhere or a stored dispute about a person ends the record; erasure deletes both tables' rows and prevents new ones. · Decided: 25 Dec 2026 (owner 578b and W60 GO).

<a id="reader-pages-switch-matrix"></a>

**Reader layout and person marking are two different switches (W113).** In the supported normal configuration, person marking is on. Reader pages off means the original layout, no reader text or public tags; existing summary holds, readings, review/source decisions, and stored declarations stay. Reader pages on with person marking on means only an eligible, evidence-bound, undisputed summary and eligible tags can show. Person marking off with reader pages off is the old no-mark configuration, not a rollback of the reader layout; it removes person protections. Reader pages on with person marking off is not a supported public configuration (no current person reading or dispute route); do not enable it. Turning the person mark off is not a way back: turn only the reader-layout switch off and retain the person mark. No switch change is authorized here.
Both CSS layouts have separate content-addressed URLs and the original URL remains supported. A page cached over a reader-switch change can still fetch its own CSS on this image; older image rollback need not know the newer asset hash.

<a id="atlas-traditions"></a>

**Traditions pages — 22 November and 26 December 2026 (owner answers 403: 1b, 2a; 406; 407b).** Tibetan medicine, Ayurveda and Siddha (Siddha named separately), standardized Chinese medicine and classical Chinese medicine each have a page. A finding keeps its ordinary placement; one canonical finding's reviewer set may add two or more tradition labels. A section with fewer than three eligible public reader findings has no link and returns not found. The tab itself is absent when no section qualifies. Keep the reviewed reader title, evidence and rating rather than store another evidence summary; one additional public line names the tradition, use, preparation and tested match, at most 160 characters. Use the shared current publication and reader text gates, so no old label makes a withheld, superseded or retracted finding/summary public. A separate switch, `ASKRIGOR_ATLAS_TRADITIONS`, defaults off and requires reader pages on. Release only after the first findings are ready and the owner agrees. New section: one registry entry. No change to the Health bar or tool lists.
