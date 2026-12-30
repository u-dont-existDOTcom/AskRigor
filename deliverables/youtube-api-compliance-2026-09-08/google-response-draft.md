# Response to Google YouTube API Services compliance review

Hello YouTube API Services Team,

Thank you for the opportunity to clarify AskRigor's architecture and complete
the review items.

## III.D.1c — Google Cloud project numbers

The complete Google Cloud project-number set associated with AskRigor's
YouTube API Services access is:

- `927421077304` — the sole project currently used by AskRigor; and
- `1000928389599` — a historical project whose AskRigor API key was retired and
  deleted on September 8, 2026. It had no traffic from September 1 through
  September 8, 2026.

AskRigor does not currently use any project other than `927421077304` for
YouTube API Services. The active key is restricted to AskRigor's production IP
address and to YouTube Data API v3.

## III.A.2d — Privacy Policy

We have verified and expanded AskRigor's Privacy Notice at
https://askrigor.com/privacy.

It now describes the API-visible public YouTube data AskRigor can process,
including video IDs, titles, descriptions, channel IDs and titles, publication
times, durations, tags, live/privacy/embeddability status, API-visible counts,
comment and reply IDs, parent/top-level IDs, public author channel IDs and
optional display names, comment/reply text, timestamps, like/reply counts, and
pagination state. It explains that these public data are used for read-only
research discovery, identity/metadata validation, public-discussion retrieval,
coverage accounting, and source-linked output. It also gives the exact
transient and persistent handling, expiry, refresh, deletion, logging, and
backup behavior summarized below.

## III.A.2h — Authorized Data and revocation

AskRigor does not request OAuth 2.0 authorization from YouTube users and does
not access Authorized Data associated with a user's YouTube account. AskRigor
accesses API-visible public YouTube data using a server-side application API
key. It does not direct users to a Google consent screen, request YouTube OAuth
scopes, receive user access or refresh tokens, or link a Google account.

Accordingly, AskRigor does not create a Google/YouTube authorization grant for
an end user to revoke. We clarified this architecture in the Privacy Notice and
linked to Google Account connections for general information while making clear
that using AskRigor does not create such a connection. If a particular AskRigor
request has been classified as Authorized Data, please identify the applicable
API endpoint or OAuth scope so that we can reconcile that classification.

## III.E.4a–4g — Storage, refresh, update, and deletion

AskRigor's behavior is as follows:

1. Each new YouTube search, video-metadata lookup, comment retrieval, or reply
   retrieval reads the current API-visible data from YouTube. AskRigor does
   not operate a background-synchronized YouTube mirror or durable raw-comment
   corpus. Display-page reads and replays of a raw comment retrieval read the
   same temporary snapshot; they do not contact YouTube. A subsequent provider
   cursor starts a fresh read.
2. Raw provider responses remain request-local. The existing audit and
   transcript continuations have their separately described one-hour limits.
   Both the direct comment reader and direct comment search replace author
   display names and author channel IDs with author numbers within each
   retrieval before returning records. The number for an unknown channel
   identifies the comment, and numbers start again with each new retrieval.
   Names in comment text remain, and the text and public comment IDs may reveal
   identity. The full legacy Action audit is separate and unchanged.
   For direct comment and reply result pagination, a separate process-memory
   snapshot temporarily retains the numbered public records,
   coverage/accounting fields, cursor and receipt where issued; it is tied to
   the signed-in account or a keyed fingerprint of the signed-out caller's
   network address. Nonempty snapshots that fit the storage limits expire ten
   minutes after storage, are removed on expiry, capacity eviction or restart,
   and have no durable file, log or backup. The map holds at most 32 entries,
   two per account or address-fingerprint bucket (a shared bucket if address
   is unavailable), with 96 MiB of charged bytes per process; the new
   retrieval soft target is 4 MiB, completing the current provider page, with
   an absolute 72 MiB stored-entry ceiling. Replays do not renew the expiry.
   AskRigor does not silently retrieve again after expiry or restart. If its
   signed display-page cursor can still be verified, the app may explicitly
   start a new retrieval from the original provider starting cursor.
3. During an active controlled research session, a bounded process-memory cache
   may temporarily hold exact public caption segments and comment/reply text and
   IDs after author display names and author channel IDs are removed. It is
   limited to 100 entries and 64 MiB, expires after 72 hours without use and no
   later than seven days after creation, is swept within one hour after expiry,
   and is released immediately after successful report finalization. Capacity
   eviction or application restart also discards it.
4. The encrypted research-session checkpoint may retain public video/channel
   identifiers and titles, publication times, retrieval/coverage state, counts,
   hashes, bounded non-identifying findings, and opaque continuation handles.
   It does not store raw comment or reply text, commenter display names or
   channel IDs, raw YouTube response bodies, credentials, or raw provider
   pagination tokens. Checkpoints expire after 72 hours without use and no
   later than seven days after creation. They are removed during access,
   inventory, and service startup and by an hourly expiry sweep.
5. If temporary exact material expires while a session remains eligible,
   AskRigor fetches it again from YouTube and requires the new coverage receipts
   to match before use. It does not silently reuse stale raw data.
   The raw-comment display snapshot does not use that automatic reacquisition
   path. If its signed cursor can still be verified, AskRigor reports the
   unavailable snapshot and tells the app to restart from the original
   provider starting cursor, pointing to the earlier page if needed. Otherwise
   it reports the cursor invalid without starting a new retrieval.
6. AskRigor has no configured backup for its checkpoint directory or process
   caches. Its formal living-evidence database cannot represent raw
   YouTube/community content and has no automatic off-host backup. AskRigor's
   routine application and reverse-proxy logs do not contain YouTube queries,
   URLs, identifiers, comment text, request or response bodies, provider bodies,
   or credentials. The account's full call log and research record, when
   enabled, keep AI-authored search words; the research record also keeps the
   AI's research notes. Structured YouTube IDs, addresses, page markers and
   receipts are kept as account-specific fingerprints instead of original
   values; an address or ID in the AI's search words or notes remains in
   that text. Neither log keeps what YouTube returned to a YouTube tool.
   Earlier daily research-record copies can retain original values for up to
   14 days when daily copies succeed; a failed copy can extend that time.
7. A user may request earlier deletion of an AskRigor-controlled encrypted
   checkpoint by contacting joel@askrigor.com with the opaque research session
   ID. No Google/YouTube authorization revocation is needed because AskRigor
   creates no user authorization grant. Google, the connected client, and
   infrastructure providers apply their separately controlled retention
   policies.

We also verified the active production architecture with read-only requests to
`search.list`, `videos.list`, `commentThreads.list`, and `comments.list`. All
four returned successfully using the server-side project key without a user
OAuth flow.

## Screencast

The English-language screencast demonstrates public-video discovery, metadata
validation, public top-level comments, replies, and AskRigor's resulting
ChatGPT output:

[INSERT ENGLISH-LANGUAGE SCREENCAST URL]

Public links:

- Privacy Notice: https://askrigor.com/privacy
- Terms of Use: https://askrigor.com/terms
- Support: https://askrigor.com/support

Best regards,

Joel

AskRigor

joel@askrigor.com
