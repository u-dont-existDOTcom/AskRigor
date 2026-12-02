# The scout's correction keeps the rows it was given (owner promise P196)

Date: 2 Dec 2026. Branch `claude/scout-repair-preserves-rows-p196`, off `main` (not #614's branch). Draft #617.

## The problem

When Spark's first packet fails validation, the scout asks Gemini once, without search, for a corrected packet, and
accepted any corrected packet that validated. Nothing compared it with the first answer. Codex reproduced it on
2 Dec 2026 while reviewing draft AskRigor#614: a correction that fixed row 1's missing cell also turned row 2's
"no change" into "full relief", and the scout returned `complete`. Both paths had it: the one-call scout and the
background scout's REPAIR phase. On `main` since August.

## How the rule changed in review

1. First build: a correction may change what the validation issues' paths name. Codex round 1 broke it four ways,
   one class: the paths depend on the schema version and stop at an object's first error, and "some first-answer row
   fits" let one row license two.
2. Second build: each cell checked on its own; a cell the first answer got wrong may change. Codex round 2: a row
   missing a cell could have its claim rewritten (the brief's "may change whole"), and title-only finds could vanish.
3. Third build: wrong-shape rows locked in place, title-only finds required and ordered. Codex round 3 found the
   same class again: an over-long claim counted as wrong, so it could be replaced; a shifted row passed cell by cell;
   reordering changed which titles the lookup searches; one row over a limit waived all coverage.

The class: licensing changes by "what the first answer got wrong" lets a no-search correction write text. So the rule
is now about what a correction may write, not about what was wrong.

4. Codex round 4 on that rule: a fixable duplicate (needing a URL, basis or trim) counted as "right" and beat a row
   valid as written; a row of 10 cells had no summary anchor; fixable finds could be dropped; trims were refused when
   the padded text already passed; the URL cell's bare ID outranked a link; search_gaps, research_target and
   diagnosis_status carried new text. All narrowed below.
5. Codex round 5 defeated positional recovery of a wrong-shape row a fourth time (a cell inserted to put the summary
   basis back in place). So a row of the wrong shape is no longer recovered at all: it must be left out. Also: a
   padded kind could be re-chosen, an ID-less row could be dropped or counted three times, a near-copy search could
   join the ledger, and a first answer too large to return whole could never be corrected.
6. Codex round 6 found no claim rewrite. It found edges, now closed: repeated top-level JSON keys could hide a list
   from the check; a blank search gap made a faithful correction impossible; the size estimate could misjudge; a
   padded search passed the ledger check; a first answer longer than the prompt sends could be "kept" unseen; a
   correction was asked for when fewer than three finds could stay.
7. Codex round 7 again found no claim rewrite. Closed: the size check now measures UTF-8 bytes, the smallest gaps a
   list may keep, and every required search purpose; a correction's added outer spaces no longer go on (the scout
   returns the checked, trimmed text). Declined: the executed-search receipts are trimmed by design and the prompt
   sends exactly that text, so a correction returning the receipt is right; when the search receipts don't match and
   the first answer also can't be corrected, the receipt mismatch is reported, which is also true.

## The contract now

A no-search correction writes no text of its own. It may:
- put back a row's video ID, canonical URL and summary basis, from the one video the row names (its video_id cell
  when valid, else a YouTube link in its URL cell, else in its first cell, read by `parseYoutubeVideoId`);
- choose a valid target distance or kind where the first answer's is invalid (the 459 comparison sends wrong kinds
  to the correction step);
- trim outer spaces from a text cell;
- write exactly "not described" in an empty or missing program, population/stage, outcome or why_surfaced cell;
- move a row that names no video to title_only_rows as [title, channel, why_surfaced] (it must, once per
  title-lookup key);
- leave out only what it can't fix this way: first-answer order stays, and every find it can fix comes back, except
  only as many as a list over the contract's limit (16 candidates, 6 title-only, 8 search gaps) must lose;
- keep the search gaps as they are (trimmed), and copy the request's research target and diagnosis status (one
  target throughout: the prompt, the size check and the acceptance check use the request's, after Codex's eighth
  review).

A candidate row without exactly 12 cells, or a title-only row without exactly 3, can't come back: which cell went
missing or was added can't be known (the brief let such a row "change whole"; Codex's rounds 2 to 5 showed every way
of reading it back could put a program in the claim). Per video, the row valid as written comes back, else the first
that can be fixed, at the place of any of that video's rows. Per title-lookup key (the lookup's own
`youtubeTitleLookupKey`, now shared), one find: valid as written, else the first that can be fixed. Comparisons
ignore outer spaces, kinds included (a padded kind is kept, not re-chosen). A row's video comes from its video_id
cell, else a link (not a bare ID) in its URL cell, else a link in its first cell. The corrected search ledger is the
executed searches word for word, spaces included. No correction is asked for, and the error says why, when the first
answer repeats a top-level key, is longer than the prompt sends, has more than 24 candidate rows, 12 title-only rows
or 16 search gaps, has fewer than three finds a correction could keep, or when even its smallest faithful return
(the request's target, the smallest rows a list over its limit may keep) would pass the packet's byte limit. The
correction prompt says all of this.

Also:
- No correction is asked for when the rows can't be read (not JSON, no `candidate_rows` list, more than 24 rows) or
  fewer than eight searches ran. On the background path the correction checkpoint is validated before the first
  interaction is deleted and the correction started.
- The background checkpoint gains an optional `repair_basis`: ordered fixed-length records of 96-bit SHA-256 digests,
  never Gemini's rows. A REPAIR checkpoint saved before it still parses; its correction is refused. The largest basis
  fits the MCP continuation token beside 18 long distinct searches (tested).
- Usage in a correction checkpoint is only token totals and one Google Search count, applied whenever a checkpoint
  is parsed, so a held or resumed older checkpoint carries no text into its next token (Codex: pre-existing).
- The MCP tool's too-large token is a typed error; the tool deletes the stored interaction and says whether that
  worked. No retry handle is kept when deletion fails (rare on rare); Google's own retention applies.
- A failed check fails the scout as `gemini_youtube_scout_invalid_packet`, as before.

## Declined from Codex's review

- Candidate rows written as objects, or a packet missing `candidate_rows`: Gemini's response schema requires the key
  and arrays of strings, so constrained decoding doesn't produce them; such a first answer gets no correction.

## Not done

- The MCP tool's error shows `gemini_youtube_scout_invalid_packet` without the no-correction reason: the controller
  carries only the code (Codex's sixth review, P3). The reason is in the scout's own envelope message; surfacing it
  through the controller is a follow-up.
- How often a first answer is unreadable, or a correction now refused, isn't measured: no live Gemini call was made
  (the scout runs on the owner's prepaid credit).
- search_gaps, research_target and seed suggestions aren't compared; the claims live in the rows.

## Checks

- `tests/gemini-youtube-scout.test.ts`: both paths, Codex's reproduction and each finding of its three rounds; the
  background test resumes from a signed, decoded token. Switching the check off fails 20 tests (before round 4's
  additions); switching off the coverage count fails its own.
- `tests/mcp-gemini-scout-continuation.test.ts`: the largest basis fits the token; an oversized state is deleted, and
  the result says whether deletion worked.
- `tests/gemini-scout-settlement.test.ts`: the refused-correction billing case has a first answer that gets one.
- Two older scout tests now break a row with an empty why_surfaced, which the correction fills with "not described",
  instead of removing a cell (a row of the wrong shape can now only be left out).
- Full gate under `flock /tmp/askrigor-verify.lock` with vitest `--maxWorkers=2`; Codex review rounds.
- Release only on the owner's yes in chat.
