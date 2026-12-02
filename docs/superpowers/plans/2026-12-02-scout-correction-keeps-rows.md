# The scout's correction keeps the rows it was given (owner promise P196)

Date: 2 Dec 2026. Branch `claude/scout-repair-preserves-rows-p196`, off `main` (not #614's branch). Draft #617.

## The problem

When Spark's first packet fails validation, the scout asks Gemini once, without search, for a corrected packet, and
accepted any corrected packet that validated. Nothing compared it with the first answer. Codex reproduced it on
2 Dec 2026 while reviewing draft AskRigor#614: a correction that fixed row 1's missing cell also turned row 2's
"no change" into "full relief", and the scout returned `complete`. Both paths had it: the one-call scout and the
background scout's REPAIR phase. On `main` since August.

## First build, and why it changed

The first build read what a correction may change from the validation issues' paths (`candidates.N.<field>` opens a
cell, `candidate_rows.N…` the row) and accepted a corrected row when some first-answer row fitted it. Codex's first
review found four ways through, all one class: the paths depend on which schema version validated and stop at an
object's first error (a `1.0` header opened every row), "some row fits" let one malformed row license two videos or
one title-only find count three times, and a repeated video ID made a valid row changeable. So the mechanism changed
rather than gaining exceptions.

## What it does now

- One choke point, `attemptRepairedProviderPacket`, used by both paths: the corrected packet must pass the contract
  and `repairKeepsBasis`.
- `repairBasis` reads the first answer alone. Each cell is checked on its own against the version 2.0 candidate
  rules (`geminiYoutubeCandidateInvalidFields`), plus the canonical URL against the row's video and the current
  summary basis. A row's video is its `video_id` cell when that is a valid ID, else the ID of an exact canonical
  watch URL in its first two cells: one video per row.
  - Per video, the first fully valid row is kept: a correction that returns the video returns that row exactly, and
    leaves it out only when the first answer had more rows than the contract allows.
  - Without a valid row, each row with the video may change only the cells it got wrong.
  - A row of the wrong shape keeps every cell where it stands: only missing trailing cells may be added, and an
    invalid video, URL or summary basis fixed. The brief let such a row change whole; Codex's second review showed
    that let a correction rewrite the claim of a row missing only its last cell, so the readable cells stay locked.
    A cell missing in the middle moves the rest, so that row can only be left out.
  - No video the first answer didn't give.
  - Title-only finds: first-answer finds (title-only rows, then exact rows without a usable video ID) in their
    first-answer order, none twice, title and channel unchanged; only a missing or invalid why_surfaced may change.
    Every fully valid title-only row comes back unless the list was too long. Order matters because the title
    lookup searches the first titles and keeps the first row per title and channel.
- No correction is asked for when the rows can't be read (not JSON, no `candidate_rows` list, more than 24 rows) or
  fewer than eight searches ran (no packet could reconcile). On the background path the correction checkpoint is
  validated before the first interaction is deleted and the correction started, so a search receipt over its bound
  can't strand a correction (Codex, pre-existing).
- The background checkpoint gains an optional `repair_basis`: fixed-length records of 96-bit SHA-256 digests with
  cell masks, never Gemini's rows. A REPAIR checkpoint saved before it still parses; its correction is refused.
  The largest basis fits the MCP continuation token beside 18 long distinct searches (tested); a scout whose state
  no longer fits a token has its stored interaction deleted and ends `gemini_scout_continuation_too_large`.
- The correction checkpoint keeps only the token totals and one Google Search count from Google's usage report
  (Codex: free text rode along in usage fields, and a long counter list could not be checkpointed; pre-existing).
- The MCP tool's too-large token is a typed error; the tool deletes the stored interaction and says whether that
  worked. No retry handle is kept when deletion fails (rare on top of rare); Google's own retention applies.
- A failed check fails the scout as `gemini_youtube_scout_invalid_packet`, as before.

## Declined from Codex's review

- Candidate rows written as objects, or a packet missing `candidate_rows`: Gemini's response schema requires the key
  and arrays of strings, so constrained decoding doesn't produce them; such a first answer gets no correction.

## Not done

- How often a first answer is unreadable, or a correction now refused, isn't measured: no live Gemini call was made
  (the scout runs on the owner's prepaid credit).
- search_gaps, research_target and seed suggestions aren't compared; the claims live in the rows.

## Checks

- `tests/gemini-youtube-scout.test.ts`: both paths, Codex's reproduction and each finding of its two rounds; the
  background test resumes from a signed, decoded token. Switching off the check fails 12 tests; switching off the
  wrong-shape lock or the title-only order each fails its own test.
- `tests/mcp-gemini-scout-continuation.test.ts`: the largest basis fits the token; an oversized state is deleted.
- `tests/gemini-scout-settlement.test.ts`: the refused-correction billing case now has a first answer that gets one.
- Full gate under `flock /tmp/askrigor-verify.lock` with vitest `--maxWorkers=2`; Codex review rounds.
- Release only on the owner's yes in chat.
