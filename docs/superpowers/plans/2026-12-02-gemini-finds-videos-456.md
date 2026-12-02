# Gemini finds the videos itself; a caller's candidate list (owner answer 456 1a 2a)

Decided 2 Dec 2026 (owner answer 456 1a 2a). Branch `claude/gemini-finds-videos-456`, draft PR 614. The release needs
the owner's yes in chat.

## Steps

1. [x] Share the scout's identity check (`checkYoutubeCandidateIdentities`, packages/sources) so a caller's list and
   the scout's packet are checked by one function.
2. [x] `search_youtube` later input `candidate_list` (`apps/research-mcp/src/caller-candidate-list.ts`): Spark's packet
   form, objects or rows; IDs checked, title-only finds and IDs YouTube doesn't have looked up by exact title (4 a
   call); result in a search result's form; its own receipt kind `youtube_candidate_check` (no search round). No `/mcp` or `/mcp/claude` tool list
   change.
3. [x] Gemini-surface guidance in `search_youtube` and survey results (`GEMINI_OWN_YOUTUBE_SEARCH`); the community
   reminder on Gemini names no scout.
4. [x] Docs: design decision, privacy data map.
5. [x] Gemini's catalog publishes `candidate_list` on `search_youtube` (its own commit, revertible alone): one refresh
   in Gemini; ships only on the owner's yes. The catalog was at its byte floor: the input publishes only the fields
   AskRigor needs, and product names' length hint moves to the runtime check.
6. [x] Second-model red team of the Gemini guidance and of 2a's kind list (Codex: accept with changes, all taken).
   [x] Codex code review, round 1: fix first (the list was signed as a search round); fixed by its own receipt kind
   `youtube_candidate_check` and the other findings. [x] Rounds 2 and 3: the same class in Gemini's slim check and the
   order check, then narrower points; fixed (one declined by design: a Gemini list that found videos is Gemini's
   discovery).
7. [x] Full gate (typecheck, vitest `--maxWorkers=2`, build, under `flock /tmp/askrigor-verify.lock`): passes at
   db918e0f, 8,134 tests; CI green there.
8. [x] 2a: the exact list went to the owner as question 459 (owner page and Inbox), with whether the Gemini part ships.
9. [ ] On the owner's 459 answer: 1a changes `geminiYoutubeInterventionFamilySchema` (`behavioral_environmental` still
   accepted, not offered) and Spark's SKILL.md and prompt, then a free agy run of the 2 Dec test videos through the new
   kinds, shown to him before release; 2b reverts 5505e8ce. Release only on his yes in chat.

## Recovery

The runner's 454a session uses `ASKRIGOR_RUN_SCOUT_PACKET=search_youtube:candidate_list` once this is live. The 2a
draft and its red team: owner-pages `askrigor/three-ais/treatment-kinds-456-2a.md`.
