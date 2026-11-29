# Production release, 2026-11-29 (the error log's privacy hotfix, owner answer 439b)

- **Owner decision:** the owner typed "439b" in the coordinator's chat at 2026-11-29T02:28:09Z (his Inbox showed a click
  on a at 02:25:20Z, before it; the typed answer was taken and the difference told to him). Question 439, b: "Release the
  hotfix with the improved screen as it is (it catches emails, links, numbers and most identifier shapes; rarer shapes
  may slip through for accounts with the switch on), and delete what the log kept before the fix." The pause commit
  (302a93cf, option a) was reverted before the merge.
- **Why:** a Codex review of the error log released on 28 Nov (release K and L) found that it could keep more than the
  privacy page promised: identifier-like strings from a call's arguments for every caller, the words of searches that
  never reached a source, identifier shapes the screen let through, two timing races and fast failures it missed.
- **What changed for people:**
  - **Paper numbers:** the log keeps a PMID, PMCID or DOI only when a source confirmed it, and only for the one paper a
    lookup or full-text request was about. Nothing from the call's own arguments, and never a search's result list (the
    coordinator's review found that the first fix kept up to 100 result numbers of a slow search for every caller,
    which would have recorded the search's topic without anyone opting in).
  - **Search words** (accounts with "Keep my failed searches" on): only from a search that actually reached a known
    source, never from a validation, authorization or privacy refusal, and through a stricter screen (whole
    identifier-like tokens, labeled record values make the whole query shape-only, Unicode separators). Rarer shapes can
    still slip through, as 439b accepted.
  - **Races:** the account's preference is read and locked in the same transaction as the log's insert, and the notice
    page's write compares the stored preference; the plain writer never stores words.
  - **Also:** forum and Atlas failures the first version missed are logged; HRP's core receipt requires the delivered
    page to contain every core section.
  - **Privacy page:** effective November 29, 2026 ("may also keep screened words from a search AskRigor attempted with
    a known provider"); the data map and the design decisions say the same. No tool list changed (ChatGPT and Claude
    35, Gemini 23): no app refresh.
- **Not released:** five rarer cases from the last review of the hotfix (refusals by Crossref or AskRigor's PubMed
  fallback, two papers in one full-text call, a labeled short PubMed number in search words, the page's wording) were
  fixed on branch `claude/errlog-edge-cases`; its review found four rarer ones of the same kind, so the approach
  changes (a paper number only when the source confirms the call's own lookup key; a known-words screen, asked of the
  owner first).
- **Merge:** #557 merged 2026-11-29T03:17:48Z as `6991fc520b7db2a7c1691a1e602e8ac944833bdb` (head `15880d4e`) on
  `c44c5074`; GitHub's Deterministic verification, workflow-policy and CodeQL passed. Local gate before the push:
  `npm run verify` (7,871 tests) and the PostgreSQL acceptance script.
- **Server:** image `sha256:c4488fbf45f3cd1257b3e3e79dd61cdf4584a3ad8d52592329bcc44ee520c471` built 03:19:33 UTC;
  stage A 03:21:30; after a quiet window of 463 seconds, stage B 03:22:06 to 03:22:56: rollback copy and tag of the
  previous image (`6c6a9356`), no migration, research MCP healthy on `6991fc52`; the entries the earlier code wrote
  deleted (every row received before the new container started; none left). `ASKRIGOR_KEEP_FAILED_SEARCHES_DEFAULT`
  unset (off). Stage C 03:25:32 (public checks, promotion timer), acceptance 03:26:28, plugin receipt 03:26:35.
- **Connector probe** (the coordinator's Claude connector, 03:27 UTC): 35 tools; build `6991fc52`; HRP 20.6.46
  (`d7dd99297c422faa…`), Universal 20.5.46 (`e313306b09da7e35…`); no stale-tool notice.
- **Site:** released from the same merge at 03:33:39 UTC; acceptance 03:34:33 compared nine pages with the merge;
  the live privacy page shows "Effective November 29, 2026", the known-provider wording and no pause wording.
- **Rollback:** the release kit's `rollback.sh` restores `6c6a9356` from the rollback folder; `site-rollback.sh`
  restores site `c44c5074`.
