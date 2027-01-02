# What the final check can stop

Owner answers 193a and 195a (29 October 2026) limited `finalize_research` to five blocking checks, and owner answer 217b (2 November 2026) added a sixth. Owner answer 467b (3 December 2026) adds a seventh.

1. Each declared key source has a verified receipt from this research tying its identity to a search result,
   record, full-text acquisition, audit, lead or route failure. Its answer link must lead to that source.
   A receipt-tied web address works without a DOI or an answer marker. A receipt that fails verification
   does not count and produces a note. A link counts wherever the answer writes it, inside parentheses too, and a
   step offers only pages a source's kind has (until the 30 Oct rerun, "([label](URL))." read as "URL))." and was
   refused, and web addresses were offered as doi.org links). A forum thread `read_forum_thread` read counts by its
   verified `forum_thread_read` receipt, matched by the thread's comparable link, and any link to the same thread is
   its link; it is not asked for a DOI, full text or lead (#394's run, 3 November 2026, refused two such threads). A
   note asks for a study a claim rests on to be added to `key_sources` only when this check would accept it there;
   otherwise it asks for the study to be looked up first. A link leads to a key source when its decoded path contains
   the source's DOI, or has its PMID or PMCID as a whole segment, or it is a page the source's receipts sign. A known
   limit: a DOI is found in the path as text, so a link to a longer DOI that begins with the source's passes too
   (10.1136/bmj.n712 for 10.1136/bmj.n71); the linked studies' note below names such a doi.org link's own paper.
2. A study's declared `read_depth` matches its receipts, except a `lead_only` study with an accepted matching lead
   and `other_route: read` may declare `full_text_read` as the AI's own outside reading, not an AskRigor receipt.
   W246 adds one separate caller declaration for a work given as a file in this chat, with a registered public DOI:
   `later_inputs.source_reading` reading `user_file`, its answer note and the actual depth in `key_sources`.
   The registry's matching DOI/title receipt and a matching public-copy attempt receipt (successful or failed) are
   required; neither certifies the file. The actual independent receipt reading is still counted in the ordinary way.
   The file-only declaration is not an audit, reading receipt, or findings-card basis.
   With the draft material-visual switch on (not released), a signed study audit from before material-visual checks that carries only the printed-number check retains lookup
   provenance, but no longer supports `full_text_audited`. The check gives one way forward: repeat the study audit
   with `later_inputs.visual_audit`, or pass the matching full-reading receipt and declare `lead_only` and
   `full_text_read` for text-only work. Older audits with no numbers claim retain their earlier treatment.
   New audits sign material figure/panel status separately from printed arithmetic, including panels the reader
   excluded without inspection. The final check and the shorter Gemini check keep the visual limits beside the
   affected study, identifying its answer label and identifier and what was inaccessible, unclear, discrepant,
   aggregate-only or excluded. Group summaries do not establish individual responses or responder counts; withhold
   contradicted interpretations. A delivered image does not prove that a model perceived or correctly interpreted it.
   An answer citing a key source says beside it how it was
   read, in its own words, which `source_reading` copies (5 November 2026, released 6 November 2026; below). Since owner
   answer 493 1c (10 December 2026, not released), each link no verified receipt ties to a source, and each ChatGPT
   source marker, needs a declared reading marked “unseen by AskRigor” in the answer's language; one blocking step under this rule
   names each, so this reading rule adds no separate blocking check (below, "How each source was read, said beside the source").
3. Declared `binary_results` arithmetic is correct, and a figure shown in the answer agrees with its declared counts.
4. Declared `safety_claims` have a `harm_screen` naming at least one harm actually searched. Duplicates, other
   values, quotes and a `not_found` query without a receipt produce notes. The harms and source types searched
   remain in the limits so the model can state the screen's scope and the panel can display it.
5. A retracted statement carried from an earlier turn stays out, and a statement corrected in this answer
   is not still shown.
6. A plain answer registered before the research and passed in `receipts` is compared with the answer in
   `plain_answer_comparison`, one entry for each of its claims (owner answer 217b, 2 November 2026), so the note on
   how the answer differs from a quick answer is always there. A message that claims are left out numbers them as
   `manage_research_access` listed them: from 0, or from 1 when the receipt signs so (`first`, an account whose menu
   accounts for the claims; owner answer 413a, 24 November 2026, switched off, not released). The
   entries' own problems (an unshown quote, nothing behind a change) stay notes, and the note says the research
   claims to have checked such a claim but did not show what backs it. The note leads with the claims the research
   corrected, then qualified, then confirmed, and closes with the claims it did not check in one line (owner answer
   413a, 24 November 2026). When the account turned the note off, a missing comparison stays a
   note. Without its receipt, the final check cannot require a plain answer. To match its claims, the final check uses
   the signed digests in the receipt the app passes back. With recording on, the registration can also appear in
   the account's private record. The plain answer is matched to the research by
   `research_target`, word for word but for case and spacing, so its registration result quotes the target it signed,
   and a check given other words says how to call again with the registered ones (AskRigor#434, 8 November 2026, released
   9 November 2026: after the person said "continue", a check given the question in other words found no plain answer
   for it, and the panel said nothing). Whether two wordings ask the same question stays the AI's to judge. The note
   ends with how long the research took, from the earliest research receipt passed to the check, by the receipts'
   signed times: nothing under a minute, minutes up to three hours, and past that hours with a reminder that it may
   include time spent waiting for the person (owner answer 279a, released 9 November 2026). Under a
   passing check with no note, the panel says in one line why there is no comparison (no plain answer passed, one
   registered for other words or after the research began, or one from another account), unless the person turned the
   note off.

7. Every key study declares who paid in `key_sources[].funding` at the top level or in `later_inputs.key_sources[].funding`. Use `interested_party`, `lesser_tie`,
   `no_stake_found`, `funder_stake_unclear`, `paper_doesnt_say` or `not_checked`. The last three show a limit naming
   the source. Both `paper_doesnt_say` and `no_stake_found` require `read_depth` of `full_text_read` or
   `full_text_audited`. Declare a known interested party or lesser tie even if another funder's stake is unclear.
   Use `funder_stake_unclear` only when a named funder's link to the question is unresolved and no other tie determines
   the study's classification. State the unresolved link beside the source in either case. A study with an unresolved
   link cannot count as one without a stake or confirm a lead.

The harm screen also asks for serious outcomes, including deaths from any cause, reported more often
with the exposure in studies or reviews read, including studies within reviews. Such findings need
no new named search; give the existing reported_signal or label_warning state and copy the answer
sentence with the comparison, population and uncertainty. Indirect or uncertain findings are
qualified, unrelated findings omitted. The existing sources_searched value trial_serious_events
covers serious events in clinical trials, observational studies and their reviews; the display calls
these serious events in studies. The named search and not_found receipt requirements are unchanged.
An absent or nonmatching answer quote remains a note, not a new blocking check.

`FINAL_CHECK_BLOCKING_RULES` in `research-finalization-gate.ts` names this set. A single admission point checks
every proposed step against it. All other diagnostics return once in `notes`, worded for the AI to act on:
missing declarations, wording and quote guidance, key terms, unfinished research or leads, discovery and
landscape coverage, Atlas lookups, community reports and their counts, the leads people's reports raised and the study
searches that followed them, the studies the answer links that no receipt shows were looked up, omitted carried lists
and tool-list currency. Once means once per turn (5 November 2026, released 6 November 2026): the carried state keeps a short digest of each
note its turn's checks gave, and a later check of that turn leaves those out, with one line saying how many and that a
note still stands unless the draft or the call's declarations already meet it; a note whose words changed is new, and
the next turn gives notes again. Notes on the call's own input or the conversation's continuity (input problems,
receipts, carried state, the tool-list hint) come back at every check while they stand, since their wording can stay
the same while the entry they name changes. Three come from counts and signed times (the owner, 30 and 31 October 2026, plan
`docs/superpowers/plans/2026-10-31-video-comment-maps.md`): forum evidence resting on fewer than five threads read, or
on one community (each thread once by its comparable link, counting those the reader's verified receipts show read
as well as those declared); no study search issued after the first YouTube community receipt (the loop); and the emergency
exemption declared while key sources show the research went on. These notes never become next steps or consume check
rounds. The round limit, stuck-step logic and
stopped-check report apply only to the seven blocking checks. A usable draft and research target are still needed
to run a check; an unusable call is reported as such.

One step is neither a blocking check nor a note: the last look at the answer's own warning signs
(`ASKRIGOR_WARNING_SIGN_LOOK`: off, the default and any other value; dev for the development accounts; on for every
account; the owner, 31 December 2026, [decision](design-decisions/final-check.md#warning-sign-look); built, off, not
released). Where it holds, a turn's first check of a draft gives one step: the AI opens the
official page for each sign its answer names for getting help and corrects two signs tied together that the page gives
alone, a degree the page doesn't have, and a time later than the page's, adding no sign and dropping none; a fourth
rule keeps a correction from sending an everyday, mild form of a sign to emergency care. The rule text is fixed in
`warning-sign-look.ts` (`WARNING_SIGN_LOOK_RULE`, word for word as tested; a test pins its bytes). The AI then calls
again with `later_inputs.warning_sign_look`: one entry per sign, `{sign, page_says, link}` and for a correction
`change`. Only one of two fixed words settles the look without the step: `"none_named"` when the answer nowhere tells
the person when to get medical help, and `"emergency_now"` when the person may be in an emergency now, where no urgent
advice waits for the look. Entries sent before the step was given do not settle it, because they were written without
the rule text; that call gets the step once like any other. The check asks once in a turn: its signed round token
records that the look was asked for or said not to apply, by the step or by a fixed word, and no later check of the
turn asks again, whatever the next call brings; a call without that token starts a new turn. The flag does not mean
the look was done: after the step, a call that declares nothing passes, and the comparison with the previous check
counts the step as resolved. The step travels with the check's other steps and is never a round of its own: a call it
alone holds back is not counted among the turn's ten rounds, with the checked-draft panel on too (whose count of
passing checks is otherwise kept), and it is not given in the last round, so it cannot stop a check or stand among
what a stopped check could not do. It is no finding for the ledger. The step says what it is beside the seven checks,
because the same result still says that only seven checks can return `not_ready`: where the look is the only step,
those seven passed. A page the correction newly links, unless AskRigor read it for this answer, is a source AskRigor
has no record of, so the step asks for its reading note and `source_reading` entry; without them the read-depth check
holds the corrected answer back. A page AskRigor did read keeps its usual reading note. It is not asked of an answer that is the emergency warning itself (`emergency_before_triage`), of
research declared outside health and safety (`health_question`, where that switch holds), of a call without a draft,
of a card-only retry, on Gemini's route or through the Custom GPT Action. It is asked while authorized research is
still pending (`full_research_pending`) too, since that interim check lets the checked draft go out without another
check if it still holds; a draft revised after that research is not looked at a second time. Research that is not
about health and has no such declaration gets the step and answers `"none_named"`: one more call.
The check reads only the declaration's form: it does not read the answer for signs, open a page or compare what a
page says, so it cannot tell a look that was made from one that was only declared; after the step, a declaration it
cannot read gets one note and is not asked for again. Where the switch does not hold for a call, the field is taken
out before anything reads the call (`withoutWarningSignLook`, as for `safety_limits`), so a caller that still sends
it gets no note and no changed-inputs line from it. `FINAL_CHECK_BLOCKING_RULES` is unchanged.

Publication notices are a nonblocking advisory for the submitted sources whose exact identifiers can be
verified. Crossref and PubMed use separate two-second lookup budgets and separate caps. Crossref's final batch
takes at most 20 new DOI records (unchecked paper DOIs first, then linked notice DOIs needing confirmation).
PubMed checks exact PMID or DOI keys, reusing notice metadata from already read records (up to 1,000 entries, for ten minutes), and attempts at most
20 unresolved keys per final check. With a PMID it can use one EFetch; with a DOI it uses an IDs-only ESearch
restricted to the DOI field (at most 100 results), then one EFetch of the returned records and exact identity
matching. ESearch must have an immediately free shared NCBI slot; EFetch may poll for a free slot inside the
remaining deadline. Neither reserves a future slot or displaces a foreground reservation; requests starting in
a free slot still share normal spacing. There is no request retry or ESummary for this supplementary lookup.
A complete zero-result DOI search or a quoted-phrase warning exactly matching a submitted DOI term identifies
an unlisted DOI; other diagnostics, incomplete or ambiguous identity, failure and timeout do not establish absence.
If PubMed is configured, the final check counts keys not checked, including the ones beyond the cap; not-listed
keys are distinct. It reports the count, not the identifiers, if the advisory fits. The result never displaces
ordinary evidence to make room: each added copy is capped at 2,048 bytes and must fit the existing client/relay
result limits; notices and the count may be omitted. Serious
notices include partial retractions; up to three correction-only rows follow, with a count of additional
corrections if it fits. A registry having no mark does not establish that no notice exists, and a notice does not
itself settle a claim. See `publication-notices.ts` for the fit limits and `pubmed.ts` for the lookup.

On an open check, the runtime result includes a `repair_plan`. For each required action,
`next_step_indexes` points into this response's `next_steps`, starting at zero. An advisory action's
`note_indexes` points into `notes` in the same way. The same short guidance is present in the text and in `repair_plan.guidance`; it points to the exact existing steps, without repeating their instructions. The funding step has its own label and asks for the complete key-source list. Coverage and rule reports, card record-citation problems, panel funding limits and research-request problems remain nonblocking. For example, recover a missing study receipt first.
An additional full-text attempt may be advisable without being the reason the check failed. Review the exact
instructions for that source. A retry after a service failure follows the existing one-minute rule. An
unavailable copy does not justify claiming an audit. A stopped check has no repair plan for this turn.

Correct `later_inputs.source_reading` with one source identifier, a `reading` value and a `quote` from the
draft in its own language. Its field names are `source`, `reading` and `quote`. If an entry also gives
`read_depth` or `answer_quote` with a conflicting value, the check sets aside readings for that source.
Correct the conflict before continuing. The check does not infer which account is true.

Recheck the same target with the corrected declarations and the earlier and newly obtained applicable
receipts. Remove duplicates before the 300-receipt limit. Use a round token only in the same turn. If a
retry omitted conversation state, keep the last verified state from before that retry. A research ID does
not let another chat read an account. A private download of one research can point to an unfinished check
and up to 16 later steps with receipt candidates absent from that submission. Review the complete data
and any later corrections. An omitted, malformed or cut receipt list does not establish what was
submitted (unlike an explicit empty list), so no later receipt candidates are claimed automatically.
Use the complete data to establish that boundary. The pointers do not establish relevance, validity
or permission to save.

A failed or interrupted check cannot authorize saving. Inspect any earlier save before repeating a write.
Follow `full_research_next` when present. Respect the account setting, any saving-off instruction and the
permission for the specific card. A checked card alone does not show that it was saved or made public. A check that passed without a
findings card may be checked once more with the card included: a new input, not an unchanged repeat.
For a changed card, restore the exact checked one or check the intended card and obtain permission
for it. Recover a valid receipt for an invalid or absent one; a later authorized save with an expired
receipt needs a fresh check now, not another user request. A refused save returns its cause-specific recovery text and the same guidance in the structured result.

A field the check cannot use is dropped, with a note naming it and why. An object goes as a whole when a field it
requires is unusable (an open lead goes with any field it loses), and a second note says so: the AI then sends the
object again with that field usable, or leaves the object out. Told only that the field was dropped, the AI deleted
the field, which the app's copy of the tool's schema requires, and the app refused the next call before it reached
AskRigor (four runs of the 30 Oct rerun on #384's build). For the same reason, the notes asking for a missing
`safety_claims` or `mechanism_claims` name the required choice their field lists left out: each claim's direction,
and whether its experiment was in people or animals (the same rerun's `r377-continue`). `named_target.described_from` and `unwatched_videos[].content_from` now both publish
`description_only`; the runtime still accepts the former field's older `video_description_only` spelling for an app
with a stale list. `acquire_open_full_text` accepts a DOI, PMCID or PMID. Without a DOI it reads Europe PMC by PMCID,
or resolves a PMID to one there, and does not try Unpaywall or the owner library. No identifier returns an ordinary
refusal rather than a hidden tool error.

For a usable call, `not_ready` means at least one of the seven fails. With none failing, a nonempty `limits`
list gives `ready_with_limits`; otherwise the result is `ready`. Material boundaries remain in `limits`,
including abstract-only reading, a search stopped by quota and a case-report basis. A limit about a key source names
it by the answer's label, then its identifier (`"Cervicogenic dizziness review" (29340206)`), so a reader can tell
which study it means; a source labelled by its identifier is named once. Under a passing check the panel shows one
line and folds the rest under closed lines that open on a click (owner answer 217b, 2 November 2026: "keep it
folded, people can unfold if they want to see how the answer is different"): first the plain-answer note, how the
answer differs from the quick answer written before the research and what backs each change; then what the check
covers, with the counts of audited key studies, leads and communities searched, the figures of the checked answer,
and every limit, even one the draft omitted. The checked answer is not repeated by default. The owner on 21 December
2026 approved a closed “The draft AskRigor checked, word for word” section, displayed only when a passing result includes a nonempty
checked draft. Expanding it shows the exact checked draft returned by the check as selectable plain text (not rendered Markdown or HTML),
using the existing `checked_answer` in the result without another call or store. AskRigor never sees the answer
the AI writes after the check, so the figures make a change visible (owner answer 220a, 2 November 2026): any other
figure in the answer, apart from those the plain-answer note quotes, was added or changed after the check. A figure is
a number in digits of any script, as written, with its decimal or group separators, a fraction's slash and a percent
sign; links, DOIs, PubMed numbers, citation markers, list numbers and the digits of a name such as COVID-19 are not
figures. The advisory notes, written for the AI, come last in the panel
under every status, folded under one closed line, "Notes for the AI", that opens on a click (the owner on 30 October
2026, of a panel whose five notes came before the answer).

The evidence explorer preview sits inside “What AskRigor checked” in ChatGPT and Claude. It starts off.
The `ASKRIGOR_EVIDENCE_EXPLORER=dev` setting enables it for signed-in development accounts. Gemini stays out.

“What did AskRigor read?” shows the sources from the completed check, including papers used only in the closing
comparison. The filters count each paper once and use the deepest reading recorded for it. When distinct papers
share a landing page, their rows keep their own receipts and the panel marks the page as ambiguous. An abstract
fetched for a quote lookup counts as read even if the quote was absent. Each row also shows reading declarations
found in the draft and the places where the check found quotes. Closing-comparison matches use the registered
claim number.

The optional panel field carries the rows and their plain-text view. Claude omits it when it would push the inline
result over its size limit. The comparison note, check rules, receipts and lookup requests are the same with the
preview on or off.

Following HRP 20.6.34 (owner answer 205a, 30 October 2026), a passing check's answer states in its own words
only the limits that change what the person should believe or do, with which limits matter left to the AI; the
result gives all limits for reference on one numbered line (`[1] ... [2] ...`) after guidance not to copy them,
adds a non-blocking note, which asks for the check again, without consuming a round when the passing draft
repeats three or more verbatim
(whitespace and straight/curly quotes normalized), and asks the AI to add any omitted limit that matters and check
the draft again. Under a check that has not passed, the panel shows no limits, so each
stays a `Limit to include in your own words` line and the answer states them all. Their absence, translation or
rewording in the draft does not create a step either way. After a pass with a draft the answer's closing line is
"AskRigor checked a draft of this answer." or "AskRigor checked a draft of this answer, with the limits it found.".
The panel's verdict is "✓ AskRigor checked a draft of this answer." or "✓ AskRigor checked a draft of this answer,
with N limits below." In both cases the panel adds "The answer in the chat may be worded differently." Only a
passing result with a draft gets that verdict and closing line; a result with no checked draft to display makes no
claim about the chat answer. The caller-readings sentence still follows the closing line when applicable.

### Dormant panel-as-answer trial (C)

This is an offline-built trial, not released or enabled. It requires a signed-in development account, the ordinary
ChatGPT connector (not the lean catalog or action route), the server setting `ASKRIGOR_CHECKED_DRAFT_PANEL_ANSWER=trial`
and that account's own active `panelAnswer` test window. The owner opens it by asking in chat using the existing
`manage_research_access` action `set_research_trial`, with `later_inputs.researchTrial.panelAnswer: true` for at most
120 minutes; 0 minutes ends the window. The setting is off when unset or unknown. The window is read once per
final check. When it expires, is ended by the person, or a server restart clears it, the next check returns the
ordinary full answer in chat, with no added sentence. No per-call panel availability signal is used: if no panel
shows, the full answer comes on request.

In the trial only, each passing result refers to a single canonical, trimmed checked_answer whose UTF-8 SHA-256
equals the finalization receipt's answer claim; both display and copy use that string, not the submitted version
with outer whitespace. Each result identifies its UTC check time and first 12 hex digits of its draft fingerprint
(or no fingerprint if no draft was supplied); a failed result labels the submitted fingerprint as not passed.
A signed round token or a matching signed finalization receipt identifies an earlier C pass of the same research.
When a later check fails or is unfinished, the panel and chat say the earlier panel no longer stands.
Even after the window ends or the switch is set back to off, this same-research warning remains while its signed token or receipt is valid.
Without evidence of an earlier panel, the chat instruction begins “If you answer without a pass, say this:” and the
warning is conditional; an ordinary first failed check does not instruct the AI to speak before continuing. An earlier panel in the chat cannot be withdrawn
or modified by this server. Never treat it as the current checked answer. Any change to answer text after any pass
requires another check under the existing ten-round bound; otherwise present the honest unchecked/partial answer.
The at-most-three chat sentences must always carry the checked conclusion and any urgent action, even when the panel
is collapsed; add no finding, number, caution or source absent from the panel. If the person says they cannot see or
open it, give the latest passing checked_answer word for word in chat, with the fixed disclosures separately. If an
urgent action is absent from the checked draft, repair and recheck the draft; do not withhold urgent action when the
check cannot pass. Required fixed disclosures are visible directly under the checked answer, not behind a fold.
The run provenance line is also there, with protocol versions, server build and the accepted, missing or
rejected model, runner and reasoning details; do not add it to chat or the draft, or recheck for it.
Ask each returned findings save offer (including a combined map offer), correction-report question and
share question as written at the end of chat, after the three sentences and outside their count (or after
the word-for-word fallback). Show the proposed correction report from the checked draft and its preventing
or missing rule in chat before its question, outside that count. If present, the share question comes last.
Never put these consent lines in the disclosure or folded limits list; the existing consent procedures are unchanged.

The formatted checked draft uses automatic direction on each outer block, including lists and table scroll boxes,
with all their draft text participating in that direction. List items and table cells use plaintext bidi layout and
start alignment for their own text, including link labels. Link labels elsewhere are visually isolated; the generated
parsed host labels stay left to right without deciding the outer block's direction. Text wraps and tables scroll horizontally. The raw fold
keeps the exact original checked text, including mixed-language text.

The self-contained panel resource declares `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'none'; connect-src 'none'; frame-src 'none'`. Both host CSP metadata forms retain only the existing empty connection and resource domain lists; neither declares a frame domain key. The page itself explicitly denies nested frames. No image, frame or connection is loaded; raw HTML, Markdown images and unsupported URL schemes remain literal. Only user-initiated navigation to an HTTP(S) link is possible, with the parsed host shown and no opener or referrer. This is a resource policy, not proof of a host sandbox's behavior; the live trial is still held.

Under every check status, `caveats` holds only sentences the answer shows as written: the mobile notice, the
findings save offer, the correction-report question (owner question 78) and the community-skip sentence (owner
question 125). The last two are limits too, so the panel still lists them, but the reference line leaves them out
and the result gives each on its own `Include as written, translated when the answer is not in English` line.
Material limits stay in `limits` under passing, not-ready and stopped checks; the stopped-check completion tip is shown as written in `caveats`. The published schema and tool description now say the same thing, in this tool-list change.
Missing or reworded limit text still creates no step.

Closing questions (a lesson from the owner's comparison of 6 November 2026; released 6 November 2026). Free ChatGPT without
AskRigor ended its tirzepatide answer with three numbered questions: whether tirzepatide was weighed as an alternative to
CPAP or as an add-on; obesity, overweight or normal weight; and the person's AHI, with examples (15, 30, 50 or 70). It
also said what it would do with the answers. AskRigor's answer asked only for the AHI and whether the person uses CPAP,
and never about weight, though the trials and the US approval cover only people with obesity. HRP's
`ComplexAnswerFooter` already asks for the pivot point or most decision-changing next data. So, under every status but
a pass after a pass in the same turn (13 November 2026, below), the
result's text guides the answer's close with one line (`CLOSING_QUESTIONS_GUIDANCE` in `final-check-messages.ts`): when
the answer depends on the person's situation, it closes, before the lines the result puts at its end, with at most three
questions whose answers would most change it: what they are deciding; whether they match the people the key studies
enrolled (such as weight, age, severity or other conditions); and their key measurement, each easy to answer, with
example answers, and saying what each answer would change. It applies to any field and any language. No word list or
check reads the questions, so it creates no step and no note.

Checks that do not fit the question (owner answer 483a, 9 December 2026). In a theoretical-physics research the
result's notes asked for health declarations (which treatment each study tested, how a lab prepared samples), and the
AI tried to satisfy them without saying they did not fit, so the person had to notice (lesson 129). Universal
`corrections_and_calibration` now says what to do when an AskRigor check, tool instruction or protocol rule assumes
something that neither the question nor its answer can involve: it is wrong for the question even if it accepts "not
applicable", unless it was written for questions like this one or names them where it accepts "not applicable"; a
demand that is hard, slow or costly, or that found a real gap, is not wrong; when unsure, or where following it could
protect anyone's health or safety, the AI follows it. For a wrong one the AI invents nothing and does no work only it
asks for, says in one plain sentence near the end what did not fit, why and what it did instead, and offers one report
in the correction-report form (owner question 78), shown first and sent only after the person's yes, each once per
fault in a conversation. The same guidance appears right after the closing-questions line (`CHECK_FIT_GUIDANCE` in
`final-check-messages.ts`) in every result except a pass after a pass in the same turn, or a result that sends the AI
on to full research first. When the check stops, its own report is the one offered. After a first pass, adding the
sentence and the offer is a change that takes the one further check, like closing questions. Whether a step fits is
the AI's judgment, in any language: no word list or check reads it, so it creates no step, no note and no limit, and
the blocking checks are unchanged.

The check line, unchecked line, checked-draft digest, second reading and stopped-check report still operate.
When the server keeps shared answers and the caller has a research account, the result also carries a runtime-only
`share_offer` (owner answer 200a): its `line`, the sharing sentence approved 30 December 2026 (owner answer 605 2a), ends the delivered answer word for word after the
check line or the unchecked line, and its `on_yes` says how to share a de-identified copy, only after the person
confirms it ([the data map](privacy-data-map.md#shared-questions-and-answers-owner-answer-200a-30-october-2026)).
The [strict runner](askrigor-strict-runner.md) still compares the delivered answer to the exact checked draft;
that integrity check is separate from wording a limit. A passing check does not certify that the AI acted
on every note or completed the research method: the AI remains responsible for that work and its limits.

For each study in `key_sources`, whether at the top level or in `later_inputs.key_sources`, give its normal source
details, its `funding`, and any verbatim `funding_quote`. If both forms are given, the later list replaces the
top-level list; give the complete list, including each source's id and status, rather than funding alone. An
incomplete replacement that would drop a study holds the check back. The server compares copied wording with stored text for that paper in any language.
A forum thread whose read receipt is verified here needs no funding declaration and is excluded from study funding assessments.
The AI declares the funding relationship. A quote mismatch is a note. If at least one key study is declared as
`interested_party` or `lesser_tie`, the panel always shows how many of the key studies have each of these two
declared values, independently of the recommendations, search and direction declarations. This count is not a judgment
of independence or a material limit, and needs no further check.

In `later_inputs.funding_recommendations`, give each recommendation or main conclusion that rests on a key study as `recommendation` and
list its key `sources`; an entry with no sources is omitted with a note. Name any of those cited sources declared
`interested_party` or `lesser_tie` whose result goes against its backer's stake in `against_interest`
(left out, it means none). Set `independent_search` to `found`, `none_found` or `not_searched`; it has no default, and
an entry without it is dropped with a note. Give `registry_count` as `not_counted` (the default when left out) or
an entry with `registry` (`ctgov`), `search_query` (exactly as searched), `party`, `found`, `with_results`,
`ended_without_results` (ended over two years ago) and `set_aside`. Include the successful registry search receipt
in `receipts`. When none of the cited studies is declared free of a stake and none is declared against interest, the
panel names the recommendation and reports the declared search outcome. A study that received the product free can
still confirm a lead under the conditions in `WhoHasAStake`. When a favourable lead bears on the recommendation,
the panel gives the trial count or its limit. If the direction or count supplied cannot be read, the panel says
which assessment it left out. It reports when the count lacks a matching receipt, gives the remainder outside the three named groups, and reports inconsistent numbers only when those groups exceed the declared total. The model judges the stake and declares the counts.
These limits need no extra check on their own; in the full checked-answer panel, check the draft again if its text changes. An Atlas finding loses the `interested_party_only` or
`independence_unconfirmed` flag only if every source it cites declared `interested_party` or `lesser_tie` is
cited by at least one readable recommendation, and every recommendation citing that source is readable and
names it in `against_interest`. Funding-not-checked or funding-not-reported flags can still apply.

Limit: `against_interest` is kept per source, not per conclusion, because the card's findings do not say which
recommendation they belong to. A favourable finding that the declaration does not name at all can still lose
its caution if every recommendation naming its interested sources declares them against interest. Contradictory,
unreadable or absent directions for an interested source keep the caution. If the recommendation list itself needs salvage,
the caution stays rather than relying on an incomplete list. The panel's notes are worked out per
recommendation and are not affected.

A pass is the turn's last check unless the draft itself changes (11 November 2026; released 12 November). In the 10 November
timing runs, 49 of 88 final-check calls came after the check had passed in the same turn, invited by "to change anything
in it, call finalize_research again" on every pass and by notes about later inputs; HRP asks for another call only on
`not_ready`. A passing result now says what a pass covers, the seven checks, not whether the search was complete (lesson
56: a research lane read a pass as the end of discovery), and to give the checked draft now, word for word, followed
only by the lines it gives for the answer's end; adding the sentences the result gives word for word is not a change
to the draft, but closing questions, which the AI writes and which can bring claims no check read, are (after a first
pass they take the one further check; after a repeat pass none is added). A note asking to add or resend an input
(`study_map`, `findings_card`, `source_lines` or `community_leads`) is for a later answer, under a heading that says
so; a note saying something in the answer is wrong (a quote not in the paper's text, two studies that may be one
dataset) is fixed now. A change that fixes the answer itself (what a note says is wrong in it, a limit that changes
what this person should believe or do, limits repeated word for word, or an error found in it) is checked once more,
the turn's last. A pass after a pass in the same turn, known from the carried state's turn and last status and the
round token, with no stored state, says it is the turn's last check and sets the runtime-only `turn_already_passed`;
there the limits guidance, the repeated-limits note and the notes' heading ask for the fix with no further check.
Since 13 November 2026 everything such a result says follows that (Greptile's review of 12 November, P2: its guidance
said not to call `finalize_research` again while a note of the same result could still end "check the answer again",
as a new concern of the meaning judge's did on a dev account, and it still asked for closing questions, which the
guidance says not to add). A note that asked for the check again says what the heading says of its kind
(`repeatPassNote` in `final-check-messages.ts`): one about something wrong in the answer ends "with no further check in
this turn", and one asking for an input ends "for a later answer, with no further check in this turn"; the line that
stands for notes an earlier check gave adds that none asks for another check in this turn; the closing-questions line
is left out; a reason why the answer has no comparison with the quick answer leaves out the call that would restore
it, which the next turn's first check gives again; and the round token is given only for a call made despite all
that, since the token is what tells such a call that the turn had already passed. The notes are compared and carried
as a first pass words them, so each is still given once a turn. A first pass and a check that doesn't pass say what
they said. So
that nothing needs a later call, the reading tools give the `source_reading` entry's exact fields
(`{source, reading, quote}`) and the method audits the study map's exact shape before the first check (on Gemini,
whose catalog has no final check, only how the study was read, and to count groups of people, not papers), and a
research map filed after this turn's check passed gives the answer's closing line itself; filed before, its receipt
goes to the check with the others. The rule of 22 October stays: a draft changed after a pass is checked again.

Runtime operation descriptions, later-input guidance and result text carry these rules. This build adds two tools, so the published definitions and `tests/fixtures/frozen-tool-lists/` change once,
including the waiting schema corrections. The release requires one refresh in each app; subsequent definitions
remain fixed under owner answer 189a.
Historical plans and dated audits describe the behavior at their recorded dates, rather than the current
blocking set.

The 31 October regression repairs keep “Cite … as a lead” and instructions about how much another tool read
in the advisory notes and result text; the panel's limits retain the corresponding reader-worded source boundary.
Figure parsing accepts an interdigit middle dot as a decimal point, including study-audit recomputations and answer
figures, while a spaced list separator stays separate. The unblinded-test limit describes the person's knowledge of
what they took or did without assuming who runs the test.

A plain-answer confirmation or correction needs the same backing as a qualification (a first-turn correction too, since
#394's run printed an unbacked one as the research's): a study audited in full text here, a video whose
comments were read here, a sentence the answer declares as not found or as a correction it found, or, since owner answer
210b (1 November 2026), a forum thread this call declares it read, for a claim about what people report. Which claims
those are is the AI's declaration. The note names up to three such threads. When every thread behind a claim has a verified `forum_thread_read`
receipt it says "1 forum thread read here" or "2 forum threads read here"; otherwise each named thread whose reading lacks a receipt carries “unseen by AskRigor”.
A review site does not count. A claim that can't be shown as
declared (nothing behind it, or a quote the answer doesn't show, repeats or ends in a colon) goes in the note's closing
line of claims the research says it checked but did not show what backs, apart from the claims it did not check, with an
advisory note saying how to show it, and the rest of the note stays. Only a
registered claim left out of the comparison holds the note back, because the receipt contains a digest of the claim
and the check needs the app to supply its text. The note quotes
each registered claim with its figures, including figures absent from the checked draft; a confirmed or qualified claim
with such figures says the research did not confirm them. If a receipt marked plain_answer does not verify, the result
says so and explains exact-copy recovery; an omitted receipt's message also explains that recovery. No declaration,
required field, caveat or blocking check is added. The published tool definitions remain frozen, including their
older description of the note's figure replacement (`docs/tool-list-changes-waiting.md`); the runtime result supplies
the actual note. The published `sources` description no longer leaves out a first-turn correction (owner answer 484b).
The registration result does not say whether the plain answer came before the research. The final check determines
their order from the signed receipts the app sends. It compares the plain answer only if it was registered before
research began.

Research outside health and safety (owner answer 482c, 9 December 2026; built behind `ASKRIGOR_HEALTH_DECLARATION`;
released 17 December 2026 at `trial`, off for everyone but the owner's development accounts in a test window, owner
answer 532 2a). In a theoretical-physics research the final check asked for biomedical declarations, among them which
product each study tested and how a lab prepared samples (lesson 128). Where the switch holds for the account, `inspect`
asks the AI to declare with `register_plain_answer`, and again with `finalize_research`, whether the research target
touches health or safety (`later_inputs.health_question`: `touches_health_or_safety`, true or false, and, with false, a
one-line `reason` in the AI's own words). The server reads only the true or false and whether a reason is there, never
the question or the reason's words, so it works in any language; the registration's receipt signs the true or false
(`hq`), never the reason. The check goes only by the declaration given with its own call; without one, it asks for
everything. The one signed with the plain answer it would compare (the latest registered for the research target before
the research) is used only to show a change, and to ask for a declaration when it was false and this call gives none.
Declared false, the check does not ask for `lab_preparation`, `mechanism_claims` or `recommendations`, nor for
`full_text_search` or `intervention_identity` unless a key source has a PMID or PMCID or was listed by a PubMed, Europe
PMC or ClinicalTrials.gov receipt passed here. A declaration given anyway is checked as before, and `option_classes` is
still asked when the call declares `treatment_choice` compared. The seven blocking checks, `safety_question`,
`safety_claims`, `key_terms`, the community evidence and the plain-answer comparison are asked as before.
The harm screen still triggers on safety statements and a true safety question. The long-term-medicine trigger
depends on supplied `recommendations`; with that declaration no longer requested outside health, the trigger is
absent if recommendations are omitted, but supplied long-term recommendations still trigger it.
The declaration adds no limit. Four notes, none blocking, ask the AI to look again:
when the answer makes safety statements, the question is declared to be about safety or the answer puts forward a
long-term medicine; when a PubMed, Europe PMC or ClinicalTrials.gov receipt was passed; when the registration declared
true and this check false; and when the registration declared false and this check gives no declaration. The result's
runtime-only `health_scope` says what the check went by. Above its fold, the panel says that the AI declared the
research outside health and safety and that the check left out the questions it asks only of health research, with the
AI's reason, marked as not checked by AskRigor; a change from outside at registration to inside at the check shows in
the fold of what was checked. An app without the panel shows neither. A declaration that can't be read is not used, with
a note, and never refuses a registration. Nothing asks for it on Gemini's surface, whose catalog has no
`manage_research_access`. Off, every text, rubric and result is as before. Plan:
`docs/superpowers/plans/2026-12-09-health-declaration-482c.md`.

Owner answer 416a (24 November 2026, "both changes"; built behind `ASKRIGOR_CLOSING_COMPARISON`, off, not released) changes
the note in two ways and adds no blocking rule, step or required field (`apps/research-mcp/src/closing-comparison.ts`). The
owner's saved answers showed two faults: a "confirmed" whose only proof was the answer's own sentence (a magnesium note
said a full-text audit confirmed that acute kidney injury slows magnesium clearance, and that paper never mentions acute
kidney injury), and "did not check" said of points the research had read about (11 of 47 points in ten saved answers, 5 to
8 of them looked up in abstracts, partly read papers, reports or web pages). Where the switch holds for the account:

- **What was read counts, and the note says how.** A change may also rest on a paper whose verified receipts show it was
  read in full without a method audit (a `full_text_read` receipt, of AskRigor's copy or the AI's), or read as its
  abstract (a `pubmed_record` receipt of a record that had one), named by its DOI, PMID or PMCID: "from the abstract of 1
  study", "from the full text of 1 study, methods not audited". Each paper counts once, at the deepest reading its receipts
  show, whichever of its identifiers the entry gives. A report, a web page, a search's listing, a lead and a record
  without an abstract still count for nothing, and the step naming such a source says so; comments, forum threads and the
  sentences AskRigor checks (nothing found, a correction) back a change as before. Parts that hold a comma of their own
  are set apart with semicolons ("from a full-text audit of 1 study; the full text of 1 study, methods not audited; and the
  abstract of 1 study").
- **The paper's sentence.** Each entry of the comparison's later form may give `source_sentence`, the study's own sentence
  the point rests on, copied whole and exactly in the paper's language, at the top level or in
  `later_inputs.plain_answer_comparison` (given in both, the later one is used, with a note). Once the check passes, it is
  looked up in the text AskRigor holds for each of the point's papers, in the order given: the full text a receipt's
  handle still holds, otherwise the PubMed abstract, with the source lines' exact matcher (owner answer 237a: spacing,
  case, Unicode form, quotation marks, dashes, emphasis and a word a PDF broke across lines set aside and nothing else,
  only as one or more whole sentences, in any language, with no model), under the source lines' deadline and cache.
  Found in a text AskRigor fetched, the note shows it after the answer's sentence ("In the study's abstract, AskRigor
  found: “…”", the paper named when the point rests on more than one) and keeps "This research confirmed that"; a note
  showing one ends "AskRigor checked only that each sentence it quotes from a paper is in that paper, not that it proves
  the point." A change resting on a paper with no sentence, one not found, one not looked up (its full text no longer
  held, its abstract unreadable just then or not in time, no text, or too short to mean much) or one found only in a copy
  the AI supplied (shown as that copy's, as a source line found there gets no tick) reads "The AI says this research
  confirmed that" (corrected, qualified). A change resting on no paper reads as before.
- **Notes only.** A point resting on a study with no sentence, a sentence not found or not looked up, one found only in the
  AI's copy, and one given for a point no study backs are notes for the AI, given only while the account's note is on. A
  sentence that doesn't parse (over 600 characters) is dropped alone, with a note, and the comparison stands; a later form
  that doesn't parse beside a usable top-level comparison gives way to it, as the other inputs the check only reads do, so
  no comparison is lost to it. Nothing here is stored or signed, and the finalization receipt is the same with or without
  a sentence.

The registration's result says, where the switch holds, that a point may rest on a study audited, read in full or read
as its abstract, and how to give its sentence. The published `plain_answer_comparison` still names only audited studies
in `sources` and has no `source_sentence` (`docs/tool-list-changes-waiting.md`); no app needs a refresh. Off, every text and
result is as before, which `tests/closing-comparison-off.test.ts` checks against results recorded before the switch.
Limits: whether the sentence backs the point is meaning, which the match doesn't judge (the meaning judge's job 2 reads
whether a change's sources back it, where it runs); a whole sentence can still be quoted out of its paragraph's context;
a full text is held for an hour after its last read, so a later check finds only what the abstract holds; and the note
is longer.


Owner answer 237a (4 November 2026) adds one optional field and no blocking rule. `source_lines`, a later input of
`finalize_research`, gives for each key claim the key source's id, the claim, the paper's sentence and its own
conclusion, each copied whole and exactly, and the strongest thing against the claim. Once a check passes, AskRigor
looks both quotes up word for word in the text it fetched: the full text it still holds, through the handle the
source's verified `full_text_read` or audit receipt signs, or otherwise the PubMed abstract. Spacing, case, Unicode
form, curly quotation marks, dashes and emphasis are set aside and nothing else, so a changed word, number or sign is
not found, in any language, with no model. A quote is found only as one or more whole sentences of one paragraph, by
Unicode's sentence rules (UAX #29), with only white space, quotation marks, brackets and citation markers at its ends,
so a part of a sentence that left out its negation is not found; a colon or a semicolon never ends a sentence, and a
structured abstract is read section by section, its labels apart. An HTML page's or a plain text's lines, as the stored
text lays them out for full-text admission and the paywall labels, run on within a section, as a PDF's pages do, so a
bold word or a `<br>` on a line of its own ends no sentence; a full stop after an abbreviation with a full stop inside
it (e.g., i.e., z.B., U.S.) ends none either, even before a capital letter; and a section's label at a line's start that
full-text admission's section-name list knows ("Conclusions:") starts one. A citation may be left out where it sits
before the sentence's end, linked or not ("( Smith et al., 2020 )", "[ 12 ]"). The result's runtime `source_lines` and the panel say which quotes were
found and in which section. Only a line with both found in a paper AskRigor fetched may carry "✓ AskRigor found both
in the paper"; a copy the AI supplied is named as one and gets no tick. A quote not found is a note and a line in the
panel, not a step, since the seven blocking checks don't name it. Finding a quote shows the words exist, not that they
are fair, which is why the conclusion and the strongest thing against the claim sit beside it; whether they back the
claim is meaning, and the meaning judge reads it where it is on (its job 5). Limits: AskRigor holds a full text for an
hour after its last read, so a later check leaves those quotes unchecked and says so; a source with no full text held
and no PMID has nothing to look in; and the check can't say what the answer shows after it. Where the matcher can let
a part of a sentence through as a whole one: a whole sentence can still be quoted out of its paragraph's context; an
abbreviation with no full stop inside it ("vs.", "incl.", "approx.", "St.", "Dr.", "et al.") before a capital letter
ends a sentence, as a sentence's own last word does; a JATS list after a lead-in that ends with a colon ("The drug did
not:") is matched item by item; and a word in a sentence that sits on a line of its own and is a section's name (a
bold "results") starts a new section. Where it refuses a quote it could have found: a text with no sentence marks
(Thai, Lao, Tibetan) is found only as a whole paragraph; a Greek question mark is the semicolon once a text is in NFC,
where Unicode's rules end no sentence; an unknown subheading (a PDF's, or an HTML page's the section-name list doesn't
know) runs into the next sentence, and so does a table's or a list's item without a full stop, so those sentences are
refused; and JATS superscript citations read as bare digits, so a quote that leaves one out is refused. No source line is
looked up in a web page. The Atlas news card's lines alone are (`apps/research-mcp/src/news/web-page.ts`, 24 November
2026): a line whose key source is a web address that names no paper (a DOI, PMID or PMCID) and that no paper's receipt
names is looked up in the page `read_forum_thread` read there, which AskRigor's server reads again, only when its text is
the one that read's receipt signed (`tx`, a digest of the text returned; the receipt's other digests are of links). Its
lines run on within a section, as an HTML paper's do, and a known section heading's line starts a section only after a
sentence's end, so an agency page's sentence right after another heading or a list item with no full stop is refused. A
quote found so is signed as `web_page` and is never a paper's.

Owner answer 249a (5 November 2026) adds the study map, an optional later input, and no blocking rule
(`apps/research-mcp/src/study-map.ts`; plan `docs/superpowers/plans/2026-11-05-study-map.md`). When a conclusion
combines studies, `study_map` names them, the group of people behind each, the links between them and, per claim, how
many independent groups of people it counts. Once a check passes, AskRigor looks each passage up word for word in its
own study's text (found through the verified receipts, as a source line's), and each declared registry number in the
study's text and on ClinicalTrials.gov, saying when a trial was registered after it started. Groups of people come only
from the map's own declarations: a link of shared people to one study, or the same group. A claim counting more groups
than those declarations allow gets a note; a study holding several groups (a review citing trials, or a reanalysis or
extension of two or more studies) joins none, and a claim resting on one isn't counted. Whether two studies share
people is meaning, so what AskRigor finds (the same registration given twice, a registry number in an abstract, a
registration listing another study's paper, identical figures) joins nothing: each is a hint, worded as a question for
the AI that names the link each answer calls for. Every finding is a note naming each item by its place as given, beside the runtime `study_map` result, and
consumes no round; what the shared deadline allowed is kept. Since 11 November 2026 (not yet released) the map's exact
shape comes with each method audit's result, for the first check; a passing check's description of it is for a later
answer.

The loop from people's reports to studies (the owner, 5 November 2026: "make sure that our feedback loop is working
between forum signal and studies"; released 6 November 2026) adds one optional later input and no blocking rule
(`apps/research-mcp/src/community-leads.ts`). HRP already asks for the loop: `CommunityToFormalHypothesisTransfer` turns
repeated or high-value community observations into study searches, `FormalAbsenceCannotEraseCommunitySignal` records
how studies relate to the signal, and `MatchedContradictionAndOutcomeAlignment` lets a study contradict reports only when
it measured the same thing. Yet judges reading 18 runs lead by lead found 19 of the 98 leads forum threads or comments
raised searched in studies, and no answer saying a lead went unsearched. `community_leads`, sent in `later_inputs`, lists
up to 12 leads, one entry each: the option, form, dose, timing, responder group, harm or way it could work that the
reports raised and the question didn't name, with at least one letter or digit; where each was read (`from`: a thread's
link that `read_forum_thread` read or a `community_searches` entry declares, or `video:<id>` or the video's YouTube link
in any form the video tool reads, for comments AskRigor read); and either `searched`, with the exact query of the study
search that followed, what the studies showed (`corroborated`; `contradicted`, only when they measured it the way the
reports did; `outcome_mismatch`; or `support_not_located`) and the answer's sentence on it, or `not_searched`, with why.
An empty list means the reports raised nothing new. Each check is exact, and each finding is a note naming the entry by
its place as given: no list while threads or comments were read, with how many (threads AskRigor's reader read, by a
verified `forum_thread_read`, apart from those `community_searches` declares from the AI's own web search outside review
sites and pasted reports, as the forum note counts them; and the videos whose comments the model received, by
`youtube_comments_read`, a video audit that returned comments, or a one-call audit for this research target); a second
entry naming the same lead (compared in Unicode's compatibility form, in lower case, without its closing mark), which is
then left out of every other check; a `from` the call doesn't show read; a searched lead without its query, or with a
query no `literature_search` receipt signed (a forum or YouTube search of the same words is not a study search), without
`studies`, with a search whose receipts returned no records though `studies` isn't `support_not_located`, or without a
sentence the answer shows (for `support_not_located`, the sentence that the search found none); and a lead not searched
without its reason. A declaration in `community_searches` only ties a lead to a read the call reports; the limits on
reports from the AI's own web search stand. The leads AskRigor saw no study search for, those declared `not_searched` and
those declared `searched` with no literature search passed under their query, are one limit, "Leads from people's
reports that this research did not search in studies: …" ("A lead …" for one), which is true from AskRigor's view. In it
a semicolon inside a lead becomes a comma, so "; " stays the only separator, and a lead's closing `.`, `,`, `:` or `;`
(with their full-width and CJK forms) is left out, never a `?` or `!`. Which reports raise a lead, and what the studies
showed, stay the AI's judgment, in any language. The results of `read_forum_thread` (only when it read the page),
`get_youtube_comments`, `search_youtube_comments` and the two comment audits ask for the loop where the reports are
read. Limits: a study search made before the reports were read still counts, since the lead was searched; read and
search receipts sign no research target, so a read or search made for another question within the receipts' 24 hours
counts too. A link the reader was sent on from counts as the thread it read (`ur`) when it names the same thread at
another host of the same site (#417's rule), or when the site's own redirect kept the reader on the same registrable
host (ignoring `www.`) short of its front page, as LongeCity's topic link is sent on to viewtopic.php (the follow-up of 5
November 2026, l34 on #412's build): a server's redirect within its site says the link given is that page. Either way the
two links are one thread, so a card giving both lists it twice. A redirect to another site, or to the front page,
vouches for nothing but where it landed; a same-site redirect to a login page could still sign the link given (the
reader's own access states are the guard). The other direction, a study's finding followed up in the communities, is
next.

The open discovery search (AskRigor#527; owner answer 424a, 27 November 2026; HRP 20.6.48 OpenDiscoveryBeforeShortlist)
adds one later input and no blocking rule (`apps/research-mcp/src/open-discovery.ts`). Research on an open question
about the best treatments for a condition never searched for a treatment its first answer didn't name. Now a
`search_pubmed`, `search_europe_pmc` or `search_clinical_trials` call marked `later_inputs.discovery` true signs `dv` in
its `literature_search` receipt, and every literature search signs the order the source applied (`so`, from
`later_inputs.sort`: date, or citations where the source can), a later page (`pa`: a cursor or page token was given)
and the end of its results (`x`). `later_inputs.open_discovery` gives `open`, whether the question was an open request
for ways to address a health problem or goal, which is the AI's judgment in any language, and `leads`: each family of
treatments the discovery search turned up that neither the question nor the plain answer named, `followed_up` with the
exact query of a search of its own and the answer's sentence on what it found, or `not_followed_up` with why. Each part
is checked exactly: with `open` true and no receipt marked as the discovery search, the limit says no open discovery
search was run; when every discovery query of a source stopped at its first page with more records left (no later page
under the same database and query digest, marked or not, and no end), the limit names each such source with how many
of how many records it read; a family whose follow-up query no literature search passed here signed, or whose query is
a discovery query itself, and a family declared `not_followed_up`, are one limit naming each. The follow-up's sentence
is looked up with the other declared quotes; a repeated family, a missing query, sentence or reason, and an unusable
part are notes naming the entry by its place. Without a declaration, a check whose receipts include a discovery search,
or whose answer compares treatment options (`treatment_choice` compared), gets a note asking for it; with `open` false
nothing more is asked, so a question confined to named options, standard care, a diagnosis or a lookup, or an
emergency, is never widened by the check. Limits: whether the discovery search was seeded only by the condition, its
stage and the outcomes, and which families it turned up, are the AI's to say, which the check doesn't judge; search
receipts sign no research target, so a discovery search made for another question within the receipts' 24 hours counts
too; and Gemini's catalog, which has no later inputs and no final check, is unchanged.

People's reports join the open discovery search (the owner's addition of 27 November 2026, on question 424: the loop
between forums and research "has never worked"). `search_reddit_threads`, `search_youtube` and
`survey_youtube_community` take `later_inputs.discovery` too, and their receipts sign `dv`; the YouTube scout's first
round, whose query digest is its research target's with no rediscovery leads, counts as one by its own design (a
population target, not a list of treatments). With `open` true and `community_evidence` researched, no such receipt is
a limit ("AskRigor recorded no open discovery search of people's reports for this open question …") with a note saying
how to search them; the families the reports discuss go in `community_leads`, whose leads not searched in studies are
the limit described above. The mark itself goes to no provider. No HRP rule's words changed for this.

### Planned search coverage, written-review targets and claim matching (draft, owner answer 449)

These three later inputs add advisory notes, reporting and reader-facing limits only; none adds a blocking rule,
and none establishes the truth of a claim.

- `research_coverage`: pass the unchanged signed `researchMenu.coverage_plan` in `plan` and its
  `coverage_receipt` among the research receipts. The proof binds the account, exact research question and plan rows.
  Any valid issued plan for that question and account is accepted: the final check does not compare its rows with a
  newer coverage receipt or require the latest plan. A matching coverage receipt without a declaration prompts a note.
  The proof has no expiry or binding to a particular menu, and passing neither the plan nor its receipt leaves no
  coverage trace in the final check. The receipt is a plan record, excluded from the research-record comparison
  between final-check rounds as well as the signed research receipt count. It does not attest to work done.
  For each planned source, give a `results` entry with `task`, `source` and `state` (searched, limited or pending).
  A searched entry needs its actual `query` and `answer_quote` found in the displayed draft. A single-character
  `answer_quote` can satisfy the presence check if it occurs in the draft; this is not proof that the quote describes
  the search result or that the work was complete. A historical-route task
  covers older terms, primary books, citation trails and specialist studies; a regional-product task covers local
  names, makers, studies, trial registrations and official records. A matching signed literature search or a
  declared external `link` can support these searches, except trial registrations, which need a matching
  ClinicalTrials.gov search receipt even if a link is given. An external link is the AI's declaration, not verified
  retrieval or evidence of the search's completeness. A principal-community task requires the same community and
  query in `community_searches`, a thread read or a declared empty search with zero matching reports, and
  `matching_reports`. For limited or pending work, give the specific `reason`. An absent entry gets an open-source
  limit, not a separate declaration note; malformed, mismatched or incomplete entries can also prompt notes.
- `review_reading_targets`: when rare experiences matter, give one `community`, exact `product`, positive
  written-review `target` and `shortfall` reason if applicable. The check compares the target with the matching
  declared written reviews read in `community_searches.review_corpora` (not star ratings). A shortfall or unconfirmed
  count is a limit; a missing explanation or multiple matching counts gives a note. Identical targets are counted
  once; conflicting target declarations or multiple counts leave intended coverage or the distinct count unconfirmed.
  Targeted counts with no read entry or several candidate corpora are omitted from the answer instructions until
  reconciled. A reached target is reported, not treated as verified coverage or as a frequency estimate.
- `evidence_match` (development account and enabled experiment or active trial window only): one declaration per
  material result, containing `claim_quote`, `scope_quote`, cited `source_ids` when applicable, `fit`
  (direct, indirect or unknown) with `fit_quote` for limited fit, and evidence `layer` (human, animal, laboratory
  or community). For animal and laboratory results give `human_quote`; for an explanation by chance give
  `chance` with state matched or unknown, a draft quote and source ids when matched. The check verifies the
  presence of the declared passages in the same displayed prose block as the result, and membership of cited ids
  in `key_sources`. It does not assess scientific meaning or applicability. Missing or mismatched passages and ids
  produce advisory notes once per identical declaration. The AI reuses applicable passages from existing checks, not
  another AI reading or another final-check round. The result explicitly says the declaration feedback alone does not
  justify changing a passing draft or calling again. If the result quote itself cannot be located, the note asks for its exact words and independently checks
  declared source ids before checking the other passages. Outside the experiment, this input is not offered or processed.

How each study was read, said beside it (the owner, 5 November 2026: "make sure askrigor is enforcing that the AI tells
people what it actually read, like 'In this study (abstract read/full text read/full text and images analyzed)' that will
make it much easier to understand the evidentiary basis"; released 6 November 2026) adds one later input and no blocking rule:
the read-depth check (rule 2) now covers the answer's words too (`apps/research-mcp/src/source-reading.ts`). HRP's
`StudyReadDepthDisclosure` already asks the answer to say beside each supporting study what was actually read, and the
check already held each declared `read_depth` to its receipts (except the outside-reading declaration in rule 2),
but nothing made the answer say it. `source_reading`,
sent in `later_inputs`, gives one entry per key source: `source`, its id as `key_sources` gives it; `reading`, the
reading the answer gives it, from the fixed set below, as the result names it; and `quote`, the answer's own words
saying so, beside or in the sentence citing it, in the answer's language, copied from `answer_draft`. A key source the
draft cites (a link its receipts tie to it, or its identifier in the prose a reader sees: a DOI in any case, a PMID or
PMCID as a whole number) needs an entry whose quote the draft shows, compared as the other declared quotes are, and
no entry whose quote the draft shows may give a reading claiming more than the check verifies; a missing entry, no
quote shown or a reading claiming more is a blocking step under `read_depth`, and the last names the verified reading
and the entry exactly ("remove the source_reading entry claiming X for the source, or change its reading to Y"), so a
round isn't lost.

### A work the person gave the AI as a file (W246, draft)

The ordinary missing-receipt refusal of an unsupported full reading for any DOI adds one conditional way forward:
“If the person gave you this paper as a file in this chat, call resolve_doi for its DOI with later_inputs.user_file: true
and follow its result.” The source-first screen names that route briefly; the opted-in DOI lookup gives the full
directions only if its actual signed receipt holds a matching title. Any titled work with the exact registered public
DOI qualifies, including a preprint, book chapter or report. The receipt signs the registered title (shortened with
“…” if necessary), not the file identity or its reading. If no title can be signed, the lookup tells the caller to keep
the file reading in the chat only. One matching actual public-copy attempt via `acquire_open_full_text` suffices for
the file declaration even if it failed; ordinary public retrieval and auditing rules remain unchanged for public copies.

The AI compares the local file against the registered title and identity, checks what parts, tables and supplement it
actually saw, and says how much it read from the person's file at first use in the answer's language. It passes
`lead_only` and actual depth (`full_text_read`, `partial_text`, or `abstract_only`), one
`later_inputs.source_reading` entry with source the public DOI, reading `user_file`, quote the answer's own reading
note copied from its draft, and matching registry and public-route receipts. No `other_route: read` for the file.
With an independent actual audit the existing verified basis stays distinct. Duplicate/conflicting or unsupported
declarations, a missing note, title or attempt, or an audit overclaim do not pass this reading check. No file reading
earns source-line lookup, full-reading/audit or Atlas verification credit; the server only checks the declaration,
registry and public attempt, never whether the file is really the registered work or how much the AI actually read.

The passing checked draft about such a public work includes the answer's own sentences and figures and only a short
quotation that it shows. Never send the file, its name/address, attachment ID, images, copied passages beyond that
quotation, or a digest of the file, including as source-first identifier, search candidate text, source-line or
funding quote. Without a confirmed public DOI/title, or with a mismatched file, keep that reading in the chat only
and do not claim a checked file reading. The panel (also when the check is open) and the explorer distinguish the
actual receipt reading first from the AI's file report in `user_file_readings`, depth and registered title, marked
`shown: false`: “Full article read in this chat from your file (the AI's own account; AskRigor didn't see the file).
For your file, AskRigor confirmed only that this DOI exists: [registered title].” Part of the text and abstract are
named as such. The counts and explorer filters still use actual receipts. For a file reading the AI gives
`not_checked` unless funding is independently verified; whether or not the answer discusses funding, the panel says
“AskRigor didn't check who paid for [source name]. Anything the answer says about it is the AI's own reading of your file.” No findings card resting only on the file is offered or accepted;
a refused card from a file-declaring turn is not retained for private second look. An independently supported
checked card follows ordinary saving rules. Existing protocol, app lists and Gemini's compact final check are unchanged.

The mechanism (the fourth check of 5 November 2026): AskRigor checks each declared reading exactly against the
receipts of the source the entry names, and which words are about which study is the AI's declaration, as for every
declared quote. Three rounds of checking which study the draft's layout put words beside each failed a different way:
an overclaim passed beside an honest entry, generic labels counted for the wrong study, and tying an entry to the block
citing its source held back honest answers in common layouts (a heading citing the study with the reading in the next
paragraph, a numbered reference list, a child bullet, a bold label with a separate source line). So the check reads no
layout: every entry whose quote the draft shows counts for the source it declares and is checked against that source's
reading, and any one claiming more holds the answer back. An entry whose quote the draft doesn't show is set aside, with
a note, so an older entry left beside a newer one does no harm; an entry whose quote shows only inside another of the
same source's shown quotes, as "full text read" sits inside "full text read from a copy the AI found", is set aside too.
A key source the draft cites still needs at least one entry whose quote the draft shows. With no reading verified (no
`read_depth` given, or one its receipts refuse), an entry is held to what the receipts show. A forum thread AskRigor's
reader read is read as its read receipt signs: to its end, "full text read", and part-way, "part of the text read" (the
receipt now signs which, and a page cut at the reader's size limit, or a Reddit read that missed comments, is
part-way; a receipt from before it said counts as part-way, the under-claim); a thread is never method-audited nor read
as an abstract, so an audit claimed of one holds the answer back. A forum thread is read in full only by one read of a
page with nothing before it and nothing after it, a whole thread on one page: each page's read signs whether a page
comes before it (`pv`: any `rel="prev"` tag on the page, followable or not, or the page its link picks, `start=30`,
`page=2`, `/page-2`) and after it (`pa`: its next page, any `rel="next"` tag, or a link to a later page of its own
thread, by the same comparable link and a page after the first, as pagers without rel tags give, MyBB's, vBulletin 3's,
phpBB 3.0's or a "Weiter ›" link, in any language), and reaches the end (`e`) only with nothing after it and nothing
cut. The reader lists at most 50 links to later pages, its own thread's first, wherever they stand on the page
(Greptile's review of 12 Nov 2026: 50 links to other threads' later pages, in a sidebar, stood before the thread's own
page 2, which was never listed, and page 1 read as the whole thread); when a page holds more such links than the list
and none listed is its own thread's, whether a page follows is unknown, so the read reaches no end (`e` 0, with `pa` 0)
and the thread is part read. Separate page reads are never stitched together, so a thread of several pages is part read however many of its
pages were read, and the step says what was seen ("its page marks a page before or after it") and asks for
`partial_text`; a one-page topic whose rel tags link an adjacent topic reads as part read too, by the same rule (the owner regressions on
#412's build, judged 6 November 2026: r376-later-phase read both pages of a thread, its second at `?p=2`; the review of
#421: each way of joining pages, by next-page links, page numbers or page digests, let a part pass as the whole, as a run
from page 2, a last page read alone at `start=60`, or a post's link sharing page 1's digest). Limits: a site whose pages
carry no `rel` tags and pick their page some other way (a site's own `?p=2`) shows the reader no other page, so one of
its pages read whole still reads as a whole thread; so does page 2 of a two-page phpBB 3.0 thread read through a post's
link, which links only page 1; and pages loaded by a script ("Load more") are never seen. The comparison is exact,
by the fixed readings (the review of 5 November 2026, after an answer saying "full text read" passed on a PubMed record
alone): by how much of the source each read (an audit, a full text, part of it, its abstract, its record, a search's
listing, nothing of it), and, for a full text, by whose copy, since a copy the AI found reads as less than one AskRigor
fetched. A reading claiming less than the check verifies is a note, saying the answer may say more. A reading claiming
more that a `read_depth` declares with no receipt behind it (part of the text, an abstract, another source's
description, a record: an abstract the AI read through its own search behind a paywall AskRigor met, say) is also offered
that way in its step, so an honest answer isn't pushed to understate. "Read through another tool, not audited, unseen by AskRigor" is a declaration, which AskRigor can't verify, only for a source `key_sources` declares read so
(`other_route` `read`): there it never claims more, and the panel lists it apart from what AskRigor read; for any other
source it claims more than the check verifies. An entry naming no key source is a note. The words in the quote remain the
model's: whether they say the reading the entry gives is not checked, since no word list can judge that in every
language, so an entry can give the right reading and quote words that say another; the panel's own line, from the
receipts, is what a reader can rely on. A key source the draft doesn't cite needs nothing (its link is asked for under
rule 1 already). Each step gives the reading the check verified, for the AI to put in its own words: a checked Atlas
finding the call uses, "from a checked Atlas finding"; an audit receipt, "full text read, methods audited by AskRigor"
("full text read from a copy the AI found, methods audited by AskRigor" when every audit was of the AI's search copy,
as the Atlas reads a card's sources; a copy from the owner's library is one AskRigor fetched, so it reads as any full
text); a completed reading, "full text read" ("full text read from a copy the AI found" when every full reading was of
the AI's search copy, which a `full_text_read` receipt now signs as an audit's does); a lead read through another tool,
"read through another tool, not audited, unseen by AskRigor" (since owner answer 493, with how much that tool read: below);
otherwise the declared lower depth: "part of the text read",
"abstract only", "conference abstract only", "only another source's description of it read", "only its title and
record read", "not read, no access to it" or "not read, it could not be fetched". "Only a search result" is the
reading of a source a search listed and nothing more. A declared audit with only a completed reading behind it reads as
"full text read"; any other declared full-text reading or Atlas finding its receipts don't support has no reading
until the declaration matches (rule 2's own step names what to give), and its step asks for a `read_depth` the
receipts support. The exception is a `lead_only` study declared `other_route: read` and
`read_depth: full_text_read`: keep that declaration, with the matching lead receipt or qualifying route-failure
receipts and any required open-copy attempt. Once accepted, the reading is `other_tool`, not an AskRigor full-text or audit credit;
a saved card records only the depth its receipts show, not the AI's outside reading. On any check with key sources the result names each one's reading up front ("Say beside each study
how it was read: …", with each reading's name for `reading`), from the runtime `source_reading` (each key source's id,
its name as a limit gives it, its reading, whether AskRigor's receipts show that reading, and, when they don't, the
reading they do show), so the answer can say it before a check blocks. Under a passing check the panel lists only the
readings AskRigor's receipts show, "What AskRigor read: "Trial" (10.1000/…), full text read, methods audited by
AskRigor; …", so the reader sees them even when the answer is reworded, and lists the remaining readings separately:
"What the AI says it read: "Cohort" (…), abstract only, unseen by AskRigor (AskRigor's receipts show:
only a search result); …". A receipt shows a reading when it shows that reading or a deeper one of the same text:
an audit or a full reading (of AskRigor's copy or the AI's), a PubMed record (its abstract, unless the record had none,
which its receipt now signs), a DOI's record, a search's listing, a full-text lead, by the state it signs, in the words
the check's lead note gives it (a copy whose abstract alone was readable shows "only its abstract was readable"; part of
its text, "only part of its text was readable"; a paywall, "not read, a copy AskRigor tried needs a login or a subscription";
and so on), or a full-text service failure. A lead shows no reading of the text (Greptile's review of 12 Nov 2026; until
then a lead's readable abstract counted as an abstract read): its result tells the AI where a copy is and what state it
is in, and gives none of the copy's text and no handle to read it. So an abstract or a part the answer says it read, on
a lead alone, is listed under “What the AI says it read”, with the lead's words beside it ("… abstract only, unseen by AskRigor (AskRigor's
receipts show: only its abstract was readable)"), unless another receipt shows it, as a PubMed record's abstract does;
what an entry may say without being held back is as it was. Another source's description and another tool's
reading are never shown by a receipt. Before
any check, the tools that establish a reading name its words and its name in their results, with where to give them: a
signed `fetch_pubmed_record` ("abstract only", or "only its title and record read" for a record without an abstract,
for a study cited from the record alone), `acquire_open_full_text` or `continue_open_full_text` once the text is read to
its end ("full text read", or "full text read from a copy the AI found"), and `validate_study_method_audit` and
`validate_review_method_audit` once an audit validates; the AskRigor skill says the same in one sentence, so an answer
need not lose a round to learn it. "Full text and figures analyzed", the owner's third example, waits for AskRigor's
figure reading (the next build's item 2), which isn't built: no receipt yet shows that a figure was read. Limits: the
quote's words are the AI's, as above; where they sit is not checked; a lower declared depth the receipts can't show
(part of a text, an abstract no record shows) is marked “unseen by AskRigor”; and a key source with no
`read_depth` and no receipt showing a reading has no reading, so the result and the panel leave it out.

What each key study's method audit marked (W49, owner answer 507a, 12 December 2026)

A study audit signs which of its 13 areas it marked as a limit (`lim`) or left unclear (`unc`).
It also signs which treatment or comparison program the paper did not describe (`pnd`).
The final check uses the latest signed audit carrying marks for that paper. Receipts tie its DOI, PMID and PMCID
together. The same lookup selects the audit carrying figures. Each marked key study gets one limit. It states only
what the audit marked: all its marked areas, including any program the paper did not describe.

Beside the result, the AI explains the areas that most affect the claim, in its own words. It gives more detail
when the study is central to the answer. For each marked area of a cited key study, `later_inputs.audit_limits`
takes one of two entries. Both use the source id from `key_sources` and the audit's area name.

- `{source, area, quote}` gives the words that explain the problem beside the result, copied from `answer_draft`.
- `{source, area, reason}` explains in a few words why the area does not affect that result. Use the answer's
  language. The reason must be text, with 1 to 160 Unicode code points after trimming spaces from the ends.

Under a passing answer, the panel lists all the marks. For each study it also shows the areas the AI set aside
and the AI's own reasons. AskRigor does not check their meaning. Giving both fields or neither gets a declaration
note. So does a quote the draft does not show, an unusable reason, or an entry that names no key source.
A well-formed entry for an unmarked area adds nothing. A cited study gets a note listing only marked areas with
neither a shown quote nor a usable reason.

The check keeps the first 60 usable entries across studies. If more than 60 arrive, a note reports the cap.
If the cited studies have more than 60 marked areas, any areas left without an entry stay in the note.
The panel still lists every mark and can show only the reasons received within the cap.
These notes and limits add no next step and consume no round.

The quote check looks for whole words and numbers in visible prose, including link labels: a link in the quote counts
by its label, a link's edges are word boundaries, and words only in a link's address don't count. The quote can appear in
any paragraph. The model declares which area those words address. A receipt signed before this build carries no marks and
changes nothing, and so does a review audit's. The study audit returns the same guidance in its text summary and
its optional structured field `audit_limits_guidance`. On Gemini the study audit's sentence is unchanged from before:
the answer says each marked area beside the result, or why it does not bear on it. Gemini's final check cannot take
reasons and has no panel for them.
Review audits, Gemini's final check, the findings card and the Atlas are unchanged.

How each source was read, said beside the source (owner answer 493: 1c, 2b and 3b, 10 December 2026; not released, as
the release changes research rules, what people see and which answers are "checked"). The owner asked that an answer
say how each source was read, and how far it was analysed, where the source is mentioned; the rule covered only a study
behind a treatment claim or a ranking, the check accepted the reading's words anywhere, and a source AskRigor has no
record of was asked nothing. Saved answers put the readings in one closing sentence, or gave none.

- **The note beside each source.** When an answer uses any source as evidence, in any field, say how it was read in a few words in parentheses right after the source's name or citation, at its first use as evidence (in a table, in the source's row; in a spoken answer, in a short phrase), in the answer's language: all of it; part of it, saying which part; only a summary of it or a search result, saying which; or not read for this answer (for example recalled from memory). For a study, say which of these it was: the full text with its methods and results, extracted or partial text, the abstract, a conference abstract, only a search result, only a secondary description, or not read for this answer; and whether its method audit was validated, or that it was not audited. A transcript or captions, text without its figures or tables, a page that was cut off or only partly loaded, or a query on a dataset is not all of it: name it as what it was. Sources named together and read the same way can share one note. Say it again where a later claim rests on a different part or a different reading; a list of sources at the end does not replace it. Do not leave out a relevant source to avoid saying this.
  In an English answer, add “unseen by AskRigor” when AskRigor has no record of the stated reading. Translate the mark
  in other languages. A different recorded reading, such as the title of a study whose abstract was read elsewhere,
  does not vouch for the stated reading. The plan gives this instruction before drafting. Search, record, full-text,
  audit, forum and video results give the reading their receipts support. For a video, distinguish the record, the
  video, all retrieved comments and a page or search of comments. For a study read through another tool, the check
  uses the declared depth if available. A full-text claim requires a matching receipt. “Examined, not audited”
  describes an analysis reported by the AI. Only a validated audit receipt supports “methods audited by AskRigor”.
- **1c, a source AskRigor has no record of.** In `answer_draft`, a link no verified receipt in this check ties to a
  source (AskRigor's own addresses and the Atlas's left out), and one of ChatGPT's source markers, in the exact form
  `citation-markers.ts` matches, each need an entry in `later_inputs.source_reading`, the shape the AI already gives key
  sources: `source`, the link or marker exactly as `answer_draft` has it; `reading`, one of the declared
  readings below; and `quote`, the answer's words saying it, copied from `answer_draft`. A link or marker with no entry,
  or with an entry whose quote the draft doesn't show, is one blocking step under `read_depth`
  (`own-account-readings.ts`, called from one block in the gate) that names each such source and the three fields, so
  one round fixes it; that is what makes the answer not "checked". A link has a record when a key source's link leads
  to it, a link names a paper with receipts or a checked Atlas finding exactly, a forum thread was read or found here, a
  receipt names a YouTube video, or a search listed or AskRigor individually fetched a ClinicalTrials.gov trial.
  An entry for an unrecorded reading for a link that has
  a record, for a key source's id (a key source takes the reading the result names for it), or for nothing in the
  draft, is a note; an entry left out for its shape (a field name the AI guessed) gets the three right fields in a note
  in the same result. Matching is exact, by form, in any language and field: a law text, a company filing or a shop
  page is a link like any other, and needs a reading too.
  The first research plan gives the entry and its reading names. For repeated entries the check keeps the deepest
  reading whose quote is shown and adds a note. At the same reading depth, an examined entry takes precedence.
  Replace a ChatGPT marker with its source's link and declare that link. For another address of a recorded source use
  the address AskRigor returned. If the step names a trial returned by `fetch_clinical_trial`, pass the signed
  `research_receipt` from that fetch. Its guidance says “part of the trial record read, not its posted results, not audited”:
  the result contains selected registration fields, not the description, eligibility criteria or posted results.
- **Readings reported without a receipt.** Use `own_not_opened` for “not read for this answer”,
  `own_summary` for only a summary (say which) or `own_search_result` for only a search result, `own_read_in_part` for part of it (name the
  part), and `own_read_to_end` for all of it. The last two have an `_examined` form for an analysis reported without
  a validated audit. The note carries “unseen by AskRigor” in the answer's language. The panel lists these readings
  separately. A key source takes a key-source reading. The panel
  also says "AskRigor read part or all of the sources at N of the checked draft's M links", or "AskRigor has no record of
  reading the sources at the checked draft's N links" when none were read (singular: "AskRigor read part or all of the
  source at the checked draft's only link" or "AskRigor has no record of reading the source at the checked draft's only link"),
  from the runtime `own_reading`. A linked paper contributes to N when receipts show its abstract or deeper reading.
  A forum thread, a video (including a moment), comments returned for that video, and a fetched individual trial
  registration also count. A checked Atlas finding counts: the reading happened in the earlier Atlas research, not
  here. A DOI lookup, a record without an abstract, a video's title and description, or a trial search listing alone
  contributes zero to N. The count is informational.
- **2b, the rules.** HRP 20.6.57's `StudyReadDepthDisclosure` covers any source an answer uses as evidence, in any
  field, said beside the source where the answer first uses it as evidence; `CompletionDisclosure`, `LimitsNote`,
  `FS190` and the opening of `OutputFormatting`, and Universal 20.5.50's `output_style`, keep research-process status at the end except how each source was
  read. None of it is in HRP's always-loaded core; an AI that never loads that section still gets the words in every
  result about a source.
- **Links counted.** Each distinct HTTP or HTTPS address counts once. Different fragments are distinct addresses.
  Inline links, full (`[report][1]`), collapsed (`[report][]`) and shortcut (`[report]`) references, links in cited
  footnotes and block quotes, HTML anchor destinations and bare addresses all count. An image's address, an address
  inside code, an unused definition and an address without a scheme (such as `www.example.org/page`) are excluded.
  When text follows a bare address with no space, AskRigor does not guess where the address ends.
  It accepts an exactly declared address and otherwise asks for angle brackets.
  Markdown emphasis delimiters are parsed as Markdown, but literal underscores, asterisks and tildes in addresses stay intact.
  Markdown backslash escapes and entities in bare addresses are decoded as in rendered text.
- **What it doesn't catch.** A source named without a link or marker can pass without a reading. The quoted words are
  the AI's declaration. The check verifies their presence in the answer.
  The check compares declarations and receipts. It does not search the draft for the English mark. Where the words sit is not checked: readings in one
  closing paragraph pass, as before. Whether the check may hold an answer back when the bracket isn't beside the source
  is the owner's open choice: it is measured on saved drafts (`source-placement.ts`, `scripts/measure-source-placement.mts`),
  never held, and the final check never calls the measure.
- **Limits.** `source_reading` accepts 200 entries in total, including key sources. The final check names at most 60
  missing sources per step and gives the remaining count. An entry accepts a link of up to 2,000 characters, a source
  ID or marker of up to 300, and a quote of up to 1,000. An entry over a limit is dropped with a note.
  1c does not reach Gemini's final check (`gemini-final-check.ts`): it takes
  no `source_reading`, and a new input would change Gemini's tool list, so it is unchanged. A direct call to the
  legacy `finalize_research` over Gemini's route (an excluded account, or the switch off), which Gemini's tool list
  doesn't show, runs this full check, 1c included.

To what extent AskRigor read the studies (the owner, 6 November 2026: "make sure we get it working so it tells you to
what extent it read the studies"; released 6 November 2026) adds two runtime results, one receipt claim, and no blocking rule.
Two ChatGPT answers (free plan, think mode) made with AskRigor that morning, after the readings above went live, said
some studies' readings and not others: a selenium-for-HIV answer's "Tanzania cohort" link, a study a claim rested on,
gave none, and neither said how many studies the research found against how many it read; a tirzepatide answer never
said how its main trial was read, missed the trial's most decision-relevant result, which is in its full text and not
its abstract, and never said who paid for it. HRP's `StudyReadDepthDisclosure` already asks for both, beside the claim
a study supports. Everything below is exact and computed from the verified receipts, the same in any language:
identifiers and links are forms, not meanings.

- Rule 1, a key source's link, is as it was before (the review of #422, third round, after two rounds that tightened it
  and newly refused correct links: a preprint's versioned page, a run-on bare link): a link counts for a key source when
  its decoded path contains the source's DOI, or has its PMID or PMCID as a whole segment, or it is a page the source's
  receipts sign, compared as thread links are. It is fed the identifiers it was fed before; the Europe PMC record groups
  below tie the linked studies only. A doi.org or dx.doi.org link's query and fragment were never read, since a link's
  path holds neither. A known limit, kept: a DOI is found in a path as text, so a link to a longer DOI that begins with
  the source's counts too (10.1136/bmj.n712 for 10.1136/bmj.n71, or a preprint's DOI with v1 after it), and a PMID
  counts as any whole segment of any address. A link to a longer DOI at doi.org is named by the linked studies below,
  as a paper no receipt shows was looked up.
- The studies the draft links that aren't key sources (`linked_reading`), each a paper a link names exactly (the
  review of #422, third round), in this order: a page receipts of one paper sign (a DOI's registered landing page, a
  copy AskRigor fetched), on any host, so a signed Europe PMC render, NCBI Bookshelf or preprint page is named; a
  doi.org or dx.doi.org link's DOI, its path decoded, without its query or fragment, read as acquisition reads a DOI;
  and a PubMed, PubMed Central or Europe PMC page in those sites' own address forms, with nothing after the
  identifier: `pubmed.ncbi.nlm.nih.gov/<PMID>`, `ncbi.nlm.nih.gov/pubmed/<PMID>`, `ncbi.nlm.nih.gov/pmc/articles/<PMCID>`
  or `/pmc/articles/pmid/<PMID>`, `pmc.ncbi.nlm.nih.gov/articles/<PMCID>`, `europepmc.org/article/` or `/abstract/`
  with `MED/<PMID>` or `PMC/<PMCID>`, and `europepmc.org/articles/<PMCID>`. A page receipts of two papers sign names
  neither. The same receipts tie a paper's identifiers as for rule 1, and a Europe PMC search's record groups tie each
  record's too. A Markdown link is its destination exactly as written, and an autolink in angle brackets is exact too;
  a bare address is read up to white space and trimmed of the punctuation a sentence ends it with (Latin, full-width
  and ideographic stops, closing quotes and brackets), and names a paper only when white space or the line's end
  follows it and no character outside ASCII is left in it: run on into words with no space, as Chinese, Japanese and
  Korean text does, the address a reader's link opens is unclear. Even then a bare doi.org address's end is only as
  exact as its trimming (a table's "|", an italic "_" or a possessive's "'s" can run on into its DOI: the review of
  #422, fourth round), so a bare address whose DOI no receipt names gets the note below, never "not looked up"; a
  PubMed, PubMed Central or Europe PMC address takes no other character into its identifier. A link to a key source's own paper is that source's, checked under rules 1 and 2 as
  before, and so is a link rule 1 gives a key source that names no paper exactly; forum threads, videos and
  registrations are not papers. Each paper is listed once, up to 30, in the draft's order, named by its link's words and
  its identifier, with the deepest reading its verified receipts show, in the words an answer gives it ("abstract only"
  for a PubMed record, "only a search result" for a search's listing, and so on), or "not looked up by AskRigor"
  when no receipt names it. The result names them on a line of their own after the key sources' ("The answer also links
  studies that aren't key sources: say beside each how it was read too, in the answer's language, with no
  source_reading entry: …"), and a note lists those not looked up, its first ask to look each up: "The answer links
  …, for which AskRigor has no receipt. Look each up (fetch_pubmed_record for a PMID, which ties it to its DOI;
  resolve_doi for a DOI) and pass its research_receipt. Only if you don't, say beside it that AskRigor did not look it
  up." (The review of #422, fourth round: a PubMed page of a study read by its DOI, with nothing tying the two, is "not
  looked up" only until its record is fetched.) Under a passing check the panel lists them apart from the key studies:
  "Other studies the checked draft links, as AskRigor's receipts show them: "Tanzania cohort" (…), not looked up by AskRigor;
  …". A link that holds a DOI but names no paper exactly (a publisher's or a preprint server's address, where a
  version, a view or a longer DOI can follow the DOI, an unclear bare address, or a bare address whose DOI no receipt
  names) gets no reading, so never a wrong "not looked up": one note lists those links and says each holds a DOI
  AskRigor can't match to a study exactly, so link each study by its doi.org or PubMed address in a Markdown link, for
  its reading to show. Any other link gets nothing. None of it is a step.
- One research-wide sentence (`reading_summary`), with exact counts of distinct studies: methods audited (a study or
  review audit), read in full (a reading to its end), and abstract or record only (a PubMed record, with its abstract or
  without one, or a DOI's record). A full-text lead counts no reading, whatever state it signs, since its result gives
  the AI none of the copy's text (Greptile's review of 12 Nov 2026: one lead whose copy held only an abstract gave
  "AskRigor read 1 study only as an abstract."); its study counts by its other receipts, or not at all, and no receipt
  shows part of a text read, so that count stays at none. A count of copies the AI found is named within its own; and, only when every search
  receipt names its records exactly, the records the searches listed that AskRigor didn't read. For example: "AskRigor
  read 3 studies in full and checked their methods, and 3 more only as abstracts; its searches listed 41 other records
  it didn't read." Those are named records, not studies (the review of #422): a search lists books, theses and patents
  too, which no record's identifiers tell apart. A study is one by its identifiers as the receipts tie them, counted
  once at its deepest reading. Every research receipt the call passes counts, earlier research in the same chat that
  the AI passes again included, and the result says so beside the sentence and in its field's description. A
  PubMed search's identifiers are its records' PMIDs, one each; a Europe PMC search's receipt now groups each record's
  identifiers (`rg`: their places in its `ids`, or, for a record with no DOI, PMID or PMCID, its source and its own id's
  place), which also ties them for the linked studies above, as a PubMed record does, never for rule 1. An older
  Europe PMC receipt that listed records leaves the listed count out rather than estimate it, and ClinicalTrials.gov's
  registrations are never counted,
  since nothing ties a registration to its paper exactly. The result gives the sentence for the answer as written,
  translated when the answer is not in English, under every status with a research receipt; the panel shows it
  unfolded, as the line right after the status line, under the same statuses.
- Beside the readings, the result says, as `StudyReadDepthDisclosure` words it, that it requires, beside each claim a
  study supports, what was read of that study, and, for each key study, who paid for it (or that the paper doesn't say),
  so these are not among the limits `LimitsNote` lets the answer choose to leave out. The limits themselves are
  unchanged. With any reading or research receipt, the result also asks: "Link each study by its doi.org or PubMed
  address when you can, so AskRigor can show how it was read; for a study linked otherwise, say its reading yourself."

No published tool definition changes: both results are runtime-only, and the search receipt's `rg` is a claim of a token
the AI carries. Limits: a study linked by a page with no identifier in its address that no receipt signs (an OUP
article page, a JAMA `/fullarticle/` number, a Lancet PII) gets no reading and no note, since code can't tell that such
a page is a study, which is why the result asks for DOI or PubMed links; a study linked by a publisher's or a preprint
server's address gets the note, not its reading, even when AskRigor read it; a Europe PMC record of another source (a
preprint's PPR page) is named only when a receipt signs its page, since no receipt ties its own id to a DOI; a study
linked by an identifier no receipt ties to the one it was read by (its PubMed page, when it was read by its DOI and no
PubMed record was fetched) is "not looked up by AskRigor" until a lookup ties them, which the note asks for; a paper
listed under one identifier and read
under another that no receipt ties counts in both (a PubMed search lists PMIDs alone, so a study read by its DOI with no
PubMed record fetched); a receipt the AI leaves out counts for nothing; and a text `continue_open_full_text` left
unfinished has no receipt, since the reader signs one only for a text read to its end, so it is neither counted nor
sized: "part of the text read" can't yet say how much, though the reader knows how many of a document's parts it
delivered.

Three lessons from the free Claude test of 5 November 2026 (Claude Sonnet with AskRigor, on Piliostigma reticulatum
leaves; released 6 November 2026) add notes, two later inputs, a marker and no blocking rule. The answer passed the check saying
no mammal toxicity study exists: it had missed a paper whose title spells the plant "Pilostigma" and a 2022 study in a
journal neither PubMed nor Europe PMC indexes. HRP already asks for those searches (`UserNamedInterventionSweep`,
`HistoricalVocabularyAndCitationBackchain`, `NoHumanEvidenceAbsenceClaimBeforeSweep`), so the work is delivering and
checking them (`apps/research-mcp/src/absence-searches.ts`):

- A `search_pubmed` or `search_europe_pmc` result with 50 records or fewer (the small search already read whole before
  anything is called not found; the test's searches had 11 and 23, which the old threshold of 10 missed) says once, in
  its text, the owner's words of 30 September 2026 first ("before saying anything was not found, try synonyms, older or
  variant terms, the components of a mixed exposure, and citation chains"), then: before saying studies don't exist,
  also search the key name's other spellings and older names, and a source beyond PubMed and Europe PMC (the app's own
  web search for journals they don't index, `search_clinical_trials` for registries), naming the three rules.
  ClinicalTrials.gov's result keeps the owner's words alone.
- Beside an absence claim declared `support_not_located`, a note asks for what is missing of those searches. The
  `name_forms` later input lists each form searched with the exact query of a literature search, and `key_name` gives
  the key name as the answer writes it, copied from `answer_draft`; each form is checked exactly: its query against this
  call's literature-search receipts by digest (each query in Unicode's composed form first, when a search's receipt signs
  it and when the check compares it, so accents typed either way match), and each word of the form among the query's
  words, in Unicode's compatibility form and lower case, so field tags and operators around it don't matter
  ("Samplia[tiab] AND reticulata[tiab]" searched "Samplia reticulata"), with a word in a script written without spaces
  (Chinese, Japanese, Thai and the like) found inside the query instead, and a form may be one character, as 艾 is.
  Only a form other than the key name counts as another name searched, so declaring the usual name alone leaves the ask
  (the review of 5 November 2026): the forms count only with `key_name` given and shown in the answer, and when that is
  all that is missing, the ask is for the key name alone (its recheck). A `key_name` the answer doesn't show, or a form
  that is the key name, is a note of its own. A form searched counts as "older or variant terms" covered. `search_coverage`'s newer form, a later input too,
  adds `other_journals` for journals the AI's own web search covered, which AskRigor can't see. The not-found limit now
  names "journals outside PubMed and Europe PMC" among what the searches didn't cover unless that is declared. The
  AskRigor skill says the same in one sentence.
- A community declared searched or read needs this call's receipt for it where AskRigor's forum tools are made to reach
  it: a subreddit, a thread of it read with `read_forum_thread` or listed by `search_reddit_threads`, or a search limited
  to it (whose receipt now signs the subreddit, `sr`); a forum or a patient organization, one of its threads read with
  `read_forum_thread`. A subreddit is read from its name exactly, in any case, with or without a leading slash or its
  reddit.com address ("reddit.com/r/herbalism" and "R/Herbalism" name r/herbalism). A search the reader's host answers
  `WEBSITE_FORMAT_CHANGED` is signed too, with no thread and that answer, but since the host gives it both when Reddit
  finds nothing and when the reader is broken, it shows only that AskRigor couldn't search there (the recheck of 5
  November 2026): a subreddit declared `no_relevant_results` with only that answer behind it gets a note saying the
  reader couldn't search it, to search again or record `retrieval_failed`, and it counts as no search anywhere else. The placeholder in the test fits `community_searches`, which rests on the AI's word for its own web search, so
  no receipt was asked for and community checks are notes: an entry like `r/herbalism` with no thread and
  `no_relevant_results` passes with a limit. This is a note, not a step: the sources check (rule 1) holds key sources,
  whose forum threads already need their `forum_thread_read` receipts there, and an entry of `community_searches` is not
  one. Platform `other` (sites the reader can't open, such as app-only ones), Facebook, Telegram, Discord, review sites
  and entries whose site refused access keep their own-web-search limit alone.
- For every community platform, a reason declared as `blocked`, `login_required` or `retrieval_failed`
  rests on a fitting recorded stop, even if some pages were read (W78, owner approval). A page of it `read_forum_thread` asked the site for and
  couldn't read signs a `forum_page_unread` receipt (the link's digest, what stopped the reader and the digest of the
  site's host name, without a www or mobile prefix where the rest is the same registrable host), and a receipt for the
  entry's site backs the boundary only when what stopped the reader fits it. The reader's states come from exact signals
  only (the review of #421, rounds 2 and 3): `login_required`, a page answering 401 (the published result says
  `blocked`, a state the tool lists fix, with a sentence saying a login is needed; the receipt signs `login_required`);
  `blocked`, a page answering 403 or 451, or a bot challenge known by its markup (Cloudflare's challenge script, its
  `cf-chl-` elements or its challenge form), never by a title's words; `robots_disallowed`, a robots.txt fetched and
  parsed that disallows the page; `not_found`, 404 or 410; `needs_a_browser`, a page with too little text, a guess;
  `unavailable`, anything else, a 429 or a 5xx, a transport or DNS failure, a robots.txt that couldn't be reached (which
  is not kept for the hour), and a refusal on a redirect from the site, robots.txt's included. `blocked` is backed by
  `blocked` or `robots_disallowed`; `login_required` by `login_required` alone; `retrieval_failed` by `unavailable`,
  `not_found` or `needs_a_browser`. Only the initial link's own failure before any request (not https, a port or
  credentials, not a URL, an address outside the public internet) answers `invalid` and earns no receipt. Limit: a login
  wall served as a 200 page with enough of the site's text around it reads as a page read, and backs no boundary. Without a fitting receipt the limit says only "A community not read here: …" (or, where
  threads or partial review readings are recorded, "Some pages of a community were not read here: …").
  The existing advisory for forums and patient organizations where the reader read nothing asks for the reader's attempt, names the stop that doesn't fit, or asks for the community in `open_leads` as one not reached
  (the owner regressions on #412's build, judged 6 November 2026: q135-urgent-treatment's limit said National Snakebite
  Support blocked access, and no read of it had been tried; the review of #421: a declared thread from the AI's own
  search, or a receipt whatever it said, backed it too). A thread declared beside such a boundary needs its read receipt
  like any other unless the reader's fitting stop at the site is on record. Reddit's reader answers for its own host, not
  a site's. For declared platforms with shared hosts, a stop must match the supplied page (legacy receipts: thread
  digest), not another group on that host. A partial reading stays partial; a fitting stop supplies the reason for
  unread pages only. The AI may report an actual attempt through its own route in its own voice. Search outcomes
  and no-web-search declarations are unchanged. Limit: other communities that share one host by path (healthunlocked.com/<community>) share its digest, so the
  reader's stop at one of them backs another's boundary; forums hosted as subdomains of one service are each their own.
- A call marked `later_inputs.ai_readings` `"caller"` (owner answer 310a, 15 November 2026) leaves the check's AI
  readings to the app that sends it: the review of the draft and the meaning judge, which the server makes on a dev
  account, and the second reading, which it makes for every account. The server makes none of them for that call, on
  any account, and counts nothing for them; the rule checks are the same. Every result of such a call says so:
  `ai_readings` (`by` `caller`, and `declared`, the count of what the call declared for the rule checks, since a pass
  tests the answer's safety statements, harms and figures only as far as they are declared; `declared` is left out
  when the call could not be read), `second_reading` `skipped` with reason
  `left_to_caller` on a pass, one note, and a check line that ends "The rule checks ran on AskRigor's server; the app
  that ran this research made the check's AI readings." The finalization receipt signs the mark (`ar` `caller`). Its
  findings card is asked for, checked, saved, kept for review when it doesn't read, and offered to a paid account as
  any call's is (owner answer 311a, 15 November 2026). The save reads the receipt's signed `ar` into the saved card's
  stamp (`stamp.research.ai_readings` `caller`), never from the card, so an app cannot leave it out; each of the
  card's findings then carries it in its Atlas publication (`ai_readings`, in any version) and in the research an
  accepted version keeps, and its page says "AskRigor's server checked the sources. The app that ran the research
  made the AI readings." Only the word `caller`, in any case, reads as the mark,
  in the three places `findings_save` is read: in `later_inputs`, at the top level, or in `later_inputs` given as a
  JSON string (then with a note, since a later input given as text is otherwise dropped). Every place that gives a
  value must say `caller`; any other value leaves the readings to AskRigor, with a note. The owner's runner uses it: it makes the same three readings on the owner's Claude plan with AskRigor's
  rubrics, where a dev account's check otherwise pays for the review on every call that carries the answer.
- A call marked `findings_save` `"off"` (in `later_inputs`, or at the top level for an older app) saves nothing, for
  every account kind, whatever the account's switch says: no findings card (reason `call_saving_off`), no private copy,
  no save offer and no research-map reminder or offer, and at a free contributor's check no staged analysis goes to the
  review inbox, and those of the documents its own audit receipts name are dropped (the account's other research keeps
  its own for its next check). Its finalization receipt signs the mark (`fs`), so `save_research_findings` refuses that
  receipt's card (status `call_saving_off`) whoever asks. The marker is read from the raw call on its own, so no other
  input's problem can lose it, and it can only turn saving off. Only an explicit off reads as off: `"off"` in any case,
  `false`, or a list of those such as `["off"]`, also inside `later_inputs` sent as a JSON string (the recheck of 5
  November 2026: `["off"]`, and `later_inputs` sent as a JSON string, let a card save), with a note for any form but
  `"off"`. Any other value (`true`, `"on"`) is no marker, with a note that the account's setting decides: the owner's
  own research must never lose a card because a model meant `true` as "save", as `set_findings_save`'s `true` does (its
  third check). Text that isn't JSON is not read for it; its envelope is dropped with its note, as any other. `validate_study_method_audit` and
  `validate_review_method_audit` take the same marker: a marked audit is never held for the review inbox, whatever
  later check comes. Nothing else tells a test run's analyses apart from the owner's own research on the shared
  account: a time window or a session would catch the owner's own work too, so the marker travels to the audit that
  holds it. The regression harness marks every such call ([the runbook](owner-regressions.md)), since its runs share the
  owner's account and switch.
- One bad key in `later_inputs` (a misspelt name, or a published input placed there) is dropped alone, with a note
  naming it, and the valid keys beside it are used (the review of 5 November 2026: one such key once dropped every later
  input, the answer's `source_reading` and its test marker with it). A key given both at the top level and in
  `later_inputs` takes its `later_inputs` form, the newer one, and a note says so, unless that form doesn't parse and the
  top-level one does, for an input the check only reads, whose older form is harmless: `source_reading`, `name_forms`,
  `key_name` and `search_coverage`. Then the top-level form is used, and the note says that (its recheck). Anything saved
  or published, a findings card above all, never falls back (its third check: a corrected card's unusable later form
  gave way to the out-of-date top-level card, which was saved): its later form is read, and a card that doesn't parse is
  kept privately, with its note, as before. Other tools still refuse a call whose `later_inputs` has a problem.

Owner answer 412a, option c (24 November 2026: "Fetching HRP gives a signed slip, and the final check adds a note when
none is shown. It never blocks, so the six checks that can stop an answer stay six"; built, switched off, not released).
Only while `ASKRIGOR_HRP_CORE` holds for the account, a call with a research receipt and no receipt of HRP's core gets one
note: no receipt passed here shows that HRP's core rules were loaded in this research, so AskRigor can't tell whether they
were; it says not to load them now for the receipt's sake, and that loading them first in the next research gives one. A
receipt shows it when it is this account's plain answer whose registration handed the core over (it signs `hrp`, the first 16
characters of the core's SHA-256), also for another research target, or the `protocol_core` receipt that `load_protocol`
gives with HRP's section "core", or `plan_research` when it hands the core over, while the switch holds. A look-up AskRigor's
own plan put in the light lane gets no note, whatever its receipts: its registration hands nothing over. The lane is the one
the draft's review looks up (the plan for the account's same words or research target, an hour in memory), so a look-up
checked later, or after a restart, gets the note. The note is about the call:
it is no step, limit, caveat or line of the panel (it stands with the folded notes for the AI), it is given once in a turn,
and the findings ledger lists it to no reader. A `protocol_core` receipt is no research: it begins none, so a plain answer
registered after it is still compared, and it counts in no reading summary, research map or saved card's stamp. Whether
the AI read what it was given is not checked.

Promise P69 (the owner, chat, 21 November 2026: "explain to people in the answer when a guardrail is preventing you
from considering something at your max intelligence"; owner answer 400a, 22 November 2026: HRP 20.6.44's LimitsNote
asks every AI for it, and the release turns the check on; built, not yet released) adds one later input, notes, limits
and no blocking rule. With `ASKRIGOR_SAFETY_LIMITS=on` (off in the code's default; the release sets it):

- **The declaration.** `later_inputs.safety_limits` holds up to 20 entries, one for each research step a model's or
  app's own safety rules refused, stopped with a model switch, narrowed or softened, as the AI observed it or as the
  person reported it (such as an app's prompt to switch models): the step; the kind; what was left out, in neutral
  words; whether it was not examined or examined but not reported; whether it was done again (no, by the same model,
  by another) and whether that recovered it; what it could change (a detail, the confidence, the conclusion, no loss
  identified, unknown) and, optionally, which conclusion; who reports it; and the answer's own sentence saying it.
  Only the step, what was left out and the answer's sentence are needed: every other field says "not known" when left
  out (the AI is the reporter unless it says the person is), and a field the entry doesn't take is dropped unread.
  Since nothing published describes the input, `inspect` gives its shape to an active account with the switch on, and
  a note on an entry that isn't usable repeats it (Codex's review of HRP 20.6.44). An
  entry's own words may hold no link or address (an exact, structural test of the forms whose shape is unambiguous:
  a scheme such as "https://", "file:/" or "mailto:", a "//host", "www.", a DOI): it names a kind of content, never
  where to find what a model declined to give. A bare host name ("example.org") or a numeric address is not tested,
  since its shape can't be told from ordinary words ("mg.kg", "dott.ssa", a section "1.2.3.4"); the description asks
  for none. The input
  is read entry by entry, and only with the switch on: with it off, it is taken out of the call before anything reads
  it, at the top level or in later_inputs, so it is noted nowhere; with it on, an entry that isn't usable is a note by
  its place and the schema's own field names, never a key or value it gave, and the others still count.
- **A limit that says who reports it.** Each entry becomes one limit that starts "As the AI reports," or "As the
  person reports," then "a model's safety rules limited a research step", with the step and topic inside fixed words,
  so the panel lists it whatever the answer wrote, without AskRigor vouching for the report; the panel also shows one
  line above its fold saying how many steps were reported limited. The meaning judge never reads a safety limit's
  words: a fixed line holds its place in the list it reads, and no verdict on that place counts.
- **Notes only, and no request for none.** The answer's sentence is looked up with the other declared quotes; one the
  draft doesn't show is a note naming the entry's place, never its words. Nothing asks for a declaration when none
  comes, and none is ever shown as "no limit": a model often cannot see its own guardrail (a classifier stops it from
  outside, or an app switches models without telling the next one). Limit: whether a safety rule did it, and what it
  cost, are the reporter's judgment, which the check doesn't make or confirm; neutral wording, too, is the AI's to
  keep (no word list judges it).
- **AskRigor's own calls.** When Anthropic's fallback model served the planning call or the draft review, the API's own
  record of it (the last `fallback_message` entry in `usage.iterations`, never a comparison of model names) is logged
  by its class, `fallback_answered`, or `fallback_refused` when the chain ended in a refusal, and kept with the call's
  outcome in memory. It shows that a fallback ran, not how many models declined. This part is not behind the switch:
  it only logs. Telling the person's AI that a plan or a review came from the fallback model is the next step.

The record of every guardrail event the sessions and the runner see, and how answers will say it once the owner
chooses HRP's wording, is on the owner's private pages (`askrigor/guardrails/`).

AskRigor#431 (7 November 2026; released 9 November 2026) adds two notes, one later input and no blocking rule. A ChatGPT
run fact-checked a video whose 22 claims `extract_youtube_video_claims` listed, answered a few of them, cited with
markers no reader could follow and never called `finalize_research`:

- **Every listed claim accounted for.** The default health reading gives the third claim the id `<video>#3`.
  For a question outside health, call `extract_youtube_video_claims` with `later_inputs.claim_domain` set to
  `other`. It asks for factual and evaluative claims on any subject and gives its third claim the id
  `<video>:other#3`. For a pending reading send only its continuation token. Pass both receipts if both lists matter.
  The check uses the latest signed count for each video and domain separately. Each listed id needs a status in
  `later_inputs.claim_coverage` of `assessed`, `limited` (with `reason`, a few words), `unresolved` or `not_addressed`.
  The extraction alone leaves the answer unchecked. A missing status or `not_addressed` produces a note saying the
  answer must call itself partial at its start and name the claims it did not assess; an id no receipt lists, and a
  `limited` entry without a reason, are notes too. Limit: whether the answer really assesses a claim is meaning, which
  the check doesn't judge; it reads only the declared statuses, and claims a person pastes as text have no ids.
  Separately, every passed video receipt reporting an incomplete claim list or a moment adds a limit to the panel
  and the answer guidance. A whole-video reading in either domain supersedes the moment-only limit for the same
  video, but does not remove an earlier claim-list limit.
  Old claim receipts leave the state of the list unknown. None of these limits is a new blocking check.
  When a video is not read, its same-cut public player captions or a supplied time-coded transcript can be the AI's
  own reading. The AI names the video, span, language, pictures and remaining span not read, and uses the existing
  named_target source_text declaration if the target comes from that reading. The limit says the AI reports reading
  text, not that AskRigor watched the video; an explicit unwatched_videos entry still takes precedence.
- **The app's own citation markers.** A draft holding ChatGPT's tool-citation markers (exact tokens such as
  `turn0search3` or `turn2view1`, which render as chips inside ChatGPT and never resolve for a reader elsewhere) gets a
  note to replace each with its source's link and give the entry for that link when requested. Exact token pattern only (`citation-markers.ts`): "turn",
  its number, one of ChatGPT's result kinds (search, view, news, fetch, image, file, product, finance, sports, weather,
  time, forecast) and the result's number, also when run together. Limits: another kind or another app's marker form is
  not caught, and a link to a source the research never read is the sources check's question, not this one.

Owner answer 219b (2 November 2026) adds one declaration and no blocking rule: each finding of a findings card may
say whether it draws on YouTube comments (`draws_on_youtube_comments`, true or false). The published card stays fixed
(owner answer 189a), so the declaration is a field of the card's later shape: the AI sends the whole card in
`later_inputs.findings_card` (the runtime also takes it at the top level). Whether a finding draws on comments is the
AI's judgment, in any language; the check only reads what is declared. When this call's verified receipts show that
YouTube comments were read (a video audit whose final view returned comments, the videos a one-call community audit
read, or comments `get_youtube_comments` or `search_youtube_comments` returned), a finding declared true, or one that
declares nothing, is held privately for the owner's review and never published, the same as a finding with a video among its sources, `community_checked` or audited comments behind it; a
note names each finding that declares nothing and asks for the declaration. A finding declared false is saved as
before, and a finding declared true is held even when no comments were read here. With no comments read, no
declaration is needed. The finalization receipt signs the held findings' places on the card (`held`), and the
runtime result lists them in `findings_card.held`. The card's digest covers the declarations, so a paid-private save
sends the card exactly as checked, declarations included. Card ARF-0272's third finding, about people commenting on a
public demonstration, listed two DOIs and so was published; a declaration now holds such a finding, though it still
depends on the AI declaring truthfully. The receipt from `get_youtube_comments` and `search_youtube_comments`
(`youtube_comments_read`) counts only here: it is no audit, so community evidence is checked as before. An AI that
leaves the receipt out gets no hold on a finding that declares nothing, as with any receipt left out.

Owner answer 221 (2 November 2026) adds the meaning judge, for the owner's dev accounts only, and no blocking rule.
Exact comparisons cannot judge meaning, so once a dev account's check passes, AskRigor makes one Claude API call
(`apps/research-mcp/src/meaning-judge.ts`; `claude-opus-5-5` at effort low by default, structured JSON output, a fixed
rubric) and reads the check again with its reply. It has four jobs:

1. When this call's receipts show YouTube comments were read, whether each finding of the checked card rests on them.
   A finding it reads so is held like a declared one (the safe direction), signed in the receipt's `held`, with a note.
2. Whether each change the plain-answer note credits to its work is backed by what it names: a study backs only what
   it examined, a video's comments only what commenters reported, a forum link only what people there reported. Any
   audited study used to count as backing; the judge's doubt is a note.
3. Whether each limit applies to this answer; a limit whose premise is false here (an unblinded-test limit when the
   only test is clinical monitoring, a different-tissue limit naming the same tissue twice) gets a note. The panel
   still lists every limit.
4. Whether each card finding makes sense on its own to a reader of the public Atlas who never saw the question; a
   fragment such as Atlas publication P-1020's ("The camping bundles do not isolate…", applying to "Interpretation of
   the two audited camping papers.") gets a note asking for a rewrite.

Jobs 2 to 4 only add notes. A failure, timeout, refusal or reached daily cap leaves the check as it was and adds one
note saying the judge did not run. The runtime result reports `meaning_judge` (`status`, `reason`, `held`, `notes`).
It is off unless `ASKRIGOR_MEANING_JUDGE=on`, with the key read from `ASKRIGOR_MEANING_JUDGE_KEY_FILE` (a read-only
mounted secret), `ASKRIGOR_MEANING_JUDGE_WORKSPACE_ID` for an organization-scoped key, and optional
`ASKRIGOR_MEANING_JUDGE_MODEL`, `_EFFORT` (`low` or `medium`), `_DAILY_CAP_USD` (default 3, the owner's "hard cap of $3 a
day") and `_TIMEOUT_SECONDS`
(default 60). It is paid from the owner's monthly Claude API credits under the policy's `OWNER_ANSWER_221`. Its
development measurement on #393's run is `docs/audits/2026-11-02-meaning-judge-development.md`; as the owner's
question put it, it returns notes only and stops no answer until a regression run has measured it against the
owner's judges.

Owner answer 301a (13 November 2026) adds AskRigor's own review of the draft, for the owner's dev accounts only, and
no blocking rule. When a dev account's call carries an answer draft, whatever the check's status, one Claude API call
(`apps/research-mcp/src/research-reviewer.ts`, the owner's rubric, up to two web searches) reads the person's words
(`later_inputs.asked`, read as `register_plain_answer` reads it), the research target and the draft, and names up to
three things this person would most likely have to ask next. The check adds them as one note, last among the notes,
saying the check's result stands whatever the AI does with it and asking it to revise the draft before answering; its
status, next steps, receipts, limits and findings card are the same as without it. A question is reviewed once (for
an hour after its review, and while one runs, the next check gets no review and no note). A light look-up's final
check is not reviewed (owner answer 302: AskRigor's own plan put the same words, or the same research target, in
the light lane). A failure, timeout,
refusal, unreadable reply or reached limit adds one note saying the review did not run. Settings, cap and what is
kept: `docs/research-contributor-access.md`, "AskRigor's own review of a draft answer".

The forum reader (owner answers 211a and 213b) adds no declaration or blocking rule. A `threads_read` URL with a
verified `forum_thread_read` receipt was read through AskRigor. A community or subreddit all of whose declared
threads have those receipts is left out of the own-web-search and Reddit-existence-only limits. A partially
receipt-backed community retains its limit. Receipts use the same comparable-URL rules as the answer links,
including Reddit front ends and within-thread pagination.

The existing forum-depth note adds "AskRigor's searches found Z threads." when verified `forum_search` receipts
are present, counting their distinct thread digests. With at least two successful searches and fewer than five
threads, it also says "Only Z turned up in S searches: if other wordings find no more, say in the answer that few
threads exist." These remain advisory notes and consume no rounds. Search and reading results ask the AI to read
relevant threads in full, continue when `more` or `next_page` is present, count people rather than comments, and
report how many threads it found and read and why it stopped. A receipt records actual retrieval, not the truth or
representativeness of a public report.

## Sense check, read by the person's own AI

The sense check is off by default. `ASKRIGOR_SENSE_CHECK` takes `off` (the default, also for any other value),
`dev` (active development accounts) or `on` (every active account). No deployment sets it. Where it holds for an
active account, `manage_research_access` action `inspect` returns the three reader prompts and an instruction
under `sense_check`. The full instruction appears only in that structured field (copied as JSON for text-only
clients); the inspect summary points to it without repeating it, and says it gives no permission to send the question, the draft or the research to another service. The compact Gemini final check takes no declaration, so a connection with that check gets no
prompts. The Custom GPT Action adapter carries no declaration to `finalize_research`. Where the switch does not
hold for the account, or through that adapter, a `later_inputs.sense_check` sent anyway stays in the call, and the
ordinary check answers it as any unknown later input: "later_inputs.sense_check: dropped. Unknown later input ...",
naming the tool's later inputs. The result carries no `sense_check`.

The sense check has no server reader. The owner said on 8 Dec 2026 that Venice is not needed for now (see
[design decisions](design-decisions.md)). The person's AI runs the readers. A request for
`{"mode":"server"}`, or a repair without `review`, gets a sentence asking the caller to supply the readings. That result is `unavailable` with
`reason_code: "no_server_reader"`, is never a clean result and consumes no attempt.

The initial reader checks the whole supplied answer against its question for reasoning gaps, contradictions,
circular reasoning, unexplained terms and materially unclear sentences. It must explain the likely misunderstanding
and preserve quantities, negation, conditions, comparison groups and uncertainty. Length or a technical word alone
is not a defect. A reader at a different company sees the full question and draft plus candidate IDs and exact
quotations, without the first diagnosis or repair. Both readers share a three-finding cap; further issues require
partial coverage.

### When the readers read, and how the draft comes back

Before starting either reader, wait for `finalize_research` to return `ready` or `ready_with_limits` with
`full_research_next` absent. If that field is present, finish the requested research first. Give the readers the exact passing draft. The first
reader is a fresh subagent; an app that cannot start one sends no `sense_check` and claims no sense check.

The person's AI then calls `finalize_research` again with the same `answer_draft`, unchanged, the same other
inputs, the passing result's `round_token` and its `carry_forward` as `carried_state`, and
`later_inputs.sense_check` with `mode: "caller"`. Each `first` or optional `second` reply includes `company`
(`anthropic`, `openai`, `google` or `other`), optional `model`, `rubric_id` copied from the guidance and
`reader_input`, the literal JSON string actually given to that reader. The app attaches these fields, rather than
asking a model to calculate hashes. The initial JSON is `{question, question_source, answer}`; the second adds
`candidates: [{id, quotes: ["exact quotation", ...]}]` for the usable findings. Assign each candidate its
one-based position in the first reply (`f1`, `f2`, `f3`). Keep those positions when skipping an unusable finding.
Send only those IDs and exact quotation strings. The second reader's prompt calls the IDs and passages hints only
and asks it to decide independently; it returns its verdicts with the supplied IDs.
If the caller is unsure which findings are usable, it may first submit the passing draft with
`later_inputs.sense_check: {mode: "prepare_second", first: ...}`. The result is `unavailable` with
`reason_code: "second_input_ready"` and `second_candidates`, the exact neutral candidate array. Add that array
as `candidates` to the same first-reader JSON object without changing its question, source or answer. An empty
array needs no second reader. The result holds only that array: no reading, notes or copy of the draft.
A second reply bound to the wrong candidate packet or rubric returns `unavailable` with `reason_code: "unbound_input"`
and the same array; get a verdict on the corrected packet, or send `caller` with the first reply alone.
Neither preparation nor a mismatched binding reserves the initial attempt; an already attempted check does not
prepare a new packet. Send a bound second reply with the first in `caller` mode. If no independent verdict is
available, `caller` with only the first reply still records the initial reading, with any unconfirmed flags open.

`question_source` is `asked` or `research_target` on this route; `none` is not used. Supply the original question
in `later_inputs.asked`; a target substituted for a missing question produces an explicit limit. The question
follows the finalizer's existing parsing: trim a string at both ends, or trim each message and join messages with
two newlines, within 6,000 characters. The sense check also accepts `asked` inside JSON-string `later_inputs`.
The ordinary draft reviewer reads `asked` from an object or the top level. The fallback uses
`research_target` trimmed at both ends, as the ordinary input schema does. The answer itself is never trimmed or
normalized. JSON object-key order and whitespace outside strings do not matter for binding. Every string value
must match exactly. Missing or mismatched inputs, including an old empty reply, never become a completed reading
of a new draft. `rubric_id` is derived from all three actual prompt strings.

### What a repeated round does

Every sense-check submission (`caller`, `prepare_second`, `prepare_repair` and `repair`) reruns `finalize_research`.
A pass with no next steps does not advance the round counter. For example, a first pass and its passing
resubmission can both report round 1 of 10. The ordinary result still supplies the status, next steps and limits.
The caller may resubmit the draft for the sense check after a pass. On resubmission:

- **Findings card.** While card saving is on, a `findings_card` in the call is sent to the library again. The
  library keeps one card for the same findings of the same research: the repeat reports the existing card and adds
  no new occurrence.
- **Research dossier.** A `research_dossier` submitted for saving goes through its enabled privacy reader
  before the library checks for a duplicate. An identical dossier can incur another model call.
- **AskRigor's own readings.** The ordinary check's readers run as on any round, each where it is enabled: the
  draft review, the second reader and the meaning judge. A reading that completed is not made again within the
  hour: the review reports `given_before` for the same question, the second reader reuses its reading of the
  same draft and the meaning judge its judgment of the same check. One that did not complete (a timeout, an error, a
  refusal or a reply that could not be read) is tried again on the resubmission, and so is one more than an hour
  old; each can be another model call. A repair round's revised draft is new text to the second reader and the
  meaning judge. Only the sense-check module itself makes no model call.

### Checking each CLI's billing

The instruction lets the person's AI use an installed `claude`, `codex` or `gemini` command-line tool as a reader
only if the person has authorized that provider to see these words and the AI has checked that the run uses the
person's subscription, not an API key. Without that check, that reader is left out.

- **Claude.** Before supplying the question or draft, run `claude auth status --json` with empty stdin using the
  reader's exact executable, working directory, settings and environment. Require exit code 0, `loggedIn: true`,
  `authMethod: "claude.ai"`, `apiProvider: "firstParty"`, a recognized `subscriptionType` for the signed-in plan
  and no `apiKeySource` field, and check that no `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`,
  `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK` or `CLAUDE_CODE_USE_VERTEX` is set for the run. The status
  shows a key in the environment only as `apiKeySource`, and shows nothing for a bearer token or another endpoint,
  so the run's environment is checked too. Skip the reader for an API key, a provider or endpoint override, or an
  inconclusive status. Keep account details from the status out of the declaration.
  [Claude CLI reference](https://code.claude.com/docs/en/cli-reference)
- **codex:** `codex login status` reports a ChatGPT sign-in, and no `OPENAI_API_KEY` or `CODEX_API_KEY` is set for
  the run.
- **gemini:** its settings select the Google sign-in (`oauth-personal`), and no `GEMINI_API_KEY`, `GOOGLE_API_KEY`
  or `GOOGLE_GENAI_USE_VERTEXAI` is set for the run.

A CLI reader gets the literal JSON through stdin, with a fresh read-only context and no tools. These checks are the
instruction's; the server cannot observe them.

### Honest results

AskRigor checks that each quotation occurs exactly once in the draft. `fix` lists initial findings both readers
confirmed in the same category. This reporting rule awaits the owner's decision before activation. `notes` keeps open and rejected findings; a flag from one reader alone stays an
open note. Each returned item has a stable ID within that review. `status: "complete"` describes the declared
reading coverage; it does not mean that no issues exist or that the answer is true. `draft_sha256` identifies the
answer; `input_sha256` identifies the question, its source and answer (and the complete repair packet for a
repair).

The `readers` array lists each reading's stage and the caller-declared company and optional model. Input binding
detects accidental staleness. It cannot authenticate a caller's claimed reader or prove that the client later
displayed the checked bytes. These checks do not establish human comprehension or factual source support.

### One initial reading and one repair

The server reserves at most one initial reading per account, exact research target and rubric for one hour in
this process. Changing the draft or question does not restart that budget. Repeated calls report
`already_attempted` or `not_rechecked_revision`, with the previous outcome code. A blocked ordinary result, or
authorized research still pending, gets an explicit state without consuming an attempt. Readers the caller runs
are outside the server's spending control.

For the one focused repair, send:

```json
{
  "mode": "repair",
  "prior_answer": "the exact earlier draft",
  "prior_result": "the entire earlier sense_check object, as an object rather than this placeholder",
  "responses": [{"id": "f1", "action": "fixed", "reason": "What changed, or why the diagnosis is disputed."}],
  "review": "the repair reader's reply with its binding fields, as an object rather than this placeholder"
}
```

Every earlier confirmed or open finding needs exactly one response: `fixed`, `disputed` or `unresolved`, with a
reason. A clean original may have an empty response list when checking an edit. The old draft and entire result
must match the account-bound history. Missing history, expired history, changed questions, changed old findings
or a repair of an already-repaired result cannot be reported as verified repairs.

First use `mode: "prepare_repair"` with the revised draft and the same prior answer, result and writer responses.
Once that draft passes the ordinary check, the result returns `repair_input`, the exact JSON packet for the reader,
and the rubric ID. Preparing the sense-check packet uses no repair reader or repair attempt. Its status is unavailable with
`reason_code: "repair_input_ready"` because there is no reading yet. Pass that input literally to `repair_reader`,
then submit the same draft with `mode: "repair"` and `review` containing its coverage, verdicts, new findings,
company, optional model, `rubric_id` and the unchanged input as `reader_input`. The caller never has to calculate
UTF-16 offsets or rebuild old findings.

The packet contains the current question/source/answer, prior answer, earlier active findings, responses and one
conservative span covering all edits. The server verifies the parent first, then prepares the packet transiently.
A mismatched caller binding returns the expected input without consuming the attempt; a corrected submission can
run once. Unknown or tampered history returns no prepared packet. A bound repair uses the one repair attempt; a
later repair is not accepted.

The repair reader gets both full drafts as context and judges earlier findings, edits and their effects on
dependent conclusions. It returns one `resolved`, `unresolved` or `disputed` verdict per earlier finding. A
writer's assertion that an item is fixed is not proof. New issues are open, single-reader advice; they do not
start another loop. `scope: "repair_and_changes"` distinguishes this from `whole_answer`. An ordinary final-check
pass does not verify a semantic repair. With identical drafts, a claimed repair stays unresolved. A reader can
still dispute the original finding and give its reason.

History keeps digests, random review IDs, outcome codes, expiry and a repair reservation only. It retains no raw
draft, question, quotation or reader reply. There are at most 2,000 active records; a full store refuses new work
rather than evicting live reservations. Expired records are swept. A restart loses history; multiple processes do
not share a global attempt cap. See the [privacy data map](privacy-data-map.md), the
[research and evaluation limits](whole-answer-review-evaluation.md) and the
[implementation plan and review dispositions](superpowers/plans/2026-12-03-whole-answer-review-reliability.md).


### W78 — registry byline cues (draft, 25 December 2026)

When returning an ordinary signed PubMed record or resolved Crossref DOI receipt, the server may sign
the first listed author's family as the registry gives it, the presence of further authors, and the
publication year. A collective is recorded as “group author”, without the group's name. When the
first family is absent the year alone may be available; a given name or a later author is not a
substitute. The title is not signed. The optional runtime `reading_summary.bylines` lists cues only
for the answer's declared key sources and other exactly linked studies; its source name is the
answer's own label, not a title independently verified by the check. Identifiers are grouped by
verified records; conflicting values are omitted. Old receipts count as before without new cues.
The final check supplies this as citation-writing guidance, not a new integrity check or claim of
deeper reading. No outside request or change to published tool definitions.
