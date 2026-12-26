# W151 — continuation measurement inventory (other tools only)

Lengths are characters of the value the model must copy (not the enclosing JSON or its token count). The fixture values are to be read from GitHub's hosted deterministic verification, not a live provider request. The values were emitted by hosted runs 51969030138 and 51978536653. The latter validates the corrected synthetic scout checkpoint. The compressed carried-state length varied by two characters across those runs. A provider-supplied opaque cursor's longest real-world value is not known from a fixture; its accepted-input bound, where one exists, is shown separately. Repeated appearances of the same value in an output are not independent continuation values. No other tool is changed by W151.

| Tool/path | Value to return | Fixture characters / bytes | Code bound or format | If process-local state were forgotten |
|---|---|---:|---|---|
| survey_youtube_community | each search's pagination.next_cursor, same query/direction | 18 / 18 | 4,096 chars per provider cursor, up to six searches | The next page's position for each query; earlier findings remain, but restarting is a new search. |
| audit_youtube_community (multi-video) | each search's pagination.next_cursor, same query/direction | 18 / 18 | 4,096 per provider cursor; incomplete comment corpus does not emit a per-video checkpoint | Discovery page position, not an independently resumable corpus. |
| search_youtube | pagination.next_cursor, same query | 18 / 18 | 4,096 chars | Provider search page; can restart, not claim the pages are contiguous. |
| get_youtube_comments | no emitted continuation on a bounded partial result | 0 / 0 | Input accepts cursor up to 4,096 but output intentionally omits next_cursor | Nothing to forget on server. The AI cannot resume the partial corpus by copying a returned value. |
| search_youtube_comments | same as get_youtube_comments | 0 / 0 | same; query-bounded result is not a corpus | Same, plus query-specific coverage is still partial. |
| read_forum_thread (Reddit) | data.more (same as pagination.next_cursor), same thread URL | 2036 / 2036 | 1,000,000 chars; decoded cap 20 MB; includes pending pages/replies and all distinct already-read IDs | Deduplication and the cumulative count, not just the provider page. Existing signed state persists across restart with the same key; it has no expiry. |
| read_forum_thread (other forums) | data.next_page as next URL | ordinary URL; no fixed output cap | Direct page URL | Link to next page; may be re-found in page text; do not replace URLs with handles. |
| search_reddit_threads | after, same query and filters | 9 / 9 | 64,000 chars accepted from host | Provider search position; not comment counts. |
| extract_youtube_video_claims | continuation_token alone | 372 / 372 | 4,000 chars; 30 minutes | Background provider interaction, public video metadata, poll count and charged read seconds; dropping it can also lose the ability to delete abandoned interactions. |
| scout_gemini_youtube_candidates | continuation_token alone | 483 / 483 | 12,000 chars; 30 minutes | Target, provider interaction, executed searches, rediscovery leads, repair basis, budget and hold/settlement state. Dropping it has different cleanup consequences. |
| load_protocol MCP | next_page as page, same protocol/section | 1 / 1 | numeric page index | Nothing durable: protocol is read from the current edition and the page determines byte range. |
| load_protocol Action | next_cursor as cursor | 326 / 326 | 2,048 chars accepted, signed version/hash/offset, 1 hour | Which exact protocol revision and chunk offset, and expiry. Existing value can be checked after restart. |
| continue_open_full_text | document_handle returned by acquisition | 37 / 37 | 37 chars | Existing bounded in-memory index and delivered reading cursor; a restart forces a fresh acquisition. |
| get_youtube_transcript Action | Action handle | 37 / 37 | 37 chars | Selected language, snapshot hash and next expected index; restart requires a new read. |
| get_youtube_transcript underlying provider | next_cursor | 199 / 199 | Input 4,096; encodes video, language, snapshot hash and offset, not a growing list | Snapshot identity and exact offset; Action already shortens it, don't change. |
| finalize_research second round | round_token | 489 / 489 | 8,000 chars, 2 hours | Turn identity, round progress/stuck checks, prior pass, follow-up flag, comparison and research state; could unintentionally restart checks. |
| finalize_research second round | carry_forward as carried_state | 541–543 / 541–543 | 48,000 chars; signed conversation declarations, no fixed expiry | Earlier observations, retractions, decisions, leads, corrections and check continuity. Cross-conversation privacy and lifetime need a separate decision. |
| Gemini tool run | run token | 89 / 89 | up to 120 chars | Run identity/account/route binding and validity; receipts belong to that run. |
| search_pubmed | next_cursor | 19 / 19 | encoded retstart, max 9,999, much smaller than accepted 4,096-char input | Only record offset. |
| search_europe_pmc | next_cursor | 32 / 32 | 4,096-char input, provider response doesn't cap nextCursorMark in schema | Provider query position. |
| search_clinical_trials | next_cursor as page_token | 22 / 22 | 4,096-char input, opaque provider response | Provider query position. |
| search_pubmed/search_europe_pmc all_journals | OpenAlex next_cursor or askrigor-whole-search-from:n | 9 / 9 | 4,096-char provider-cursor input; local offset form at most 28 chars | Rank/order and page or small-search record offset. |
| Custom GPT per-video audit | Action continuation handle | 37 / 37 (format) | Existing bounded store, unchanged | Signed checkpoint, original expiry; restart may require a fresh audit. |

Other reviewed pagination: the controlled research Action routes accept next_cursor (up to 4,096 chars in their envelope), and the formal evidence routes' PubPeer and Epistemonikos provider pagination is bounded at 2,048 characters. These are not normal MCP audit continuations. A returned research receipt is evidence of a past operation, not a cursor to obtain another page; changing receipts is not in scope.

The two comment-reader rows have no next cursor by design: even when partial, no token is offered. This is a different limitation from a very long emitted token. No new continuation design is proposed here.

Tests: `tests/w151-continuation-measurements.test.ts` and `tests/fixtures/w151-continuation-reader.mjs`. The test logs only labels/lengths. The per-video W151 before/after test belongs to the subsequent audit work after #859 DONE.


## Per-video audit (900 invented comments)

Hosted run 51980106229, fixed-clock SDK fixture, normal full-token fallback versus the short handle. The final result is independently signed; the existing sequence claim changes, while its byte length is the same. All three unfinished results have exactly the same bytes after replacing the respective continuation value. The run measured the following; the updated assertion verifies the two final receipts and compares their claims apart from the existing sequence.

| Step / cumulative records | Value characters before → after | Structured bytes before → after | Serialized SDK result bytes before → after |
|---|---:|---:|---:|
| 1 / 298 | 17957 → 37 | 21464 → 3544 | 44314 → 8474 |
| 2 / 596 | 24613 → 37 | 28121 → 3545 | 57628 → 8476 |
| 3 / 894 | 25173 → 37 | 28677 → 3541 | 58738 → 8466 |
| 4 / 900 | none → none | 33958 → 33958 | 71793 → 71793 |

The SDK result includes the non-ChatGPT text mirror as well as structured data, so the full serialization is larger than either app's model-facing half. These are fixture measurements, not live model or provider tests.
