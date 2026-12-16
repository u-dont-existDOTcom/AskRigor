# Production release, 2026-12-02 (owner answer 460a: twelve reviewed drafts in one release; HRP 20.6.51, Universal 20.5.48)

<a id="first-look"></a>Status: **released** 2026-12-02 at 23:21 UTC (`RELEASE_OK 25f67252575f36b12d454731a7439f5aea25e0c4`); the public site at
23:22 UTC; the first look switched on for the owner's development account at 23:23 UTC (owner answer 461a).

- **Owner decision:** the owner typed "460a: one release" in the coordinator's chat at 2026-12-02 20:35 UTC: one
  release with the 12 finished drafts of question 460. For everyone: #580 and #616 (reading papers), #588 (the
  precaution paragraph he approved in answer 448), #605 (the collection rules of answers 455 3a and 458 1a 2a 3a 4a),
  #609 and #596 (two corrections to the final check), #607 (the homepage's Atlas link), #614 (Gemini finds the videos
  itself, answers 456 1a and 459 1a 2a) and #617 (the scout's correction, promise P196). Built and switched off, for
  his development accounts only: #574 (the evidence explorer), #584 (his own AI plans the research) and #613 (the
  first look, answer 457). Not in it: #602 and every other open draft.
- **Also carried, switched off, and not part of the owner's 460a:** #618, the Atlas research requests page. It was
  merged into main at 2026-12-02 21:26:52 UTC (`efecca0f860da656e0ce97808b70333d29d18d44`), outside this release,
  while the release branch was being built; a release is built from main, so it rides along. The page
  `/atlas/research-requests` and its link in the Atlas menu exist only while `ASKRIGOR_ATLAS_RESEARCH_REQUESTS` is
  exactly `enabled`; unset or with any other value the page answers 404 and the menu is as before. Its design note
  says to leave it off until the owner approves the page's wording. For this release its whole diff was read and its
  tests run; its wording was not reviewed here.
- **What changed for people:**
  - **Research rules, HRP 20.6.50 (#588):** `PrecautionaryAdviceTradeoff` in the quantitative risk audit, the
    paragraph the owner approved in answer 448, word for word. Advice that materially recommends a precaution is
    compared with waiting: how many of 100 people who act lack the suspected condition, what happens to them, what
    delay costs those who have it; time-critical instructions first. The plan step (RO4) and the model's own answer
    review point to it; three invented stress cases. The core and the six blocking checks are unchanged.
  - **Research rules, HRP 20.6.51 and Universal 20.5.48 (#605):** `CollectionStrategyAfterGaugingVolume` after
    `SourceBudget`: gauge how much relevant material exists before deciding what to search for and read; read all of
    it when that can be done; otherwise say how items were picked and about how much went unread; the specification's
    fields sort and weigh and never exclude. A prompt written for another tool carries the collection rules and names
    no option for an open request; the deep forum audit prompt gains an open form, a gauge, ceilings that are not
    quotas and commercial bias in its list. Universal says the same for any field, in `<sources>`. Five stress cases.
    No causes-first lane (458 4a). The always-loaded HRP core is unchanged at 39,983 bytes, 17 under its 40,000-byte
    page; the one approved sentence that would have split it stays out, as #605 records.
  - **Gemini (#614):** `search_youtube` takes a caller's whole candidate list in one call
    (`later_inputs.candidate_list`) and checks it against YouTube, with its own receipt kind
    (`youtube_candidate_check`), which earns no search credit. On Gemini, results say to prefer Gemini's own YouTube
    search and pass the list on. Spark's 13 treatment kinds as approved: `medication`, `exercise_or_training`,
    `behavioral_or_psychological` and `exposure_control` are new; `behavioral_environmental` is still read in older
    packets and records and never offered.
  - **The scout's correction (#617):** a correction made without search writes no text of its own. It may put back a
    row's video ID, address and summary basis, choose a valid distance or kind, trim spaces, write "not described" in
    an empty cell, move a row that names no video to the title-only finds, and leave out only what it can't fix that
    way. Expect more `gemini_youtube_scout_invalid_packet` failures; how many more is not measured.
  - **Reading papers (#580, #616):** Europe PMC reads index funding, both conflict-of-interest footnote spellings,
    back matter and the tables and figures a paper keeps in a floats-group; material past the limits is left out and
    reported instead of failing the read; an abstract with only funding or disclosure details stays "abstract only";
    full-text pages are budgeted in UTF-8 bytes, so a page of Chinese, Japanese or Korean text is no longer refused;
    PDF headings with an ampersand or spaced letters are recognized. A YouTube audit that can't repeat a fetch returns
    the comments it has; a Reddit thread counts as read in full only through a connected chain of receipts.
    AskRigor's own reviewer (development accounts) keeps a figure's status, group and date (rubric 2026-12-02.1).
  - **The final check (#609, #596):** a quotation that stood only in a full text no longer held comes back "not
    checked" instead of "found in the abstract"; the quick-answer comparison counts each paper once through the DOI,
    PMID and PMCID its receipts tie together, so two papers that share a publisher's page are no longer one. With the
    closing comparison off, the audit count in the note changes for such papers too. No wording changes.
  - **The site (#607):** the homepage's menu links to the Atlas.
  - <a id="switched-off"></a>**Switched off:** the evidence explorer (`ASKRIGOR_EVIDENCE_EXPLORER`, development accounts, not Gemini); the
    own-AI planner trial (`ASKRIGOR_OWN_AI_PLANNER=trial` and a development account's own test window); the first look
    (`ASKRIGOR_FIRST_LOOK=enabled`, development accounts). Unset, each leaves every result as before.
- **Protocol numbers:** assigned at merge, in merge order (decided 2 Dec 2026; `docs/design-decisions.md`). #588 was
  drafted as HRP 20.6.52 and merged first, so it is 20.6.50; #605 was drafted as HRP 20.6.55 and Universal 20.5.50 and
  is 20.6.51 and 20.5.48. All three are dated 2026-12-02. In the XML only the Protocol element's version and
  revisionDate and each new revision entry's version differ from the reviewed drafts. Checked: HRP 20.6.49's bytes
  plus #588's 7 recorded edits give 20.6.50; 20.6.50's bytes plus #605's 13 recorded edits give 20.6.51; Universal
  20.5.47's bytes plus its 4 edits give 20.5.48; each rewind gives the earlier bytes back. Review note 2 on #588
  (moving its Activation sentence forward so the section index shows it) is not applied: the words stay as reviewed.
- **Tool lists:** ChatGPT (`/mcp`) and Claude (`/mcp/claude`) keep their 35 tools byte for byte: no refresh.
  Gemini's list changes as #614 changed it and in no other way (`candidate_list` published on `search_youtube`; the
  catalog is 24,484 bytes of 24,500): **the owner removes AskRigor in Gemini's settings and adds it again once.**
- **Settings and data:** three new switches from the twelve, all off when unset (above), and #618's
  `ASKRIGOR_ATLAS_RESEARCH_REQUESTS`, off unless `enabled`. No migration. The privacy data map carries
  #614's and #617's changes, its planning-call row names the first-look lane, and #618 adds a row for its page's
  email link. The public privacy page is unchanged.
- **How the branch was built:** `claude/release-460-20261202` from main `bc194af210336687f06785a5141e4d410aec22cc`.
  Merged in this order, each at its pull request's head (for the seven GPT drafts, the head its review names): #580 `2e956381`, #616 `926f5bd2`, #588 `ed4baf81`, #605
  `d5d8cc38`, #609 `3bed438e`, #574 `16bf6a54`, #596 `11699f84`, #607 `7046dc06`, #584 `1b8fa0ee` (squashed, as its
  review asked: two early commits name private folders), #613 `6bc62b31`, #614 `a7172d25`, #617 `a75c04a4`.
  Then main, which had moved to `efecca0f` (#618), was merged in without conflict.
  - **#588:** 8 files of version pins conflicted, main having moved to Universal 20.5.47; main's Universal values and
    the draft's HRP values kept.
  - **#605:** 41 files, 37 of them version pins on lines both protocol drafts had changed; `HRP_Full.xml` keeps both
    new revision entries, newest first; the rewind helpers form one chain (20.6.51, 20.6.50, 20.6.49, 20.6.48).
  - **#574 with #609:** one function, `lookUpQuotes`. #609's lookup is kept (the finder is cached by the text
    selected); #574's observation hook is fed from that selection.
  - **#574 with #596:** no textual conflict. #574's test of two papers on a shared landing page pinned the note as
    main wrote it; it now expects #596's count, and still compares everything else with the pull request's base.
  - **#613 with #584:** 3 files. Both switches kept; a registration takes #584's trial arm and #613's first-look
    switch; the result starts with #613's text C and goes on with #584's step. Git also placed #613's first-look guard
    in a function #584 had split off, where it could not compile; the function is now told whether the plan was made
    with the first-look rule, so a caller's plan never becomes a first look. Neither draft ran with the other's
    switch on; one new test pins what both on give.
  - **#617 with #614:** no textual conflict, three failures. A duplicate import. #614 sends Spark's retired kind to
    the correction while #617 let a correction choose a kind only where the first answer's was invalid and read the
    retired kind as valid, so no correction could pass: in the correction check the retired kind is now a wrong kind.
    One of #614's fixtures gets a fourth video, as #617 needs three finds a correction could keep. One new test.
- **Checks before the merge:** on PR #621's head `b24be57f` all seven hosted checks passed by name: Deterministic verification (430 test files and 8,330 tests passed, 9 skipped; the PostgreSQL acceptance and pilot; the Community Forum acceptance), workflow-policy, CodeQL and the four Analyze jobs. Locally, 217 test files that the release changes or that reference conflict-touched code, then the 21 Atlas page files after main moved, one worker.
- **Merge:** PR #621 merged at 21:50 UTC as merge commit `25f67252575f36b12d454731a7439f5aea25e0c4` (its tree equals the checked head's); main was `efecca0f` (#618).
- <a id="server"></a>**Server:** production was not on `bc194af2` but on `efecca0f` (image `sha256:939a81592cf8902c093c753f27762255c503d83fe051b72c884c7abb04618e29`): #618 was merged at 21:26 UTC and deployed at 21:36 UTC outside this release, with `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled` in `runtime.env`. The kit's preflight stopped on that setting, then on a busy server, then on the promotion selector's drift, each time changing nothing; the kit was rebound to `efecca0f` as its old build. The owner, chat, about 22:55 UTC: "yes publish research requests page", so the release accepts exactly that value. Preflight passed at 23:20 UTC after a quiet-window wait; apply: `ROLLBACK_READY /opt/askrigor/rollbacks/pre-25f67252575f36b12d454731a7439f5aea25e0c4`, `HTTP_OK` (loopback and public Caddy), `PROMOTION_ONESHOT_OK` (no pending promotion), `PROMOTION_TIMER_OK` (next 23:25:08 UTC), `HTTP_OK`, `RELEASE_OK`. Settings after: `ASKRIGOR_EVIDENCE_EXPLORER` and `ASKRIGOR_OWN_AI_PLANNER` unset (off); `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled` (the owner's word); `ASKRIGOR_FIRST_LOOK=enabled` added at 23:23 UTC after `RELEASE_OK` (owner answer 461a in the same chat; it holds only for development accounts), research-mcp recreated on the same image and healthy, the prior `runtime.env` kept in `/opt/askrigor/rollbacks/first-look-461a-20261202T232336Z`. The kit's offline in-image probe: 18/18 `IN_IMAGE_PROBE_OK`.
- **Connector probe:** `get_protocol_manifest` from the Claude connector with its tool list `ad0494d60fd2376b`: running HRP
  20.6.51 (`bf035851…`), Universal 20.5.48, build `25f67252`, sign-in accepted, research ready, no stale-tool notice. A
  read-only `inspect` on the owner's account now opens with the first look's urgent-care line.
- **Plugin:** public catalog receipt `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `0d6016087ee4bc5a`, unchanged; `/mcp/claude` 35 tools, `ad0494d60fd2376b`, unchanged; `/mcp/gemini` 24 tools, `7e990710e274f073` (was `7c8e18b7f550030a`: #614's caller list), so the owner refreshes AskRigor once in Gemini; the Action schema checked. The plugin package is unchanged (`856dd2f9…`) and the installed source and Codex cache read back current.
- **Site:** public-site release `25f67252` installed at 23:22 UTC, `SITE_ACCEPTANCE_OK`: the homepage links to the Atlas and the roadmap has its 2 December entry. Also published, because the site goes out whole: #576's ChatGPT guidance on `/add` and `/how-to-research` and the roadmap entries of 29 November to 1 December, merged earlier and never published. `/atlas/research-requests` answers 200, as the owner chose.
- **Rollback:** `python3 run-release-mode.py rollback` in the kit (`/home/joel/askrigor-releases/20261202-460a`) returns the server to `efecca0f`; `site-install-host.sh rollback` returns the site to `b5695c3f`; the first look goes off with `ASKRIGOR_FIRST_LOOK=off` (or the kept `runtime.env`) and a recreate of research-mcp.

## Artifact identity

| Artifact | Exact value |
| --- | --- |
| HRP | 20.6.51; revision 2026-12-02; 694,381 bytes |
| HRP SHA-256 | `bf035851ef87b0de24293c78836605696c3fbe7982286e2fb4ccbcb262034463` |
| HRP 20.6.50, the step between | SHA-256 `b46f7a81ffa52bdabac44fdc050a0eea32f50c4851d2d2075648b47b7a802bf3` |
| Universal | 20.5.48; revision 2026-12-02; 218,402 bytes |
| Universal SHA-256 | `0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654` |
| HRP core (always loaded) | 39,983 bytes on one page of 40,000 |
| Merge commit | `25f67252575f36b12d454731a7439f5aea25e0c4` |
| Deployed image | `sha256:9599bea45b595dee9eeb2bcfe6d7d55e28dce81dba2228382b9ab38e4c179afb` |
