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
