# Evidence explorer draft and review

The explorer is behind a default-off switch. The preview is for signed-in development accounts on ChatGPT and
Claude. Gemini is excluded. This draft follows up on [the earlier evidence explorer draft](https://github.com/u-dont-existDOTcom/AskRigor/pull/566).

## What the review changed

- Start from main's final check. Take the explorer's list from the key sources and linked papers the check lists,
  plus papers it counts in the closing comparison. Keep the same lookup requests and the same comparison wording.
- Group the display by the check's signed paper identities. Use the actual receipt for each study's reading depth
  when distinct papers share a landing page. List the paper whose text the lookup used even if the final check
  omitted it from its list. If the lookup's receipts cannot identify the paper, label that location as uncertain.
  An abstract fetched during a quote lookup counts as read even when neither quote matched.
- Keep the plain-text view inside the panel field. Claude skips that field when it would push the reply over the
  inline size limit.

## Review and verification

Run `npm run verify` and `npm run test:explorer-parity`. The parity test reads main from the local
`origin/main` by default. Set `ASKRIGOR_EXPLORER_BASE` to a different local ref to replay against that version.
GitHub's pull-request verification supplies the exact base commit for that run.
It runs all saved closing-comparison calls against main and the draft, with both comparison settings and both
explorer settings. It compares the whole tool reply, including signed tokens, and the calls supplied to the
meaning judge and quote readers. The only ignored field is the explorer itself, including its copy in Claude’s
plain-text reply. The test also runs the newly reported cases and uses local stand-ins for every provider.

Main can count two papers sharing a landing page as one in the comparison note, even when the receipts establish
separate reading depths. The draft fixes the explorer's counts and preserves the note as main writes it. A change
to that note or to the underlying lookup inputs needs a separate owner decision.

The recurring review failure came from using the display's paper grouping to drive quote lookup. Keep the lookup
as the check made it and test the result against main's executable code. Toggling the display alone cannot catch
a regression that affects both settings.

The quote lookup indexes the full-text handle or abstract it actually selected. If a full-text copy expires
between two lookups, the second lookup searches the available abstract and reports a match only if that text
contains the quote. The regression exercises both explorer settings through the final-check reply.

Resume here to review the draft and replay the shared-page, DOI and PubMed, and fetched-abstract cases before
deciding whether to change the comparison itself.
