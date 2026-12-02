# The scout's correction keeps the rows it was given (owner promise P196)

Date: 2 Dec 2026. Branch `claude/scout-repair-preserves-rows-p196`, off `main` (not #614's branch).

## The problem

When Spark's first packet fails validation, the scout asks Gemini once, without search, for a corrected packet, and
accepted any corrected packet that validated. Nothing compared it with the first answer. Codex reproduced it on
2 Dec 2026 while reviewing draft AskRigor#614: a correction that fixed row 1's missing cell also turned row 2's
"no change" into "full relief", and the scout returned `complete`. Both paths had it: the one-call scout and the
background scout's REPAIR phase. On `main` since August.

## What changes

- One choke point, `attemptRepairedProviderPacket`, used by both paths: the corrected packet must pass the contract
  and `repairKeepsBasis`.
- `repairBasis` reads the first answer's compact rows and the validation issues:
  - a candidate row validation did not name comes back cell for cell (matched by digest, so in any order);
  - a row named in some cells (`candidates.N.<field>`, or a field its own schema refuses, or an old summary basis)
    may change only those cells; it may also be left out, or moved to title-only exactly as it was;
  - a row named whole (`candidate_rows.N…`, `candidates.N`, a repeated video ID) may change whole, but only under a
    video ID that row gave (its video_id cell, or the ID of an exact canonical watch URL in it);
  - no video ID the first answer didn't give; no valid row left out, unless an issue names the whole list (too
    many rows), and then kept rows still don't change;
  - title-only finds: an exact first-answer title-only row, a named candidate row moved there, or the title of a
    malformed title-only row. Added beyond the brief, because the correction prompt already forbids adding a video
    or title and a title-only find is looked up on YouTube like any other.
- A first answer that isn't JSON, has no `candidate_rows` list, or has more than 24 rows gets no correction: nothing
  could show what a correction kept, so the scout fails as an invalid packet right away and spends no second call.
- The background checkpoint gains an optional `repair_basis` holding only truncated SHA-256 digests (never Gemini's
  rows), so the REPAIR phase can check the correction. A REPAIR checkpoint saved before it still parses; its
  correction is refused. The largest basis fits the MCP continuation token (tested).
- A failed check fails the scout as `gemini_youtube_scout_invalid_packet`, as before.

## Not done

- How often a first answer is unreadable JSON (where the scout now fails instead of correcting) isn't measured; no
  live Gemini call was made (the scout runs on the owner's prepaid credit).
- search_gaps, research_target and seed suggestions aren't compared; the claims that matter live in the rows.

## Checks

- `tests/gemini-youtube-scout.test.ts`: ten new tests over both paths; eight of them fail with the check switched off.
- `tests/mcp-gemini-scout-continuation.test.ts`: the largest basis fits the token.
- Full gate under `flock /tmp/askrigor-verify.lock` with vitest `--maxWorkers=2`; Codex review.
- Release only on the owner's yes in chat.
