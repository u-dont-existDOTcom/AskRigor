## The final check

<a id="conflicting-source-reading-fields"></a>

**A source reading with disagreeing duplicate field names is set aside, not interpreted as either reading.**\
The recovery draft discards entries for a source when `reading` and `read_depth`, or `quote` and `answer_quote`, disagree. Other sources are unaffected; key studies use normalized identifiers and own-account links or markers use exact matches. If the existing read-depth check needs a reading for that source, its blocking step now names the conflicting fields instead of saying the answer omitted a disclosure. This is a new way a previously passing answer may be held back within the second of the seven checks, not a new check. Equal duplicate values are not a conflict. Recorded 23 Dec 2026; released 29 Dec 2026 with #861. The hold applies only to a source whose reading is needed by the existing read-depth check.

<a id="when-checks-do-not-fit"></a>

**When a check, tool instruction or protocol rule assumes something the question and its answer cannot involve, the answer says so in one plain sentence and offers one report, shown first and sent only after the person's yes; a check written for that kind of question, or naming it where it accepts "not applicable", is not wrong.**\
Why: in a theoretical-physics research the final check's notes asked for health declarations; the AI tried to satisfy them and never said they did not fit, and the fault reached no one until the person noticed (lesson 129). The owner chose "A rule, and a line in the final check's result: when a check or rule seems wrong for the question, the AI says so in the answer, and offers to file a report; it files only if the person says yes." The rule sits in Universal's corrections_and_calibration after the correction-report paragraph, whose form, privacy and yes it reuses, and the final check repeats it in one line in every result except a pass after a pass in the same turn, or a result that sends the AI on to full research first. A check that accepts "not applicable" still counts when it was written for another kind of question; otherwise the original case would have passed silently. Red-teamed by a Claude session and, in three rounds, by Gemini.\
Not done: filing without the person's yes, or a standing consent for the account (AskRigor#547); an added blocking check under this decision; a new tool or input (a structured declaration of misfits could come with a later tool-list change); judging fit in code or by a word list; changing which checks the server asks of research outside health (owner answer 482c, separate). · Decided: 9 Dec 2026 (owner answer 483a); [released 17 Dec 2026](../audits/2026-12-17-owner-answer-532a-production-release.md).

<a id="hosted-check-continuity"></a>

**A hosted final check reports continuity separately from the answer checks.**\
A valid AskRigor signature establishes the submitted state's origin. Automatic forwarding requires the client to verify the signed-in account and the exact conversation. Preserve the last verified state when that link is unavailable. The hosted request paths treat the answer checks separately, and a failed state signature issues no replacement. · Decided: 1 Dec 2026.

Released 29 Dec 2026 with #861, with the signed-state continuity boundary. This is not a new independent answer-quality check.

<a id="final-answer-target-alignment"></a>

**The caller's AI checks the opening and conclusion against the latest corrected question before giving the answer.**\
Keep the population, outcome or relationship, reach of the claim and purpose of the research in view, including when the user corrected them. The existing answer check keeps its six blocking checks. · Decided: 1 Dec 2026.

Released 29 Dec 2026 with #861, in Universal’s final-answer target instruction. The seventh funding declaration check was added under 467b and released with #861 on 29 Dec 2026; this alignment rule adds no check.

<a id="caller-sense-check"></a>

**The sense check is read by the person's own AI: a fresh reader and a reader at another company read the draft that passed, and AskRigor only checks their readings in code.**\
Why: the owner, 30 Nov 2026: "yes build sense check"; and 8 Dec 2026: "we don't need to use venice for now". AskRigor checks that each reading was given the exact draft and question, that each quotation is in the draft once and that the two companies differ. The draft requires a fix or a reasoned dispute only when both readers identify the same kind of problem. Other findings appear in notes. This rule awaits the owner's decision before activation. Each account, research target and rubric gets one initial reading and one repair in an hour, kept as hashes, IDs and outcome codes in one process. The existing blocking checks still decide the status. `ASKRIGOR_SENSE_CHECK` is `off` (default), `dev` (development accounts) or `on` (every active account); no deployment sets it.\
Not done: a reader on AskRigor's side (a request for one gets a sentence saying the person's own AI must supply the readings); a route for apps that cannot start a subagent. · Decided: 30 Nov 2026 (build); 8 Dec 2026 (no Venice); rebuilt without a server reader 10 Dec 2026. [How it works](../final-check.md#sense-check-read-by-the-persons-own-ai).

<a id="source-reading-at-first-use"></a>

**Give the reading in parentheses at a source’s first use as evidence. Add “unseen by AskRigor” in the answer’s language when AskRigor has no record of that reading.**\
Owner answer 519a (12 Dec 2026) approves the six rule passages. State all of it; part of it, saying which part; only a summary of it or a search result, saying which; or not read for this answer. Sources named together and read the same way can share one note. For a study, include only a search result and not read for this answer among the possibilities, and say whether its method audit was validated, or that it was not audited. The mark belongs in AskRigor’s guidance and results. The existing read-depth check uses entries, quoted words and receipts. It cannot verify a reading for which it has no record. Under answer 493, each link or ChatGPT marker with no record needs an entry, even a shop link. A named source without a link can pass. A reported examination is distinct from a validated method audit. Answer 515a (12 Dec 2026) approves `markdown-it-footnote` 4.0.0 and `parse5` 8.0.1 for reading links.\
Not done: 1a (leave sources AskRigor has no record of as they were) and 1b (ask for their readings in a note only); 2a (no rule change, the result texts only) and 2c (2b plus a sentence in HRP's always-loaded core, paid for by cutting other text there); 3a (only what AskRigor's records show in the bracket). Open: the placement hold, whether the check may hold an answer back when the bracket isn't beside the source, decided after the measurement on saved drafts; not built, not even behind a switch. Gemini's final check is unchanged. · Decided: 10 Dec 2026 (owner answer 493).

Follow-up after #726, 18 Dec: keep bare web addresses intact before Markdown
emphasis, preserve explicit link destinations, distinguish adjacent unspaced
prose from internationalized addresses without allowing an ASCII prefix to
stand for a different link, and name a full internationalized address when
the check asks for its entry. The actual fetched ClinicalTrials.gov registration
has an NCT-only reading receipt and a record-read bracket, not a paper audit;
search listings remain search-only. The panel unifies its AI-account notes,
counts checked Atlas sources and read trial registrations, and uses the
same reading/audit words as the tool results; a video moment never means
the whole video. None of these repairs changes the six blocking rules,
approved protocol text, or published tool list.

<a id="six-blocking-checks"></a>

**Only seven checks can stop an answer: real sources, studies described as they were read, numbers that add up, safety claims backed by a search for harms, nothing taken back coming back, a claim-by-claim comparison with the quick answer, and a funding declaration for each key source.**\
Why: the old check passed on the first try once in 124 runs, mostly over paperwork, because code can check exact things but not whether the research was good.\
Not done: additional stopping checks for a quote not found or a trial counted twice. · Decided: 29 Oct 2026 (owner answers 193a, 195a); the sixth, 2 Nov (217b); the seventh, 3 Dec (467b), built in draft #631 with the wider [stake and funding rules](research.md#results-that-favour-a-party-with-a-stake), released 29 Dec 2026 with #861. The seventh check concerns the AI’s declaration of key-study funding, not independent verification of the funding or of the conclusion.

<a id="advisory-notes"></a>

**Everything else the check finds comes back once, as a note to the AI or a limit the answer states, and a check that can't pass stops after 10 rounds in a turn and says why.**\
Why: the owner wanted a limit "so we don't end up in a loop", and to "tell them WHY the check failed", with a bug report when nothing else can be done.\
Not done: simplifying answers so they pass (the owner: "no need to dumb down the answers"). · Decided: 24 Oct 2026 (owner answers 169, 172a); skipped checks named, 27 Oct (187); notes, 29 Oct (195a).

<a id="warning-sign-look"></a>

**Before an answer goes out, its AI takes one last look at the warning signs it names: it opens the official page for each sign and corrects signs tied together that count alone, a degree the page doesn't have, and a time later than the page's. The final check asks for this look once in a turn and never holds an answer back for it twice.**\
Why: on 40 new health questions (two rounds, 30 Dec 2026, in ChatGPT) 44 statements about when to get help were wrong before the look, every one sending someone too late or naming a sign too narrowly, and 2 after it, both needless alarms; 2 of 87 corrections made a sign slightly narrower; the look took about 6 minutes more per answer. The test's own rule, fixed beforehand, allowed no needless alarm, so by that rule the look failed. Knowing this, the owner decided on 31 Dec 2026: "yes send it and switch it on, seems it would improve safety". In that test the same AI model wrote, corrected and checked everything; no person did.\
How: `ASKRIGOR_WARNING_SIGN_LOOK` (off, dev, on). Where it holds, a turn's first check of a draft gives one step with the rule text, and the AI answers with one line per sign (the sign, what the page says, the link). Only one of two fixed words settles the look without the step: that the answer names no sign, or that the person may be in an emergency now. A list of signs sent before the step was given does not settle it, because that AI wrote it without the rule text in front of it (the second reviewer's point, 31 Dec 2026). The signed round token records that the look was asked for or said not to apply, so no later check of the turn asks; it does not record that the look was done, and a call after the step that declares nothing passes. The step is given while research the person authorized is still pending too: that interim check lets the checked draft go out without another check if it still holds, so a look kept for a later check might never come; a draft revised after that research is not looked at a second time. The step travels with the check's other steps; a call it alone holds back is not counted among the turn's ten rounds, with the checked-draft panel on too, and it is not given in the last round, so it never stops a check. The rule text (the pages that count, rules 1 to 4 and the paragraph after them) is word for word as tested, and rule 4, which keeps an everyday, mild sign from becoming an emergency, stays beside the other three. The step's own opening and closing sentences are new; a second model attacked them on 31 Dec 2026 and the emergency sentence now comes first. Two reviews of the finished build (the second reviewer and a second reader, 31 Dec 2026) added to them only: the person in an emergency is told what to do before any further tool call, whatever the result says about open steps; the step says it is no eighth check, since the same result still says only seven checks can hold an answer back; a page the correction newly links, unless AskRigor read it for this answer, gets the reading note and `source_reading` entry that any source AskRigor has no record of needs, without which the next check refuses the corrected answer; no search where the person asked for none; and the fixed word for "no sign named" is a normal answer. Where the switch does not hold, the field is taken out of the call before anything reads it. It is not an eighth stopping check: it judges nothing in the answer, and the server reads only the declaration's form.\
Not done: an eighth stopping check; reading the answer for warning signs in code or by a word list; verifying that a page was opened or what it says; asking twice; asking of an answer that is the emergency warning itself, of research declared outside health and safety, on Gemini's route or through the Custom GPT Action; giving the text before the answer is written (untested, and a look then declared from memory would never see the text fresh); finding signs the answer leaves out (20 of 72 official signs were missing before and after the look). Known cost: research that is not about health gets the step too and answers with the fixed word, one more call, unless its health declaration says so (`ASKRIGOR_HEALTH_DECLARATION`, on only in a test window today); no other declared value says exactly that, so the dev trial counts how many checks gave the step and how many answered that no sign is named. AskRigor makes no paid call for the look; if its own paid review of drafts were on (it is off), one more check would mean one more such review. Known weak spots: in one test answer any unwanted thought of harming a baby became an emergency, where general pages and specialist guidelines disagree; a correction can add a small new condition. · Decided: 31 Dec 2026 (the owner, chat). Built behind the switch, off, not released.

<a id="visible-final-check"></a>

**AskRigor can't see or hold back the answer a person reads, so it makes the check visible: a closing check line, and a folded panel with what was checked, every limit, the checked figures and (on request) the exact checked draft.**\
Why: answers were often reworded after the check and another instruction didn't stop it; a figure missing from the panel's list was added after the check. The owner approved the explicit wording on 23 Dec 2026: the panel and closing line say a draft was checked, not the subsequent chat answer; the panel also says the chat may be worded differently.\
Not done: repeating the whole checked answer in the panel by default (dropped 2 Nov); claiming the answer in chat is the checked draft; another storage, network or tool call. · Decided: 16 Oct 2026 (owner answers 99a, 100a); folded panel, 2 Nov (217b); checked figures, 2 Nov (220a); optional closed view of the exact checked draft, 21 Dec 2026 (owner approval).

<a id="checked-draft-panel-answer"></a>

**Try making the checked draft the full answer in the panel, for a signed-in development account in its own active test window.**\
Why: avoid needless duplication of the checked answer in chat while preserving the checked conclusion and urgent action, exact copy, fixed disclosures and a full chat fallback on request. The owner answered on 23 Dec 2026 that they turn this trial on and off by asking in chat. Use the existing development-account test window, with optional `panelAnswer`, max two hours, memory-only; the server setting defaults off and accepts only off/trial. The ordinary ChatGPT connector alone uses it; any eligible development account can open its own window, and a passing check after the window ends returns to the ordinary chat answer. The preregistered live comparison is restricted to the owner's account; separately approve any expansion. No new tool, action or storage; no live trial or release authorized. · Decided: 23 Dec 2026 (coordinator comment 8012425651).

<a id="evidence-explorer"></a>

**Preview a filterable evidence explorer inside the existing ChatGPT final-check panel for the owner's account, with the same view in Claude and a plain-text version.**\
Why: the owner can inspect each source's reading record, the AI's reading declaration and the locations of quotes the check found. The preview uses the existing check and defaults to off. · Decided: 29 Nov 2026 (owner answer 443 3a).

<a id="answer-limits"></a>

**Under a passing check, the answer states in its own words only the limits that change what the person should believe or do; the panel lists them all.**\
Why: checks gave long lists of limits about the research itself (ten for one simple everyday question), and answers pasted them word for word.\
Not done: printing every limit in every answer. · Decided: 30 Oct 2026 (owner answer 205a).

<a id="last-passing-check"></a>

**A passing check is the turn's last unless the draft itself changes, and then once more; notes about later inputs (the study map, the findings card, source lines) are for a later answer, and the shapes those inputs need are given before the first check.**\
Why: in the 10 Nov timing runs, 49 of 88 final-check calls came after the check had passed, 0 to 6 in a turn. Most were invited by notes about later inputs and by the study map's shape, which came only with a pass. All 17 checks that held an answer back were a turn's first, mostly over a reading the receipts already showed but whose entry came with guessed field names or none. Every pass also says it covers the six checks, not whether the search was complete: a research lane had read a pass as the end of discovery (lesson 56, 5 Nov).\
Not done: changing the six checks; dropping the 22 Oct rule that a draft changed after a pass is checked again. · Decided: 11 Nov 2026; released 12 Nov (owner answer 292a).

<a id="meaning-judgments"></a>

**Judgments of meaning go to a model, or to an exact check of what the model declares; word lists and patterns decide only exact, structural questions.**\
Why: a word list can't judge paraphrase, negation or relevance, works only in the languages it lists, and such fixes kept letting the same failure back in.\
Not done: fixing a meaning check by adding words (the scout's English group-word list was dropped, 30 Oct, 201a). · Decided: 29 Sep 2026 (AskRigor's agent rules, from the shared development rules); refined 20 Oct.

<a id="health-declaration"></a>

**Research declared outside health and safety gets no health-only declarations from the final check; the declaration
never removes a blocking check, the safety question or safety statements.**\
Why: on 8 Dec 2026 the final check asked a theoretical-physics research for biomedical declarations, among them which
product each study tested and how a lab prepared samples (lesson 128). On 9 Dec the owner chose to improve the general
core (owner answer 482c) and wrote "i don't see why universal would have health stuff in there". The AI declares, with a
reason, whether the research target touches health or safety, at registration and again at the final check, which goes
only by its own call's declaration; where a key study comes from a biomedical index, the check still asks how full texts
were searched and what each study tested. The harm screen still triggers for safety statements or a safety question;
the long-term-medicine trigger may be absent when the now-optional recommendations are omitted, but still applies
to supplied long-term recommendations.\
Not done: a word list or model call deciding the scope (the AI declares it, in any language); an added blocking check under this decision;
going by the registration's declaration when the final check has none (research can turn out to touch health); a limit
in every such answer (the panel shows it instead); any protocol change, which waits for the owner's decisions on the
core's redesign. · Decided: 9 Dec 2026, under owner answer 482c; built behind `ASKRIGOR_HEALTH_DECLARATION`; released
17 Dec 2026 at `trial`, for the owner's development accounts inside a test window, then a short question about every
account (owner answer 532 2a, `docs/audits/2026-12-17-owner-answer-532a-production-release.md`).

<a id="meaning-judge"></a>

**A second model, the meaning judge, reads what exact checks can't, but only adds notes and never stops an answer; it is for the owner's own test accounts and stays off until measured.**\
Why: in tests, model checkers found about a third to a half of what the regression judges found, with false alarms, so they fit as a second opinion, not a gate.\
Not done: a model check on other people's answers before payments and a privacy change (their health details would go to the model's company). · Decided: 2 Nov 2026 (owner answer 221); models measured 30 Oct (198a).

<a id="safety-limits"></a>

**When a model's own safety rules limited a research step, the answer says so: which step, who observed it, what was left out in neutral words and whether it was examined, whether another model did it again and recovered it, and what it could change; AskRigor's final check lists each one as a limit saying who reports it, and shows a line above the panel's fold.**\
Why: the owner, 21 Nov 2026: "explain to people in the answer when a guardrail is preventing you from considering something at your max intelligence", after his app asked him for the first time to switch models because of a guardrail; on 19 Nov he asked that conflicts of interest and misconduct stay stateable.\
Not done: rewording, splitting or disguising a request to get past a model's rules, or pointing readers to what a model declined to give (no links in an entry; no retrieval directions or prompts in the limits note); a blocking check (the existing blocking checks stay unchanged); judging in code whether a safety rule did it, or vouching for a report of it; asking for a declaration of none (the check never says there was none: a model often can't see its own guardrail); the HRP sentence that asks the AI to declare it (the owner's question). · Requested: 21 Nov 2026 (promise P69); corrected after Codex's red team the same day. Decided: 22 Nov 2026 (owner answer 400a): HRP 20.6.44's LimitsNote asks every AI for it, and the release turns `ASKRIGOR_SAFETY_LIMITS` on; not yet released.

<a id="account-for-audit-areas"></a>

**Account for every area a key study's audit marked. Put the important ones beside the result.**

The AI explains the problems that most affect the claim it takes from the study, with more detail for a study
central to the answer (owner answer 422a, 26 Nov 2026). For every other marked area it gives AskRigor a few words
on why the area does not affect that result. The panel lists all marks and shows the AI's own reason for each
area it set aside. AskRigor does not check those reasons. This includes areas the audit left unclear and programs
the paper did not describe. Bug reports 103, 119 and 134 showed how a study label could take the place of its limits.

The owner chose option a on 12 Dec 2026 (507a). He declined b, which would leave the AI's choice unseen,
c, which would list the limits alone, and d, the draft as built, which asked for words in the answer on every
marked area. Missing entries give notes and consume no round. Built in draft W49. Release pending.

<a id="same-depth"></a>

**Show how many key sources were read in full on benefits and on harms.**

Owner answer 525.6a, 15 Dec 2026. A development-only trial uses the AI's declaration of each source's role and the reading check's findings. The count and any gaps are notes. Only the existing blocking checks can stop an answer. The server cannot infer which sources describe harms or what the evidence means.

The owner declined stopping an answer that lacks a full reading on harms (525.6b), rearranging existing sentences alone (525.6c) and postponing the trial (525.6d). The trial ends with measurement and a release decision. Both protocol files stay unchanged until that decision. In production at `trial` since 17 Dec 2026 (owner answer 532 1a, `docs/audits/2026-12-17-owner-answer-532a-production-release.md`): it holds only for a development account inside a test window.

Outcome, 26 December 2026 (W185): Built after the owner's request, measured on 20 runs, no gain in answers about harms. Retired in W185; the setting is no longer read, the trial is no longer offered and its notes and planner text are gone. The original plan and release/audit history remain. Old declarations are discarded by the finalizer as they were with the switch off; the historical research-record field classifications stay in a separate storage-only inventory so older inputs remain safely projected. No protocol change.

<a id="open-work"></a>

**A passing check can give a development chat up to eight items to reconsider.**

The owner approved testing a short list on 2 Dec 2026. With `ASKRIGOR_OPEN_WORK=dev`, the registered
server plan signs task kinds, planned counts and discovery query digests. The check compares those with
the receipts supplied. A receipt of the right kind does not establish relevance. The task numbers refer
to the original plan, which may have changed. A task without a receipt type is omitted.

The list also identifies notes that recur in this turn by position in the signed digest list and flags
earlier checked findings with no matching quote, without inventing finding numbers. The quote check uses
the gate’s normalized visible text and link-target views, dropping matched retractions. The signed state
carries only keyed fingerprints and lengths for up to five current and twenty earlier quotations, scoped
to the account and research target; older fingerprint formats do not carry over. A masked prefix index and full-window rolling-hash pair filter candidate windows in bounded scans; only a matching full keyed quote digest establishes a match. A paraphrase or an omission can need review. A complete matching retraction removes the mark; a statement only partly taken back may still be listed without a matching quote, so the note asks the AI to check for that as well. An older receipt or a state at its size limit may have no fingerprints.
No additional server storage, check round or reason to hold an answer. Off by default.

## Bare address boundaries and recorded trial readings (18 Dec 2026, #728 review)

When text follows a bare address with no space, AskRigor does not guess where the address ends.
It accepts an exactly declared address and otherwise asks for angle brackets.
Markdown's paired emphasis markers remain syntax; literal path characters stay intact. Round 3 restores main's Markdown escape and entity decoding in those addresses, using the parser's own rules for escaped characters.
The coordinator's 18 Dec round-2 decision retains main's end-of-address behaviour; the proposed new rule and separate
delimiter step are not part of this draft. A fetched individual trial registration receives partial-reading credit, not credit
for its posted results or an audit. The result instructs the AI to use its signed research receipt; an alternate
official trial address naming the exact NCT ID counts too. Checked Atlas findings count earlier recorded reading,
not reading in this call. The dev explorer preserves the depth reported through another tool. No protocol or
tool-list change; the existing owner-approved reading rules are unchanged.

<a id="material-study-visual-evidence"></a>

**Study audit depth includes an explicit inventory of material figures; a printed-number check is not a graph check.**

23 December 2026, draft #747 (not released). Keep the audited document identity and signed visual status
separate from arithmetic. A known caption label, not an XML identifier, gives the figure number. Images are
returned only for a verified article and matched figure, in a non-error pending-inspection result that does
not sign a completed audit. The reader returns observations or records failed acquisition. Exclusions and
unclear, inaccessible, discrepant and aggregate-only evidence remain visible as per-study limits. An older
numbers-only audit proves lookup but does not confer current audited depth; historical audits without a
numbers claim keep their earlier treatment. Do not erase previously signed provenance or silently downgrade
graph claims to verified. Stored records omit image bytes; no new vision provider, cache or package.

The inventory can be included on the first call; otherwise it costs a round. Each material figure requiring
pixels needs a further call with the whole audit and inventory, plus an image result bounded at 1.5 MB JPEG
(about 2 MB in base64). PDF retrieval/parsing is repeated for figures, so this may cost time even on the
same paper. The available record of the isolated three-source rehearsal reports 11 figures and 32 panels/diagrams, but no
measured calls, returned bytes or elapsed seconds per study. No production/app acceptance or cost measurement is claimed.
The owner decides whether first release is limited to development accounts and when actual app vision
delivery is proven; no settings are changed here. W92 adds the off-by-default ASKRIGOR_MATERIAL_VISUAL_EVIDENCE
setting (dev enables the draft only for verified development accounts); this is a test boundary, not a release decision.
