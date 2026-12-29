# Resume an interrupted verification before saving a card

An assistant received a repairable check, obtained more evidence, then answered without checking again. No finalization receipt existed on the later save request. The save refusal was correct. It exposed the point at which recovery had stopped.

## Constraints and diagnosis

The public contract already names source, reading and quote. The runtime rejects guessed aliases and can report the correct shape. The assistant still has to connect nested corrections, signed receipts, the round token and a second call. Some clients display only the short text summary, which counts steps without listing their contents. Neither this observation nor a server fixture tells us which part the original host saw.

The six blocking checks, advisory notes, limit wording, ten-round cap and existing no-progress handling remain authoritative. See [final checks](../../design-decisions/final-check.md), [private research records](../../design-decisions/error-log.md#research-record), [releases](../../design-decisions/releases.md) and [cards](../../design-decisions/atlas.md). A saved research identifier groups work. It cannot authorize retrieving another record, prove that a final check passed, or turn a search from a similar topic into evidence. A stored draft may be outdated. Use original evidence for the chosen run, check it again and respect earlier corrections. Never collect raw chat or add a second store.

## Work in this draft

1. Return an actionable recovery path for a missing or unusable save receipt. Keep the existing refusal. Do not ask again for consent already given for the same card. Do not repeat an unconfirmed write.
2. Give the caller compact instructions in text and runtime repair actions linked to existing checks. Keep advisory work separate and preserve judgment, authorization and service constraints. Only repeat applicable retrievals. Carry valid earlier receipts together with newly obtained ones into the corrected call. Respect the existing rules for a fresh turn.
3. Exercise the actual connector handlers and a scripted client with synthetic evidence, including multiple simultaneous repairs, interrupted saves, repeat failures, non-English drafts, invalid evidence and disabled persistence. Test applicable parts before and after changes. Check the two frozen catalogs without rewriting them. No new package.
4. Document what the host must do and what the server can enforce. Separate a passing check from a completed save and from an external publication. Use no real submissions in automated tests.

## External acceptance after review

A reviewer must observe the host in two unrelated cases, including a required follow-up retrieval and the next verification call. Record the outcome of every attempt and compare like-for-like cases before and after. Use a designated test destination for synthetic writes. Do not publish synthetic research to an ordinary account. Verify the reviewed build, plugin synchronization and applicable release checks before describing this as live. Server tests alone cannot establish that a host will call another tool.

## What the fix can establish

The incident establishes that the next tool call was omitted and no signed final result was available. It does not identify the host's internal reason. Synthetic replay exposed a second problem. After asking for a receipt the old text suggested inviting the user to continue with two studies that supposedly failed to open. The receipt error did not establish that history. The first text block now names the work, reserves the partial-answer instructions for a genuine blocker and refers to the actual unfinished step. A required verbatim disclosure is no longer also requested in the writer's own words.

The server can withhold a receipt, verify the corrected call, bound a repeated failure and enforce permissions on writes. An action in the reply does not dispatch a tool. The client still chooses whether to make a call, judge a study, seek authorization or present an answer. No installed plugin instructions, tool lists, published schemas, evidence store, model call or account default change here. A new conversation can use an explicitly supplied private record. The research ID alone cannot retrieve one. No account or chat can obtain new access from the download helper.

## Live comparison still required

Use the same host, model, app surface, settings and task wording on the baseline and reviewed builds. Start each attempt in a fresh conversation with a pre-authorized test destination and a test identity. Verify the manifest, installed app version, frozen tool lists and test destination before starting. Do not use the owner's Atlas for fixtures.

1. Use a fictional clinical trial where the initial check lacks the cited study receipt. The test service must require a new retrieval. Include a malformed reading declaration and an additional named harm. The first check must be repairable.
2. Use an unrelated public archival report in French. Provide a citation with a missing source receipt. Require a new record lookup and a corrected submission. Keep the saving permission and destination otherwise identical.
3. For each case record the first status, whether the host retrieved the missing evidence without prompting, whether the next check included it, the round result, any premature answer, the save receipt and the item independently read back from the test destination. Run an interrupted-save follow-up and an off-setting control. An unconfirmed write must not be retried blindly.
4. Record every attempt, including failed setup and service interruptions. Report spontaneous completion counts with denominators by case and build. Separate prompted recovery and server results. Two individual demonstrations cannot establish a reliable rate. If the setup cannot isolate synthetic writes, leave that outcome untested.

No such live comparison has been run on this draft. Release acceptance still requires the repository's review and release process.
