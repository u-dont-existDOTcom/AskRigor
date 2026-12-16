# Production release, 2026-11-29 (owner answer 442: the error-log follow-up, two research rules and the ibogaine fix, three lesson fixes; three switches on the owner's account)

- **Owner decision:** the owner typed "442 1a 2a 3a 4a 5a 6a 7a" in the coordinator's chat at 2026-11-29T15:15:39Z:
  every recommended option of question 442. For everyone: #559 (the error-log follow-up with the 441a sentences), #560
  (HRP 20.6.47 with owner answer 422a's two rules in his exact words, and HRP 20.6.48 with the open discovery search of
  owner answer 424a, AskRigor#527), #562 (lesson fixes). On the owner's account only (`dev`): #530 (the closing
  comparison, owner answer 416a), the full-protocol line (`ASKRIGOR_FULL_PROTOCOL`, released off on 28 Nov), #561
  (Gemini's slim final check, owner answer 440a). Held: the paid model screen for kept search words (442 3a).
- **What changed for people:**
  - **Error log (#559):** a PMID, PMCID or DOI is kept only when it is the call's own lookup key and the source's
    successful record confirms that same value; every permanent refusal (HTTP 4xx, Crossref's 400, AskRigor's own
    PubMed fallback refused or unknown) keeps only the search's shape; labelled paper numbers are taken out of kept
    words. The privacy page adds "Names are not taken out." and the notice pages "Names in your searches are not taken
    out." under the box (owner answer 441a). Privacy page effective November 29, 2026 (unchanged date, same day).
  - **Research rules (#560):** other options are not evidence against the option asked about; an answer says what
    reading a study in full found (owner answer 422a, the approved words checked exactly); open requests search past
    the options already known (owner answer 424a). HRP 20.6.48, sha256 `c599319a6eee7df8…`; Universal unchanged.
  - **Lessons (#562):** the notice says why acceptance is due again (lessons #57); review-site retrieval failures are
    told apart from finding nothing (#64); the correction report's consent question and receipt reach the person
    (#67); #59 and #65 confirmed already fixed. The five lesson issues are closed in the lessons repository.
  - <a id="dev-account-settings"></a>**On the owner's account only:** the closing comparison's later form (`ASKRIGOR_CLOSING_COMPARISON=dev`), the
    full-protocol line in inspect results (`ASKRIGOR_FULL_PROTOCOL=dev`), and Gemini's `finalize_research` with signed
    run receipts (`ASKRIGOR_GEMINI_FINAL_CHECK=dev`): only his signed-in Gemini connection gets the 24,452-byte
    catalog; every other Gemini connection gets the frozen 23-tool list byte for byte. ChatGPT and Claude keep their
    35 tools: no app refresh. The owner removes and re-adds AskRigor in Gemini once to load the check.
- <a id="evidence-before-release"></a>**Evidence before release:** #530 replayed on 8 of the owner's saved answers (2 more points credited, 9 verdicts
  attributed to the AI, the note about 123 words longer; $0); the full-protocol line measured on GPT (preferred on 6 of
  9 questions by a blind judge that gave the same verdict with the order swapped; median time 4% longer); Gemini's
  receipt core reviewed by the coordinator (known limit: on the same account a run's receipts can be reused in another
  chat for 30 minutes).
- **Merge:** the five pull requests merged into `claude/release-442` (each head an ancestor), full gate 8,034 passed;
  release PR #563 merged 2026-11-29T16:32:02Z as `a062b10472360e4f76023c128ae3b0cbecc108e0` on `3a9fb988`; GitHub's
  checks passed. No migration.
- **Server:** image `sha256:7735116c931f9047604d96e58256e9b75d1f7e84e7d1bffdc38cd2f121252cb4`; stage A passed at 16:38:52
  UTC after a kit fix (it expected the settings files' fingerprints from before the morning release; the host had
  exactly what that release left, per its log); after a quiet window of 3,080 seconds, stage B 16:39:46 to 16:40:39
  (rollback copy, tag `rollback-pre-a062b1047236` = the previous image, the three switches added, service healthy on
  `a062b104` from 16:40:30). Stage C passed (switch probes for a dev and an ordinary account, three tool lists equal,
  promotion timer). The first acceptance stopped only on a stale count of setting names (104 expected; 107 found =
  exactly the three new switches, compared by name with the rollback copy, none removed); after that fix, stage C and
  acceptance reran and passed at 16:50:52; plugin receipt OK.
- **Connector probe** (the coordinator's Claude connector, 16:46 UTC): build `a062b104`; HRP 20.6.48 with the same
  SHA-256 as the merge's `protocols/HRP_Full.xml`; Universal 20.5.46; no stale-tool notice.
- **Site:** released from the same merge at 16:53:11 UTC; acceptance 16:54:46 (nine pages equal to the merge); the
  live privacy page shows "Effective November 29, 2026", "Names are not taken out." and the paper-number wording.
- **Rollback:** the kit's `rollback.sh` restores `6991fc52` and the previous settings from the rollback folder;
  `site-rollback.sh` restores the previous site.
