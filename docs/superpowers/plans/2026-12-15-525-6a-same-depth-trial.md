# Reading the evidence for benefits and harms

A reader deciding what to do needs to know how thoroughly the answer investigated downsides and alternatives. A successful final check alone says little about that. This development trial gives each side a named task, displays reading counts and asks what the research left out.

## Implementation and checks

1. Keep this draft isolated from other work, including the related context rule in #575 that also addresses alternatives.
2. Add a development-only switch, off by default. Exercise it in the existing timed test window.
3. Take a structured declaration in `later_inputs.balance`. The AI specifies applicability, outcomes, searches, source roles and whether comparable figures exist. Invalid or missing data gets an advisory note.
4. Add the planning line below to both planners and change their rubric version only in the trial.
5. Give the caller R1 below and a separate registration instruction. Measure the result alongside the core on each surface.
6. Count each distinct key source on its declared side or on both. Count a full reading only when the check settles it as `full_text_audited`, `full_text_read` or `atlas_checked`, or accepts `other_tool` with a declared full reading. Use checked readings even when they differ from declarations.
7. Put the count under the checked figures and above the folded limits. Every new message is advisory. Keep the same six blocking checks and round accounting.
8. Save twelve invented questions for a separate blind measurement with the trial off, on and the current rules repeated.
9. Document the switch, declaration and privacy boundary. No declaration goes into logs, storage, a receipt, findings or another reader's prompt. Use only the current call to return the limits to the same reader.
10. Test both states, the two planners, registration sizes, reading and panel edges, frozen catalogs, vocabulary and the full gate. Use fixtures only. Make no live model calls or changes to production, protocols, published schemas, packages or skills.

## Registration instruction after R1

With finalize_research, declare later_inputs.balance.

## Planning line

When the person is deciding whether to do, take, use or avoid something, or asks whether it is safe, effective or worth it: name the outcomes that matter to them, wanted and unwanted, from any cause, not only the studies' main endpoint. Give the unwanted outcomes a task of their own with the same budget and reading depth as the wanted ones: where harms are recorded, how they were measured, and what the evidence could not have detected. Give the main other options, doing nothing or waiting included, a task. Leave this out for lookups and mechanism questions and when the person limits the answer, though a serious known harm is still named in one line.

## Count, limits and declaration request

Reading behind each side: benefits, {b_full} of {b_total} sources read in full; harms, {h_full} of {h_total} read in full.

No source in this answer is listed as evidence on harms.

No source in this answer is listed as evidence on benefits.

The harm side rests on fewer sources read in full ({h_full}) than the benefit side ({b_full}).

The benefit side rests on fewer sources read in full ({b_full}) than the harm side ({h_full}).

Not searched: {outcome}.

Doing nothing was not searched as an option.

The answer has no benefit and harm figures for the same group and period.

The AI declared that this rule does not apply: {reason}.

Declare later_inputs.balance: applies true or false; when false, a one-line reason. When true: outcomes, each with kind wanted or unwanted and state found, none_found or not_searched; sources, each a key_sources id with side benefit, harm or both; nonaction searched, not_searched or not_applicable; same_group given, not_available or not_applicable.

## At release

The owner must review the measurements and approve a release first. The intended HRP location for `SameDepthForUnwantedOutcomesAndOptions`, priority `Critical`, is in `EpistemicSafetyRules` immediately after `HarmWarningCalibration`. The current core occupies 39,995 of the 40,000 bytes available on one page (`PROTOCOL_PAGE_MAX_BYTES`, `tests/protocol-sections.test.ts`). R1 needs 1,883 bytes. The release decision must address placement or page delivery. R2 belongs in a core section of Universal. Neither protocol changes in this trial.

### R1 · SHA-256 `0a22a70cd2523d699eb7c05596c4ad87434d778d412899c03474364bdf43fb20`

Apply when a person, in any language, is deciding whether to do, take, use or avoid something, or asks whether it is safe, effective or worth it. Not for lookups or mechanism questions, or when the person limits the answer, though a serious known harm is still named in one line; urgent action comes first. Before searching, list the outcomes that would matter to that person, wanted and unwanted, soon and years later, including death, serious illness and daily function from any cause: a study's main endpoint does not set the list. Give the unwanted outcomes their own searches, read at least to the same depth (key sources on each side read at the same level, full text or abstract, not the same number of sources) and with the same rigor as the wanted ones, using the designs that can detect them, and search the main other options, doing nothing or usual care included, by name, for both their benefits and their harms (DoseRouteFormContextComparator, OtherOptionsAreNotEvidenceAgainst). Look for harms where they are recorded, since journal reports of trials often leave them out: registry result tables, regulators' reviews and labels, longer and observational studies, and people's reports; say which you reached. For each side say how it was measured, in how many people, for how long and against what, and what the evidence could not have detected (UnknownIsNotZero). Set benefit beside harm as absolute numbers, each with its severity, and net them only for the same group and period; if the evidence has them only for different groups or periods, label each and do not net them (NNTAndNNH). Say which side rests on thinner evidence and whether it was studied less or searched less here. Equal depth is not equal weight: each side keeps the weight its evidence earns (UncertaintyIsNotSymmetry, HarmWarningCalibration). This orders the evidence; it adds no recommendation.

### R2 · SHA-256 `775b3b41ac90ed466b8e5f723d85bb16d6f29855a479106ed9fed564e0127e0e`

When someone is deciding whether to do something, in any field, research its downsides and the main other options, doing nothing or the usual way included, at least to the same depth and with the same rigor as its upsides; say which side the evidence is thinner on and whether it was studied less or searched less; equal depth is not equal weight.
