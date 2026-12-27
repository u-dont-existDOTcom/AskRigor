# W208: full-text acquisition, old and new replies

The 45-second server target is provisional; ChatGPT's own deadline is unknown. 40 seconds ends retrieval; when access could permit the configured library, public retrieval stops at 25 seconds. A PDF must have at least eight seconds left before extraction starts. The existing page/byte limits remain. No new PDF worker, no PMC HTML retrieval, no new tool input or output fields.

| Old | New |
| --- | --- |
| acquire open full text completed. | Full text found / Full text not delivered / No full text admitted, according to the actual outcome. |
| The primary open-access routes ended without an admitted copy. | On a deadline: This call reached its time budget before a full text was verified. The search did not finish. Route times: [attempted routes, milliseconds]; Not started: [eligible routes only]. |
| No indication a file arrived too late for extraction. | A file was found but was not read in time. |
| PMC page guidance only for HTTP 429 or 5xx. | Also guide the client to the known PMC page if XML is missing or slow. Do not send a server request to that page. |
| Try the acquisition again after a minute for any failed route. | Retry after a minute only for a passing failure (time, busy, 429, 5xx). With a known PMC page not delivered, read it in the client and pass public text as candidate_texts. Clear refusal/miss: no repeat advice. |
| A slow guessed PDF or sibling could block supplied text. | Bound metadata, try supplied copies before guessed PDFs, stop siblings when a verified copy is admitted; retain the actual manuscript version, not the published version. |

Diagnostics use access_boundary and the existing discovery_attempts. Completed leads and actual route-failure receipts retain their existing distinction. A deadline is not a completed search. Library access continues to be account/public-basis gated; no library attempt or skipped library route for an account with no access. No live provider tests. The tests inject slow lookups, candidate URLs, returned files and a stalled asynchronous extractor; this is not evidence that synchronous PDF.js work can be preempted. If CPU parsing blocks the event loop, timers cannot interrupt it and the 45-second target may be missed. No separate worker was added, per review. Network delivery itself is not guaranteed.
