# AskRigor v0 data map and privacy review

Status at 2026-09-01: this remains the detailed engineering inventory.
The live August 12, 2026 notice at release `f928b95e29cd` was the pre-lesson privacy notice.
The August 13, 2026 lesson notice is live and was reverified before the lesson Action was enabled.
The August 30 publisher-identity notice is deployed from merge
`4d4bd43303045223394480b13153e7ae3b9149bd` and states that AskRigor is a
product operated by Mayan Roots LLC. Its public privacy-notice effective date is
August 30, 2026. This identity clarification changes no processing, collection,
retention, recipient, or access boundary in this data map.

The August 31 release candidate adds an accurate public notice for the public
evidence-gap form. Active drafts/submissions currently have no automatic
expiration and remain in the private VPS database until withdrawal or operator
deletion. There is no automatic off-host backup. Withdrawal removes active
content and leaves a no-content row; PostgreSQL write-ahead/storage remnants
age out through ordinary maintenance. The participant browser stores the case
ID and recovery key in local storage; the server stores only the key hash.

An individually fetched ClinicalTrials.gov registration has a signed reading
receipt containing its public NCT identifier and the ordinary receipt metadata;
the receipt contains no registration body, user content, or new stored record.

The September 1 release candidate adds reciprocal connected research access.
Free use requires an explicit versioned agreement permitting eligible
deidentified structured formal-research progress to enter a private proposal
review path. Paid private use contributes nothing and activates only for an
already verified entitlement. The proposal path excludes raw chat/prompts,
identity and contact data, private health narratives, uploads, raw source and
provider bodies, credentials, and all community/YouTube content. It is not an
automatic evidence-authority path.
The existing owner-only contribution review tool returns large exact proposal
views in byte-indexed, digest-bound pages through read-only status calls; each
page rechecks the existing reviewer authorization. Paging adds no storage,
new data class, contributor access, or decision authority.

Since 2026-10-01 (opened at 20:19 UTC; `docs/audits/2026-10-01-pr246-production-release.md`), a findings library serves
free contributor mode (owner decisions Q9 to Q11): when `finalize_research`
checks a free contributor's answer, the server saves that answer's checked
findings card to a private GitHub review queue; a paid-private answer offers the
save, and its card is saved only after the user says yes to that save. It moves
the free contributor notice to a second version that says so. A card whose
findings the AI declares personal only is neither saved nor offered (owner
answer 156a, 2026-10-22). The notice's fourth version (owner answer 171,
2026-10-25; approved, built, not yet released) says free cards publish on save,
written without the person, with the unreviewed label, votes and comments;
deleting a card removes it from the Atlas unless its findings were accepted.
An accepted finding stays while it is valid. The public pages distinguish
free cards from paid private findings, which still publish only after
acceptance; the paid save offer keeps its acceptance sentence. See "Findings
library" below. Publication, votes and comments storage is a separate build
slice of decision 171; these notice changes do not implement that storage.
The owner approved the public wording on
2026-09-30; `https://askrigor.com/privacy` and `/terms` take it, with that day's
effective date, when the library goes live, and the library stays closed until
then.

## Purpose and boundary

### Approved isolated living-evidence pilot

On 2026-08-29 the owner approved one isolated cumulative living-evidence pilot
and required complete storage of every study/review analysis to the extent
AskRigor actually performed it, plus future clarifying analysis as later
versions. This is a new durable **analysis** class, not a raw-source corpus.

Allowed pilot records are public formal-source identifiers and version hashes;
complete ordered AskRigor-authored analysis sections with lossless byte/hash
receipts; structured method-domain findings; claim capabilities and reasons;
evidence locators and validation receipts; uncertainty, disagreements,
limitations, unresolved fields, and future-analysis items; and append-only
clarification/correction/supersession/invalidation/freshness events.

The pilot rejects raw publication/book bodies, transcripts, descriptions,
comments/replies, creator/commenter identity, person-linked community episodes,
raw chat/prompts, private research or personal health narratives, model/provider
bodies, credentials, authorization headers, and secrets. YouTube/community
persistence is exactly zero while its compliance review remains unresolved.
Historical work for which only a durable summary survives is labeled
`partial_historical_capture`; no missing analysis is reconstructed from memory.

The owner also approved a separate durable **formal research-frontier** class
so later work can resume discovery instead of merely retrieving a prior answer.
Its allowlisted records are de-identified formal-source queries; requested and
confirmed half-open publication/index windows; provider/access/exhaustion
receipts and counts; formal bibliographic identifiers, titles, dates, and
versioned candidate decisions; and versioned unresolved, unattempted, blocked,
coverage-gap, discriminator, and delta-search trails. Every nonterminal record
names an executable next capability, while terminal blocks name a bounded
reason. Four required false markers attest that raw source content, raw provider
responses, personal data, and community data are not persisted.

This frontier cannot represent YouTube/community source classes, video/comment/
reply/channel/user/person identifiers, or common community-provider locators.
Canonical frontier rows write only through the one-shot administrator profile.
An authenticated free-contributor runtime may submit the same strict shape
only to a separate `PENDING_REVIEW` proposal table. It cannot promote or write
canonical frontier rows. Canonical PostgreSQL rows and hashes remain authoritative.
Obsidian and Mermaid renderings are deterministic derived views and cannot
establish search completion, source quality, or a health claim.

The dedicated `get_research_frontier` MCP operation adds no collection or
write-through. It returns only these existing allowlisted formal frontier
projections through the restricted SELECT-only reader for one exact frontier
UUID, question UUID, or canonical topic key. It echoes that selector, returns
`frontier_currency:not_assessed`, distinguishes `not_indexed` from external
evidence absence, and sanitizes repository/configuration failures. Optional
history is the existing append-only candidate/trail history; raw source or
provider bodies, chat/prompts, private health material, credentials, opaque
provider state, and YouTube/community data remain unrepresentable.

### Public self-serve evidence-gap intake

Migration `0008` introduces a separate private class for cases voluntarily
submitted through one public evidence-gap form. This is a self-serve product
flow, not an institutional research program or public story directory. It may
retain a random UUID and pseudonym, recovery-key SHA-256, provenance class,
AES-256-GCM narrative envelope, optional participant-reported health/timing
fields, consent choices, completeness/missingness labels, lifecycle state, and
timestamps. It collects no name, account, email address, or outbound-contact
destination in this slice.

The raw submission is never returned by the public gap metadata route and has
no public case page. A per-case recovery key permits inspection or withdrawal;
only its hash is stored. Withdrawal clears the active narrative envelope,
structured fields, consent, and review-queue membership, leaving a no-content
row. The encryption key and private review bearer key are runtime secrets, not
database fields. Structured JSON is private but not separately application-
encrypted in this MVP. Active drafts and submitted cases have no automatic
expiration. The private VPS database has no automatic off-host backup.

An authenticated internal review route may return explicitly consented cases
to AskRigor/GPT as participant-reported, unverified leads. It applies basic
email, phone, and URL pattern removal to the narrative but explicitly does not
claim full de-identification. Provenance, partial/substantial completeness,
named missing fields, and non-remission comparator status remain visible;
neither completeness nor visibility upgrades verification. The route prohibits
causal analysis in its machine response. Public deployment still requires an
accurate public notice for GPT/provider processing, active and backup
retention, key operation, and the limits of deterministic redaction.

The public AskRigor plugin requires connected-account OAuth for ordinary
research. Before use, the person must explicitly activate free contributor
mode or an already entitled paid private mode. Authentication does not itself
grant canonical repository write authority: free mode may submit only strict
deidentified proposals, while paid private mode submits none. Cross-user
retrieval is a separate boundary.
The `review_evidence_gap_submissions` MCP operation requires a validated OAuth
JWT with the exact `cases:review` scope. The resource server validates
signature, issuer, audience, expiry, client identity, and scopes before
attaching identity to the MCP request. Its OAuth challenge and protected-
resource metadata contain only endpoint and scope metadata. The tool receives
the already bounded review projection; it does not receive recovery keys,
encryption material, contact destinations, raw database envelopes, or OAuth
tokens in its result. Auth0 is the approved external identity provider. It
processes connected-account identity, login/consent, and related security
metadata; public evidence-gap participants do not authenticate with Auth0, and
AskRigor sends it no participant case or proposal content. API RBAC restricts
`cases:review` to the owner role; the exact owner subject is checked again by
AskRigor and is not a global research-user allowlist.

If Auth0 redirects to `/sign-in-help`, its error parameters arrive in the
initial request URL. The static site skips access logging for that route and
sends no-store and no-referrer headers. The browser reads the client identifier
or error description only to order two fixed help messages, then removes the
query from the current history entry. The page does not display the parameters,
store them in browser storage, or forward them. With JavaScript disabled both
messages remain visible and the browser retains the original address.

The local and conditionally authorized Railway pilot boundaries are defined by
`docs/living-evidence-source-storage-policy.md` and
`docs/living-evidence-repository-threat-model.md`. Railway must be isolated,
private-only, limited to $5/month, 0.5 vCPU, 512 MiB memory, and 1 GiB volume,
and retained for at most 30 days without a new owner extension or production
promotion. Current Railway controls cannot enforce that exact $5/1-GiB
boundary, so no Railway resource has been provisioned and relaxing it requires
a new owner decision. No automated pilot snapshot is approved. Logical exports
inherit the same classification and deadline. Production ingestion, user/private
analysis persistence, raw-source storage, multi-user access, and long-term
backup remain separately gated.

### Isolated synthetic Community Forum laboratory

The Community Forum implementation branch adds a third, strictly synthetic
development class. A pinned Discourse development runtime binds only to
`127.0.0.1`, uses a disposable local volume, disables outbound email and
search indexing, and accepts only synthetic accounts and synthetic health
discussions. It is not a public forum, real-user pilot, or production data
store.

The AskRigor fixture repository may store synthetic account IDs, a SHA-256 of a
synthetic `.invalid` email address, pseudonymous synthetic display names,
signed event metadata, topic/post IDs, content hashes, source versions,
structured synthetic leads, consent/privacy/safety fixture states, and an
allowlisted synthetic public projection. It does not store an email value, raw
forum body, private subject reference, direct subject quotation, document, or
media body. Failed webhook payloads retain only a bounded error code, event ID
when syntactically valid, and raw-body SHA-256. Validation failures map to a
fixed code rather than storing exception text derived from the rejected body.

Migration `0004` extends only this synthetic class. It stores append-only
composer draft versions (entry point, explicit post-conversion state,
structured synthetic fields, declared unknowns/missingness, granular
permission state, and a reporter-reviewed public paraphrase/provenance label),
synthetic frontier snapshots, capability-specific queue items, explicit active
role assignments, and append-only operational actions. Frontier snapshots
retain direction, evidence-state, version/correction/challenge/withdrawal,
duplicate-aware independence, denominator-boundary, and discussion-activity
fields; discussion activity is explicitly incapable of changing evidence
state. Operational actions retain only hashes of source meaning and must keep
the before/after hash equal. These fixtures add no raw post body, private
quotation, document/media body, real identity, or real health report.

Migration `0005` remains inside the same synthetic class. It adds content-free
integrity signals, exact queue references, moderation/scientific disagreement
links, publication-lifecycle events, exact cluster-version dependencies for
research questions, evidence-check links for nonrecruiting proposals, and
withdrawal-propagation receipts. Integrity and lifecycle rows carry immutable
before/after evidence fields; engagement cannot affect evidence state.
Withdrawal receipts retain only typed identifiers, version/disposition state,
review-required dependency markers, and hashes. They require the exact lab
projection to be absent and `publicContentRetained=false` while preserving
append-only provenance. No forum text, instruction text, identity, health
narrative, quotation, document, media, or provider body is added.

Migration `0006` adds only synthetic closed-loop governance metadata:
append-only moderation appeals/reversals, exact cluster-version formal-
evidence updates, exact question-version transitions, proposal-feasibility
assessments, and result-propagation target references. It may retain typed IDs,
versions, state enums, hashes, synthetic popularity counts, and content-free
target arrays. It stores no appeal narrative, forum/report/result body, real
identity, real health fact, quotation, document/media, provider response, or
contact data. Originating reports and source meaning cannot be erased or
rewritten; launch, recruitment, causal claims, and effectiveness percentages
remain false.

Migration `0007` adds only synthetic, content-free privacy/provenance decision
metadata: before/after reidentification risk flags and generalization state;
lead-bound adult/minor/unknown status plus guardian and legal/privacy review
state; synthetic `.invalid` external-source URL, visibility, provider-terms,
attribution, quotation, privacy, and deletion state; deleted-source event,
version, consent/policy, no-body and retained-provenance state; and a paid-
private-intake boundary. It stores no external-source body, intake body, real
URL, real identity, health narrative, quotation, document/media, contact data,
or provider response. External/deleted/private sources fail closed, minor or
unknown-age fixtures cannot use ordinary projection, and paid private intake
creates neither a forum record nor a public projection.

The two publication objects remain distinct. `PUBLIC_NARRATIVE` requires
subject exact-version approval. A deidentified `PUBLIC_RESEARCH_LEAD` may model
a reporter-consented secondhand report without subject exact-version approval
only after the synthetic privacy, abuse, and jurisdiction gates pass and the
projection contains no reasonably identifying subject, direct private subject
quotation, document, or media. Lab visibility cannot upgrade verification,
evidence capability, completeness, or formal-evidence relationship. The branch
activates no public DNS, indexing, recruitment, real lead publication,
regulatory report, provider account, or deployment.

AskRigor has deliberately separate processing paths:

- **Connected research-access path:** Auth0 validates the connected account.
  AskRigor HMACs its stable subject with a server-held key and stores only that
  derived account key, access mode, versioned agreement/status, and timestamps.
  Free contributor mode can submit only an existing strict formal-frontier or
  source-analysis payload plus exact privacy false markers to a private pending
  proposal table. Paid private mode cannot submit a proposal. Revocation blocks
  later calls and withdraws pending proposals; accepted canonical history is a
  separate reviewed boundary.

- **Controlled Custom GPT research path:** four authenticated Actions start,
  continue, inspect technical status, and finalize one server-owned research
  session. Start contains a screened de-identified population-level target and
  diagnosis-status enum. Continue contains the opaque session ID, exact state
  digest, and at most one signed paging cursor or receipt-bound semantic result.
  Low-level retrieval and automatic Gemini scouting run inside the server. An
  exact bounded semantic package is returned in signed sequential chunks; only
  server finalization returns a reader report. Caller completion assertions,
  operation counts/lists, and manually pasted Gemini packets cannot advance it.

- **Research retrieval path:** the existing MCP research operations and, when
  independently enabled, their public read-only Custom GPT Action forms use the
  same provider-retrieval implementation. Most MCP continuations remain stateless
  and client-carried. The per-video YouTube comment audit and the Custom GPT
  Action adapter use the bounded in-memory handle exceptions described below. Requests may
  contain user search terms and public identifiers. Responses may contain
  public provider metadata, open publication text, and comment text. They return provider data to the
  invoking client and make no provider write or medical conclusion. Provider
  content is untrusted input; it is parsed as data and never executed as
  instructions.
- **Optional lesson path:** after AskRigor validates a concrete criticism and
  obtains separate consent, the consequential Custom GPT Action or the
  connector's `submit_lesson_candidate` tool (owner decision, 2026-09-30; behind
  the research-access guard) accepts a derived candidate. Both use one service:
  a deterministic screen and local schema check (production makes no model or
  API call on this path; see `apps/research-mcp/src/lessons/runtime.ts`), shared
  rate limits, and a private GitHub review candidate plus anonymous occurrence
  metadata. The connector tool takes no incident provenance; raw incident
  capture stays with the private incident Action. A connector lesson includes a
  detailed report of the failure only when the account turned on detailed
  lesson reports (owner question 154; see "Optional lesson request and result
  contract" below). Neither can change code,
  protocols, instructions, providers, or releases. The fixed OpenAI privacy check
  described below is legacy configuration that the production lesson path does
  not call.
- **Findings library path:** for a free contributor account,
  `finalize_research` (behind the research-access guard; live since 2026-10-01) needs a
  findings card with the answer, checks it, and saves the checked card and a
  server-written version stamp in a private GitHub review queue; the answer is
  never stored, and nothing asks the user. For a paid-private account the
  answer offers the save, and the connector's `save_research_findings` saves
  the checked card only after the user says yes to that save. A card whose
  findings the AI declares personal only is neither saved nor offered (owner
  answer 156a). Under notice v4 (owner answer 171; built, not yet released),
  free cards publish on save, written without the person and marked "Not checked
  by supervisors yet" until review; signed-in people can vote and comment. Paid
  private findings still publish only after acceptance. See "Findings library"
  below and the separate publications build in the decision 171 plan.
- **Automated Gemini-candidate path:** a public read-only Action and the
  `scout_gemini_youtube_candidates` MCP tool (behind the research-access guard)
  share one implementation and accept only a
  de-identified population-level research target, a diagnosis-status enum and,
  optionally, the person's language as a BCP 47 tag (`language`).
  Every route that reaches Gemini (this Action, Custom GPT research sessions,
  private orchestration and the MCP tool) applies the population-level screen
  described under the MCP tool below. The Action refuses any other target as
  invalid input. A research session records a scout boundary instead and
  continues with the YouTube survey.
  Deterministic screening rejects personal narratives, identifiers,
  credentials, raw chat, URLs, and control/injection-like text before any
  provider request. An MCP refusal quotes the screen's exact matched spans back
  to the same caller so it can rephrase the target, except a secret or contact
  detail, which it names without quoting. Those diagnostic spans are not
  persisted or sent to Gemini. The server sends the screened target, any language tag
  with its English language name, and checked-in public scout instructions to
  the fixed Gemini model with Google Search. The
  low-level technical route uses `store:false`; controlled research uses
  `background:true` and `store:true`, retains only an opaque bounded job
  checkpoint, and requests provider deletion immediately after consuming the
  completed interaction. A resumed scout stopped before completion (its target
  fails the population screen, or the MCP tool's spend gate refuses it) has its
  interaction deleted without another poll. Until that deletion succeeds, or
  while a provider key is not configured, the checkpoint is kept so a later
  call can delete or resume it; an expired MCP continuation token still
  triggers the deletion. Gemini returns a compact fixed-column packet that the server
  reconstructs and checks against the strict canonical candidate contract. If
  that check fails, the server may make exactly one no-search correction
  request to the same model containing only the public
  candidate output, exact executed public searches, and bounded non-sensitive
  validation issues; it then validates again and fails closed. It accepts the
  correction only if it writes no text of its own and keeps the first answer's
  finds in order (owner promise P196), and a first answer whose rows it can't
  read, or that ran fewer than eight searches, gets no correction. The server
  independently validates each public YouTube identity: an ID whose YouTube
  title is not the scout's (compared ignoring case, punctuation and YouTube's
  usual additions) is not confirmed, and is returned with both public titles
  for the model to judge. On the MCP tool, a named video with no usable ID, or
  an ID YouTube does not have, is looked up by its public title with one YouTube
  search each (at most four per call): a single exact title is accepted, and
  otherwise YouTube's three closest public results are returned for the model
  to judge. It retrieves no comments or transcripts, makes no
  medical conclusion, and creates no content-bearing provider-output store.
  The encrypted research checkpoint may temporarily retain the opaque Gemini
  interaction ID, phase, public search receipts, usage counters, and poll count;
  it never retains Gemini output. The
  older operator-supplied validator remains only for backward-compatible
  technical inspection of historical packets; ordinary research does not
  require a person to transfer a packet.
- **A caller's own YouTube candidate list (owner answer 456 1a, 2 Dec 2026; built,
  not yet released):** `search_youtube`'s later input `candidate_list` (and,
  where Gemini's catalog publishes it, a published input of the same name: a
  separate step that ships only on the owner's yes) takes a list the caller
  built with its own YouTube searches, in Spark's
  packet form. What leaves AskRigor: each listed video ID, to YouTube's
  videos.list, and the declared public title of at most four finds a call
  (those without an ID, or with one YouTube doesn't have), to YouTube's search.
  The list's research target, declared searches, notes and other fields go to
  no provider and are not stored. The result returns YouTube's public metadata
  for the videos found and the declared titles that were not matched, never the
  caller's notes; its `youtube_candidate_check` receipt signs the found and
  judged video IDs, the target's digest, a digest of the declared searches and
  a count of unsettled candidates. A list AskRigor cannot read, or one sent with
  a search's cursor or channel, is refused with field paths and fixed messages,
  sends nothing to YouTube and earns no receipt; a list YouTube answered none of
  the checks for earns none either.
- **Server-owned research-session controller:** the controller binds one
  research target to exact protocol identities, public
  candidate metadata, bounded semantic screening decisions, and per-video
  transcript/discussion coverage receipts. Phase D3 also binds material
  program-derived formal-search receipts, public source identities and access
  attempts, opaque open-full-text handles and content hashes, method-audit
  receipt projections, compact external-evidence hashes/directives, linked
  public source identities, and claim-capability state. Selected-video state may retain
  short opaque Action handles, attempts, public video/channel identity,
  access/completion status, caption-track/timestamp facts, cumulative counts,
  and corpus hashes. Phase E additionally retains exact hashes identifying the
  selected community/formal evidence frontier, bounded per-source semantic
  dispositions and rationales, transfer/disagreement categories, normalized
  program/outcome/query fields, query-limited return-search hashes/counts and
  terminal/retryable status, treatment-lock assessor receipts, and a compact
  final-audit checklist/digest. It does not retain the returned comment bodies
  from a formal-to-community discriminator search. It never stores transcript segments, comment text,
  commenter identities, publication blocks/full text, raw provider bodies,
  credentials, or protocol text. A bounded query-limited return search may
  retain only its opaque provider continuation in the same ephemeral session
  state until that exact search completes; it is never exported as evidence or
  written durably. The controller is projected through four authenticated
  Custom GPT Actions; its low-level provider operations remain absent from that
  Action inventory and the MCP inventory is unchanged.
  Phase F can issue a compact, short-lived HMAC-SHA256 finalization permit only
  from authoritative controller state. The permit contains an opaque execution
  ID, exact protocol identities, state/authorization/limitation digests,
  boundary/artifact type, issue/expiry time, key ID, payload hash, and
  signature. It contains no research target, diagnosis, health details,
  transcript/comment text, publication text, raw provider response, credential,
  or signing secret. The finalization response carries separately derived
  plain-language permitted scope and limitations; their exact set is bound by
  the permit digest. Same-session replay is accepted only for the unchanged
  state before expiry. Cross-session, changed-state, changed-protocol, expired,
  malformed, or tampered permits fail. Neither permits nor finalization
  responses are durably stored in Phase F.
- **Disabled private orchestration path:** Phase H adds five authenticated
  server routes under `/internal/research/v1/` for start, resume, minimized
  status/next-work, exact semantic submission, and finalize. The namespace is
  disabled unless its separate switch and at-least-32-byte Bearer secret are
  both present. It rejects every browser Origin and emits no CORS permission.
  Requests are JSON-only and bounded to 256 KiB; responses are bounded to 512
  KiB; a separate 30/minute token bucket and four-request concurrency limit
  apply. Start accepts only a deterministically screened de-identified
  population-level target. Ordinary responses expose only an opaque session
  ID, controller-state digest, authoritative status/boundary, next capability,
  safe boundary codes/counts, and at most one source-bounded semantic work
  package. They do not expose the raw target, diagnosis narrative, source text,
  provider body, transcript/comment corpus, or credential. The application
  emits no private request/response body log. The path reuses the same
  controller and, when the complete Phase G configuration exists, the approved
  encrypted local checkpoint store. It is absent from public MCP/Actions and is
  not activated in Phase H.
- **Disabled Hermes worker pilot:** Phase I adds an AskRigor-owned parent loop
  around the private orchestration path and a one-shot official Hermes semantic
  worker. The parent alone holds the private orchestration credential. The
  child receives one exact package, a transient de-identified target only when
  module routing needs it, public candidate identity/annotation fields, and a
  dedicated model credential. It receives no raw chat, personal medical record,
  comment/transcript/full-text corpus, checkpoint key, research-provider
  credential, repository tool, or finalization authority. Hermes memory,
  context-file loading, trajectories, checkpoints, background review, and
  toolsets are disabled; its temporary directory is removed after the turn.
  The model provider may process the transient package under its own terms.
  Phase I does not activate or deploy the worker.
- **Disabled n8n control-plane pilot:** Phase J adds a second authenticated
  private adapter and an ephemeral AskRigor-side control store. After
  initialization n8n receives only an opaque control-plane execution ID and a
  safe server directive, optional retry delay/reason, timestamps, and—only for
  an authorized terminal result—the exact output boundary and permit payload
  hash. n8n never receives the AskRigor session ID, research target, diagnosis,
  semantic work package, transcript/comment/full-text data, raw provider
  output, final report, private-orchestration key, signing key, model/provider
  key, or checkpoint key. The pinned disposable runtime disables execution
  saving for success, error, progress, and manual runs. Phase J adds no durable
  database, backup, paid service, external notification recipient, public
  webhook, production deployment, or new retention.
- **Non-production external-study evidence path:** an internal coordinator
  accepts only an opaque research-session ID and one public DOI, verifies exact
  Crossref identity, then invokes Crossref and FORRT itself. It normalizes
  ordered public publication-update assertions and provider-reported
  replication/reproduction relationships, derives bounded controller work, and
  issues a signed structural receipt. Optional unconfigured providers remain
  explicit coverage gaps. Phase D3 connects its signed result to the
  unregistered research-session prototype only; it remains absent from the
  public MCP, Custom GPT Actions, and deployment. Its bounded
  content-addressed in-memory artifact store can hold strict normalized
  provider envelopes for the lifetime of that non-production store object; it
  writes no durable storage. Portable output contains public study/provider
  metadata, hashes, directives, limitations, and artifact references—not
  artifact bodies, signing secrets, raw chat, or health details. Provider labels
  are leads, no-match is provider-scoped, and a signed structural receipt is not
  a study-quality or scientific-validity determination.
  Phase F additionally projects bounded provider outcome/access status plus the
  exact provider-attempt hash, publication-integrity state plus event-kind/hash,
  and server-derived claim-local limitation text/hash into the ephemeral
  research session. These projections support honest final limitations without
  retaining raw provider bodies. Provider no-match remains explicitly limited
  to that provider; an unconfigured provider remains an explicit gap; an active
  retraction/withdrawal excludes ordinary effect claims.
- **Disabled optional-provider adapter boundary:** Phase D5 adds strict
  server-side normalization for authorized PubPeer post-publication records and
  Epistemonikos review ancestry. No live transport, key/token, endpoint,
  provider hostname, account, deployment setting, or new provider disclosure is
  introduced. Synthetic fixtures cover bounded message text/links,
  visible/edited/deleted state, review bibliographic identities,
  classifications, counts, cursors, and failures. If a later reviewed server
  transport is activated, only one public DOI and the minimum authorized
  provider request may be sent; that activation must update this data map and
  current terms, secrets, retention, logging, and live-smoke evidence first.
- **Approved Retraction Watch snapshot path:** Phase G authorizes the fixed
  public Crossref Retraction Watch CSV to be refreshed daily by a host-scheduled
  isolated container, outside user requests, and transformed into an immutable
  local manifest, normalized public integrity records, and DOI/PMID indexes.
  No user prompt, health detail, research query, credential, provider body,
  article text, or session identifier enters those files. Only the active and
  previous verified generations are retained without backup. The application
  receives a separate read-only mount; a pre-activation sync failure preserves
  the prior pointer and a source check older than 72 hours is partial/stale.

The lesson path is deployed from exact code revision
`1c32ab047e20db9c833ac5a18b9e0eda1bc3c11a` and passed its bounded synthetic
submission, append-only duplicate, failure-isolation, and rollback acceptance.

The controlled research Action bridge is gated by the exact literal
`ASKRIGOR_RESEARCH_ACTIONS_ENABLED=true`, separately from the deployed lesson
switch. Its local candidate limits are **60,000 serialized UTF-8 bytes** per
response and **48,000 UTF-8 bytes** of exact protocol text per ordered chunk.
Controlled research Actions and MCP use the existing shared per-client rate
limit and concurrency pool. Controlled Actions additionally require the Bearer
key; they are not anonymous public reads.
The bridge is live; its exact deployment and acceptance identities are recorded
separately in `docs/custom-gpt-action-live-acceptance.md` and
`docs/release-evidence-v0.1.0.md`.

## Data returned to the MCP or Custom GPT Action client

| Category | Examples returned | Why it is returned |
| --- | --- | --- |
| User-supplied search or lookup input | query terms, date ranges, PMIDs, NCT IDs, DOI/citation strings, YouTube video IDs/URLs, opaque cursors | Reproducibility and pagination in the provenance envelope. |
| Stored formal research-frontier lookup | One exact frontier UUID, question UUID, or canonical topic key; optional history flag; de-identified formal discovery passes and requested/confirmed windows; formal candidate identifiers/titles/decisions; unresolved or blocked trails; next capabilities; terminal reasons; receipt/canonical hashes | Lets a later run resume prior formal research-control state and pursue current delta work. The output is not evidence or a conclusion, does not assess currentness, and performs no write. |
| Protocol responses | complete canonical protocol text from `load_protocol`; manifest/integrity outputs from `get_protocol_manifest` and `verify_protocol_integrity`, including protocol name, version, revision date, SHA-256, verification boolean, and protocol error code/message when applicable; on OAuth-protected `/mcp` and `/mcp/claude`, the manifest's `connection` status for the caller's own request (sign-in absent, refused with a fixed refusal class, or accepted; research-access state; next step) | Protocol activation, integrity checking, and source reproducibility; the connection status lets a client explain refused research calls. It is computed per request, returned only to that caller, and neither logged nor stored. |
| Shared provenance | provider, record type, primary/provider IDs, retrieval timestamp, source URL/title/authors or channel, pagination, access status, limitations, and structured provider error | Makes source, time, coverage, and failure boundaries auditable. |
| Shared nested response fields | `raw_metadata` provider counters/freshness fields; `error` code/message/optional HTTP status/retryability; `source_identity` canonical URL/title/authors or channel; pagination cursor/next cursor/page size/returned/exhausted; limitations | These nested fields disclose response coverage, provider context, and failure semantics without exposing a raw provider payload. |
| Scholarly metadata | PMID, title, abstract when PubMed provides it, journal, dates, authors, DOI, PubMed Central ID, publication types; Europe PMC source/IDs/title/authors/journal/year; OpenAlex work ID, DOI, PMID, PMCID, title, abstract when OpenAlex holds one (cut at 2,000 characters), first 20 authors, journal, year, citation count, open-access flag and free-copy address, and kind of work (owner answer 283a, `search_europe_pmc` with `later_inputs.index` `all_journals`); Crossref candidates (DOI, title, first author, year, and the landing page Crossref lists as the DOI's registered page) and backward-compatible update/retraction evidence; internal-only rich Crossref event assertions and FORRT relationship metadata in Phase D1 | Scholarly retrieval and discovery; citation, abstract, publication-event, or provider-reported replication metadata is not a substitute for inspecting the study and linked source. The new rich records are not public or session-connected in Phase D1. |
| Open publication full text and audit index | Requested DOI/optional PMCID; Europe PMC, NCBI PMC or Unpaywall discovery attempts (optional `http_status` and `retryable` for PMC full-text failures: public provider status and retryability, no user data); public source URL, title, manuscript version and format; exact document and block SHA-256 values; extracted public JATS or PDF text with section/page location; opaque document handle and cursor; source-linked study or review audit submissions and bounded validation receipts; optional source-linked analysis or review decision map, returned to MCP clients as its SHA-256 and counts (targets, decision nodes, constraints, pipelines and result rows), with a comparison note when eligible, not the whole map | Attempts a lawful, identity-checked full-text method audit. Retrieval, open availability, randomization, peer review, journal status, or guideline status is not treated as proof of reliability. If no complete copy passes access and identity checks, only a possibly useful lead is returned and unseen contents are not evidence. |
| Public trial metadata | NCT ID, title, status, study type/phases, conditions, interventions, sponsors, enrollment, dates, results flag, references, and last update; for one record `fetch_clinical_trial` fetches (not a search), also its runtime-only `registration` (owner answer 249a, built, not yet released): first-submitted and first-posted dates, whether the start date is actual or estimated, registered primary, secondary and other outcomes, secondary identifiers, and its sites' count, countries and first 25 facilities with city and country, never a site's contacts | ClinicalTrials.gov record lookup/search; the registration lets a trial's paper be compared with what it registered. |
| Public YouTube video metadata | video ID, title, description, published time, channel title/ID, duration, privacy status, and API-visible counts where supplied | Video discovery and provenance. |
| `read_forum_thread` | Only the public page or thread link goes out, with an opaque continuation when supplied; no question, research account, or personal health detail. Public pages receive the AskRigor user agent and a robots.txt request. Reddit returns post text, comments, dates, counts and continuation state; other forums return visible page text and a same-host next-page link. Since server fix 8 (17 Nov 2026, not yet released) a Reddit continuation (`more`) also carries the public IDs of the distinct comments the reading has returned so far, with text and without, never a comment's text or author, so each result counts the whole reading with each comment once and returns only the comments it had not returned before (Codex's review of 17 Nov 2026, finding 2); the continuation is deflated and signed under a key derived from the research receipts' secret (a random key per reader process when none is set), and one changed in any part, or passed with another thread's link, is refused before the reader asks Reddit for anything (finding 3). A read left part-way with no continuation names why (`terminal_reason`). | Request-local reading, nothing stored. Reddit usernames and provider author/name fields are dropped before the result; an eight-hex SHA-256 key of thread ID and author lets the AI count one person once within a thread. A signed receipt holds only a comparable-URL digest, read count and reader kind, and for Reddit the subreddit the reader returned, lower case (`c`), or `u_` alone for a post on a person's profile, never the user's name; a 16-hex SHA-256 of a continuation's token for a Reddit read with `more` (`m`) or, for a forum page, of its thread's comparable link and the page that link picks (`w`), so each part counts once, by any of its links; for a forum page, the first 32 hex characters of the SHA-256 of the text it returned (`tx`, 24 November 2026, not yet released), from which no text can be recovered, so the final check can tell whether a public page its server reads again for the owner's news check still reads the same (Atlas news in shadow, below); for a forum page the reader read at a link already in one of the id-only forms below, that link's 16-hex SHA-256 (`l`), the only link the Atlas may publish for it, so a published link is always one the reader fetched; and, when the reader was sent on from the link it was given to the same thread at the same registrable host, or by the site's own redirect to another of its pages at the same registrable host (ignoring `www.`) short of its front page (the follow-up of 5 Nov 2026, l34 on #412's build: LongeCity's topic link sent on to viewtopic.php), that link's digest (`ur`), which then counts as that one thread; a redirect to another site, or to the front page, signs only where it landed. Each read also signs whether it reached the thread's end, uncut (`e`: no next page or more comments, and nothing cut at the reader's size limit; the third and fourth checks of 5 Nov 2026, not yet released), so the final check reads a thread read to its end as fully read and one left part-way as part read; a forum page's read also signs whether a page comes before it (`pv`, `1` or `0`: any `rel="prev"` tag on the page, or the page its link picks) and after it (`pa`, `1` or `0`: its next page, any `rel="next"` tag, or a link to a later page of its own thread), and `e` is `0` with a page after it, so the final check reads a forum thread in full only from one read of a whole thread on one page (the owner regressions on #412's build and the review of #421, 6 Nov 2026, not yet released). These are flags: no previous, next or later page's link is returned or signed. Refused, challenged, short or unavailable pages return no text or read receipt; a forum page (not Reddit) that the reader asked its site for and couldn't read earns instead a `forum_page_unread` receipt of what stopped it: the comparable-URL digest of the link tried, the reader's state (`blocked`, `login_required` for a page answering 401, which the published result shows as `blocked`, `robots_disallowed`, `needs_a_browser`, `not_found` or `unavailable`) and a 16-hex SHA-256 of the site's host name, lower case and without a www or mobile prefix where the rest is the same registrable host (`sd`), never the link, host or text, so the final check ties a community's declared access boundary to the reader's stop at its site (the same regressions, not yet released). Only the initial link's own failure before any request (not https, a port or credentials, not a URL, an address outside the public internet) answers `invalid` and earns no receipt; a refusal on a redirect from the site answers `unavailable` and signs one (the review of #421, not yet released). A failure the Reddit reader's host reports is passed on as its code's name, never its message. |
| `plan_research` coverage receipt | The issued coverage plan is returned to the caller. Its signed receipt contains only the account binding, research target digest and SHA-256 digest of the plan rows. | The caller returns both with the final check so it can notice a missing coverage declaration. The receipt is stateless and contains no plan text or evidence. |
| `search_reddit_threads` | Deidentified search words, an optional subreddit, sorting/time choices, a page size of 25 and an opaque page token go to the reader; no question, research account, or personal health detail. Returns public thread links, subreddits, titles, counts and a next token. | Request-local discovery, nothing stored. No usernames reach the result. A successful search signs only a query digest, up to 25 comparable-thread-URL digests, the public subreddit the search was limited to when one was given (5 November 2026, not yet released), and, when known, whether more pages exist; a search the host answers `WEBSITE_FORMAT_CHANGED`, which has come back both when Reddit found nothing for the words and when the reader was broken, signs the same query digest and subreddit with no thread and that answer as the fixed value `format_changed` (the review of 5 November 2026, not yet released), which the final check reads only as a search that couldn't be made; any other refusal or failure earns no receipt, and a failure the host reports is named by its code alone. Personal search wording is screened before it leaves AskRigor and refused with its matched wording quoted to the caller. A first-person word passes only inside double quotes, which the calling model is told declare a phrase others write ("worked for me") or a term ("copper(I)"), never the person's own words (5 Nov 2026): straight quotes only in pairs that open and close at word edges, so inch marks and a stray quote hide nothing, and curly quotes or guillemets only when every one opened is closed; the screen's other parts (contact details, secrets, links, record labels, chat roles, instructions, hidden characters) read quoted phrases too. Whether words are the person's is the model's judgment, which the screen cannot make. |
| Public YouTube comment data | comment/reply IDs, parent/top-level IDs, public YouTube author/channel IDs, optional public display names, public comment text, likes, and publication/update timestamps; for empty text, found/read/verified markers, unknown modality and audio availability, and an unread-transcript marker | Requested API-visible comment and reply retrieval with completeness accounting. The two direct comment tools replace author display names and author channel IDs with numbers before storing or returning records; the separate full Action audits are unchanged. An empty-text record is found but its content is unread; it remains in retrieval counts, is excluded from analysis/evidence counts and source material, and is never evidence for its words. No audio or transcript is fetched for it. |
| Public YouTube transcript data | public caption text, segment start/duration, selected and available caption languages, provider-reported automatic-caption status, public video/channel metadata, and canonical timestamp links | Custom GPT-only best-effort verification of what a video's selected public caption track says; not an efficacy, accuracy, or causality determination. |
| YouTube community survey | user-supplied research question and labeled YouTube queries; bounded, deduplicated candidate videos; canonical clickable URLs; public title/channel/date metadata; and provider-reported comment counts | Maps promising videos before deeper acquisition without treating query-bounded discovery as the comment corpus. |
| Compound YouTube audit | user-supplied research question and labeled YouTube queries; bounded candidate/video selection; a complete small corpus or deterministic sample; corpus SHA-256; and a completion/synthesis-lock receipt | Performs reproducible multi-query discovery and complete API-visible acquisition in one request without making a medical conclusion. |
| Adaptive per-video YouTube audit | video metadata; provider-reported comment count; exact top-level, reply, cumulative-retrieval, and returned-for-analysis counts; API-visible comments/replies; deterministic sample; rolling corpus digest; completion receipt; and optional opaque authenticated continuation state | Retrieves one important video's API-visible discussion over bounded calls while preserving exact depth and completion state. |
| Treatment-landscape coverage assessment | On MCP: the caller's research receipts (verified, then used only for this call), research target, treatment classes, program fields, per-video screening decisions and short notes, and specific-search terms with the exact executed queries, from which the server derives the ledger below. On the Custom GPT Action: caller-supplied research target; receipt-linked discovery batch queries/scopes, specific implementation/discriminator terms and results, literal access/pagination states, class IDs, and candidate IDs; complete external-scout frontier digests and candidate partitions; treatment-class labels/search/formal-follow-up/omission states; structured program fields with `program not described` normalized; public video and stable channel IDs, titles/dates, selection and omission states; projected transcript chain/language/caption/timestamp fields; projected comment-audit metadata/access/count/reply/lock fields; directional-search states; and terminal/retryable/recovery boundary fields | Reconciles the supplied ledger, derives valid counts and normalized program signatures, excludes invalid records from aggregates, and returns separate selection, per-video-depth, and overall workflow locks plus compact per-video records. It makes no provider call, persistence, semantic-completeness claim, efficacy judgment, or medical conclusion. |
| Automated Gemini candidate scout and validation | screened de-identified population-level research target; diagnosis-status enum; optional BCP 47 language tag (only a tag, never user text) and its English language name, sent to Gemini with the target so the scout looks for videos in that language; checked-in scout instructions; aggregate token/Search usage; receipt-reconciled executed searches; public video IDs/URLs/titles/channels; provisional program/stage/outcome summaries; bounded safe validation issues when one correction is needed; independent public YouTube identity metadata; and a SHA-256 frontier partitioning validated, terminally rejected, and unresolved IDs | Finds a broad public candidate frontier without manual transfer. The low-level technical route uses a storage-disabled request. Controlled research uses a temporarily stored background Interaction, retains only its opaque bounded checkpoint, and requests deletion immediately after consuming it. If needed, one similarly temporary no-search correction returns only Gemini's public candidate output, exact public search receipts, and safe validation issues to the same provider and is deleted after consumption; AskRigor accepts the correction only if it writes no text of its own and keeps the first answer's finds in order (owner promise P196), and a first answer whose rows can't be read, or that ran fewer than eight searches, gets no correction. YouTube receives candidate video IDs and, for the MCP tool's title lookup, public video titles as search queries. Provisional summaries remain discovery annotations, not transcript verification or treatment evidence. No comments, transcripts, or Gemini output are persisted by AskRigor. A deletion request is not a claim about provider backups or policy-required retention. |
| Legacy Gemini packet validation | operator-supplied de-identified research target, executed searches, public video identity fields, and provisional annotations | Preserves backward-compatible technical validation of historical packets. It is not the ordinary automated research path and creates no additional store. |
| Gemini video reading ("check this video", MCP only) | the 11-character ID of a public YouTube video the person gave, rebuilt into its public watch URL (a share code, time or any other link parameter is dropped); AskRigor's fixed reading instructions, or for a follow-up the fixed form with one time; YouTube's public title, channel, length, privacy and live status for that video; Gemini's report of the video's health claims (times, short quotes, speakers, the evidence the video gives, doses and products, typed commercial relationships with actor/counterparty/time and unverified model-report access state, on-screen citations); a separate timestamped list of funding, methods, correction, uncertainty and criticized-claim caveats; or a report of one moment | Lets AskRigor check what a video claims without its captions. Gemini receives only the public watch URL and the fixed instructions: never the person's question, words, health details or identity. Only public videos are read; private, unlisted, live and over-two-hour videos are refused before any Gemini request. The background Interaction is stored at Google while Gemini reads and deleted right after its report is consumed; an expired or refused continuation deletes it too. On Gemini's free tier Google may use inputs and outputs to improve its products. The report goes back to the client labeled as Gemini's transcription, with links to each moment; it is not evidence, and AskRigor persists none of it. |
| Completeness/accounting data | top-level/reply counts, mismatch identifiers, page counts, API-visible coverage, output/text byte counts, elapsed time, and provider request attempts | Shows whether a comment corpus is complete, partial, inaccessible, or failed. |

**Payload text (lesson #59, 7 November 2026; released 9 November 2026).** Some apps hand the model only a tool
result's text and never its structured content, so a payload kept only in structured content never reached the AI
there. Every MCP tool result with structured content, error results included, now also returns it as text, after the
text blocks the tool wrote: its JSON, or for a `load_protocol` page, the page's other fields as JSON and then the page's
exact canonical bytes, raw, so an app that reads only text can hash them against `scope_sha256`. A call that carries
ChatGPT's signals ("Which app made a call" under "Research processing and retention") gets the tool's text alone,
since ChatGPT shows the model the structured content too; a protocol page's text then says its bytes are in the
structured content. Nothing new is collected or returned: the text repeats, to the same caller and in the same
result, what the structured content already holds, which stays byte for byte as it was. The Custom GPT Action adapter
returns structured output alone, as before. What each kind of app takes in stays within the size budgets the results
were built to (such as 40,000 bytes for a YouTube audit and a protocol page): ChatGPT, the result as before; an app that
reads only text, the text, which now carries the structured content; an app that reads only structured content, as
before. Only an app that shows the model both, without ChatGPT's signals, takes in about twice the bytes.

The source-generated full MCP `tools/list` inventory, including every advertised
input and output schema (and therefore every returned nested category), is
committed as `docs/tool-inventory-v0.1.0.json` and regenerated by running
`npx tsx scripts/generate-tool-inventory.mts --write`. Its exact JSON output is
checksum-locked and equality-checked by `tests/release-packet.test.ts`; it is
the authoritative companion to this human-readable data map.

Public YouTube author/channel IDs, optional display names, and comment text can be
personal data even when made public by the author. The current notice
specifically discloses this research processing and its API-visible-only
limitation.

Official YouTube Data API v3 calls use only `YoutubeConfig.apiKey`, placed in
the HTTPS query as the server-side `key` parameter. The source and production
configuration contain no Google authorization-code flow, YouTube OAuth scope,
user access token, or user refresh token. Auth0 protects AskRigor's own connected
research API and is not Google/YouTube authorization. Consequently AskRigor
creates no end-user Google account connection or YouTube authorization grant.

The optional continuation token contains only the video identifier, upstream
pagination cursor, one-hour issue/expiry timestamps, analysis limit, page and
record counters, bounded deterministic-sample comment identifiers, bounded
SHA-256 fingerprints of comment identifiers from the immediately preceding
top-level and reply pages, bounded reply-parent identifiers with provider-reported versus retrieved reply counts,
an authenticated fixed-size identifier-membership filter, a rolling corpus
digest, optional product-identity and search-word SHA-256 digests, bounded
per-word and overall sought-comment counts, and up to 24 deliberately sought
comment identifiers. It does not carry the search words themselves.
It contains no comment text, author identity, provider credential, or
continuation secret. The token is authenticated by a server-side secret. As a
control, the continuation secret is never returned or logged.

For the per-video YouTube comment audit, the MCP client normally receives a
37-character random handle pointing to exactly that signed token in bounded
process memory. The handle and its token are immutable; repeating it reads the
same step again, which may see a changed public page. Their original one-hour
expiry is never renewed. Signed-in handles are bound to the account; signed-out
handles are bearer values, not bound to a network address. The existing signed-out
address bucket is used only for the memory ceiling. The store contains no comment
or answer text. If capacity cannot admit a token, the client receives the full
signed token instead, in the same result field. Expiry, restart or eviction within
the same account or address bucket may make a handle unavailable. Previously
issued full tokens still work to their original expiry. The optional research
record and call log treat the handle the same way they treat the full token:
a fingerprint, not the original value. No handle mapping is stored durably.
Other MCP client-carried continuations have no matching session in this audit map. Raw `get_youtube_comments` has a separate replayable snapshot map, used by MCP and the Action adapter: normalized API-visible public comment/reply records with author display names and channel IDs replaced by within-retrieval author numbers, mismatch rows, provider pagination state, stable page receipts where issued and keyed caller bucket; no raw provider bodies, author lookup map or credentials. Each unknown author gets a separate comment number and an unknown-identity mark. Both this direct reader and `search_youtube_comments` use the same projection before returning records, and the search creates no replayable snapshot. Verbatim comment text and public comment IDs remain and may reveal identity. The next delivery page comes from the immutable map; a provider cursor starts a fresh retrieval and the author numbers start again. A signed delivery cursor binds video, reply choice and caller. The snapshot retains one serialized copy of each page in RAM, with absolute ten-minute expiry from storage and timed removal, up to two entries per account or address code (a keyed fingerprint of the network address, not the address itself; one shared group if the address is unavailable), 32 entries and 96 MiB accounted globally per process; raw retrieval aims to finish the current provider page after 4 MiB of normalized records and mismatch rows, with a 72 MiB absolute stored-entry accounting ceiling. An expired, evicted or restarted snapshot is not automatically retrieved. No durable store, log, backup or new recipient. The existing fingerprinting of tool input cursors and exclusion of all YouTube tool results from call records remain in force. The separate audit and controlled-session evidence caches are unchanged. Same single-replica/sticky-routing constraint as the other in-memory maps.

Decided 30 December 2026 (owner answer 606a): the Privacy page covers this bounded ten-minute copy; no renewed free-use acceptance is required. The separate one-hour audit continuation retains no comment text or author names; no retention or consent mechanism changes.

The Custom GPT Action continuation handle map separately stores only that already minimized signed token in process memory and returns a
37-character unguessable handle. It retains no comment text, author identity, provider credential, or protocol text. An entry exists for no longer than one
hour; the map is hard-bounded to 2,048 entries and 16 MiB of token-plus-handle
bytes. A server restart, expiry, or capacity eviction invalidates the handle
and requires restart from the video identifier. The map is never written to
disk or application logs and is not a durable research-session store. This
process-local design is limited to a single application replica and
must not be horizontally scaled unless an approved sticky-routing or shared-state design
preserves every continuation chain.

The Custom GPT transcript Action uses a separate 37-character handle backed by
compact process-memory chain state: provider cursor, public video ID, selected
language and automatic-caption flag, caption-snapshot SHA-256, page size/count,
cumulative segment count, next expected segment index, and timestamp-presence
state. It stores no caption text, title, channel name, request text, credential,
or protocol text. Entries expire within one hour; the map is bounded to 2,048
entries and 4 MiB, is never written to disk or logs, and has the same
single-replica/sticky-routing constraint.

The open-full-text Actions use a separate 37-character handle backed by the
exact identity-verified public document index and its next block/character
cursor. This state can include extracted public publication text, section/page
paths, public citation metadata, manuscript version, and SHA-256 values; it does
not include a user's health record, provider credential, or private publication
copy. Entries expire within one hour, are bounded to 64 entries and 128 MiB in
aggregate, are never written to disk or application logs, and have the same
single-replica/sticky-routing constraint. Expiry, eviction, or restart requires
reacquiring and rereading the exact document; chains cannot be combined.

For the table-figures trial, the same in-memory handle also keeps the admitted paper’s indexed cell quotations, numeric text, header and row references, decimal convention, printed-percentage warnings and index cursor. They expire with the handle, including after the last source page. The AI’s cell requests, computed figures and refusal notes live only for the individual call. The result sent to the client can contain the selected quotations and their arithmetic.

Phase 1 public-copy recovery (2026-10-07, working-tree draft; no deployment or
live-policy approval is claimed) adds optional `candidate_urls` to the MCP and
Action acquisition inputs: one to five public HTTPS URLs with an optional
declared source class. Phase 1b also adds optional `candidate_texts`: one to two
entries containing a public HTTPS page URL, 2,000–400,000 characters of text
returned by the AI's own search tool, and `retrieved_via: client_search_index`.
These copies are inspected locally without fetching their URLs or sending their
text to a provider. The abstract cross-check uses only an abstract carried by
the existing Europe PMC DOI-search record; missing abstracts produce an explicit
skipped-check limitation and no additional lookup. Whole-page inspection and a
unique qualifying embedded-block fallback share identity and full-text admission
checks. The optional strict `public_copy_search` object contains
two to twelve trimmed queries (3–400 characters each). Queries are checked in
request memory for the exact DOI and a known title variant; they are never
stored, logged, echoed, checkpointed, or included in receipts. Only search
status, missing identifier kinds, and a query count are returned and may enter
the compact checkpoint. A lead receipt includes the acquisition state, not
the queries. A route-failure receipt includes the requested DOI, the failing Europe PMC or NCBI PMC
PMCID (or the requested PMCID, when present), the failed AskRigor routes (Europe PMC, NCBI PMC,
Unpaywall or the owner library), their HTTP statuses, timeout/network failure kinds or
"error" when a failure gives neither, and the acquisition state; it includes no
queries. A refusal (an HTTP 4xx other than 408 and 429) ends the search on its route
and earns no route-failure receipt. NCBI PMC front matter likewise ends the PMC route without a retry requirement; a successful NCBI PMC reading or audit receipt records its provider and public PMC URL. After the primary OA routes yield no admitted document,
the server sends a direct GET to each supplied URL. This is a new data flow:
the model supplies the destination, rather than Unpaywall alone choosing it.
The URL path and query are sent to that host; redirects send their resulting
path and query to the next host. Hosts and DNS infrastructure can observe the
server's request/network identity and timing and process them under their own
policies. No chat, health narrative, research target, account identity,
provider contact address, API credential, cookie, or authorization header is
added to these copy requests. Callers must supply public publication URLs;
the server cannot establish from a URL alone whether its path/query contains
private information or an access token. HTTPS/public-address checks are not
a semantic privacy screen and do not certify reuse rights.

The existing discovered-document guards also apply to supplied candidates:
HTTPS without URL credentials or custom ports; rejection of private/reserved
destinations and mixed public/private DNS answers; DNS-pinned production HTTPS;
fresh destination checks for every redirect; at most five redirects; a
20-second timeout per request; and a 30 MiB response cap. Retrieval accepts
PDF, HTML/XHTML, and plain text. HTML extraction is static: no JavaScript,
browser session, subresource fetches, login, or paywall bypass. Unknown formats,
malformed PDFs, failed providers, and blocked pages produce explicit unresolved
states. There is no Bright Data integration or new paid model call.

Retrieved bytes, supplied search-copy text, and rejected/partial/abstract text
remain request-local and are not logged or written to disk. Only identity-verified copies passing the
route-specific full-text admission check enter the existing one-hour,
64-entry/128-MiB document-handle map. Responses add acquisition state and per-copy
retrieved URL, class and its basis (`known_host`, `metadata_publisher_host`,
`declared`, or `unrecognized_host`), retrieval provider (`direct` or
`client_search_index`), optional `embedded_block` extraction, check limitations,
identity-verification status, observed sections, completeness, and timestamp. The research-session controller
may retain that compact public provenance (including returned URL paths and
URL query strings), route attempts, and acquisition state in its existing encrypted
checkpoint, under its existing 72-hour idle/seven-day absolute retention; it
does not retain candidate bodies there. Admitted search copies use the document
index source `client_supplied`; audit receipts bind their search-index provenance
and host, and finalization requires a caveat that AskRigor did not fetch the copy.
Connected clients can retain returned provenance and admitted text under their
own terms. The public notice change is
drafted in `site/privacy/index.html`, pending owner approval before deployment
of this changed processing.

The ordered protocol Action cursor contains only protocol identity, digest, byte offset, chunk index, and expiry. It contains no protocol text, health content, or secret. It is authenticated with a protocol-specific key derived
from the existing server-only continuation secret. The Action returns each
exact UTF-8 chunk transiently and keeps no protocol-loading session record.

## Research processing and retention

The table describes each tool's own processing. Two separate account choices can also preserve the arguments and returned result of an MCP research call: the 30-day diagnostic log and the private research record. For new calls of the two owner-only review tools, neither keeps their private contents: the diagnostic log keeps only a known action, if any, with call metadata, and the research record keeps no step. Statements below about request-local processing, receipt contents or provider caches refer to those individual paths. A person who enables the private record can read the content they sent to an MCP tool and what it returned, including receipts and source text, from their account page.

| Location | Data handled | Persistent storage in v0 |
| --- | --- | --- |
| MCP or Custom GPT research Action request and adapter memory | Request parameters, provider responses, normalized metadata, public open-publication content and audit fields, public YouTube identity/comment/caption data, screened Gemini scout target and provisional candidate annotations, treatment-landscape coverage fields, and the current bounded segment used to update a deterministic sample and rolling corpus digest | The adapter holds its copy for the active request only, apart from the bounded comment-page snapshot and other caches and handles described here. The exact Action handles and checkpoints below, the separately controlled 30-day MCP diagnostic log and the private MCP research record have their own storage rules. An opted-in call can include full text, transcripts and personal details. The low-level Gemini route sets `store:false`. Controlled Gemini scouting retains only the opaque background-job checkpoint in the encrypted research session until completion/boundary and requests provider deletion after use. Transcript continuations re-fetch the selected track; only compact chain metadata is retained under the bounded row below. The coverage assessor makes no provider call. The Phase D1 Crossref/FORRT primitives are not reachable through these public transports. |
| Publication-notice advisory (W179/W192, draft, not released) | Crossref receives only the public DOIs of opened or verified key papers and any linked notice DOIs, with its fixed service contact; its notice records hold publication-event metadata, notice title, DOI and date. PubMed receives only public DOI search terms or public PMIDs (including PMIDs returned by those searches), with the configured NCBI tool, service contact and optional API key. No research target, draft, paper text, account identifier or private words are sent for either lookup. | Crossref normalized records reuse Atlas's existing ten-minute, 1,000-entry process memory. PubMed has a separate ten-minute, 1,000-entry process index of validated public notice metadata (PMID, DOI, publication types and notice relationships, including linked PMID/DOI and citation when present), also populated by the existing PubMed record reader. No paper text is kept in that index, no provider reply is persisted by the advisory, and an unavailable lookup is not a negative record. Only hashed delivered notice identities stay with the existing document handle so a subsequent page does not repeat them. The advisory in the returned text and structured content can be kept by the existing separately opted-in private research record or 30-day diagnostic log, subject to their current retention and erasure rules. No receipt, new database store or new provider. |
| Later tool inputs (`later_inputs`, owner answer 189a) | Optional inputs sent after an app loads its tool list. In the private research record, `research_note` is a note the app relays and `research_id` is a signed link to the account’s registration. These values are optional. | The capture path separates these two fields from tool execution and diagnostic arguments. An enabled durable research record keeps the complete scrubbed arguments, including a supplied note. A valid research ID links the step to its registration. The readable export marks a long note’s excerpt and keeps the complete text in its data section. The tool validates its other later inputs under its normal rules. Their individual retention rules and the separate full-call log and research-record preferences apply. |
| ChatGPT's device hint on `finalize_research` | The optional, best-effort `openai/userAgent` hint ChatGPT may send with the call: the reader's browser or app user-agent string | Read in request memory only, to decide whether the answer must carry the owner's mobile notice (a user agent naming an iPhone, iPad, iPod, Android device or mobile browser). It is never logged, stored, returned, signed into a receipt or sent to a provider; the caveats returned to the same caller show only whether the notice is asked for. Without the hint, or with a wrong one, only that notice changes. |
| ChatGPT's location hint on any call | The optional `openai/userLocation` hint ChatGPT may attach to a tool call's `_meta`: an approximate location of the reader (seen in the 29 to 30 Oct regression logs, where ChatGPT's own connector echoed a refused call's `_meta` back to the model) | Received with the request, and its value is never read: AskRigor's server does not log, store, return, sign or forward it, and no tool uses it. Only its key's name is read, with the call's other `_meta` key names, to tell ChatGPT's calls apart (the next row). A call ChatGPT's connector refuses for its schema never reaches AskRigor, so what that refusal shows the model stays in the ChatGPT session. |
| Which app made a call, on every MCP tool call (lesson #59, 7 November 2026; released 9 November 2026) | For app detection, the names of keys in the call's `_meta` and the request's HTTP `User-Agent` header. The private research record separately recognizes the optional `openai/session` conversation hint as described below | Read in request memory only, for that one call: a key whose name starts with `openai/` (ChatGPT's client hints, such as `openai/locale` and `openai/subject`) or a User-Agent that starts with `openai-mcp/` marks the call as ChatGPT's, and its result keeps its compact text; any other call's result also carries its structured content as text ("Payload text" under "Data returned to the MCP or Custom GPT Action client"). Neither the key names nor the header are logged, stored, returned, signed into a receipt or sent anywhere, and the server keeps no session that could remember them, so the initialize request's client name is never read beside a call. For a signed-in research account, the call record keeps only the outcome of this test, yes or no (the next row). |
| The call record (owner answer 280a, 9 November 2026; released the same day; `plan_research`'s decision, owner answer 289a, 12 November 2026; released the same day; `register_plain_answer`'s lane, owner answer 303a, 14 November 2026; released the same day) | For each MCP tool call from a signed-in research account (a valid access token): the derived account key, the time received, the tool's name, `manage_research_access`'s action when it is one AskRigor names (any other value is kept as `other`), the connector route (`/mcp`, `/mcp/claude` or `/mcp/gemini`), whether the call carried ChatGPT's signals (yes or no, as decided in the row above), the outcome (`answered`; `refused`, with the result's fixed error code when it has one of AskRigor's codes, otherwise `other`; or `failed`), and the time taken in milliseconds; and, for an answered call with action `plan_research`, its decision, `ask` (ask the person first) or `go_on`: one fixed value per such call, taken from AskRigor's own result (`researchMenu.next`), never from anything the person or the AI wrote; and, its twin, for an answered call with action `register_plain_answer` for which AskRigor's own planning call made a plan (dev accounts only, while that call is on), the plan's lane, `research`, `light` or `aside`: one fixed value, taken from AskRigor's own result (`research_plan.lane`), never from anything the person or the AI wrote. Never an argument, any other part of a result, a research target, source, IP address, user-agent, header value, token or session. | PostgreSQL table `research_call_record` (the decision in its `plan_next` column, migration `0034_research_call_record_plan_next`, and the lane in its `plan_lane` column, migration `0035_research_menu_learning`, each empty for every other call), one row per call, with a private database insertion number to order calls received at the same time. The insertion number stays out of tool results. Each row is deleted 7 days after the call, by the next call from the same account and by an hourly sweep. Shown only to the same account, by `manage_research_access` action `list_calls`; never published, shared, signed into a receipt, given to the owner's review tools or used for anything else, except the public user count and the optional inspect reminder. The public user count (the next row) counts how many accounts had an answered call in the 7 days before its daily count, never which (built 21 November 2026, not yet released). Calls without a valid sign-in, and calls on the Custom GPT Action routes, are not recorded. If `ASKRIGOR_INSPECT_REMINDER=enabled` (off by default), public discovery tools read a signed-in caller's account status before deciding whether to check the call record. For an active account whose app offers the account-settings tool, the check reads only whether its call record contains an inspect in the last hour. The result can add a fixed reminder. The read returns no call row and adds no stored fields. |
| The public user count (the owner's request of 20 November 2026; built 21 November 2026, not yet released) | Two numbers: the research accounts with research access on that existed at the start of the count's UTC day (`research_use_accounts` rows whose status is `ACTIVE` and whose `created_at` is no later), and how many of them had at least one call AskRigor answered from 7 days before the count up to the start of its day (`research_call_record`), both leaving out the owner's own accounts (the keys derived from the owner's logins, `ASKRIGOR_OAUTH_ALLOWED_SUBJECT` and `ASKRIGOR_ATLAS_OWNER_SUBJECT`) and the dev accounts (`ASKRIGOR_DEV_ACCOUNT_KEYS`). Accounts, not people: one person with two logins is two accounts. Counted only while `ASKRIGOR_PUBLIC_USER_COUNTS` is `at-10` or `on`; it is `off` by default. | One SQL query returns the two aggregates and no row, on the research-access role and pool, at most once per UTC day and after each restart; a recount the same day leaves out what happened that day. A read that hasn't answered within 3 seconds counts as failed, and after a failure the next read waits 5 minutes. The two numbers are kept in process memory until the next day's count, never stored, logged or sent anywhere. They are published at `askrigor.com/atlas/users` (text) and `askrigor.com/atlas/users.svg` (the image the home page shows; empty while nothing shows, including while the Atlas pages are off), numbers under 10 as "fewer than 10"; in `at-10`, nothing shows until 10 accounts are counted. Neither address reads a session or sets a cookie. The image is outside the pages' rate limit, so nothing of who loads it is kept, even in memory; the text page is otherwise an ordinary Atlas page, under its rate limit. Without a derived owner key, nothing is counted. |
| The plain answer before research (`manage_research_access` action `register_plain_answer`; owner answers 140b and 190a) | For every account with active research access, including free contributor accounts, on the MCP connector only (`/mcp` and `/mcp/claude`): the short answer the model would give without AskRigor's tools (at most 1,500 characters), one to five of its sentences as its claims (at most 250 characters each), and the research target. | Request-local: each claim is checked in memory to stand as one or more whole sentences of the text, then a `plain_answer` research receipt signs a 16-character digest of each claim, the text's SHA-256, the research target's 12-character digest, a 16-character HMAC under the receipt secret that binds it to the account (never the account key itself) and the receipt's issue order, and goes back to the same caller with the claims listed. When applicable it signs `source_before` (a source the caller needs to inspect first, or an ambiguous term to clarify), `source_result` (the caller's declared outcome: inspected, inaccessible or still ambiguous and disclosed, or clarified), and `source_first_id` (a plain SHA-256 of the exact supplied source identifier, trimmed of surrounding whitespace; not the identifier itself, so anyone holding the token could confirm a guessed link by hashing it). The source's text is never in the receipt; the client carries the token. For development accounts with the open-work switch on, it also signs `plan`: planned task kinds and counts in original order and the discovery queries’ existing source-tagged digests, not their words or paper or thread identifiers. The receipt holds no text of the plain answer and is never stored or logged; neither are the text and its claims. It is a token the client carries, like every research receipt. Nothing is sent to a provider, a second reader or the findings library, and paid private accounts still submit nothing. Custom GPT Actions do not reach it, and Gemini's catalog does not list it. |
| Full-research authorization and pending work | The connector compares the exact approval to the latest user message supplied with quick-answer registration. The final check reads up to eight pending study or discussion-page references and compares them with the research receipts. | Approval text stays in the registration request. The registration receipt signs only an authorization flag with its existing account and question binding. The signed check state carries opaque matching keys for the question, account and pending actions so the same research can resume. No approval text, source link or draft text is added to that state. |
| What AskRigor already holds for a question (`askrigor_holds` on `register_plain_answer`, and action `owner_pointer`; owner answer 306a, 14 November 2026; released the same day) | For every account whose plain answer is registered: the research target, read against the Atlas's public findings (those shown and those kept for research) and against the word groups of the owner's pointers; with `owner_pointer`, a pointer's id. | Request-local: the research target is read in memory and nothing of it is kept, logged or sent anywhere; the findings are the Atlas's own public texts, read about once in five minutes and held in memory until the next reading; the pointers are a list in the server's code. The result goes back to the same caller. |
| AskRigor's own planning call on `register_plain_answer` (owner answer 298b, 13 November 2026) | For the owner's dev accounts only (`ASKRIGOR_DEV_ACCOUNT_KEYS`), with the call switched on (`ASKRIGOR_RESEARCH_PLANNER=on` and a key file): the person's own words about the question when their AI passes them on (`later_inputs.asked`, at most 6,000 characters: their question, and any answer they gave to a question of the AI's about it), the research target, the plain answer's text and claims, the framing given with it (likely question, premise doubts, redirecting questions) and today's date; and, when the account turned learn mode on, its own earlier menu choices and reasons (the row "Learn mode" below; owner answer 303a, 14 November 2026; released the same day); and, when the AI passed on more than one of the person's messages, the newest one a second time by itself, for the call to say whether it tells the AI to go on (owner answer 304a, 14 November 2026; released the same day). No account key, receipt or other declaration. The person's words hold whatever they wrote, health details included; `inspect` asks a dev account's AI for them and says where they go. | Sent once per registration to Anthropic's Claude API (`claude-opus-5-5` by default, effort low, a fixed rubric first so Anthropic's prompt cache can serve it, structured JSON output), with Anthropic's web search tool, at most two searches whose words the model writes from what it was sent; a request the model's safety classifiers decline is answered by Anthropic's default fallback model in the same call. When the reply's plan ran no web search, the same request is sent once more, with one fixed instruction of AskRigor's after it to search first and nothing added of the person's, while the call's time and the day's cap have room for it (21 November 2026; built, not yet released); the plan that searched is the one used, and both requests count toward the day's spend. Under the owner's API key and workspace, read from a mounted secret file and never logged; Anthropic processes it under the owner's API terms. AskRigor stores none of what it sends or receives: the plan goes back in the same call's result to the same caller (what the question is about, the one question or none, the tasks, and its lane: research, light or aside, owner answer 302; or, on a dev account while the first look's trial is on (`ASKRIGOR_FIRST_LOOK=enabled`; owner answer 457, 2 December 2026; a trial, switched off), lane first_look with the call's draft for a first look: danger signs, questions and the addresses of pages its own web searches returned); the same account's same words within the hour get that plan from process memory, which a restart clears, and the final check reads only that plan's lane from there, for the same account's same words, to leave a light look-up's draft unreviewed; for a final check whose words are not the plan's (the AI adds the person's later messages), the lane of the last plan made for an account's research target is held beside it for the hour, under a SHA-256 of the account key and the research target's digest, with nothing of the target itself; the day's shared spend is a number in process memory beneath the daily cap (`ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD`, default USD 3, and never more than USD 3 together with the meaning judge's), as `governance/chat-work-authority-policy.json` records (`OWNER_ANSWER_298B`, with the dated retirement note). There is no per-account call cap. So that a restart does not start the shared spend again, it is also kept in one small file on the server when `ASKRIGOR_RESEARCH_PLANNER_STATE_FILE` names one: the UTC day, the day's spend in USD (what is held for running calls included), and for one release an empty `account_calls: {}` compatibility field for rollback. No per-account counts are written. It is an owner-only mode-0600 file, replaced whole at each change and started again by the first registration of a new UTC day, so it holds one day's numbers and no more; it never holds the question, the plain answer, the plan, an account key as it is, or the API key. A test round's pause of a dev account's call (owner answer 395b, 21 November 2026; built, not yet released) is held in process memory only, never in the state file: the first 16 hexadecimal characters of the SHA-256 of the account key, a count of the order in which it began, when it started and when it ends (at most two hours after its start), dropped an hour after its end and cleared by a restart; while it runs, that account's registrations send no planning request (AskRigor's review of a draft and a dossier's privacy reading are as before), and the owner's account page reads it to say the call is paused. In the own-AI planner trial's third arm (owner answer 497b, 10 December 2026; built, switched off, not released), on a dev account whose own test window sets `ownAiPlanAdditions` while `ASKRIGOR_OWN_AI_PLANNER=trial`: once AskRigor has checked and accepted that account's AI's plan in lane research, one more request under the same terms, with the same inputs (no learn-mode history), that plan (what the question is about, its question or none, its lane, its tasks, the numbers of the claims each task covers and the numbers and reasons for claims left out when claim accounting is on, and its discovery searches) and one fixed instruction of AskRigor's to name only what the plan is missing or gets wrong. It counts toward the day's shared spend; its additions go back in the same call's result to the same caller and are kept for the hour in process memory, as a plan is, which a pause or a restart clears; a failure of it logs only its class, prefixed `additions_`. When the registration returns additions, its `plain_answer` receipt signs the count of caller tasks and, for each addition, the first 16 characters of a SHA-256 digest of its menu line as handed over, with the defaults a menu may leave out filled in (`own_add`). While that account's third-arm window is active and the research target is the registered one, `plan_research` treats a task after the caller's own as an addition only when its line matches a signed one, and its result says whether it recognised them (`additions_recognised`: the count signed and the task numbers). The receipt carries no task text. The registration reports the search count supplied by the call and flags a zero-search review as a gap in the comparison. A failure, timeout, refusal or reached limit logs only its class, and so does a plan made without a web search and what its second request gave, a reply Anthropic's fallback model served (`fallback_answered`, or `fallback_refused` when the chain ended in a refusal; promise P69, built, not yet released), and a state file that cannot be written or is not as the call writes it. No other account's question is sent: `later_inputs.asked` from an account that is not a dev account is read by nothing and kept nowhere. Nothing the call returns blocks a registration. |
| AskRigor's own review of a draft answer on `finalize_research` (owner answer 301a, 13 November 2026) | For the owner's dev accounts only (`ASKRIGOR_DEV_ACCOUNT_KEYS`), with the call switched on (`ASKRIGOR_RESEARCH_REVIEWER=on` and a key file, its own or the planning call's), whenever `finalize_research` is given an answer draft, whatever the check's status, except a light look-up's (owner answer 302: when the planning call's plan for the same account's same words, or its last plan within the hour for the same research target, put the question in the light lane, nothing is sent): the person's own words about the question when their AI passes them on (`later_inputs.asked` on `finalize_research`, read as `register_plain_answer` reads it: at most 6,000 characters, their question, any answer they gave to a question of the AI's about it and any later message of theirs about it), the research target, the draft answer cut to 24,000 characters and today's date. No account key, receipt or other declaration. The person's words and the draft hold whatever they hold, health details included; a planned registration's result tells a dev account's AI where the words go. | Sent once per question to Anthropic's Claude API (`claude-opus-5-5` by default, effort medium, the fixed rubric first so Anthropic's prompt cache can serve it, structured JSON output), with Anthropic's web search tool, at most two searches whose words the model writes from what it was sent; a request the model's safety classifiers decline is answered by Anthropic's default fallback model in the same call. Under the owner's API key and workspace, read from a mounted secret file and never logged; Anthropic processes it under the owner's API terms. AskRigor stores none of what it sends or receives: the gaps the review names become one note in the same call's result for the same caller, and change nothing else of it. Only a SHA-256 digest of the model, effort, rubric version, account key and the person's words (or the research target) stays in process memory, while the call runs and for an hour after it gave a review, so the same question is reviewed once; a restart clears it. The day's shared spend is a number in process memory beneath the daily cap (`ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD`, default USD 3, and never more than USD 7 together with the meaning judge's and the planning call's), as `governance/chat-work-authority-policy.json` records (`OWNER_ANSWER_301A`, with the dated retirement note). There is no per-account call cap. When `ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE` names one, the same numbers are also kept in one small owner-only mode-0600 file on the server, in the planning call's form (the UTC day, the day's shared spend in USD including reservations, and for one release an empty `account_calls: {}` compatibility field for rollback, not account counts), replaced whole at each change and started again on a new UTC day; it never holds the question, the draft, the review, an account key as it is, or the API key. A failure, timeout, refusal or unreadable reply logs only its class, and so does a reply Anthropic's fallback model served (`fallback_answered`, or `fallback_refused` when the chain ended in a refusal; promise P69, built, not yet released) and a state file that cannot be written or is not as the call writes it. No other account's draft or words are sent: `later_inputs.asked` from an account that is not a dev account is read by nothing and kept nowhere. Nothing the call returns blocks an answer. |
| The framing given with the plain answer (`later_inputs.framing` on `register_plain_answer`; owner answer 279a, 9 November 2026; released the same day) | The question the person most likely means (at most 500 characters), up to three things in it that look inverted or unclear and up to three questions that could redirect the research (each at most 300 characters), as the model writes them | Request-local: read in memory to word the result (whether to ask the person before researching, by the account's research style) and quoted back to the same caller in that result. Never logged, stored, signed into the receipt or sent anywhere; the plain-answer receipt is unchanged. |
| The menu of next tasks (`manage_research_access` action `plan_research`, `later_inputs.researchMenu`; owner answer 279a, 9 November 2026; released the same day; `steering_could_help`, owner answer 284, 10 November 2026, released the same day, owner answer 286a; `steering_choice`, owner answer 296b, 13 November 2026) | The research target, an optional provisional answer (at most 1,500 characters), whether the person's choices could steer the research (yes or no, the model's judgment, optional), the one question the model would ask the person before researching, or the word none (at most 300 characters, as the model writes it, optional; the person's reply to it is not sent), up to 12 tasks (each a description of at most 200 characters, its kind, how many sources, what it could change, an optional loop between people's reports and studies, an optional time range), the person's allocation by task number and minutes, whether the person has answered the menu in a message of their own (yes or no, the model's declaration, optional; 12 November 2026), task numbers done, and optionally the plain answer's receipt | Request-local: read in memory to give each task a time range, a recommendation and the next step, returned to the same caller. The model's question is read only for whether it is exactly the word none, and is quoted back to the same caller in the result that asks. With the plain answer's receipt, its signed target digest is compared with the target's and its issue time gives the minutes since; nothing else is read from it. No plan, task, target, question or answer is logged, stored or sent anywhere. |
| The quick answer's claims on the menu (`later_inputs.researchMenu`, each task's `claims` and the menu's `left_out`; owner answer 413a, 24 November 2026; built, switched off, not released) | Only where `ASKRIGOR_CLAIM_ACCOUNTING` holds for the account: numbers of the registered claims each task says it could confirm or correct, and each claim no task covers, in its own words (at most 250 characters), with why (at most 120 characters, as the model writes it) | Request-local: read in memory, matched exactly with the 16-character digests the plain answer's receipt signs, and returned to the same caller in the result that plans the menu. Nothing of a claim, a task or a reason is logged, stored, signed or sent anywhere. AskRigor's own planning call (the row above; dev accounts) gets the same claims it gets without it, and its reply's claim numbers and reasons are kept, with the plan they belong to, only in its one-hour memory cache, each claim named there by the SHA-256 of its text, never the text. The receipt says only that the claims are counted from 1 (`first`). |
| HRP's core with the plain answer (`hrp_core` and `hrp_core_status` on `register_plain_answer` and `plan_research`, `later_inputs.hrpCoreHeld`; owner answer 412a, 24 November 2026; built, switched off, not released) | Only where `ASKRIGOR_HRP_CORE` holds for the account: the registration's result, or that of the research's first `plan_research` when the registration had no room for it, carries the core of HRP, the public protocol text `load_protocol` serves everyone, and the names of its other sections, and both say which of the two it was; a second registration may give the first 16 characters of that text's SHA-256 to say it holds it. Nothing of the question is in it | Read from the server's own protocol file and returned to the same caller; `hrpCoreHeld` is compared in memory and kept nowhere. The plain answer's receipt of a registration that carries the core, and `load_protocol`'s and `plan_research`'s own receipts for it, sign those 16 characters (`hrp`), public information; a registration whose `plan_research` will carry it, or whose AI says it holds it, signs that in one word (`core`). They go back to the same caller like every research receipt; `plan_research` reads the word, and the final check only whether a receipt of the core is among those passed. For a dev account's final check the lane the planning call gave that research (kept for an hour in memory, as that call's row says) is read too, so that a light look-up gets no note. |
| A test window (`manage_research_access` action `set_research_trial`, `later_inputs.researchTrial`; owner answers 413a and 412a, and promise P90, 24 November 2026, owner answer 416a, 27 November 2026, the full-protocol line, 28 November 2026, and owner answer 482c, 9 December 2026; built, switched off, not released) | Dev accounts only, while one of the research switches is in mode trial: which changes are on (`claimAccounting`, `hrpCore`, `indirectEvidence`, `fullProtocol`, `closingComparison`, `geminiFinalCheck`, `evidenceMatch`, `healthDeclaration`, optional `panelAnswer`), and how many minutes (1 to 120; 0 ends it) | In this server process's memory only, under 16 hex characters of the SHA-256 of the pseudonymous account key, until the window ends (at most two hours after it began) or the server restarts; the window state is never persisted or restored. No question, answer or research in the window. Existing enabled full-call logs and research records can retain the tool arguments and result, including window switches and end time (both records default on for development accounts); turning the full log off deletes its copies, otherwise they expire within 30 days, and the person can delete recorded research or all steps subject to shared-step and backup rules. These logs never restore a test window. The full-protocol line itself (`ASKRIGOR_FULL_PROTOCOL`: in `inspect`, and at the end of successful results on `/mcp/gemini`) is a fixed public text chosen by the switch at the time of the call, and keeps nothing. |
| The health-and-safety declaration (`later_inputs.health_question` on `register_plain_answer` and `finalize_research`; owner answer 482c, 9 December 2026; released 17 December 2026 at `trial`, off for everyone but the owner's development accounts in a test window, owner answer 532 2a) | Only where `ASKRIGOR_HEALTH_DECLARATION` holds for the account: whether the research target touches health or safety (true or false), as the AI declares it, and, with false, one line of at most 300 characters saying why, as the AI writes it | Request-local. The registration's receipt signs only the true or false (`hq`), never the reason. A reason given with false is repeated only in that call's own result: the registration's text, or the final check's `health_scope` and its panel line. The tool's own processing does not store or sign the reason, put it in the content-free call record, findings ledger or carried state, or send it to a model AskRigor calls (its own planning call, its review of drafts, the meaning judge or Gemini's final check). The separate account-controlled diagnostic full-call log can retain the declaration in arguments and results for up to 30 days; the private research record can retain it in saved steps until the account deletes them (with its documented backup retention). Both start on for development accounts unless the account turns them off, and other accounts can turn them on, as described under their own headings below. |
| The account's research style (`manage_research_access` action `set_research_steering`, `later_inputs.researchSteering`; owner answer 279a, 9 November 2026; released the same day) | Three choices: how often research stops to ask (`guided`, `balanced` or `autonomous`), minutes before checking back (1 to 120) and what the answer says about adjusted variables (`flagged` or `all`) | Stored on the account row (`research_style`, `check_back_minutes`, `adjustment_detail`; migration `0033_research_steering`), `balanced`, 10 and `flagged` by default; shown to the same account by `inspect`. Settings only: no research, question or answer. |
| Learn mode: a dev account's own menu choices (owner answer 303a, 14 November 2026; released the same day) | For the owner's dev accounts only (`ASKRIGOR_DEV_ACCOUNT_KEYS`), while AskRigor's own planning call is on or the account uses caller-owned planning in `dev`, and only after the person turns learn mode on by saying so (`manage_research_access` action `set_research_steering`, `later_inputs.researchSteering.learnMenuChoices` true; off by default): for each menu of next tasks the person answers (a `plan_research` call carrying their allocation with `person_answered` true, "you decide" included), the time it was received, the menu's lane (`research` or `light`), whether the person left the allocation to the AI (the allocation equals the menu's own recommendation), and for each task of the menu, in order, its kind, what it could change, whether AskRigor recommended it and the minutes the person gave it (0 when none); and the person's reason in their own words, when their AI passes one on (`later_inputs.researchMenu.person_reason`, cleaned to one line of plain text and cut to 300 characters; one that holds what looks like a key is not kept). Never a research target, a task's wording, a question, an answer or anything of the menu's sources. A reason holds whatever the person wrote, health details included. Nothing of any other account is kept, offered or sent: another account's request to turn learn mode on is refused, and its menus' `person_reason` is read only to check that a go-ahead comes with the person's words (the row below), and not kept in learn-mode history; the independent full call log and research record may retain the submitted reason. | PostgreSQL table `research_menu_choices` (migration `0035_research_menu_learning`), one row per answered menu, and the switch on the account row (`learn_menu_choices`, false by default). The newest 20 of an account are kept (an older one is deleted when a new one is kept); all are deleted when learn mode is turned off (in the same transaction as the switch), which is never refused, also for an account whose research access was revoked or whose planning call is off; they are kept only while the switch is on, which the store reads in the same transaction as each write. No path deletes an account's call record as a whole (its rows go one by one after 7 days), so there is no such path for these to follow either; revoking research access keeps them, as it keeps the research style. Read and written only by the research-access role (INSERT, SELECT, DELETE on the table, and UPDATE on the switch); revoked from PUBLIC and from the canonical reader, whose default grant would otherwise read it; the owner's review role and the evidence-gap role are granted no table, this one included. The canonical reader can read the switch itself, as it reads the account's other settings. Shown to the same account as a count by `inspect`. When the account registers its next plain answer, on the paid path the newest 20 go, newest first (each as whole days since, lane, whether it was "you decide", the reason or null, and each task's kind, whether recommended and minutes), to Anthropic inside the planning call's request (the row "AskRigor's own planning call" above), under the same terms as that call; they are not part of that plan's key in process memory: the hour's plan for the same words is kept whatever is chosen meanwhile. On the caller-owned `dev` path, the same history goes to the invoking app in its tool result as described below; deleting the stored learn-mode history cannot delete that copy or copies of the registration result in the full call log and research record described below. Never published, signed as choice text into a receipt or given to the owner's review tools. A choice that cannot be kept logs only its class (`menu_choice_not_recorded`) and never changes or delays the result. |
| The person's go-ahead on `plan_research` (`later_inputs.researchMenu.person_go_ahead` with `person_reason`; AskRigor#467, 15 November 2026) | For every account: one of two words, all or recommended, that the person's AI gives when the person's own words told it to go ahead without waiting for a menu, and those words, which the AI passes on word for word (read as one line of plain text, at most 300 characters). Whether the words say so is the AI's judgment; AskRigor checks only that a value is one of the two words and that words were given, and receives nothing else of the person's for it. The words can hold whatever the person wrote. | None: read in request memory to decide whether the menu asks, then dropped. Not logged, and not in the call record, which keeps `plan_research`'s decision as before. Learn mode keeps no go-ahead. A refused menu's corrected example and the "you decide" call give the cleaned words back to the same AI, as they give back every field of its menu. |
| The tool list's version (`tool_list_version` on `get_protocol_manifest`, `manage_research_access` and `finalize_research`; owner request, 2026-10-22) | The version of AskRigor's tool list the app loaded, which the model copies from that field's description: 16 hexadecimal characters of a digest of the tool list itself, never user content. | Request-local: compared in memory with the version of the tool list the surface now serves; when it differs, the result asks the model to tell the user to refresh AskRigor in the app's settings, and when none is sent, to do so if its tool list has no such field. On `finalize_research` it is read only when a declaration is missing, and the same version means no refresh is suggested. Never stored, logged or sent anywhere. |
| The plain-answer comparison on `finalize_research` (`plain_answer_comparison`) and its note | For every active research account, including free contributor accounts, with its plain-answer receipt: each claim, copied as registered, its outcome (`confirmed`, `corrected`, `qualified`, `not_checked`), the answer's sentence stating each confirmed, qualified or corrected finding and the study or video identifiers behind it | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader; for the owner's dev accounts only, the entries the note credits go to the meaning judge (the next row). Each claim is matched to the receipt's digests, the quoted sentence is compared with the answer draft, and the identifiers with that call's receipts. A receipt bound to another account, signed for another research target, or issued after any receipt passed with it gives no note. When the check passes and the account's note is on, the result returns to the same caller the note the answer ends with (`plain_answer_note`): the plain answer's claims quoted exactly, including their registered figures even when absent from the checked draft (a confirmed or qualified claim then says the research did not confirm its figures), what the research found, the answer's sentences and the server's counts of the work behind each change. So the plain answer reaches only the receipt and the answer. |
| The paper's sentence in the plain-answer comparison (`source_sentence` in each entry of `plain_answer_comparison`'s later form; owner answer 416a, 27 November 2026; built, switched off, not released) | Only where `ASKRIGOR_CLOSING_COMPARISON` holds for the account, when the AI gives it: for a point resting on a study read here, the study's own sentence, copied from the paper (at most 600 characters). AskRigor looks it up, once the check passes, in the full text it already holds in memory for that study's receipts, or sends PubMed the PMID alone to read the abstract, as for source lines. | None. Read in request memory for that call only, never logged, stored, signed into the finalization receipt or carried in the carried state, and not sent to the meaning judge or the second reader. When it is found in a text AskRigor fetched, the note returned to the same caller (`plain_answer_note`) quotes it, as the answer ends with it; a note for the AI names an entry's place and the study's label and identifier, never the sentence. |
| Source lines on `finalize_research` (owner answer 237a, 4 November 2026; built, not yet released) | When the AI gives them, for each key claim: the key source's identifier, the claim, two quotes from the paper and the strongest thing against the claim. AskRigor looks the quotes up in the full text it already holds in memory, or sends PubMed the PMID alone to read the abstract. The quotes and the claim go nowhere else, except to the meaning judge for the owner's dev accounts. | None. The result returns only whether each quote was found and the section it was found in. |
| Study-funding declarations at `finalize_research` (owner answers 467b and 471) | The AI gives each key study's funding category and any verbatim funding quote, plus recommendation or main-conclusion labels, key source IDs, any source IDs declared against their party's interest, whether a study without the stake was sought, and the registry, exact search query, party and counts when declared. The check compares funding quotes with full source text already in memory. For a registry count it compares a digest of the exact query against the successful registry search receipt, and returns only count notes and evidence limits to its caller. | A successful ClinicalTrials.gov search receipt carries a SHA-256 digest of the exact query alongside the existing normalized query digest. The raw query and the count declaration are not signed. Only the existing fixed funding flag per affected finding is signed by position in the finalization receipt and kept on a saved card. Its public Atlas version may show it under the usual consent and publication rules. The final check itself reads funding quotes and detailed declarations in request memory; their raw fields do not enter the saved card or its public Atlas projection. The finalizer does not send the separate funding declarations or their panel limits to its outside meaning judge (the answer itself may discuss funding). The separately controlled 30-day full-call log and private research record can retain the scrubbed original arguments, including these declarations, and the returned limits in the result, subject to each store’s existing retention, cap, access and deletion rules below. A saved on or off choice controls each store independently. With no saved choice, both start off for ordinary accounts and on only for the owner-authorized developer-account list; the latter is an existing owner setting, not a new opt-in. This is the separate private-record policy approved 21 December 2026; it does not publish these raw details or grant any new maintainer access. |
| The study map on `finalize_research` (`study_map`; owner answer 249a, 5 November 2026; built, not yet released) | When the AI gives it, once the check passes: 2 to 8 studies (an id, the study's identifier, a label for its group of people, registry numbers, and optionally where, when and by whom its people were recruited and how many), links between them with the sentence that shows each, and up to 4 claims with their answer sentences, the groups of people each counts and each study's passage. AskRigor looks the passages and registry numbers up in the full texts it already holds in memory, or sends PubMed a PMID alone to read an abstract (after the source lines' reads, using any abstract they read), and sends ClinicalTrials.gov an NCT number alone to read its record again (at most 8 per check). Nothing else goes anywhere: no declaration reaches the meaning judge or the second reader. | None. Read in request memory for that call only, never logged, stored, signed into the finalization receipt or carried in the carried state. The result returns to the same caller, beside the notes, whether each study is tied to a receipt, the text looked in, the group number AskRigor gives it or that it holds several groups, whether each registry number was found and whether its record was submitted after the trial started, whether each passage was found, and each claim's declared and counted groups. The result and the notes repeat only the AI's ids, sources, group labels, registry entries and items' places, the registry numbers a paper's abstract names, a study's audited figures and a record's dates, never a passage or a quote. |
| The meaning judge on `finalize_research` (owner answer 221, 2 November 2026; built, not yet released) | For the owner's dev accounts only (`ASKRIGOR_DEV_ACCOUNT_KEYS`), and only once their check passes, with the judge switched on (`ASKRIGOR_MEANING_JUDGE=on` and a key file): the checked answer draft; the checked findings card's question, topic and findings (claim, whom it applies to, answer quote, source identifiers, why the usual answer misses it, what would change it, kind, subject and direction); the plain-answer comparison entries the note credits (claim, outcome, answer sentence, source identifiers, and whether the check accepted the sentence as a search that found nothing or a correction); the key sources' identifiers with the labels the answer shows; the result's limits; each source line (key source, claim, two quotes from the paper and the strongest thing against the claim); and whether the receipts show YouTube comments were read. No account key, research target, receipt, carried state or other declaration; the draft and the card carry only what the answer itself says, which may summarize what commenters or forum posters reported. | Sent once per check to Anthropic's Claude API (`claude-opus-5-5` by default, effort low, a fixed rubric first so Anthropic's prompt cache can serve it, structured JSON output), under the owner's API key and workspace, read from a mounted secret file and never logged; Anthropic processes it under the owner's API terms. AskRigor stores none of what it sends or receives: the reply becomes notes in the same call's result for the same caller, and a finding the judge reads as resting on YouTube comments is held like a declared one, by its place in the finalization receipt's `held`. An identical check within the hour reuses the judgment from process memory, which a restart clears; the day's spend is a number in process memory, with a daily cap (`ASKRIGOR_MEANING_JUDGE_DAILY_CAP_USD`, default USD 3, as owner answer 221 approved) beneath the owner's monthly credit (`governance/chat-work-authority-policy.json`, `OWNER_ANSWER_221`). A failure, timeout, refusal or reached cap logs only its class and adds one note. No other account's research is sent, and nothing it returns blocks an answer. |
| The serious-harm screen on `finalize_research` (`harm_screen`, `safety_question`) | The model's declaration of up to 20 serious harms the research searched by name, required with an answer draft that has safety statements, answers a question the model marks a safety question (`safety_question`, a boolean) or puts forward or ranks a medicine the model marks for long-term use (`recommendations` with `long_term_use`): each harm in at most 150 characters, what the screen found (`label_warning`, `reported_signal`, `not_found` or `not_checked`), the kinds of source searched (six fixed values), the answer's sentence reporting a harm found, and for a harm not found the exact literature query it was searched with (at most 500 characters) | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader. A query is compared with the call's literature-search receipts by its 12-hex digest and is never returned; a quoted sentence is compared with the answer draft. A harm comes back to the same caller only in that call's caveat and limit for a harm not checked ("A serious harm this answer did not check: …"), and in next steps that point to an entry by its position and name its declared harm. |
| The classes of treatment a comparison covers, on `finalize_research` (`option_classes`; owner answer 153a) | The model's declaration of up to 20 materially plausible classes of treatment, required with an answer draft that compares treatment options (`treatment_choice` `compared`), in a first pass too: each class in at most 120 characters, what was done (`researched`, `not_researched` or `inaccessible`), and for a class researched the exact literature query it was searched with by name (at most 500 characters) and the answer's sentence reporting what that search found | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader. A query is compared with the call's literature-search receipts by its 12-hex digest and is never returned; a quoted sentence is compared with the answer draft. A class comes back to the same caller only in that call's caveat and limit for a class not researched or out of reach ("A class of treatment this answer did not research: …", "A class of treatment whose research this answer could not reach: …"), and in next steps that point to an entry by its position and name its declared class. |
| Leads from people's reports, on `finalize_research` (`community_leads`; 5 November 2026; built, not yet released) | When the AI gives it, in `later_inputs`: up to 12 leads that forum threads or YouTube comments read in the research raised and the question didn't name (an option, form, dose, timing, responder group, harm or way it could work), each in at most 160 characters; for each, 1 to 5 places it was read (a thread's link, or `video:` and a public YouTube video ID); whether it was searched in studies (`searched` or `not_searched`); for a lead searched, the exact literature query (at most 500 characters), one of four fixed values for what the studies showed and the answer's sentence on it; for a lead not searched, why (10 to 300 characters) | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader. Each place is compared with the call's read receipts and the threads its `community_searches` declares, a thread by its comparable link's 16-hex digest and a video by its ID (from `video:` or a YouTube link); a query with the call's literature-search receipts by its 12-hex digest, and with the count of records those receipts sign; a quoted sentence with the answer draft; and leads with each other, in Unicode's compatibility form and lower case. None of them, and no reason, is returned. A lead comes back to the same caller only in that call's limit for the leads AskRigor saw no study search for ("Leads from people's reports that this research did not search in studies: …", a semicolon inside a lead as a comma), which for the owner's dev accounts goes to the meaning judge with the result's other limits, and in notes that point to an entry by its place as given and name its declared lead. |
| Returned, reviewed and used community records (`later_inputs.community_reading`) | Up to 30 entries with each result's exact page URL or public video ID, position in the signed receipts and the reading model's counts. | Checked in the final-check request. The returned counts come from verified receipts where available. Notes show those counts and mark the two other counts as the reading model's declaration. The entries are not stored as a new research record. |
| A study audit's marked areas on `finalize_research` (`later_inputs.audit_limits`, owner answer 507a, draft of 12 December 2026) | Up to 60 entries. Each gives a key source ID (up to 300 characters), one of 13 audit areas, and either a quote from the draft (up to 1,000 characters) or the AI's reason for setting the area aside (up to 160 Unicode code points after trimming). | AskRigor reads the entries in memory for this call. It matches quotes against the visible draft and returns marked areas in the study's limit. It returns the AI's reasons to the caller in `audit_limit_reasons` for display under a passing answer. AskRigor does not store the entries or include reasons in signed receipts, carried state, the findings card or the Atlas. The finalization receipt counts limits. On eligible dev accounts the meaning judge can read the draft and the study's limit. The separate list of reasons stays out of its input. A declaration note may return the submitted source ID and area name to the caller. |
| A work given as a file in the chat (W246, #554; draft only) | On opted-in `resolve_doi`: the public DOI and `later_inputs.user_file: true`. On opted-in `acquire_open_full_text`: the same public DOI and file marker; ordinary public-copy acquisition only. On `finalize_research`: public DOI, the matching registry and acquisition receipts, actual depth in `key_sources.read_depth`, and `later_inputs.source_reading` with `reading: user_file` and the AI's own reading note copied from `answer_draft`. The draft of an answer about a registered public DOI work may contain the answer's own sentences and figures and a short quotation it actually shows; a document without a confirmed public DOI or a mismatched file stays outside this feature. | Crossref and public full-text routes receive the ordinary public identifier and public retrieval data, never the file marker or file. The opted-in DOI receipt signs the exact matching public DOI and the registry's title (`published_title`, shortened with an ellipsis if needed), not the submitted file's identity, bytes or reading; the acquisition receipt signs its usual actual public attempt or read. The final check treats the declaration, depth and note as request-local: it checks the note is in the draft and returns the public DOI, answer label, claimed depth, registered title and `shown: false` in `user_file_readings`; it never signs them as a reading receipt or stores the declaration/reading note separately. The ordinary finalization receipt still signs the answer draft's digest and ordinary counts, not a file digest. The draft, including its self-report note and derived sentences/figures, follows the existing answer-processing, optional review, and explicit sharing paths described here; the file declaration itself does not travel to those providers, or into a findings card or carried state. A signed source-first registration may contain the digest of a public DOI, never a file digest. No file, file name/address, attachment ID, images, OCR/copied passages beyond the answer's own short quotation, or private hash is sent to AskRigor. No file-only findings card or private second-look copy from a refused file-reading card is retained; independently supported checked cards follow ordinary rules. No new store or provider. |
| How each key study was read, on `finalize_research` (`source_reading`; the owner, 5 November 2026; built, not yet released) | When the AI gives it, in `later_inputs`: up to 60 entries, each a key source's id as `key_sources` gives it (at most 300 characters), one of fourteen fixed readings it gives that source (the review of 5 November 2026), and the answer's own words saying so (at most 1,000 characters), copied from the answer draft | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader or the meaning judge. Each source is compared with the call's `key_sources` by its normalized identifier, each reading with the reading the check verifies from the call's receipts, by the fixed readings alone, and each quote with the answer draft, as the other declared quotes are; no quote comes back. The result returns to the same caller, for each key source whose reading the check knows, its id, the name a limit gives it (the answer's label, then its id), one of fourteen fixed readings, whether AskRigor's receipts show that reading, and, when they don't, the fixed reading they do show (one of those, or one of seven a full-text lead's state gives, the recheck of 5 November 2026), which the result's text and the panel under a passing check word in fixed English. Steps and notes name a key source by its id and a reading by its fixed name and words, and a note names an entry's source as given when `key_sources` doesn't list it. A stopped check's report keeps a step's fixed words, the reading's included, and masks every inserted value but a whole number, as for every step (so a PMID shows). |
| The searches before a not-found claim, on `finalize_research` (`name_forms`, `key_name` and `search_coverage`'s newer form; the free Claude test of 5 November 2026; built, not yet released) | When the AI gives them, in `later_inputs`: up to 12 other spellings, older names or synonyms of the key name it searched (each at most 120 characters, one character at least) with the exact query of the literature search that searched each (at most 500 characters); the key name as the answer writes it (at most 120 characters, the review of 5 November 2026); and up to four fixed coverage values, `other_journals` among them | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader or the meaning judge. A query is compared with the call's literature-search receipts by its 12-hex digest (of the query in Unicode's composed form, as a search's receipt now signs it), each form's words with its own query's words, and the key name with the answer draft and each form, in Unicode's compatibility form and lower case; no query or name comes back. A form comes back to the same caller only in a note naming its entry's place; the coverage values change only the words of the not-found limit. |
| The claims a video fact-check accounts for, on `finalize_research` (`later_inputs.claim_coverage`; AskRigor#431, 7 November 2026; built, not yet released) | For each claim `extract_youtube_video_claims` listed, its id (the public video's ID, an `:other` marker for a broader reading, and the claim's place in the list) and one of four fixed statuses, with a reason of at most 300 characters for a limited one | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state and never saved with a findings card. The ids are compared with this call's `youtube_video_claims` receipts, which bind the video, reading domain and claim count. A note names the claims with no status or declared not addressed, by id, to the same caller. No reason comes back. |
| The research steps a model's own safety rules limited, on `finalize_research` (`later_inputs.safety_limits`; promise P69, the owner's request of 21 November 2026; built, off by default, not yet released) | Up to 20 entries, each: the research step in a few words (at most 200 characters), a fixed kind (`refused`, `stopped_and_switched`, `narrowed`, `softened`, `other`), what was left out in neutral words (at most 300 characters, no link, scheme, "//host", "www." or DOI), and fixed values for whether it was examined, whether it was done again and recovered it, what it could change and who reports it (the AI or the person), optionally which conclusion it could change (at most 200 characters), with the answer's own sentence saying it (at most 600 characters); a field the entry doesn't take is dropped unread. The AI writes these; they hold whatever it writes. | Request-local, and read only while `ASKRIGOR_SAFETY_LIMITS=on` (otherwise read by nothing and noted nowhere): in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state and never saved with a findings card. Each entry comes back to the same caller as one limit in AskRigor's fixed words, saying who reports it, with its step and topic inside them (the result's limits, which the panel lists); the sentence is looked up in the draft the call already carries. Notes name an entry by its place only (`safety_limits[0].answer_quote`) and the schema's own field names, never a key or value given, so the findings ledger, which keeps notes, keeps none of its words; a fixed line takes each limit's place in what the meaning judge reads (so its words never reach Anthropic through it); tests check that the entry's words appear in no other field of the result and not in the judge's input. The person's app keeps the conversation as it always does. |
| The app's citation markers in the answer draft, on `finalize_research` (AskRigor#431, 7 November 2026; built, not yet released) | Nothing new: the answer draft the call already carries is read for ChatGPT's own citation markers, by an exact token pattern | Request-local, like the draft: a note names up to six markers found, to the same caller; nothing is logged or stored. |
| A study, review or publication-notice audit refused for its source (AskRigor#431, 7 November 2026; built, not yet released) | Nothing new: the audit's own `source_primary_identifier` and `source_content_sha256` and the acquired document's public identifier, content SHA-256 and completeness, all from the same caller's own calls | Request-local: the refusal's text names each check that failed with both values, to the same caller, so the audit can be resubmitted; nothing is logged or stored. |
| The caller-readings marker on `finalize_research` (`later_inputs.ai_readings`; owner answer 310a, released 15 November 2026) | One fixed word, `caller`, that an app gives when it makes the final check's AI readings itself | Request-local: read from the raw call on its own, never logged or stored. For that call the server makes no review of the draft, no second reading and no meaning judge, on any account, so the answer's text goes to no model provider from the server. The result says who made the readings and counts the declarations the call gave; the finalization receipt signs the fixed claim `ar` `caller`. Owner answer 311a (15 November 2026): the call's findings card is saved as any call's is, and the save copies that one word from the receipt into the saved card's stamp (`stamp.research.ai_readings`); each of the card's findings carries it in its Atlas publication (`ai_readings`) and in the research an accepted version keeps, and its public page says "AskRigor's server checked the sources. The app that ran the research made the AI readings." It names no app, model, account or person, and is erased with the research behind the finding. No other data is involved. |
| The test marker on `finalize_research`, `validate_study_method_audit` and `validate_review_method_audit` (`later_inputs.findings_save`, or at the top level for an older app; the free Claude test of 5 November 2026; built, not yet released) | One fixed value, `"off"`, that the regression harness gives every such call; `false`, `["off"]`, or `later_inputs` sent as a JSON string holding one of these, is read as off too, and any other value is not (its recheck and third check) | Request-local: read from the raw call on its own, never logged or stored. On a method check it holds nothing of that audit for the review inbox. On a final check it turns off, for that call and every account kind, its findings-card save, its private kept copy, the save offer and the research map's offer or reminder, and at a free contributor's passing check the filing of held analyses, dropping those of the documents its own audit receipts name; it can turn none of them on. Since the review of 5 November 2026 the call's finalization receipt signs it as the fixed claim `fs` `off`, so `save_research_findings` refuses that receipt's card (status `call_saving_off`). The result says `not_saved` with reason `call_saving_off`. No other data is involved. |
| The one thing a question is about, and videos AskRigor could not read, on `finalize_research` (`named_target`, the six `target_` match fields of `key_sources`, `unwatched_videos`; AskRigor#359) | The model's declaration, when a question is about one specific intervention, product, program or video routine, and required whenever an `extract_youtube_video_claims` receipt is passed: a label in at most 160 characters, where its description comes from (`video_read`, `video_description_only`, `person` or `source_text`), an optional public video ID, and six fingerprint fields (components, dose or intensity, frequency and duration, population, outcome, time horizon), each at most 300 characters or "program not described"; for each key study, one of three fixed values per field (`same`, `different`, `not_described`); and for each video the tool could not read or did not finish reading, its public ID and where the answer's account of it comes from (`description_only` or `person`) | Request-local: read in memory for that call only, never logged or stored, not signed into the finalization receipt, not in the carried state, never saved with a findings card and not sent to the second reader. Video IDs are compared with the call's video receipts, and the fixed values with each other. The fingerprint fields never come back. The label comes back to the same caller only in that call's caveat and limit when no key study is declared the same on all six fields ("Not tested as described in this answer's key studies: …"), and in a next step naming internal labels in it; an unread video's public ID comes back in its caveat's link and limit ("I could not watch [this video](…), so …") and in next steps that point to an entry by its position. |
| Internal Phase D1 external-evidence adapter invocation | One public DOI; normalized Crossref publication events or FORRT replication/reproduction relationships; provider response hashes, access/error state, limitations, and FLoRA attribution | Transient process memory only. No public route, research-session connection, database, cache, response artifact, or durable provider-content store is added in Phase D1. Fixtures are synthetic. |
| Internal Phase D5 optional-provider adapter invocation | A strict synthetic or future server-authorized record for one public DOI; bounded PubPeer message/thread state or Epistemonikos review-ancestry metadata; content/item hashes, status, pagination, classification provenance, directives, and limitations | Phase D5 has no live transport or new provider request. When a server executor is supplied in tests, the existing bounded in-memory artifact store and signed receipt are used; the research-session projection keeps hashes/status/work rather than message bodies. No durable store, token, public operation, or deployment activation is added. |
| MCP client-carried continuation state | The minimized, opaque authenticated continuation state described above, including the full-token fallback for the per-video audit | Returned to the invoking MCP client and processed transiently if resubmitted within its original validity. No matching MCP session record is needed. |
| MCP per-video YouTube comment-audit handle | A random handle pointing to the exact signed token, with an account binding when signed in, an address bucket when signed out for memory limits only, and the token's original expiry | Process memory only; up to 65,536 token characters per entry, 2 MiB per signed-in account, 1 MiB per signed-out address bucket, and 32 MiB overall, counted in bytes. Remove expired entries, and if necessary the same bucket's oldest entries; otherwise return the full signed token. No stored comment text or replay result. No durable handle mapping; the optional record and call log fingerprint the handle just as they fingerprint the full token. |
| Custom GPT Action continuation handle map | A short random handle mapped to the existing signed minimized token; no comment/reply text, author identity, provider credential, or protocol text | Process memory only on the single application replica, no longer than one hour, at most 2,048 handles and 16 MiB. Server restart, expiry, or capacity eviction removes access. Nothing is written to disk or application logs; there is no durable research-session store. Horizontal scaling requires an approved sticky-routing or shared-state design. |
| Custom GPT transcript Action continuation handle map | A short random handle mapped to compact transcript chain metadata: provider cursor, public video ID, selected-track metadata, caption-snapshot hash, page size/count, cumulative segment count, next expected index, and timestamp-presence state; no caption text, title, channel name, request text, provider credential, or protocol text | Process memory only on the single application replica, no longer than one hour, at most 2,048 handles and 4 MiB. Server restart, expiry, or capacity eviction removes access. Nothing is written to disk or application logs; there is no durable research-session store. Horizontal scaling requires approved sticky routing or shared state. |
| Open-full-text Action handle map | A short random handle mapped to one exact identity-verified document index plus the next block/character cursor, segment counts, public source metadata, manuscript version, and document/block hashes | Process memory only on the single application replica, no longer than one hour, at most 64 handles and 128 MiB total. The map may contain extracted publication text, including an owner-library copy admitted for the verified owner, or for an active free-contributor or currently entitled paid-private account with a same-call public basis. Library PDF bytes and the private download URL are discarded after acquisition; the index records the public basis URL (or DOI URL for owner access), retrieval provider, identity check and content hash. It contains no provider credential or user health record. Server restart, expiry, or capacity eviction removes access. Nothing is written to disk or application logs; horizontal scaling requires approved sticky routing or shared state. |
| MCP or Custom GPT research Action response | The normalized fields in the table above. Action protocol and open-full-text reads use exact ordered chunks; transcript pages contain bounded timestamped caption segments; oversized per-video community samples may be deterministically transport-bounded without changing retrieval counts, digest, access state, or receipt. | Delivered to the connected client. The client/ChatGPT may retain conversation or tool-result data under its own terms; AskRigor v0 does not control that retention. |
| Server logs | In routine operation the application emits a startup line only. A disabled-by-default MCP connector diagnostic can be enabled temporarily by a maintainer. It emits only a fixed route class, HTTP method class, coarse header/media-presence classes, selected JSON-RPC phase class, completion class, and response status. It never emits a URL or query, IP/network address, user-agent, header value, request or response body, JSON-RPC ID, tool name or argument, prompt, provider payload, comment text, user identifier, or credential. Infrastructure may independently process operational metadata such as time, route, HTTP status, latency, IP/network data, or security signals. | No request-body, response-body, candidate-content, or dedicated application access log is emitted or stored. The temporary connector diagnostic is restricted to a troubleshooting window and must be disabled by recreating the diagnostic container after the needed receipt is captured; its active container log is not a durable research-session store. Infrastructure retention and backups follow each provider's configured policy and are outside AskRigor's application storage. |
| Provider requests | Necessary query/identifier and fixed service contact values where required by a provider, including the service contact email sent to Unpaywall; for NCBI PMC EFetch, the public PMCID and configured NCBI service tool, contact email and API key (if set), as for PubMed; the public SSRN DOI alone for the registry check on a supplied working-paper candidate; the AI's search words, any publication-date range, page size, cursor and order (newest or most cited first, when the AI asks for one; AskRigor#527) sent to OpenAlex, with AskRigor's own free OpenAlex key when the operator set one (never a person's details; owner answer 283a); the order asked for, beside the search words, sent to PubMed, Europe PMC and ClinicalTrials.gov when the AI asks for one (AskRigor#527); when a Europe PMC search fails on Europe PMC's own side, the same search words, publication-date range and page size sent to PubMed in the same call, as `search_pubmed` sends them (24 November 2026, not yet released; never a query in Europe PMC's own syntax or a later page of its search; an answer after 10 seconds isn't used, though a request already sent may finish); the screened population-level target, any language tag and public scout instructions sent to Gemini; the public watch URL of a video the person gave, with fixed reading instructions or the fixed one-time follow-up, sent to Gemini; and, only after a malformed scout packet, one bounded correction containing Gemini's own public candidate output, exact executed public queries, and safe validation issues. If the internal Phase D1 adapters are invoked by later controller work, Crossref receives the public DOI and configured service contact, while FORRT receives only the public DOI and fixed headers. | Europe PMC, Unpaywall, public copy hosts, Crossref, FORRT, Google Gemini, Google Search, and YouTube process requests under their own policies. The low-level Gemini route uses `store:false`; the controlled path uses `background:true`/`store:true` and requests deletion immediately after consumption. Only the first interaction can use Google Search. Provider keys and contacts remain server-only. AskRigor does not claim to control provider processing, backups, or policy-required retention. Phase D1 itself does not expose or deploy the new internal adapters. |
| Owner-library InfoAccess request and PDF transfer | Only the requested DOI is sent to the free `get_article_pdf` MCP tool, authenticated with the dedicated server token. The returned download URL, byte size, SHA-256 and at most 64 MiB of PDF bytes are checked in memory within a deadline 40 seconds after the `acquire_open_full_text` call started (at most 120 seconds), so the call returns before the 60 seconds a client waits for a tool. The server sends one request at a time, waits out a busy answer for at most 45 seconds of that deadline, and sends no request with less than 10 seconds of it left. No question, health detail or account identity is sent. | Enabled only with both `ASKRIGOR_INFOACCESS_URL` and `ASKRIGOR_INFOACCESS_TOKEN`. The library is consulted only when no public copy was admitted. Access is decided from the verified sign-in: configured reviewer/owner subject, or an active research account (free contributor, or paid private with a currently active entitlement) and a same-call public basis. Free accounts have had this route since owner answer 157a (2026-10-22); before it, only paid private accounts did. An unregistered or revoked account, a free account that has not accepted the current notice, and a paid account whose entitlement has lapsed have no route. Every account's library reads share InfoAccess's rate limits with the owner's own InfoAccess use; a rate-limited request is a route failure, not a completed lead and never a statement that the paper is inaccessible, and a later attempt can try again. The token is never logged or sent to the PDF download host; the private download URL never appears in client output. No paid InfoAccess tool is called. PDF bytes and transfer metadata are not persisted; extracted admitted text follows the bounded handle retention above. The public privacy notice's sentence on the operator's study library was owner-approved (question 62) and is effective October 10, 2026; owner answer 157a extends it to free accounts under the same condition ("for a free or paying account only while the same study is publicly available elsewhere"), and the notice's effective date is set to that change's release day. |
| Aggregate AI budget ledger | UTC month, fixed $50 monthly limit, aggregate charged nano-USD, update time, and schema version shared by lesson privacy and Gemini scouting | Owner-only mode-0600 file. It contains no target, prompt, candidate, request, response, identity, or credential. Each Gemini scout reserves at most $1 before provider execution; a dev account's Gemini 4 trial (owner answer 146b) reserves the same scout at that model's prices, about $1.97 through November and $3.52 from 1 December, and its trial arm travels in its continuation token. A background scout charges that maximum at job start as a hold; later polls do not reserve again, and the call that completes it settles its real cost, the same usage-based amount a one-call scout commits, refunding the rest to the hold's UTC month once (nothing once that month has ended). A boundary, failure, over-budget result, stopped, expired or abandoned scout, or a settlement this file cannot record keeps the whole hold charged, as does a scout started before holds existed. A scout whose start Google refuses (an HTTP 4xx other than 401, 402, 403 and 429, before any job exists) releases its reservation and is charged nothing. The hold (a random hold identity, the amount held and its UTC month) travels with the scout in the MCP continuation token or the research-session checkpoint, never in this file; to refund each hold once, the server process remembers the current month's settled hold identities in memory only (none survive a restart). |
| Gemini video daily ledger | Pacific calendar day, fixed 8-hour daily limit, total video seconds charged that day, update time, and schema version | Owner-only mode-0600 file beside the AI budget ledger. It contains no video ID, title, request, report, identity, or credential. Each Gemini video reading charges its video's whole length before it starts, a charge is never refunded, and a reading that would pass the limit is refused. The count restarts each Pacific day, when Google's daily quotas reset. |
| Optional local legacy Gemini-candidate validator | Operator-supplied de-identified research target, executed search queries, public video IDs/URLs/titles/channels, provisional creator-claim annotations, and independently retrieved bounded public video metadata | The operator controls the historical input file and standard output. AskRigor creates no additional file, database row, log, account record, comment corpus, or transcript store. YouTube processes the video-ID lookups under its own policy. |
| Phase G/K2 research-session controller checkpoint | Opaque execution ID; sensitive research target and diagnosis-status enum; exact protocol identities; module/operation/controller state; public candidate/video/channel/source metadata; bounded semantic screening/program/audit/transfer/treatment annotations; source-linked de-identified creator/community findings; exact study/review method findings and claim capabilities; the bounded reader report and its digest; compact coverage receipts, source identities, hashes, directives, limitations, unresolved state, and final-audit basis. While Gemini background scouting is unfinished it may also contain one opaque interaction ID, phase, poll count, bounded public executed-query receipts, aggregate usage counters, conservative charged amount, and its budget hold (a random hold identity, the amount held and its UTC month), which the completing call settles against the aggregate budget ledger. During the one correction it also holds the correction's basis: fixed-length records of domain-separated SHA-256 digests, cut to 96 bits, of the first answer's candidate and title-only rows as a correction must return them and of their video IDs, so the correction can be checked against them; never the rows themselves. Of Google's usage report it keeps only the token counters and search counts. It excludes raw chat, transcript/comment/return-search text, commenter identity, article blocks/full text, raw provider bodies, Gemini responses, credentials, keys, cookies, and private sources. | With reviewed checkpoint configuration, one AES-256-GCM authenticated envelope is written per session to a mode-`0700` directory with mode-`0600` files; development without it uses the bounded in-memory adapter. Retention is 72 hours idle and seven days absolute, at most 1,024 sessions, 16 MiB plaintext and 24 MiB stored. It has no configured backup, rejects capacity rather than evicting unexpired sessions, physically removes expired files during access, inventory, and service startup and with an hourly sweep, supports internal deletion, and is single-writer/single-host only. The background checkpoint and its hold are removed when scouting completes or reaches a recognized boundary; a resumed scout stopped before completion keeps them until its interaction is deleted, and each consumed provider interaction receives a deletion request. The report remains below the Action response budget. K2 changes only the authenticated Custom GPT Action projection; MCP remains unchanged. |
| Phase K2 signed worker-payload chain | Exact bounded semantic-work descriptor, minimum task evidence, response schema, de-identified target, opaque session/state/work/payload digests, signed cursor, and terminal receipt | Returned transiently to the invoking Custom GPT in UTF-8-safe chunks no larger than 40,000 bytes. Cursors and receipts expire after one hour and use domain-separated HMAC. Raw evidence is not written into the checkpoint or server logs. ChatGPT may retain tool results under its own terms. |
| Phase K2 product-acceptance receipt | Fixed synthetic challenge ID, opaque session ID, exact installation-bundle and protocol digests, ordered capability/result and before/after state digests, final boundary, permit/report digests, issue/expiry times, key ID, payload hash, and signature | Issued only after authorized or bounded finalization of the fixed challenge and expires after one hour. It contains no prompt, health detail, source text, provider body, credential, or private content and replaces caller-authored acceptance counts/prose. |
| Phase H private orchestration request/result | Start may contain one screened de-identified target and diagnosis-status enum. Resume/status/finalize contain only an opaque session ID. Semantic submission contains that ID, exact state/package digest, and one bounded routing or candidate-screening assessment. Results contain minimized controller status, boundary, next capability, safe boundary codes/counts, and at most one bounded work package or compact finalization result. | The HTTP transport itself writes no body log or separate store. When enabled later, controller state follows the Phase G encrypted checkpoint rules above; raw provider/source material remains ephemeral. Authentication uses a distinct server-held secret. Browser Origin requests are refused, responses are non-cacheable, and neither secret nor raw research/source content is sent to an external orchestrator merely for convenience. Phase H adds no live external recipient or deployment. |
| Disabled Phase I/K1 Hermes semantic worker | One opaque session ID and state digest; the exact current state-only work descriptor; for the active bounded semantic task only, the minimum exact public evidence context required to inspect it (timestamped transcript segments, comment text with author identity removed, exact public article blocks, bounded external-audit records, or bounded current report evidence); for new-session module routing, the same deterministically screened de-identified population-level target accepted by the private start route; one dedicated model credential; provider/model and non-authoritative API-call/cost diagnostics | One fresh child process and temporary directory per work package. Hermes tools, memory, context files, trajectories, checkpoints, and background review are disabled. Evidence context is transient, never returned by private status, and never written to the checkpoint as raw source text. The temporary directory is removed after the turn; AskRigor writes no Hermes conversation or model output to a new store. The external model provider may process the transient public/de-identified package under its own terms. The child never receives commenter names/channel IDs, the private orchestration credential, production research-provider secrets, raw private health content, credentials, or a finalization permit. Phase K1 adds no deployment or live recipient. |
| Phase K1 process-local evidence-material cache | Exact timestamped public transcript segments and the bounded public discussion analysis sample for selected videos, indexed by opaque session/video identity and exact receipt hashes; commenter names and channel IDs are discarded on ingestion | Process memory only, default maximum 100 session/video entries and 64 MiB aggregate. Entries expire after 72 hours idle and seven days absolute and an hourly sweep removes expired entries; successful report finalization releases all entries for that session immediately. Least-recently-used entries may also be evicted because their loss reopens exact reacquisition rather than advancing state. The cache is never checkpointed, logged, returned by private status, or included in the reader report. Stored community findings reject direct identifiers and substantial verbatim source copying. A miss may trigger exact source reacquisition; mismatched replay receipts revoke the session cache and fail closed. Process loss discards the cache. |
| Disabled Phase J n8n control plane | AskRigor-side ephemeral state: opaque n8n execution ID, opaque AskRigor session ID, current digest/directive, bounded retry/no-progress counters, safe timestamps/reason codes, and after authorization only the output boundary and permit payload hash. n8n receives only the opaque n8n execution ID and safe projection; it does not receive the inner session ID or research content. | Process-memory AskRigor store only. The disposable pinned n8n runtime disables saving successful, failed, progress, and manual execution data and deletes its temporary database after validation. No durable database, backup, external notifier, production service, or new retention is approved. |
| Non-production external-evidence artifact store | Strict normalized Crossref/FORRT envelopes and, only when a server executor is supplied, Retraction Watch/PubPeer/Epistemonikos envelopes for one public DOI; content-derived artifact ID; provider/source identity; media type; byte count; content and descriptor hashes | Phase G deliberately keeps this store in process memory only, with default bounds of 128 entries, 10 MiB per artifact, and 32 MiB total. Bytes are cloned, exact artifacts deduplicated, and entries explicitly revocable; process loss discards them. There is no disk, database, object store, backup, production singleton, or public route. An interrupted audit reruns rather than retaining raw artifacts. |
| Retraction Watch public snapshot mirror | Fixed official source commit/path/file hash; normalized public publication-integrity fields; DOI/PMID indexes; manifest/file hashes; source-check and activation timestamps; current/previous pointer | Separate mode-`0700` host directory. A fixed daily one-shot container writes the mirror without receiving AskRigor runtime secrets; the application mount is read-only. Only active and previous verified generations are retained; abandoned staging and older generations are removed after verified activation. No backup. A pre-activation sync failure preserves the prior active pointer; post-activation cleanup failure remains visible and may temporarily leave an extra immutable generation. Older than 72 hours is stale/partial. The source-only implementation and deployment template are approved in Phase G, with final live activation evidence deferred to the release phase. |
| Curated production living-evidence study audit | Exact public DOI/PMID/PMCID identifiers and source-version hash; source locator/access state; complete AskRigor-authored validated 13-domain study-method audit and claim-capability findings, with the audit's declared headline figures (as printed, recomputed, its plausibility call and source block) and each program's route; any optional validated source-linked analysis decision map in the audit receipt (the corresponding review audit can retain its review decision map); unresolved/future-analysis items; canonical protocol, freshness, impact, and validator receipts | A one-shot administrator process receives the exact public document index transiently over bounded stdin and writes only the source-free strict contribution to a private PostgreSQL service on the AskRigor VPS. The public MCP canonical-lookup component uses a SELECT-only role, performs one 1.5-second lookup at acquisition and one at requested reuse, and writes no public-user request, chat, tool call, health narrative, article block, provider body, transcript, comment, reply, or identity to canonical tables. No database port is published and no automatic off-host backup is added in this phase. |
| Curated formal research frontier | Exact current protocol manifests; de-identified formal-source query/hash; provider and formal source class; requested and confirmed half-open publication/index windows; access/exhaustion/count receipt; public formal identifiers/title/date; append-only candidate decision/reason; unresolved, blocked, coverage-gap, discriminator, and delta trails with next capability or terminal reason. Read-only catalog search accepts transient free text and returns only stored topic/question metadata, exact selectors, lexical match fields, and descriptive coverage counts. | One strict writer-only `import-frontier` transaction in the same private PostgreSQL service. The contribution requires explicit false raw-source/raw-provider/personal/community persistence markers. Source/provider/candidate/trail scope and lineage are database-checked; update/delete fails. The canonical lookup role remains SELECT-only; catalog lookup runs in a read-only transaction. The distinct proposal role can insert only pending strict proposals, not canonical rows. YouTube/community classes and locators are rejected. Deterministic Obsidian/Mermaid exports are derived, non-authoritative views. |
| Owner-accepted topic link | Link UUID and idempotency key; the run's protocol manifests, times and provenance note; the two canonical topics' IDs and keys; one relation (`same`, `narrower`, `broader` or `related`); the model's deidentified rationale (at most 2,000 characters); the payload as reviewed and its SHA-256; how many aliases and edges it wrote. For `same`, each topic's label written as the other's alias; otherwise one topic edge under the link's UUID (owner answer 138b, 2026-10-20) | Written only by the canonical writer, under its lock, from the exact TOPIC_LINK proposal the owner accepted; the writer repeats the intake's exact checks (both topics exist under the IDs and keys named, no stored link contradicts or repeats it, no third topic holds the alias, the UUID is new) and otherwise ends the promotion `FAILED` with its code. It never moves, changes or deletes either topic, its aliases, edges or anything filed under it; update and delete fail. Whether two wordings name one topic is the model's declaration and the owner's judgment, not a server check. The canonical lookup role reads it SELECT-only, the catalog search reads the aliases, and the repository export includes the rows. No account key, chat, prompt, person's details or source content. |
| Private dossier waiting for your reader (migration 0078, development trial, off by default) | “If you pair your reader, AskRigor temporarily keeps the whole dossier for up to seven days while it waits for a privacy check.” Your Atlas account confirms a single ten-minute code. Five attempts per account per ten minutes. The helper keeps the reader key in a file readable only by that user. AskRigor keeps a hash, the account reference, pairing and last-use times until revocation. The key only checks for and claims work for this account and returns verdicts. Only your helper receives the ordered text fields. It uses Claude under your subscription. Your service’s retention and extra-use terms apply. We verify the connection, never the model or whether the work was performed. | PostgreSQL `dossier_reader_pair`, `dossier_reader_account` and `dossier_reader_job`. The full candidate, digest, field paths, earlier refusal marks, writing time and append inputs survive restarts. The helper must match the server’s current rubric at claim and verdict. At most ten dossiers wait per account. One claim lasts five minutes. Only a pass can append the private version, with its actual save time and `privacy_reader: "own_reader"`. The private stamp retains any receipt-verified PMIDs from PubMed or Europe PMC search operands needed to repeat the screen. Only the designated owner can approve a public copy of that exact version of their own dossier. The page attributes the check to the author’s own reader. If a public dossier needs comparison, the new copy stays private as `conflict_check_pending` and the account page lists its number and version while it waits. No paid fallback while enrolled, including switch-off. A verdict, replacement, expiry, loss of consent, revocation, leaving the trial or switching off erases the waiting contents. Forgetting the thread removes the job. Status without excerpts, opaque references, ticket hash and any refusal category and path remain for seven days after completion. The ordinary refusal history lasts 24 hours. Pairing and check routes log no bodies. The daily locked copy excludes the data of `dossier_reader_pair` and `dossier_reader_job`. It retains `dossier_reader_account` so enrolled accounts do not silently fall back to a paid reading. Restore replaces every non-null reader key hash with a fresh random digest; the account remains enrolled but the old key cannot connect. The person must revoke and pair again. We do not encrypt the waiting text ourselves. Database log files and disk snapshots can retain it for a while. The optional full call log and research record still hold the original submission under their own retention rules. The latter is in the daily copy. |
| Private research dossier (AskRigor#477 stage 1; owner answer 329a, 16 November 2026; built, not yet released) | For a free contributor whose yes covers the current notice, with card saving on, when its research's final check passes and the AI sends one it judges to save a later reader substantial work: the question in general terms; the topic, its other names and the forms covered; the searches (database, the exact query, kept only when its digest matches the search's receipt, the date range and the records found); the studies (identifiers, kind, form, dose, route, population, comparator, design, used or set aside with why, and how AskRigor read each, from its receipts); the results with their figures and how each was obtained; up to 30 conclusions with certainty, scope, what each rests on and an importance mark; what was covered; what communities reported as counts only (the forum threads AskRigor's reader read in that research, counted; the communities their reads' receipts name, as the Atlas names them; people per outcome; report quality; no links or titles); open trails; the AI's own value statement; a stamp (time, versions, receipts counted, checks passed, the card number when a card was saved in the same call). Never the answer, the plain answer, the person's words, anything about the person, quotes from papers, YouTube comment material, video IDs or links. | PostgreSQL tables `research_dossiers`, `research_dossier_versions`, `research_dossier_identifiers`, `research_dossier_requests` (each save request's digest and the version it got) and `research_dossier_events` (migration `0037_research_dossiers`), written only while `ASKRIGOR_RESEARCH_DOSSIERS=enabled`: one dossier per account, research target and question (an HMAC the server makes), linked to the account's pseudonymous key and the findings card's research-thread key; one immutable version per research run that saves it. Appended and read back only through security-definer functions of the research-access role, which check the account in the same transaction; erased only through the review role's function, which `forget_card` calls with the forgotten save's research-thread key, never a card number, which several people's saves can share (payload, digests, card number, identifiers, save requests, account and thread links go; a content-free row and an event stay); revoking research access withdraws pending versions by a database trigger. No table right for any role, PUBLIC or the canonical reader. No automatic expiry and no off-host backup in this slice. The private record is never public, signed into a receipt or given to another account’s research. Only the designated owner can publish a separate copy of their own dossier after the exact version passes the privacy check and they explicitly approve it. An accepted copy stays public until taken down in review. For accounts without a paired reader, before storage with `ASKRIGOR_DOSSIER_PRIVACY_READING=on` (off in the code's default; owner answer 334a releases it on; the previously approved notice said: "Before a research dossier is stored, its text (never your chat or anything about you) is checked for personal details by an AI model from Anthropic, on AskRigor’s own account." The W122 wording candidate, still awaiting the owner’s reading, says: "Before a research dossier is stored, its text (not your raw chat; identifying details are meant to be excluded) is checked for personal details by an AI model from Anthropic, on AskRigor’s own account. Screening can miss personal details."), the dossier's text fields, never its identifiers, the chat or the answer, go once to Anthropic's API on AskRigor's own key, the research planner's (model `claude-haiku-5-5`), for a privacy reading; only pass or a refusal's category and field come back, in the call's result, and a dossier the reading does not pass is not stored. The local screen recognizes a numeric Europe PMC EXT_ID only in a signed query with a confirmed paper ID. Only the screen sees a normalized spelling. In a used human trial or observational study with a reading receipt, a third-person family phrase such as “her daughter” in the design or decision reason can now reach that reader for context. Other checks still run first. Without a positive reading, the ambiguous description cannot be saved. A verified false positive can be submitted to a new final check after correction. The dossier store keeps no rejected version and there is no automatic replay. For the 24-hour receipt window, `dossier_privacy_marks` keeps only a refusal rule and field path under opaque keys for the account and research target. Its rows are excluded from the daily locked copy. After a restore its table is empty; the marks only advise the next save within that 24-hour window. Every save reads that thread’s marks from the last 24 hours, even if the AI submits a new plain-answer registration or omits the earlier one. The next history lookup sweeps expired marks. Forgetting the thread removes its marks. A subsequent save records those pairs and any family phrases handed to the reader (rule and path only) on the private stamp. Neither list enters the public copy. The separate account choices for the research record and call log still apply. The server reads each conclusion’s `youtube_use` declaration and the source categories in memory only. It discards them before the privacy reading, digest and storage. Neither the full call log nor the research record keeps the declaration. A declared use leaves the existing `youtube_reference` mark with the field path, such as `findings[0].youtube_use`, under the same private 24-hour rule. The mark contains no declared value, receipt or video identifier. |
| Atlas news in shadow (plan `docs/superpowers/plans/2026-11-21-atlas-news-stage1.md`, 21 November 2026; built, not yet released) | Only from the owner's own daily news check, on one of the owner's dev accounts, with the call marked `findings_save` "off" and `ASKRIGOR_ATLAS_NEWS=shadow`: the news card of each check whose final check passed (a published paper's or an official notice's verdict, figures, availability by region, who paid and authors' declared interests as the paper prints them, how the paper was read, its sources and at most 16 quotes from them), the check's answer draft (AskRigor's own text about public papers), the card's and the draft's digests, the receipt's news claims (the card's digest, what each quote's lookup found and where, how each source was read, and, when the full-text tool admitted no copy of the card's paper, the PMID of the PubMed record AskRigor read for it instead, a public paper's identifier) and the news check's own item and check ids; when such a card quotes a web page its check read with `read_forum_thread`, an agency's notice say, AskRigor's server reads that public page again once the check passes (24 November 2026, not yet released): at most three pages a check, each answer used only within the lookups' eight seconds (a request already sent may finish after it), never a page whose address names a paper, with the same reader (its own user agent, its limits and robots.txt; never Reddit; no way around a bot check), sending only the page's address, and only for such a call; the page's text is compared with the digest its read's receipt signed (`tx`), the card's quotes are looked up in it in memory, and nothing of it is kept, the receipt's news claims saying only whether each quote was found in it (`web_page`); then, once a day, the owner's day call: the seven-day order by N-number, each new place's and each Sunday move's reason, the meaning reading of each card (the model's name and its verdict on each field), each paper's retraction status that day, the "not worth reading" lines (a paper's title, journal, year, DOI, a closed reason and a quote from its abstract) and the footer of what was read. Never an account key, a person's question or chat, YouTube comment material or forum posters' names. | PostgreSQL tables `atlas_news_items` and `atlas_news_days` (migration `0043_atlas_news_items`): staged through the research-access role's one function inside the final check (at most 20 a UTC day), committed whole or not at all, never after the run's deadline, and withdrawn and read only through the review role's functions, which only the owner's reviewer login reaches (`publish_news_day`, `withdraw_news_item`, `list_news_items`). No table right for any role, PUBLIC or the canonical reader, so no page, search, lookup or sitemap reads them; nothing is shown in this stage. A staged card no day commits within 24 hours reads as expired; a withdrawal keeps the owner's private reason on the row. No automatic deletion and no off-host backup in this stage; `ASKRIGOR_ATLAS_NEWS=off` stops staging and the news actions. |
| Owner's explicit Atlas save (20 December 2026, migration 0068) | For an explicitly selected version of the designated owner's own dossier only. The owner mode stores the public declarations with the private record and verifies the inspected digest. The operator maintains an initially empty list of eligible pseudonymous account keys. The account, private number, digest, connector and time of day stay out of the public projection. | A separately authenticated developer reviewer in active free mode with saving enabled can inspect their own eligible version and request publication with that digest. The database rechecks the account, version, recorded privacy pass, named-person declaration and existing size and conflict checks. The explicit decision supplies the supervisor review for a shown copy. A conflict stays held. Existing public-copy retention, removal and detachment apply. No ordinary contributor notice is changed. |
| Research dossier on the public Atlas (AskRigor#477 stage 2; owner answers 331a, 332a and 333a, 16 November 2026; built, not yet released) | For a saved private dossier, only while `ASKRIGOR_PUBLIC_DOSSIERS=enabled` (off by default) and only for an active free contributor with card saving on whose accepted notice covers public dossiers (none until notice v8 is released on the owner's yes): its public part, taken field by field from the stored dossier: the question, the topic, its other names and related topics, the forms, the searches, the studies with how AskRigor read each, the results with their figures and group sizes, the conclusions with their importance, the AI's short key for the people each applies to, and whether the AI named them as saving the most work, what was covered, people's reports as counts, open trails, the AI's quick-answer comparison, reason and confidence, and what was checked (the day, the versions, the receipts counted, the checks passed and not done, whether the privacy reading read it). Never the ARD number, the card number, the time of day, the build, the account, where the research ran or the AI's declaration about named people. Privately, beside it: why it is held (waiting for the privacy reading, not highly confident, names a living person, conflicts with a shown dossier on an important finding, waiting for the conflict check, or the owner's hold), its topic's names, other names and forms, lower-cased, for finding conflict candidates, whether a claim names a living person and, once the owner decides to show such a copy, who decided (the reviewer login's digest), when and the reason he typed, a reviewed revision of an importance mark (a new version: the version it revises, the reviewer login's digest and the reason typed, the reason cleared on erasure), the shown dossiers it conflicts with, the pairs of findings AskRigor's conflict check read as contradicting when the owner's review showed it or it was shown after a later privacy reading (shown on the pages), the owner's override when he showed it over an important conflict or without the comparison (the reviewer login's digest and when, cleared on erasure), and where its research ran (the connector surface, whether the caller made the final check's AI readings, and the runner's own declaration; owner answer 332a). The private dossier's stamp keeps the same origin and whether the semantic privacy reading passed it, and its stored record the AI's declaration on named living people. No copy shows unless that reading passed the saved content. While public dossiers are on, the findings of a new public part and of the shown dossiers it is compared with (their claims, kinds, forms, the people they apply to and their importance, with the topics' names and forms) are sent to the research planner's Claude API path for the conflict check, at publication and again before the owner's review shows a held copy or a copy held for the privacy reading alone shows by itself once that reading passes it; never the account, the private number or where the research ran. | PostgreSQL tables `research_dossier_public_notices` (empty), `research_dossier_publications`, `research_dossier_public_versions` and `research_dossier_public_events` (migration `0040_research_dossier_publications`), written only through the research-access role's publish function, which checks the account and its notice in the same transaction and derives the public part, its topic, digest and origin and why it is held from the saved private record itself, refusing any other content; listed, inspected and decided only through the review role's three functions; read by the public pages only through four views (the shown copies, their history, the topics they are on, and a number that changes with every change to them, so every server drops its cached pages), without the private columns. A shown copy is on the Atlas pages, marked "Not checked by supervisors yet" until the owner accepts it, kept out of search engines and snippets until then. Kept until taken down, superseded by a newer version, or erased: a trigger takes a copy off the pages when its private version is withdrawn (revocation) or rejected, and erases its content, topic, reasons, conflicts and origin when the private version is erased (`forget_card`); an accepted copy stays, written without the person, with its origin cleared. Losing access is treated like erasure for an accepted copy: on revocation the account's unaccepted copies leave the pages, and a dossier with an accepted copy is detached (no link to its private versions, the private dossier or the account, and no origin), its unaccepted copies erased. Events keep states and dates only. No automatic expiry and no off-host backup in this slice. |
| Connected research-use account and pending contribution proposal | HMAC-SHA-256 account key; active/revoked state; free-contributor or paid-private mode; exact notice/agreement fields and timestamps (the notice version accepted, candidate `free-contributor-v7-2026-12-27` (27 December 2026; clarifies deletion; built, not released; owner chose 593a on 28 December 2026 at 00:26 UTC), or an earlier one, whose account accepts the current notice before free research continues when a version since collects or publishes more, and keeps its yes when every later version changed only wording (the owner, 6 November 2026; built, not yet released); migrations `0020_research_use_notice_v4`, `0028_research_use_notice_v5` and `0036_research_use_notice_v6`); the account's research style (`research_style`, `check_back_minutes`, `adjustment_detail`; owner answer 279a, migration `0033_research_steering`; built, not yet released); learn mode's switch (`learn_menu_choices`, a boolean, off by default, which a dev account's `set_research_steering` turns on while AskRigor's own planning call is on or caller-owned planning is in `dev`; turning it off is allowed in any state; owner answer 303a, migration `0035_research_menu_learning`; built, not yet released), never a menu choice (those are in `research_menu_choices`, the row "Learn mode" above); how a free account's notice was accepted (`notice_accepted_by`: `PERSON`, `PERSON_SIGN_IN_PAGE` when the person accepted on AskRigor's terms page at sign-in (owner answer 419a, migration `0044_research_notice_sign_in_page`; built, not yet released), or `OWNER_STANDING_INSTRUCTION_2026_11_06` for the owner's own login, the subject `ASKRIGOR_OAUTH_ALLOWED_SUBJECT` names, never another account's; `notice_accepted_at`, equal to `activated_at`; migration `0031_research_notice_acceptance`, which clears both when a write moves `activated_at` without them, so a stale value never stays; built, not yet released); the plain-answer note setting (`plain_answer_note`, a boolean, on by default; owner answer 140b, migration `0013_research_plain_answer_note`); the detailed lesson reports setting (`detailed_lesson_reports`, a boolean, off by default, which only the user's `set_detailed_lesson_reports` turns on; owner question 154, migration `0015_research_detailed_lesson_reports`), never a report; the findings-card saving setting (`findings_save`, a boolean, on by default, which only a dev account listed in `ASKRIGOR_DEV_ACCOUNT_KEYS` may turn off or on through `set_findings_save`; owner answer 171, default 5, migration `0023_research_findings_save_switch`; off whatever notice the account accepted, on only under the current one, since turning it off publishes nothing), never a card; verified-entitlement status; strict deidentified formal-frontier, source-analysis or topic-link proposal, proposal hash/kind/partial state, eight privacy false markers, and review timestamps/reason; optionally the UUID of the same account's own pending proposal of the same kind that the proposal supersedes (owner answer 138b, 2026-10-20); for a paid-private account's research map only, the SHA-256 of the finalization receipt whose offer the user said yes to (`consent_receipt_sha256`, owner answer 143a, migration `0014_research_map_consent`), never the receipt | A distinct least-privilege PostgreSQL role can select/insert access accounts and update only their enrollment/revocation columns, how the notice was accepted, and settings (including `findings_save`, never the account key or creation time), read entitlements, select/insert proposals, and execute one security-definer function that changes only pending proposals for a supplied HMAC account key to `WITHDRAWN`. It cannot grant entitlements, change proposal review dispositions, or write canonical evidence/frontier tables. The service, not the client, derives the key from the authenticated OAuth subject. Proposal payloads exclude raw chat/prompts, identity/contact data, private health narratives, uploads, raw source/provider bodies, credentials, and community/YouTube data. Pending rows have no automatic expiry in this slice and no automatic off-host backup. A database trigger accepts a supersedes link only to the same account's own pending proposal of the same kind, and refuses any other UUID with one answer, so a submitter learns nothing about another account's proposals; accepting the proposal rejects that draft, "superseded by <id>", in the same transaction. The same trigger admits a paid-private account's proposal only as a research map carrying that consent digest, and a free contributor's never carries one; a unique index lets one yes file one map, and the owner's review shows neither the account key nor the digest. The owner's review sees the link in both directions by proposal ID only, which shows that the two proposals come from one account, never the account key. Before storage, a frontier is reconciled with the canonical store by exact identity through the read-only canonical reader, so the stored payload may hold canonical IDs and labels in place of the ones sent; the submitter is told which IDs, all of them already public through the catalog tools. A topic link names two canonical topics by ID and key, one of four relations and a deidentified rationale; it is stored only after the same reader confirms both topics and that no stored link contradicts it, and when the reader cannot be read nothing is stored. |
| Gemini's sign-in: a link between a Gemini connector and an AskRigor account (owner answer 386b, 20 November 2026; built, not yet released) | For each link: the Auth0 subject of the person who signed in, the Gemini connector's client id (Google's address for it), the grant (scope `research:use` on `https://mcp.askrigor.com/mcp/gemini` only) and its times; HMACs under a server-held key of every authorization code, access token and refresh token issued for it, never their values; each one's lifetime and whether a code was used; an HMAC of the subject on the grant, so `disconnect_gemini` can find one person's links; for each client assertion Google sends, a mark derived from its issuer and `jti` until it expires; and the state of a link in progress for at most 10 minutes (Gemini's request: client id, redirect address, state, PKCE challenge, scope, resource; after sign-in, the subject). Never the person's email or profile (only `openid` is asked of Auth0), Google's assertion itself, an Auth0 token, or any research. | PostgreSQL table `gemini_oauth_store` (migration `0039_gemini_oauth_store`), reached only by the research-access role (select, insert, update, delete) and refused to the canonical reader and PUBLIC. Every row's payload is AES-256-GCM ciphertext under a key derived from `ASKRIGOR_GEMINI_OAUTH_SECRET` and bound to its row; keys and indexes are HMACs under another derived key; the values of codes, access tokens and refresh tokens are not in the payloads, so a copy of the database alone yields no usable token and no subject. Lifetimes: codes 60 seconds, access tokens 1 hour (never past their link), a link (its grant and refresh token) 180 days or until it is revoked: by Gemini when the person removes AskRigor there, by the person's `disconnect_gemini` from any connected app, or by switching Gemini's sign-in off and emptying the table. Login sessions and interactions last 10 minutes, and a session is deleted as soon as its link finishes; assertion marks last until the assertion expires. An hourly sweep deletes expired rows; the table has no off-host backup. During a link the browser holds strictly necessary cookies on mcp.askrigor.com: the authorization library's interaction and session cookies (10 minutes) and AskRigor's sealed login-state (10 minutes) and login-result (2 minutes) cookies, all HttpOnly, Secure and SameSite=Lax, none for tracking. Google's client document (accountlinking.google.com) and Google's signing keys (www.gstatic.com) are fetched by the server and kept in process memory only, the document at most an hour and the keys at most five minutes; a client id Google does not know is remembered for five minutes, at most 1,000 of them, so it is not fetched again. Gemini receives an opaque access token and refresh token, never the subject or an Auth0 token. A link does not end when the person changes their Auth0 password or Auth0 blocks the account; it ends as above, and while the research account is revoked no research runs. Nothing of it is logged; an optional switch (`ASKRIGOR_GEMINI_OAUTH_DIAGNOSTICS=enabled`, off by default, on for live tests of a link) logs one line per step with fixed names only: stage, outcome, which parameters and headers were present, the kind of an assertion's audience and claims, the library's error code and word-for-word message, coarse time buckets; never an id, code, token, client id, address, header value or the subject. |
| AskRigor's terms page at sign-in, `/account/terms` (owner answer 419a, 26 November 2026; built, not yet released) | Kept by AskRigor: Accept writes the connected research-use account's free-contributor acceptance (the row above) exactly as `accept_free_contributor` writes it, with `notice_accepted_by` `PERSON_SIGN_IN_PAGE`, and only for the notice version the page showed; an account whose yes already covers the current notice, the owner's own free login under the standing instruction and an active paid-private account are let through with nothing written. Each of the Action's tokens answers once (the security review of 26 Nov 2026): the first POST keeps the token's SHA-256, the decision (accept or decline) and when the token can no longer be used, in `research_terms_page_answers` (migration 0044), at most about twelve minutes, after which the row is deleted; nothing in the row names a person. Decline, a GET, an expired or altered link and a refused request write nothing else. When the page can't take an answer (its database doesn't answer, a secret or issuer that differs from the Action's, an expired or altered token) it lets the sign-in go on with a signed "not recorded" answer and writes nothing. Two signed tokens pass through the person's browser and are never stored or logged: the Auth0 Action's (at most ten minutes: the Auth0 user ID, the tenant's hostname, the sign-in request's IP address as Auth0 adds it, the page's audience and the `/continue` address of the domain used) and the page's answer (five minutes: the user ID, Auth0's state, and accepted with the notice version, declined, or not recorded with a reason code). Kept by Auth0, the identity provider: the accepted version in the user's `app_metadata.askrigor_notice_version`, written when the person accepts or their yes already covers the current notice, so the page is not shown again; and one log line per sign-in of why the Action sent, skipped, ended or let it through, reason codes only. Gemini's sign-in (owner answer 386b; built 27 November 2026, not yet released) shows the same notice on AskRigor's own sign-in step, after the login and before Allow, to an account whose yes doesn't cover the current notice: Accept writes the same record, with `notice_accepted_by` `PERSON_SIGN_IN_PAGE`, only for the version shown; Decline writes nothing, and the person can still allow Gemini; each step's first answer is kept in `research_terms_page_answers` by the SHA-256 of the step's form token (an HMAC of the sign-in step and its login session under a key derived from the Gemini sign-in's server secret; the token itself is never stored or logged) until a minute past the step's end, about eleven minutes. Nothing of that step passes through Auth0. | Gemini's step needs no secret of its own beyond the Gemini sign-in's, and takes an answer only as a same-site POST carrying the sign-in step's cookies and its form token; a store that doesn't answer leads on to Allow with nothing written. `ASKRIGOR_AUTH0_TERMS_SECRET` (43 or more base64url characters, never committed) is shared only with the Action (`ops/auth0/actions/terms-at-first-sign-in.js`) and signs both tokens (HS256); without it, or without the research-access database, the page answers 503. `research_terms_page_answers` is reached only by the research-access role (select, insert, delete) and refused to the canonical reader and PUBLIC. The page's address holds the Action's token, so every response sends `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and the answer goes to the tenant's `/continue` only in a POST's body. Rollback: detach the Action; before an image from before migration 0044 serves, the infra runbook maps `PERSON_SIGN_IN_PAGE` to `PERSON`. |
| Held validated analysis (free contributor) | HMAC-SHA-256 account key; the study or review audit's SHA-256; the audited document's handle (the random reference its audit receipt signs; the review of 5 November 2026, built, not yet released); the living-evidence contribution built from one validated method audit: source identifiers, title, content hash and locator, structured domain findings and claim capabilities, a study audit's declared headline figures and program routes, the complete validated audit receipt including any optional source-linked analysis or review decision map, the protocol identities, and a Crossref integrity-check hash | Process memory only, between a free contributor's successful `validate_study_method_audit` or `validate_review_method_audit` on MCP and a passing `finalize_research`. The final check then files it as a pending `SOURCE_ANALYSIS` proposal through the same intake and privacy checks as `submit_research_contribution`, so the AI no longer has to send it. Held only for active free contributor accounts, never paid private, and only for a source with a DOI and a clean Crossref integrity check; repository reuse is not held. No source text, chat, prompt or person's details; entries drop after 24 hours, past 500 entries, or on restart. A study a free contributor read from the operator's library (owner answer 157a) is held the same way: its locator is the public page that gave its public basis (or the canonical family's own), never the library's link. The contribution itself is the same data a pending proposal already stores. Owner answer 138b (2026-10-20): each audit is its own analysis, keyed by the audit and its protocols; when the source's identifiers name one canonical source family with no conflicting identifier, the public runtime's read-only canonical reader supplies that family's ID, title, version of the same bytes and freshness policy, which the contribution then carries instead of the document's; a new source version records no retrieval time. An audit the canonical store already holds under the same protocols, or one this account already filed (pending, accepted or rejected), is not filed again. A method check marked `findings_save` holds nothing (the recheck of 5 November 2026), and a final check so marked (a test run's) files none, and drops the held analyses of the documents its own verified audit receipts name, by their handles; the account's other held analyses stay for its next passing check. |
| Owner-accepted contribution promotion | Promotion UUID; proposal UUID, strict kind and reviewed payload SHA-256; creation time; `PENDING`, `COMPLETED` or `FAILED` state; for `COMPLETED`, the completion time and the stable receipt (canonical identifiers and the writer's receipt) with its SHA-256; for `FAILED`, one failure code from a closed list of canonical conflict codes (never free text or payload content) and the failure time. The owner's decision, reason and review time stay on the proposal row. No claim, attempt count or error text is stored. | The public runtime cannot write this state or canonical evidence. One function-only owner-review call atomically creates the exact intent only on acceptance; the review role reads a failed intent's code through one more security-definer function, which returns no account key. That function also gives the owner's review the supersession links and the other proposals pending review or queued for promotion that share one of the proposal's identities (topic key or ID, frontier, question, source family, or a candidate or source identifier), by proposal ID, kind, state and the kinds of identity shared only: never an account key or another proposal's content. The review also reads the canonical store through the public runtime's read-only reader for the canonical records sharing those identities (IDs only) and a promotion preflight, a dry run of the writer's identity checks that stores nothing and names each conflict by its fixed code and payload path; neither is stored or sent anywhere but to the owner. A separate root-scheduled short-lived admin container receives only the existing canonical writer environment and promotes at most one accepted intent per activation; an intent whose canonical write conflicts deterministically ends `FAILED` with its code and the activation moves to the next (at most 20 per activation), while a transient error leaves it `PENDING` (owner answer 138b, 2026-10-20). The static unit accepts no user input and logs only the bounded operation receipt, including each failed intent's UUIDs, kind and code; it receives no raw chat, account key, private health narrative, upload, raw source/provider content, or community data. Disabling the timer preserves all rows. |
| Held YouTube findings (owner answer 173) | For each finding drawn from YouTube comments that a saved findings card leaves out (since owner answer 219b, also one the finalization receipt signs as held: declared as drawing on them, or not declared after the research read them), or of a card whose findings all rest on them, which is not saved as a card: its claim, certainty, whom it applies to, why the usual answer misses it, what would change it, its kind, subject and direction when declared, and its tags and verified bases (fixed values); the saved card's `ARF-####` issue number (none for a card not saved, which keeps instead the card's own general wording of the research question and its topic's key and label), the checked card's SHA-256, the finding's place on that card, and the save time. Never a source (a YouTube video ID), a link, the answer quote, a contributor or thread key, or any comment text, name, channel, comment or video ID. | Private PostgreSQL table `held_youtube_findings` (migration `0019_held_youtube_findings`), reached only through six security-definer functions: the research-access role holds a save's findings in the background (a failure never fails or delays the save; they are then not kept); the review role holds the findings moved out of cards stored before, reads, deletes a card's or a save's with no card, and deletes them all at once; the reader and every other role are refused. Only the owner sees them, in the owner-only review tool (a card's view, and `list_youtube_findings` for those with no card, a page at a time), with the day each was saved; never published, accepted into the Atlas or offered anywhere else. Kept until deleted (the owner's rule, 25 October 2026: "don't delete the summaries unless YT tells us to do that"): on request, with `delete_youtube_findings` for a card or a save with no card and `forget_card` with a card, or every one at once with `delete_all_youtube_findings` (with `confirm: true`) if YouTube asks. Nothing deletes one by its age, and none is refreshed. |

Contribution intake rejects frontier candidate and source-analysis identifier values beginning with `sandbox:` (case-insensitive), because a sandbox link points into another session and can never be opened.

The intake's contact, address and credential screen reads field names as well as values (20 Oct): a free name under
`receipts[].details` that matches one of those patterns is refused like a value would be, so it is never stored.

A rejected `submit_research_contribution` call (owner question 127) returns, to the caller only, every problem the
intake found: each problem's field path, rule name, what the contract expects there and a JSON example taken from
AskRigor's own example records, at most 25 problems and about 16,000 characters, with the count of the rest. It never
repeats a value sent: no text, number, identifier, link or matched contact pattern, and no key the contract does not
define (such a key, and a free name under `receipts[].details`, is shown as `*`); a privacy rule is named with its path,
never the text it matched. The rejection is not stored or logged, and refusals by account (sign-in, revoked or
unchosen mode, paid private) come before the record is read. Nothing new is collected.

Full application request bodies and response bodies are not logged or written
to durable storage for either research transport. The Action adapter retains
only the minimized signed discussion token, compact transcript chain metadata,
or exact public document index under the exact bounded exceptions above; it
never retains comment/caption text or publication text outside the specifically
disclosed bounded maps.
Infrastructure and upstream providers may retain
separately controlled operational or request data under their own policies.

## Shared questions and answers (owner answer 200a, 30 October 2026)

The owner's words: "we aren't logging every question/answer but just the ones users send for improvement". Nothing
of a question or an answer is kept by default.

- **The offer:** on the MCP connector (`/mcp` and `/mcp/claude`), never Gemini's catalog or the Custom GPT, the final
  check's result carries a runtime-only `share_offer` when the server keeps shared answers and the caller has an
  active research account, in either mode. Its `line` is the wording approved 30 December 2026 (owner answer 605 2a); it ends the answer:
  "Send a de-identified copy of this question & answer to AskRigor for improvements? If yes, optionally specify what should be improved. You'll see the copy before it's sent." Its `on_yes` tells the AI to write a de-identified copy, show it with how it is kept, and send it only
  once the person confirms it. The AI is told to leave out the person's and other private people's names and
  identifying details, and to keep public source names and links unless identifying.
- **What the AI is instructed to send only after confirmation:** `manage_research_access` with action `share_answer` and
  `later_inputs.sharedAnswer`: the AI-written de-identified `question` (with the earlier messages it needs, at most
  4,000 characters), `answer` (at most 30,000), an optional `improve` (what the person wants improved, at most 1,000)
  and `confirmed: true`, the AI's declaration that the person confirmed this exact copy. The server checks that declaration, not
  whether the AI asked the person or showed the exact copy. The server reads the
  account to require an active research account and to count shares; the vault keeps no account link.
- **The server's check:** the contact screen's exact patterns (`contactPatternKind`: an e-mail address, a phone
  number, a credential or access token, a street address) over each text. A match refuses the whole copy and names
  the field and the pattern's kind, never the text, and no vault copy is kept. Whether the copy is de-identified is a
  judgment of meaning: it stays with the AI and the person who confirms it, and the result says the server did not
  check it.
- **What is kept:** one AES-256-GCM envelope per copy in `ASKRIGOR_SHARED_ANSWERS_DIRECTORY` (production
  `/var/lib/askrigor-actions/shared-answers`, mode 0700, each file 0600), holding the three texts encrypted and, in
  clear but authenticated with them, the share and expiry times, the server's build, HRP and Universal versions, and
  each text's character count. The file is named by the first 32 hexadecimal characters of an HMAC-SHA-256 of the
  deletion code. The encryption and naming keys are derived (HKDF-SHA-256, separate labels) from the server-made
  secret `ASKRIGOR_SHARED_ANSWERS_KEY_BASE64URL` (32 random bytes, in `runtime.env` only, never printed). At most
  5,000 copies are kept; when full, sharing is refused. Not kept: the account key or reference, the OAuth subject,
  any conversation, session or request identity, an IP address, and the deletion code itself.
- **Optional account records (new steps only):** when those records are on and the step is saved, the research record and full call log keep the action and
  outcome of share/delete attempts with the usual call details (including receipt time, tool and account key). This also covers refused or
  interrupted `manage_research_access` calls with `sharedAnswer` or `shareCode` at top level or in `later_inputs`,
  even with a wrong or missing action (unrecognized actions use a fixed marker). Neither record keeps the copy,
  code, other supplied fields, error text or response echoes from those steps. Projection happens before cutting
  for length; direct new writes repeat it. Earlier saved steps and other calls, including the draft sent for final
  checking, are unchanged and may still contain their original content.
- **The deletion code:** `sa1-` and 16 random bytes in base64url, returned once in the `share_answer` result for the
  AI to give the person. The server cannot recover it.
- **The daily limit:** 20 shares per account per UTC day, counted in the server's memory by the SHA-256 of the
  account key; never written, and lost on restart.
- **Who can read it:** only the owner's `review_research_contribution` (the `cases:review` login and the exact
  owner-subject allowlist): `list_shared_answers` (times, versions and sizes, without text), `read_shared_answer`
  (one copy, decrypted) and `delete_shared_answer` (by ID). No public route, page, catalog or Atlas shows a shared answer.
  The owner opens a copy through an AI app such as Claude or ChatGPT to make regression cases and fixes; the AI app
  receives and processes the decrypted text, and what was opened can remain in that chat after AskRigor deletes
  its own copy. The owner-only opening rule, encrypted storage and deletion controls are unchanged. The person's
  confirmation notice and share receipt explicitly disclose this processing and possible chat retention.
- **Retention and deletion:** 90 days. Expired copies are deleted when the server starts, every hour while it runs,
  and at every share, list, read or delete. The person deletes a copy sooner with `manage_research_access` action
  `delete_shared_answer` and `later_inputs.shareCode`; the owner deletes one by ID. Deleting removes the file.
  AskRigor makes no automatic off-host backup of this directory; ordinary filesystem maintenance may retain freed
  bytes for a limited technical period before reuse.
- **Without both settings** (`ASKRIGOR_SHARED_ANSWERS_DIRECTORY` and `ASKRIGOR_SHARED_ANSWERS_KEY_BASE64URL`), no answer
  offers sharing and both actions answer `sharing_unavailable`. One setting without the other, a malformed key or an
  unusable directory does the same, with one log line naming no value, so research goes on without the offer.
- **The notice:** the free contributor notice (`free-contributor-v4-2026-10-25`) says AskRigor never saves raw chat,
  prompts or private health narratives. A shared copy is de-identified, written for this purpose and kept only on the
  person's confirmation, which tells them how it is kept. Whether the notice also names it is the owner's choice at
  release.

## Optional lesson request and result contract

AskRigor receives only these generalized structured request fields from the
Custom GPT, never the raw chat:

| Request field | Meaning and implemented bound |
| --- | --- |
| `category` | One allowlisted product-failure category. |
| `general_lesson` | General product invariant, 40–600 characters. |
| `expected_behavior` | Correct AskRigor behavior, 40–1,200 characters. |
| `failure_reason` | General defect explanation, 20–800 characters. |
| `synthetic_regression_example` | Non-personal synthetic example, 20–1,200 characters. |
| `evidence_basis` | `assistant_self_check`, `tool_receipt_conflict`, `source_recheck`, or `instruction_mismatch`. |
| `askrigor_version` | Optional version string, at most 64 characters. |
| `protocol_identities` | Optional list of at most four name/version/optional SHA-256 identities. |
| `consent_scope` | `once` or `conversation`; screened for audit semantics but not stored in the GitHub issue. |

Unknown fields are rejected. There is no request field for raw user or
assistant messages, a user or conversation identifier, an account, email,
location, medical history, upload, or raw quotation. The complete decoded JSON
body is limited to 8,192 UTF-8 bytes.

The connector's `submit_lesson_candidate` takes the same fields without
`incident_provenance`, plus the required short diagnostics below, an optional
`related_issue` (described below) and,
only from an account that turned on detailed lesson reports, an optional
`detailed_report` (owner question 154, 2026-10-21). Detailed lesson reports are
off by default; the user turns them on or off with `manage_research_access`
action `set_detailed_lesson_reports`, which stores only that choice, in
`research_use_accounts.detailed_lesson_reports`.

Every connector lesson requires these short diagnostics, including when detailed
reports are off. The original short fields' bounds above are unchanged.

| Connector field | Meaning and implemented bound |
| --- | --- |
| `existing_rules` | Either `{rules: [{name, status, reason}]}` with 1–12 entries, or `{none: explanation}`. Each name is an exact current HRP/Universal element tag or selectable `name`/`id`, at most 160 characters. Status is `not_loaded`, `loaded_not_applied`, `applied_but_insufficient`, `not_triggered` or `unknown`. Each reason, or the explanation of the missing rule, is one nonempty line of at most 300 characters. |
| `observed_behavior` | What actually happened and the first observed failing step, 20–1,200 characters; generalized, with no real person's details. |
| `part_to_change` | `{kind, name}`: kind is `tool`, `protocol_rule` or `final_check`, the same kinds named by a detailed report; the specific part's name is 1–120 characters. |

The server checks every inventory name exactly against the parsed complete
protocols used by `load_protocol`. It checks declaration form, not whether a
rule covered the failure or why it was not followed. Every new prose field
(reasons, missing-rule explanation, observed behavior and part name) passes the
unchanged lesson privacy screen. These diagnostics stay outside the legacy
anonymizer, duplicate fingerprint and hidden metadata; the validated fields are
escaped and stored in the private issue or repeat comment. The tool tells the
model to show the inventory first and propose enforcing or fixing covering rules
before a new rule, and to show the short diagnostics before seeking consent.
These fields collect no raw incident or personal-data class and do not change
the detailed-report setting, rate limits, Action body limit, or anonymizer path.

The optional detailed report's fields are:

| Report field | Meaning and implemented bound |
| --- | --- |
| `steps` | The steps that led to the failure, 1–12, each at most 300 characters. |
| `observed` | What happened, at most 1,000 characters. |
| `expected` | What should have happened, at most 1,000 characters. |
| `causes` | 1–5 causes, each at most 300 characters with a confidence of `low`, `medium` or `high`. |
| `parts_to_change` | 1–8 parts of AskRigor to change (a tool, a protocol rule, the final check), each at most 120 characters. |
| `proposed_change` | The proposed change, at most 1,500 characters. |
| `test_cases` | 0–5 invented test cases, each at most 1,200 characters and marked as a negative control or not. |
| `uncertain` | What stays uncertain, at most 1,000 characters. |

All the report's texts together hold at most 10,000 characters, and unknown
fields are rejected. Every text passes the same deterministic screen as the
lesson's own fields, and any failure refuses the whole submission. On the
submission path the report never reaches a model: it stays out of the legacy
anonymizer's input, as incident provenance and `related_issue` do. A lesson carrying a report from an
account whose detailed lesson reports are off, or without a research account,
is refused before the screen, with the reason code below, and nothing is
stored.

The public result is one strict status shape: `submitted` or
`existing_candidate` returns only `candidate_id`, `occurrence_count`, and
`retryable:false`; `rate_limited` returns `retry_after_seconds`, an allowlisted
`reason_code`, and `retryable:true`; `privacy_rejected`,
`anonymizer_unavailable`, and `github_unavailable` return only their status,
retryability, and an allowlisted reason code. On the connector only,
`detailed_report_refused` returns only its status, `retryable:false` and the
reason code `detailed_reports_off`. Results do not expose a private
URL, GitHub issue number, candidate text, report text, or fingerprint.
The connector also returns `existing_rules_refused`, `retryable:false`, with
`invalid_existing_rules` for a missing/malformed inventory or
`unknown_protocol_element` for a name outside the current protocol elements.
Neither refusal echoes the submitted declaration or stores a lesson.

## Lesson screening, recipients, and storage

The server applies a deterministic screen and a local schema check; production
makes no model or API call on this path (`apps/research-mcp/src/lessons/runtime.ts`).
The legacy OpenAI privacy check is no longer called: a complete legacy
configuration (key, ledger path and the fixed $50 budget) is still validated if
present, but nothing consumes it, so no lesson field reaches OpenAI. The screen
checks privacy risk; it does not determine whether the lesson is scientifically
correct.

If the screen passes, the private GitHub issue stores the category in its title
and labels; a label naming the AskRigor surface that sent it (`source-custom-gpt`
for the Custom GPT's Action, `source-connector` for the MCP connector); general lesson; expected behavior; failure reason; synthetic
regression example; evidence basis; optional AskRigor version and protocol
identities; the privacy-gate marker; optional prior public candidate ID;
for a connector lesson, an optional number of a public `u-dont-existDOTcom/AskRigor`
issue, rendered by the server as a reference with no free text; for a connector
lesson from an account that turned on detailed lesson reports, its detailed
report as a "Detailed report" section rendered by the server from the validated
fields with the same escaping; for every connector lesson, the existing-rule
inventory as the first section, observed behavior and the part to change; an
initial anonymous occurrence count; first-seen timestamp; and a hidden
deduplication fingerprint marker. Later duplicates leave that body unchanged
and append private generated comments containing the anonymous count,
observation timestamp, the related issue reference when that repeat names one,
the repeat's detailed report when it carries one, and canonical fingerprint
marker. Detailed report text is stored only in the private lessons repository. The
server checks the exact stored body before reporting success. A separate hidden
marker holds digests of the screened report fields and the body sent, without
report text. A process-local list of up to 256 recent attempts holds those
digests and the parent issue number when known. It is cleared at restart.
For a connector repeat, the comment starts with that occurrence's inventory,
then its general lesson, observed and expected behavior, part to change, failure
reason and synthetic regression. This preserves occurrence-specific detail
without changing the duplicate key or rewriting an earlier report.
Neither the issue nor
the generated comments store `consent_scope`, user identity, network identity,
conversation identifier, raw chat, raw quotation, medical history, or upload.

The ledger's four aggregate data values are UTC month, monthly limit, charged nano-USD, and update time; a non-content schema version is also stored.
Their implemented keys are `utc_month`, `monthly_limit_nano_usd`,
`charged_nano_usd`, and `updated_at`, plus `schema_version`. The ledger contains no candidate or request content.
It enforces the fixed $50.00 monthly limit; a new UTC month replaces the prior
aggregate ledger.

Recipients and provider boundaries are therefore distinct:

- the AskRigor server receives and validates the generalized structured lesson
  candidate and, from an account that turned on detailed lesson reports, its
  detailed report;
- no AI provider receives the lesson candidate or a detailed report (the legacy
  OpenAI privacy check is not called, and a report is never in its input);
- Google Gemini first receives only a deterministically screened,
  de-identified population-level research target, any BCP 47 language tag
  with its English language name, and the public
  candidate-scout instructions; Google Search runs inside that request. If the
  compact packet fails strict validation, one no-search correction may return
  that bounded public packet, the exact executed public queries, and safe
  validation issues to the same model. The low-level technical route uses
  `store:false`. The controlled route runs each interaction in the background
  with temporary provider storage, retains only the opaque checkpoint, and
  requests deletion immediately after consuming it;
- GitHub receives only the approved private issue fields and anonymous
  recurrence metadata;
- ChatGPT handles the surrounding conversation and Action result under its own
  terms and settings; and
- infrastructure providers may process bounded operational metadata for
  security and service operation.

OpenAI API, Google Gemini/Search, GitHub, ChatGPT, infrastructure, and research-data providers govern
their own processing and retention under their respective policies. AskRigor
does not claim to control provider-side copies or deletion schedules.

## Lesson logs, retention, and deletion

The application does not log full requests or responses, candidate content, or every call, except in the two places an account controls, described below: the full call log and the research record. It keeps the separate, bounded research error log described below. Its routine console output is the startup line; the separately described disabled-by-default MCP connector diagnostic may temporarily emit only its bounded non-content classifications.
This application-log boundary coexists with the separately disclosed private GitHub issue storage of accepted generalized candidate fields and anonymous occurrence metadata, and with the aggregate budget ledger.
It also does not log raw chat, user identifiers, network identifiers, or
credentials. Infrastructure providers may independently process operational
metadata, IP/network data, or security signals under their own configured
policies; AskRigor does not claim that its application controls those provider
logs or retention periods.

Private lesson issues remain available for human review until a maintainer
deletes them. Rejected or incorporated issues become deletion-eligible strictly
after 90 complete days from the terminal review timestamp.
Deletion is not automatic in v1: `npm run lessons:status` flags eligible candidates, but
deletion is a deliberate maintainer operation and may occur later. A user can
request earlier deletion by sending the private-safe `ARL-####` receipt to
`joel@askrigor.com`. AskRigor can act only on data it controls; provider
retention and provider-side deletion remain governed by the provider.

## Findings library

A saved finding’s optional record citations (2 December 2026) keep the report,
book or archival record’s identifier, edition or version, optional issuer, exact
locator, quoted passage and the claim it is cited for. The card’s privacy screen
covers all those text fields before any save. For a public page the existing
reader signed, the save may reread it and keep the read receipt’s SHA-256 with
the page and extracted-text digests and the result of the passage match. The
card excludes the submitted page URL, raw read receipt and complete page text.
Keeping the submitted address would expand retained data to raw locators, which
can contain identifiers or tracking parameters. The digests bind the private
check but are not a publicly usable link, so a public reader cannot independently
open the exact page from this citation. For the approved fourth-edition
medicine-withdrawal finding only, the page can also link to AskRigor’s own
published report at its fixed edition address. That address comes from the
approved public report, not the caller or the saved citation; the link does not
identify the submitted or read address. 30 December 2026 (owner answer 598a).
Any change to retention or display of the address awaits the owner’s release
decision.
Separately enabled private call logs and research records can include tool
arguments and results under their own retention settings.

If a retained record field contains a YouTube link, the whole save waits. No partial
copy goes to the private review queue. The researcher must supply a safe
exact excerpt and submit the whole card again. A signed link to a video the
person named belongs in its separate field. Other rejected cards can still
go to private review with their record citations omitted. Only accepted findings expose
these fields in the public Atlas, including when automatic showing is enabled.
A book identifier written as ISBN followed by a hyphenated ISBN-10 or ISBN-13
with a valid check digit is screened as a book identifier. The original
identifier is kept. A phone number alongside it still fails the screen.
On save and during review, the Atlas contact check also looks for email
addresses, messaging handles and phone numbers in retained citation text.
It recognises full-width digits. Repeating the same citation with another
read receipt takes one place on the accepted finding. The original private
card retains the submissions.

A recheck can leave up to three distinct citations on the current version.
Matched passages come first, with newer submissions first within each group.
The review request can contain citations the current version does not show.
Erasing the research behind a finding removes its record citations, including
those in earlier recheck requests. Forgetting the original card is separate.

A record citation checks whether the stated passage appeared in the material
read; it does not certify that the passage supports the claim. The separate
claim-source records for named-person sentences are bound to a publication,
sentence and current evidence digest, subject to their own reviewer decisions,
disputes, removals and expiry. A matched passage never creates one of those
records or verifies the named-person claim. Record citation fields pass the
same person-claim display check as the rest of the finding. A reader sees a
warning if citation text was marked or omitted; the stored passage and its
match are unchanged.

Owner decisions Q9 to Q11 (2026-09-30): free AskRigor use is reciprocal, so what
AskRigor learns from free research is saved. When `finalize_research` checks a
free contributor account's answer, the server saves that answer's checked
findings card to a private review queue, with nothing asked of the user, and
the answer ends by naming the saved card's `ARF-####` id. A paid-private answer
whose findings rest on work a quick answer cannot do ends by offering the save,
and a card is saved only when the user accepts saving it for that answer,
through the connector's `save_research_findings`. The owner reviews every card
before it is accepted.

Owner answer 156a (2026-10-22): the library feeds the Atlas, which holds what
other people would benefit from, not every answer better than a quick one. So
the AI declares on each card whether its findings would help anyone beyond the
person asking (`public_value`, below). A card declared `personal_only` is
checked like any other but neither saved nor offered: a free contributor's
result says it was not saved (`saved.reason` `personal_only`) and its answer
ends with no saved line for it; a paid-private answer offers no save for it,
and so no research map either, since the map is asked for only in the card's
offer sentence; and `save_research_findings` refuses it even when the user
asks. The rest are saved or offered as before. Whether findings would help
other people is the model's declaration, by the owner's four-part test in the
field's description (other people face it, it was checked here, it could change
what someone does or believes, it adds something to well-known guidance); the
server checks only that the declaration is made and complete, and the owner
judges it in review.

It is live since 2026-10-01 (20:19 UTC). The owner approved the wording of the
in-app free contributor notice (in the code), `https://askrigor.com/privacy`
and `/terms` on 2026-09-30; the two pages took it, with that day's effective
date, when the library went live (2026-10-01, 20:18 UTC).

The free contributor notice's second version, `free-contributor-v2-2026-09-30`,
said each finished research answer's findings card is saved. A free account
that accepted `free-contributor-v1-2026-09-01` was shown as not yet enrolled,
and research tools refused it (`RESEARCH_ACCESS_REQUIRED`), until it accepted
v2. Migration `0011_research_use_notice_v2` let the account table hold either
version.

Candidate version `free-contributor-v7-2026-12-27` (27 December 2026;
built, not released; owner chose 593a on 28 December 2026 at 00:26 UTC) changes only the deletion sentence:

> If you ask to delete a findings card, the card and everything in the card system that ties it to you are removed, and it leaves the Atlas unless AskRigor's owner has already accepted its findings; no reason is needed. If your account holds saved research or a full call log, copies can stay there until you delete them or they expire; the Privacy page says how.

The card deletion path and the separate saved research and full call log
retention paths do not change. No new collection or publication. The draft
carries v6 forward without a write or another yes, as the owner decided.
Migration 0092 admits v7 and keeps v6 eligible for private dossiers; it does
not grant consent for public dossiers. The private v7 rollback hold preserves
the acceptance record and avoids revocation-triggered data loss.

Version 6 is `free-contributor-v6-2026-11-15` (owner answer 307b,
15 November 2026; the owner's wording, built, not yet released). All other v5
sentences stay; the second sentence now ends "...and links to the forum threads
AskRigor read, never YouTube comments." and a new sentence follows it: "A card
may link a video that a person named." The decision: a saved findings card and
its page in the public Atlas may link a YouTube video that a person named
themselves (the asker, someone reporting what worked for them, or AskRigor's
owner); videos that AskRigor itself finds through YouTube's search stay out, as
before; cards still hold no YouTube comments. Version 6 is material, since a
card may publish a link it could not hold before: accounts that accepted v1 to
v5 accept v6 before free research continues, and the owner's own login accepts
it by the owner's standing instruction of 6 November 2026 (migration
`0036_research_use_notice_v6`; the v6 hold and restore scripts support an image
rollback, as for v5, and their hold table, `research_use_notice_v6_hold`, stores
no kind of data the account table did not already hold, and not how the notice
was accepted).

Version 5 (`free-contributor-v5-2026-11-05`, owner answer 253a, 2026-11-05)
kept all other v4 sentences, and its second sentence's community summary read
"...and what public online communities reported, summarized without their posts
or names: the communities, counts of what people reported, and links to the
forum threads AskRigor read, never YouTube comments or video IDs." Accounts that
accepted v1 to v4 accepted v5 before free research continued (migration
`0028_research_use_notice_v5`, renumbered when the Atlas stack next takes in
main; the v5 hold and restore scripts support an image rollback, as for v4).
A card saved for a free account whose yes does not cover the current notice
stores no thread link.

Version 4 (`free-contributor-v4-2026-10-25`, owner answer 171, 2026-10-25)
kept all other v3 sentences, and its three changed sentences are:

> Your findings cards are published in AskRigor's public Atlas as soon as they are saved, written without you and marked "Not checked by supervisors yet" until AskRigor's owner has reviewed them, and people who sign in can vote and comment on them.

> If you ask to delete a findings card, everything that ties it to you is removed, and the card leaves the Atlas unless AskRigor's owner has already accepted its findings; no reason is needed.

> An accepted finding stays while it is valid: it is corrected or taken down when someone shows it is wrong, and rewritten or removed if it could identify anyone.

A free account accepting v1, v2 or v3 is shown as not yet enrolled, and research
tools refuse it until it accepts v4 through `manage_research_access`. Migration
`0020_research_use_notice_v4` widens 0011's same-named check to all four versions;
the service admits only the current one. The account stores the version and
agreement fields as before. The privacy page and terms carry the approved
free/paid publication distinction and comments paragraphs. Their effective
dates are left for the release. This slice implements consent only; the
publication and interaction storage is built separately under
`docs/superpowers/plans/2026-10-25-171-atlas-publishing-votes-comments.md`.

An image rollback below v4 first runs
`infra/living-evidence-production/research-use-notice-v4-hold.sql`. Each v4
account row is copied unchanged into `research_use_notice_v4_hold`, and the
account is marked revoked so the earlier image can read it and the person can
accept its notice. `research-use-notice-v4-restore.sql` restores accounts still
exactly in that state only once an image reading v4 serves, then empties the
table; changed accounts keep their newer rows. Only the migrator can read the
hold table, which stores no new kind of data and is empty outside rollback.
Neither script changes settings, entitlements, proposals or Atlas rows.
The v3 hold/restore pair remains for a target reading only v1 and v2, with
`research_use_notice_v3_hold` under the same privacy boundary. The v4 Docker
acceptance mirrors v3 and preserves both earlier versions and v3 accounts.

An image rollback to a version that reads only v1 also runs
`infra/living-evidence-production/research-use-notice-v2-hold.sql`. It copies
each v2 account row, unchanged, into `research_use_notice_v2_hold` and marks
the account revoked, so the earlier version reads it and the person can accept
v1 again. `research-use-notice-v2-restore.sql` puts back each account still in
that state once a v2 version serves, and empties the table. The table holds no
new kind of data, only the migrator role can read it, and it is empty except
during such a rollback.

The library is closed unless `ASKRIGOR_FINDINGS_LIBRARY` is set to `enabled`,
which the owner does once the wording is live and the private repository
exists. While it is closed, `finalize_research` needs no card, checks none and
saves none.

What the model sends, and when:

- In `finalize_research`, with `answer_draft`, a `findings_card`, which a free
  contributor's answer needs: the question in general terms (at most 300
  characters), what a quick ordinary answer would say (400), one to five
  findings, each with a claim (500), certainty, whom it applies to (300), one
  sentence copied from the answer (`answer_quote`), up to ten source
  identifiers (DOI, PMID, PMCID or YouTube video id; no tool verifies an NCT id
  yet, so a trial is cited through its paper), why the usual answer misses it
  (300), allowlisted tags and what would change it (300), whom the findings
  would help (`public_value`: `scope` `public`, with who else faces them,
  `who_else`, at most 300 characters, and what they could change for those
  people, `what_it_changes`, 300, both in general terms with no personal
  details; or `scope` `personal_only`, whose other two fields are not used),
  and up to six open leads (200 each). Optionally, the model name as the app
  reports it (`reported_model`, at most 80 characters). The gate checks the
  card against the answer and that call's verified sources, and that it
  declares `public_value`, with both fields when public. A rejected card is
  reported and not saved, a private copy goes to the review queue ("Findings
  library" below), and it never holds back the answer. A card without
  `public_value`, as from an app whose tool list predates it, is rejected the
  same way. A checked card's SHA-256 digest is signed into the finalization
  receipt, a personal-only one's too; for a paid-private account a checked
  public card one of whose findings rests on work a quick answer cannot do
  (below) also adds the sentence offering its save to the caveats the answer
  must carry. For a caller with no research account the card is neither
  checked nor saved (`private`).
- Atlas phase 3 (built, not yet released; design
  `docs/superpowers/plans/2026-10-22-atlas-phase-3-design.md`), in the same
  card, the fields the public Atlas pages need. Each finding gives its kind
  (`effect`, `harm`, `overlooked_option`, `correction`, `nothing_found` or
  `tested_vs_sold`), its subject (what it is about, as people know it, at most
  120 characters) and the subject's type (one of eight, such as `supplement`),
  its direction (`benefit`, `harm`, `no_effect`, `mixed` or `descriptive`), its
  numbers block (each two-group yes-or-no figure its claim gives: the outcome
  and which way is better, each group's name, events and total, the follow-up,
  and any number needed to treat or harm; at most 20, in `binary_results`' flat
  shape without its quotes), and, for a search that found nothing, the searches
  it made (each the database, `pubmed`, `europepmc` or `ctgov`, its exact
  query, at most 5,000 characters, as the search tools take, and, for a search
  restricted to publication dates, that range as the search took it, which
  PubMed and Europe PMC take and ClinicalTrials.gov does not; at most 10). The card gives its topic (a key
  in the Atlas's topic format and a label, at most 200 characters). The final
  check requires them on a card declared public, and checks only what is
  exact: each count is at most its group's size; each rate and number needed to
  treat or harm, worked out from the counts, is what the claim states, in
  digits of any script, with the harms over the same follow-up beside a number
  needed to treat; each figure is one that the call's `binary_results` gives;
  each search is one a `literature_search` receipt of that call verifies (its
  database, the digest of its query and its date range, or none when the search
  had none); searches go only with a search that
  found nothing, whose direction is `descriptive` and whose sentence is an
  `absence_claims` entry of state `support_not_located`, and a finding whose
  sentence the answer declares only in that state is such a finding. The kind, subject,
  direction and topic are the model's declarations, taken as given. A public
  card without them, as from an app whose tool list predates them, is rejected
  like one without `public_value`, and the answer goes ahead. Each new text
  passes the same privacy screen as the card's other texts, the topic's key
  included: since the Atlas keeps a topic's key for good, the screen reads it
  as the key followed by its words (each `.` and `_`, and each dash not between
  two digits, read as a space), so a joined token such as `555_867_5309` shows
  what it holds. In a search's query, and only there, a PubMed record number
  (up to nine digits written straight before `[uid]` or `[pmid]`, continuing
  no other number) is set aside as `PMID 40123456` is in any text, so a search
  for records by their numbers is not read as a phone number. The sentence on what
  communities reported that the pages may one day show (owner decision 4a) is
  not collected: no schema accepts it, and nothing stores it. Owner answer 252a's
  forum signal (below) is not that sentence: it is AskRigor's counts and words
  about forum threads its own reader read, with no community-written text.
- Owner answer 219b (2 November 2026; built, not yet released), in the same
  card's later shape, sent in `later_inputs.findings_card` (or at the top level
  where the app lets it through; the published card stays fixed): each finding
  may say whether it draws on YouTube comments read in that research
  (`draws_on_youtube_comments`, a boolean). Whether it does is the model's
  declaration, in any language; the check compares only what is declared. When
  the call's verified receipts show YouTube comments were read (a video audit
  whose final view returned comments, the videos a one-call community audit
  read, or comments `get_youtube_comments` or `search_youtube_comments`
  returned, whose receipt `youtube_comments_read` signs the video ID and how
  many records came back, never what they say), a finding declared `true`, or
  with no declaration, is held apart like
  any other finding drawn from YouTube comments, and a note asks for the missing
  declaration; one declared `false` is saved as before. A finding declared `true`
  is held whether or not comments were read here. The finalization receipt signs
  the held findings' places on the card (`held`, 1 for the first) with the card's
  digest, which covers the declarations, and the result lists them
  (`findings_card.held`); the save holds those findings apart and stores no
  declaration. The declaration is otherwise request-local, never logged or stored.
- Owner answer 252a (5 November 2026; built, not yet released; plan
  `docs/superpowers/plans/2026-11-05-atlas-research-behind.md`), in the same
  card's later shape: for each finding, up to three backing lines (`backing`:
  one of its key sources, the paper's sentence the finding rests on and the
  paper's own conclusion, each copied exactly, at most 300 characters, and the
  strongest thing against it in the AI's words, at most 300), which of its
  sources each figure comes from (`numbers[].source`), and what people report
  in the forum threads AskRigor's reader read (`forum_signal`: the threads'
  links, how many people, not comments, reported better, no change, worse or
  mixed, how many gave the details, measured the change or wrote a bare
  one-liner, a way it could work in the AI's words, how studies relate to the
  reports, one of HRP's four relationships, and with `outcome_mismatch` what
  the studies measured instead, at most 300 characters each). A finding may
  leave the source list empty when it gives a record citation or rests on its
  forum signal alone. The final check
  checks only what is exact: a line's source is one of the finding's key
  sources, and a figure's one of its sources; each thread is a web link, not
  YouTube, given once, and read in that call (a verified `forum_thread_read`
  receipt signs its comparable link); at least one person is counted and each
  quality count is within the people counted; `studies_measured` goes with
  `outcome_mismatch` only; a relationship other than `support_not_located`
  cites a study, and `support_not_located` names the query of a literature
  search of that call (`forum_signal.search_query`, compared with the
  literature-search receipt's query digest as `option_classes` is, then
  dropped: never stored); and no more people are counted than the threads read
  could hold: on Reddit each thread's comments read, its largest first read and
  each continuation once, and its poster; on a forum page, whose reader counts no
  posts, one person for each 20 characters of each page read, each page once (at
  most 3,000 a page at the reader's limit of 60,000 characters). Whether reports agree, a mechanism is plausible or studies
  measured what the reports did is the model's declaration. A problem refuses
  the card, never the answer. The AI's own words (`against`, the mechanism,
  what studies measured) pass the card's privacy screen; the paper's quotes do
  not, since one that fails is left out at the save. Once the check passes,
  the quotes are looked up, with no model, in the text AskRigor fetched (the
  source line's lookup, owner answer 237a, in the same eight seconds), and the
  finalization receipt signs, by finding: whether each quote was found and in
  what kind of text (`bl`: a full text AskRigor fetched, a PubMed abstract, the
  AI's search copy or a copy from the owner's library), the section each found
  quote is in, at most 80 characters (`bs`), and how each source was read and
  whether an audit found its printed figures match its own data, from that
  call's receipts (`rd`), and which forum pages' links, as the card gives
  them, are the links their readers read (`fl`). A quote is found only as one
  or more whole sentences of a paragraph, by Unicode's sentence rules (UAX
  #29), with only white space, quotation marks, brackets and citation markers
  at its ends: a part of a sentence, which may have lost its negation, is not
  found, and a colon or a semicolon never ends a sentence. A paragraph is a
  block of a JATS paper, a PDF's pages run on, or an HTML page's or a plain
  text's lines run on within a section, so a line the page broke at a bold
  word or a `<br>` ends no sentence. A full stop after an abbreviation with a
  full stop inside it (e.g., i.e., z.B., U.S.) ends no sentence even before a
  capital letter, and a section's label at a line's start, one the
  section-name list of full-text admission knows ("Conclusions:"), starts one.
  The limits are listed with the Atlas's pages below. A public card citing a study with no backing line,
  or a research that read forum threads with no finding giving a forum signal,
  gets one note naming the fields.
- In `save_research_findings`, only after a paid-private user says yes to that
  offer, or to a save they asked for: the same card (its findings' declarations
  included, at the top level or in `later_inputs.findings_card`), that
  finalization receipt, the literal consent `yes_to_this_save`, and optionally
  the model name as the app reports it.

What the server derives for each finding of a checked card (owner answer 139c,
2026-10-20), from fields the card already has and the receipts of the same
call, with no new input: its verified bases, work a quick answer cannot do.
`full_text_audit`: one of its sources has a study or review method-audit
receipt in that call. `comment_audit`: one of its sources is a video whose
comments that call's audits read. `bounded_absence`: its sentence is an
`absence_claims` entry the check accepted. A second signed basis,
`zero_record_search`, requires a complete receipt showing zero records for
every declared database, query and date range. Only a descriptive
`nothing_found` finding with both bases and a nonempty search scope may
rely on its searches alone. An older receipt with only the first basis
cannot prove a zero count. `research_correction`: its sentence
is a `corrections[].change` that the research found (`by_user: false`).
`forum_read` (owner answer 254a, 5 November 2026): its forum signal names
threads AskRigor's own reader read in that call, shown by their verified
`forum_thread_read` receipts, which count as studies AskRigor read do; the
offer names them ("2 forum threads read in full"), the card gets the
`beyond-quick-answer` label, and the owner's acceptance makes such a finding a
finding, not a lead, even with no study source. Each is
an exact comparison, the same in any language; they show depth, not that a
finding is better, which stays the model's `why_not_usual` for the owner's
review. The finalization receipt signs them with the card's digest, one list
entry per finding. A paid-private answer's offer appears only when at least one
finding has a basis, and names what was done with the server's counts, for
example "These findings rest on full-text audits of 2 studies and audited
comments on 3 videos, work a quick answer does not do. If you want them saved
to AskRigor's findings library for review, say yes; nothing is saved
otherwise. Saved findings that AskRigor's owner accepts may be published in
AskRigor's public Atlas, written without you.": counts of studies, videos,
absence claims and corrections, never card text. The last sentence follows the
offer, with or without the map below, so the user hears it before saying yes
(owner answers 159 and 160b, 2026-10-22; built, not yet released, its wording
waiting for the owner's word-for-word approval). With no basis there is no offer line; the receipt still signs the
card, so the user can still ask for the save. For a free contributor account,
once the server's save confirms, the result gives the line the answer ends
with, just before the check line: "Saved to AskRigor's findings library as
ARF-0042.", with the card's real id (an occurrence save names the open card it
joined), the known visibility and review status, and the public page link
beside the id only when the same page snapshot confirms it is readable. A repeat save
on the original card’s research thread reads its exact existing publication rows
for that report, without publishing again; a save joining another thread’s card
reports that visibility is not confirmed and reads none of that card’s rows.
Listing and direct-page visibility are distinct; findings awaiting their
privacy reading or held get no link. An unconfirmed or failed save gives no
id and no line.
The id is the one a deletion request names.

This research's map (owner answer 143a, 2026-10-21), on the MCP connector only
(`/mcp` and `/mcp/claude`): a paid-private answer's offer asks, in the same
sentence, to file it, so one yes saves the card and files the map: "If you want
them saved to AskRigor's findings library for review, and this research's map
(the searches, the studies found and the leads left open, never this chat)
filed to AskRigor's shared research repository for review, say yes; nothing is
saved or filed otherwise.", followed by the same sentence on the public Atlas.
The finalization receipt then also signs
`map=offered` and a 16-character HMAC, under the receipt secret, that binds the
offer to the account (never the account key). Only after that yes does
`submit_research_contribution` file the map: the same strict deidentified
RESEARCH_FRONTIER proposal a free contributor files, with the literal consent
`yes_to_this_save` and that finalization receipt. The server checks the
receipt's signature, kind, 24-hour age, account binding and offer, and stores
only its SHA-256 with the proposal; the receipt itself is never stored. One yes
files one map. A paid-private account files nothing else. A filed map, in
either mode, returns a `research_map` receipt holding only the account binding
and its issue order; `finalize_research` counts a map filed after the research
began as this research's, and a free contributor's answer then ends with the
line naming what was saved. The card id and its known publication and review
status (and public page link if confirmed) come first, followed by "This
research's map (the searches, the studies found and the leads left open, never
this chat) was filed to AskRigor's shared research repository for review." Free contributors are not asked: when their research
did work a quick answer cannot do and no map of it was filed, the final check
reminds the model to file it under the agreement they accepted.

The account reference (owner question, 2026-10-21): every
`manage_research_access` call returns the caller's own reference, the first 12
hexadecimal characters of their pseudonymous account key, so they can give it to
the owner, for example to be listed as a dev account. It is derived on each
call, never stored or logged, names no one and opens nothing; no call shows
another account's reference.

What the server checks before it saves: that the caller's OAuth token belongs
to an active research account (a free contributor under the current notice, at
the final check, or a paid-private account, through `save_research_findings`
after the user's yes); the receipt's
signature, kind and 24-hour age, and that it signed this exact card; that the
card declares its findings public (a `personal_only` card is refused as
`personal_only`, and a card checked before the declaration was asked for as
`public_value_missing`, to be checked again; neither consumes the rate limit);
the lesson queue's deterministic privacy screen over every text field, the
declaration's included (with study and
video identifiers, links to their pages, statistics-shaped numbers and in-word
apostrophes set aside first; built 16 November 2026, not yet released: those
identifiers are DOIs, PMIDs, PMCIDs and NCT numbers in their exact shapes, one the
text goes on with as a longer number is read as before, and a DOI ends at a comma,
";", "=" or "@"; the private research dossier's screen also sets aside other trial
registries' numbers, such as ACTRN12620000032954, the card's does not); sources by
their form; and a rate limit of its
own (20 cards an hour and 100 a day per server process; later cards are not
saved). A model name that does not read as one is left out. There is no model
or API call on this path. Anything that fails is not stored, and the answer
goes ahead; a save that has not finished within ten seconds is reported as
unconfirmed, and the answer goes ahead while it completes.

A free contributor's card that wasn't saved is kept privately for a second look,
so that a finding isn't lost on a technicality (the owner, 4 November 2026; live
since that day, owner answer 242a): a card the final check refused, a card that didn't read as one,
a checked card whose answer hadn't passed, and a card whose save failed. It is one
issue in the same private repository, labeled `unsaved-card` alone, so no card
list, publisher or page reads it, and it is never published. It holds what stopped
the card, a copy of the card's fields, and a marker with the card's SHA-256, the
research thread's keyed hash, each claim's hash and the time. The copy passes the
same screens as a saved card: a text that fails the privacy screen is left out,
named only by its field and reason; a source that isn't a public paper's DOI, PMID,
PMCID or NCT id is left out, so no forum link or video ID is stored; and a finding
resting on YouTube comments stays out, held as a save holds it when the card reads
and passes the screen. An open step of the answer goes by its kind, never its text,
since a step can quote the answer, which is never stored. A paid private account's
card, a card declared personal only and a dev account's with saving off are not
kept. Limits: 2,000 characters a text, 40,000 a copy, and the lesson queue's rate
limits in a bucket of their own. A card saved later from the same research closes
each copy whose every claim it carries, compared exactly; a copy with a finding it
dropped or reworded stays open. The notice already covers this, as structured
research progress for AskRigor's private review, so it needs no new version. Like a
saved card, a copy is not linked to the account: a passing answer ends by naming
its `ARF-####` id, and `forget_card` removes it with its research thread's cards,
or by that id.

What is stored, and where: one issue in the private GitHub repository
`u-dont-existDOTcom/AskRigor-findings` (or the repository named by
`ASKRIGOR_FINDINGS_REPOSITORY`, under the same owner), reached through the
lesson queue's GitHub App with a token scoped to that one private repository.
The issue holds the question as its title, the labels `findings-card` and
`pending-review` (and `beyond-quick-answer` when a finding has a verified
basis; an open card gets it too when a later save of the same findings with a
basis joins it), a readable copy of the card, and a JSON record: the card, its
SHA-256, and the server's version stamp. The stored card keeps its public-value
declaration (`public_value`: who else faces the findings and what they could
change for them, with no personal details), which the readable copy shows under
"Public value" for the owner's review; a later save that joins an open card
shows its own declaration in its comment. Each stored finding also keeps its
verified bases (`verified_bases`, the four values above, as the receipt signed
them; none from a receipt that signed none). From Atlas phase 3 the stored card
also keeps its topic and each finding's kind, subject, subject type, direction,
numbers block and searches as the checked card gave them, each text through the
same YouTube stripping as the others, and the readable copy shows them under
each finding and the topic at the top; a card saved before them has none. Owner
answer 252a: each stored finding also keeps the research behind it as the
receipt signed it: each backing line's quotes found word for word in a full text
AskRigor fetched itself (from Europe PMC, NCBI PMC EFetch, an open copy or a candidate page it
fetched) or in a PubMed abstract, each with the section and the kind of text it
was found in, and the line's strongest thing against it; how each source was
read (`source_reading`); and each figure's source. A quote not found, found only
in the AI's search copy or in a copy from the owner's library (whose papers are
for the owner's own research only), or failing the privacy screen is not stored,
nor a line left with no quote, and nothing is stored from a receipt that signed
no lookup. A forum signal is stored with its counts, its words, how many
threads were read, the communities they belong to and, owner answer 253a, each
thread's link, all rebuilt from the verified parts of each read, never from the
AI's link (the review of 5 November 2026): a Reddit post's community is the
subreddit its reader returned, which the reader's receipt signed and the
finalization receipt signed again for the card's thread (`ft`), and its link is
`https://www.reddit.com/comments/<id>/`; a post on a person's profile counts,
with no community and no link. A forum is named only for a thread in a
structural, id-only form at the root of its registrable host or of `www.` and it:
phpBB's `viewtopic.php?t=<id>`, vBulletin's `showthread.php?t=<id>`, XenForo's
`/threads/<id>/` or Discourse's `/t/<id>`, with no other port; its community is
then that host (`example.org`), never a title, slug or query value, and its link
that form only when the reader read the page at that very link, scheme and host
exactly (the read's `l`, signed again for the card's thread as `fl`), so a link
published is always one the reader fetched: a page read at another link
(`/t/events/2024`, which no rule here can tell from a Discourse topic), or a link
the AI wrote another way (`http://`, or with or without `www.`), is counted and
named but not linked. That
is a rule on the link's form, not on who runs the site: a site at the root of
such a form is named by its domain, which is the forum's name, so a person's own
domain serving forum software there (`https://janedoe.com/threads/12/`) is named
`janedoe.com`, with its link; that is the rule's limit. Any other page, a
subdomain's (`janedoe.forumhost.example`), a person's page in any other form
(`https://www.janedoe.com/2024/05/my-story.html`) or Earth Clinic's included,
counts under the generic "another website", with no name and no link, and a link
holding contact details is left out. Two links to one thread compare the same
with or without `www.` (and on Reddit with any of its own `www`, `old`, `new`,
`m`, `np` and `amp`); any other part of a host is kept. The pages show a punycode
host in Unicode only when all its letters are in one of the scripts Unicode
recommends for identifiers (UAX #31), the same one across its labels, so a
look-alike (`xn--pple-43d.com`) shows as read, in punycode. Links are kept only
for a free contributor who accepted notice version 5 or a paid private user's
yes to the save, under the privacy page that says so; a card saved for an
account still on version 4 keeps no link. The readable copy shows them under
each finding. `stored_without` then names
`backing_quotes_not_kept` and `forum_thread_links`, and, since owner answer 219b,
`youtube_comment_declarations` when a finding's declaration is not stored, and
the owner's review reads such a card by its fields, as for a replaced YouTube
link. A kept copy of a card that wasn't saved leaves a forum signal's thread
links out too. Owner answer 307b (15 November 2026; built, not yet released):
a finding may hold `named_videos`, the YouTube videos a person named that it is
about, each stored as the video's watch page (`https://www.youtube.com/watch?v=`
and its ID) and nothing else of the video: no title, channel, count or comment.
The final check signs which of the card's links open a video it can tie to the
person: one the person's own words linked when the plain answer was registered
(the registration's receipt signs those videos' IDs and that words were passed
on; the words are not kept), in the latest registration for the same research
target. The save keeps those alone, under the same consent as a
thread's link (notice version 6, or a paid private user's yes to the save).
`stored_without` names `named_video_links_as_given` when a stored link differs
from the card's. A kept copy of a card that wasn't saved never holds one, and a
video is never a source. Apart from such a link, the
stored card holds no YouTube video
ID or link: a link in a text keeps its text. It also holds no finding drawn from YouTube
comments (a YouTube video among its sources, `community_checked`, a comment
audit among the bases its receipt signed, or a place its receipt signed as held:
declared as drawing on them or, once comments were read, not declared; owner
answer 219b): on 29 August 2026 the owner told
YouTube that AskRigor stores no YouTube-derived records until YouTube
clarifies, so such a finding is left out whole, and a card whose findings all
rest on YouTube comments is not saved as a card (`youtube_findings_only`; owner
answer 170, 24 October 2026). `stored_without` records what was left out; the
SHA-256 is still the checked card's. Each finding left out of a saved card is
held apart from the card, in the database, for the owner's review, and so are
the findings of a card not saved as a card, with its question and topic (held
YouTube findings, below; owner answer 173, 25 October 2026). The save's result
then says so: "Not saved as a card: its findings all rest on YouTube comments,
which AskRigor keeps only for its owner's review." A finding may still summarize what other public
communities reported, without posts, commenter names or links. The version stamp holds the
save time; the AskRigor version and build commit, or `unknown`; the HRP and
Universal names, versions and SHA-256; a SHA-256 of the tool catalog; the
endpoint, `/mcp` or `/mcp/claude`; the model name as reported, marked
unverified; and the research depth, status, finalization time and receipt
counts the receipt signed. A hidden marker holds the duplicate fingerprint (a
SHA-256 of the normalized question and claims), a SHA-256 of the finalization
receipt, used only to make a retried save write nothing new, the save time, and
the research thread: an HMAC, under the server's receipt secret, of the
pseudonymous account key and the research target's 12-character digest. From
decision 171 (built, not yet released) a new card's marker also says, as `true`
flags with nothing else, whether the saving account's card is published in the
Atlas as soon as it is saved (`atlas_publish`: an ordinary free contributor under the
current notice, not a developer account), whether the save was made in paid private
mode (`paid_private`), whose findings are published only after the owner accepts
them (Atlas publications, below), and whether the card must wait for an actual
supervisor decision (`supervisor_review_required`: a server-derived developer-account
policy marker, not a review result or contributor identity). The supervisor-review
marker is carried on the card and each occurrence; it never asserts that a review
has happened. A paid-private save also marks its occurrence. When another
person’s later save is refiled during forgetting, a paid-private marker on
either the original card or the occurrence keeps the new card private until
review. These flags never hold the account, its mode's other settings or its notice version. A later
save of the same question and claims from another thread, while the card is
open, adds a comment with its own record and stamp instead of a new issue; the
same thread reaching the same findings again adds nothing. A thread's new card
replaces its earlier open cards: each gets a comment naming the new card and is
closed as not planned, unless it also holds another thread's save or a comment,
when it stays open for the owner. The thread key cannot be reversed without the
server's secret, and one account's threads on different research targets do
not match.
Since owner answer 240a the marker also holds a SHA-256 of the card's normalized question, which is itself public on
the card, so that a later card replaces an earlier one only on the same question.

Held YouTube findings (owner answer 173, 25 October 2026; built, not yet
released; the privacy page's paragraph is the owner's wording of 25 October).
Each finding drawn from YouTube comments that a saved card leaves out is kept
apart from the card, for the owner's review, and never refreshed. A card whose
findings all rest on YouTube comments is not saved as a card, and its findings
are kept the same way, with no card. They are kept until deleted: the owner's
rule, 25 October 2026, is "don't delete the summaries unless YT tells us to do
that".

- What: for each such finding, only what AskRigor wrote, each in a column of its
  own: its claim, certainty, whom it applies to, why the usual answer misses it
  and what would change it, its kind, subject and direction when the card
  declared them, and its tags and verified bases (fixed values), with the card's
  `ARF-####` issue number, the checked card's SHA-256, the finding's place on
  that card, and the save time. For a card not saved as a card there
  is no issue number: its findings are named by the checked card's SHA-256 and
  their place, and keep the card's own general wording of the research question
  (at most 300 characters) and its topic's key and label when it declared one,
  which passed the same privacy screen. A link in its texts keeps its words
  (a YouTube link reads "(YouTube video)", any other bare link "(link)"), and a
  video ID of the card's sources reads "(video)". Never its sources (YouTube
  video IDs), any link, the answer quote, the contributor or thread key, or any
  comment text, name, channel, comment or video ID: there is no column for them.
  The privacy screen the card passed covers the texts; a name or a comment's
  words written into the summary itself cannot be told apart exactly beyond it.
- Where: the private PostgreSQL table `held_youtube_findings` (migration
  `0019_held_youtube_findings`) in the living-evidence service, never the
  GitHub card. The research server writes it at the save, in the background,
  through the research-access role; a held store that fails never fails or
  delays the save, and the findings are then not kept. The review role reads,
  deletes and holds the findings moved out of cards stored before. Both reach it
  only through six security-definer functions; the public reader and every
  other role are refused, the reader's default-privilege SELECT included.
- Who sees them: only the owner, in the owner-only review tool: `inspect_finding`
  on a card lists its held findings with the day each was saved, and
  `list_youtube_findings` lists those with no card, newest first, 25 saves a
  page (its `nextCursor` shows the next, so every one can be seen), each with its
  question, topic and save day. They are never items of a card, so no decision
  takes one: they are never published, accepted into the Atlas or offered
  anywhere else.
- Deletion: only on request, or if YouTube asks; nothing deletes a held finding
  by its age. The owner deletes a card's held findings with
  `delete_youtube_findings` (with `card`), or those of a save with no card (with
  its `cardSha256`); `forget_card` deletes a card's with the card; and
  `delete_all_youtube_findings` deletes every one at once, of every card and
  every save with no card, only when the call says `confirm: true` after the
  owner said to, as when YouTube asks AskRigor to delete them. A save with no
  card has no `ARF-####` id for a deletion request to name, so its findings go
  on the owner's word. The same findings saved again keep their first save time.
- Cards stored before (owner answer 173: ARF-0007, ARF-0012 and ARF-0209): the
  owner's `move_youtube_findings` holds every one of their findings drawn from
  YouTube comments, each with its own save's time, and then rewrites the card and
  each later save exactly as one saved today without them would read (no card is
  changed unless the database holds each of its findings first); a later save
  left with no finding is deleted. Owner answer 179a: when the card and every
  later save have only findings drawn from YouTube comments, all are held with
  no card number, each save with its own checked card SHA-256, save time,
  research question and topic (through `heldYouTubeCardTextsOf`). Only after
  every finding is reported held are all issue comments deleted and the issue
  tombstoned and locked, using `forget_card`'s inbox operations: title replaced,
  labels removed, closed as not planned. The existing forgotten marker records
  only that issue number in `cards`, the removal time in `forgotten_at`, and
  `reason: "youtube_findings_held_without_card"`; it holds no card wording,
  digest or contributor/thread key. Card reads and listings treat it as gone.
  The owner deletes the issue in GitHub to remove its edit history too, as the
  reply instructs. A retry holds no duplicates and finishes an unlocked
  tombstone; no migration is needed. It changes nothing if any save cannot be
  read, a later save has a finding to keep when the whole card would go
  (`later_save_kept_findings`, naming its comment), or a decision names a
  finding the move would remove or renumber (any finding when the whole card
  goes). It also changes nothing if the card has any
  publication, including withdrawn ones, unless that publication's card was
  forgotten; publications also name findings by place. GitHub keeps each rewritten
  card's earlier text in its edit history until the owner deletes those revisions,
  as the reply lists them.

What is never stored: the chat, the answer beyond each finding's one quoted
sentence, the research target or its digest, the account key, the receipts
themselves, comment or caption text, commenter identities, the user's OAuth
subject, email or network identity, any upload, and any card declared personal
only, which reaches only the call that checks it. `finalize_research` reports
only whether the card was saved and its `ARF-####` id, with the line naming that
id that the answer ends with, never the issue number, link, card text or
fingerprint. Because a stored card carries no account
identity, revoking research access does not withdraw it; its deletion is
requested with its `ARF-####` id.

Deleting a card (owner answer 159, rule 7, as notice v4 and the public pages
say it; owner decision 7): a request names the card's `ARF-####` id and needs no
reason; asking why is optional. Under v4 the card also leaves the Atlas unless
its findings were already accepted. It removes the card and everything that ties
it to the person: the stored issue, with its readable copy, record, version stamp
and hidden marker, which holds the research thread key, the person's later
saves on other cards, and the owner's decision rows on the card. What stays is
only what is written without the person: a finding from the card that the
owner has accepted for the public Atlas stays while it is valid, is corrected
or taken down when someone shows it is wrong (a request that says why is
reviewed as a correction), and is rewritten or removed if it could identify
anyone (wording erasure, below). The owner's findings actions (below) are built
but closed until the owner opens them (`ASKRIGOR_ATLAS_REVIEW`); while they are
closed no finding can be accepted, and the owner deletes the issue by hand.
Once they are open, the owner's `forget_card` does the rest (below), and the
owner then deletes the stripped issues in GitHub.

The living-evidence and frontier stores hold no YouTube identifiers while the
YouTube compliance review is open, and neither does this library.

Cards have no automatic expiry: they stay in the private repository until the
owner deletes them. GitHub processes the stored issues under its own policies.
Until the private repository exists and is added to the App's installation, a
save answers that the library is unavailable and stores nothing.

## Atlas findings: owner review

Owner answers 159 and 160b (2026-10-22), Atlas phase 2 design
(`docs/superpowers/plans/2026-10-22-atlas-phase-2-design.md`): the owner accepts
saved findings into AskRigor's evidence database, from which the public Atlas
pages will be built. The actions are on the owner-only
`review_research_contribution` (OAuth `cases:review` and the allowlisted owner
subject): `list_findings`, `inspect_finding`, `accept_finding`, `edit_finding`,
`reject_finding`, `withdraw_finding`, `link_findings` and `forget_card`, and for the
held YouTube findings (above; owner answer 173) `list_youtube_findings`,
`move_youtube_findings`, `delete_youtube_findings` and
`delete_all_youtube_findings`, with each card's held findings listed on its
`inspect_finding` view. They are closed unless
`ASKRIGOR_ATLAS_REVIEW` is `enabled`, which the release sets once migration
0017, the review role's grants and the promotion timer are verified; while
closed they answer `atlas_review_closed` and read and record nothing. Until
decision 171, nothing from a card is public until the owner accepts it; from it
(built, not yet released), a card saved in free contributor mode is published
as soon as it is saved, marked not checked by supervisors yet, and a paid private
card's findings only after the owner accepts them (Atlas publications, below).
Nothing is shown until the Atlas pages exist. The owner's call never writes canonical evidence: it
records a decision and a hash-bound intent through the review role's
functions, and the existing one-shot timer job writes the canonical rows within
about 5 minutes.

What the owner's call reads, for that call only: the card and its later saves
(occurrence comments) from the private findings repository, through the same
GitHub App; the review store's decisions and intents; the canonical Atlas
through the public runtime's read-only reader; and, for each source a finding
keeps, its public record and retraction status from Crossref, PubMed, Europe PMC
or ClinicalTrials.gov, with the provider tools' own calls and settings. Only the
identifier is sent to a provider. A complete source check is kept in process
memory for 10 minutes, so the accept binds what the inspect showed; nothing else
from the call is kept beyond what follows. The checks are exact: which save of
a card a finding comes from and whether it has a verified basis, community
evidence under decision 4a (a finding with no DOI, PMID, PMCID or NCT source is
refused, unless it rests on its forum signal alone with forum threads AskRigor's
reader read, owner answers 252a and 254a; and one that also rested on audited
comments needs the owner's confirm),
the numbers the AI declares against the wording, the providers' records and
retraction notices (a retracted source is bound as context only, after the
owner's confirm), the privacy screen and a guard against any card reference
(`ARF-` and four digits or more, as a card's id is written, so a gene such as
ARF-6 passes) over every text an intent would store (from Atlas phase 3 the topic's key too,
read as words as at the final check), the exact re-check key, and the rules for
links. The topic, the numbers and the links are the AI's declarations; the owner
accepts or rejects. From Atlas phase 3 (built, not yet released) a card's topic,
numbers block, kind, subject, subject type and direction are used by default,
and, owner answer 255a (built, not yet released), each accepted version keeps
the research behind it as its publication would show it (its quotes found word
for word with their sections, the strongest thing against each in AskRigor's
words, how each source was read, each figure's source by its place, and the
forum signal with its communities, counts and the links its card stored), only
for the sources the owner accepts (a source dropped at acceptance or at a
revision leaves its research too), in the
nullable `atlas_finding_versions.research` column of migration
`0029_atlas_research_behind` (renumbered when the Atlas stack next takes in
main), so an accepted finding from a paid private card shows it too; decision
7's erasure removes it whole, from the version and from its intents' payloads;
a revision keeps it, and keeps a figure's source only while the figures stay.
The owner changes any of the declared fields in the call; a card saved before them needs
the AI to declare them at acceptance (the kind, subject, subject type and
direction as flat `kind`, `subject`, `subjectType` and `direction` fields). The
code checks only what is exact: all four are present on an accepted finding,
and a correction keeps all four or none; a search that found nothing has
direction `descriptive`; and its searches come only from the card, as the final
check bound them, and are kept only while its kind stays `nothing_found`.

- **Decisions** (`atlas_card_decisions`): the card's issue number, the item
  number, the decision, the F number it took, the SHA-256 of the card record
  and its later saves as the owner inspected them, the owner's private reason
  (always for a rejection, optional otherwise), the time and the reviewer role
  (`reviewer_role`, either `primary` or `findings_only`, null for older decisions).
  The authorization check supplies only the role. No subject, account key or
  account reference is stored with it. It appears in owner review text only,
  never on public pages or in the finding intent. New supervisor acceptances
  and edits also keep the signed content digest (`publication_sha256`) beside
  the inspection hash. Adoption matches the signed content even when later
  saves change the inspection hash. For older decisions without a digest,
  the new service checks the inspection hash. Both hashes disappear with
  the decision. These are the only rows that name a card. They are kept
  until the card is forgotten (`forget_card`, decision 7), which deletes them,
  the owner's private reasons with them. The reader role can read them, as it
  can read every table today.
- **Intents** (`atlas_finding_intents`): the accepted texts (the question, the
  wording, whom it applies to, the card's usual answer, why the usual answer
  misses it, what would change it, and its public-value declaration's who-else
  and what-it-changes), its certainty, tags and verified bases, the numbers the
  AI declared, each kept source's identifiers with its check (provider, title,
  year, retraction status and notices, the owner's confirmation, a SHA-256 of
  the provider responses and the check time), the topic key and label, two
  wording keys (SHA-256 of the normalized question and claim, as found and as
  accepted), the version stamp (AskRigor version, build, protocol names,
  versions and SHA-256, research depth and status) and the research day. From
  Atlas phase 3 the accepted content also holds the finding's kind, subject,
  subject type and direction and, for a search that found nothing, its searches
  (each database and query, with its date range when the search had one); an
  intent queued before it holds none. A
  correction or edit holds the new version's texts, numbers and sources the same
  way, with its public note; a withdrawal and an unlink hold their public note; a
  link holds its relation, what the two findings disagree on and its rationale;
  the last three hold the AskRigor version, build and protocols that recorded
  them. Beside a later change's payload, never in it, the row keeps the owner's
  optional private reason. Each row also keeps its status, the writer's receipt
  or refusal code, the retry it answers and its times. An intent never holds a
  card reference. Its texts are erased with the finding's (wording erasure,
  below); an erasure intent holds only the F number, the version it was decided
  against, its scope, the reason code `could_identify_a_person` and the
  AskRigor version, build and protocols that recorded it.
- **Canonical Atlas records**: general knowledge written without the person,
  append-only; kept while valid, corrected by new versions, and withdrawn by an
  invalidated version; their wording is erased only on the path for findings
  that could identify someone (below). From Atlas phase 3 (migration
  `0018_atlas_card_fields`) each version also keeps its kind, its subject's type
  and its searches in three nullable columns of `atlas_finding_versions`, its
  subject in the claim model's `claim_versions.program_or_exposure` and its
  direction in `claim_versions.direction`; the claim's type
  (`claims.claim_type`) comes from its first version's kind. A version written
  before 0018 has none of them.
- **Wording erasure** (`eraseWording` on `edit_finding` and `withdraw_finding`;
  decision 7, choice 4a): when the owner judges that a finding's wording could
  identify a person, `edit_finding` with new general wording records a new
  version and the erasure of every earlier version's wording, in one
  transaction (the new version keeps a search that found nothing's searches
  with their databases, date ranges and research day, each query set to the fixed marker,
  since a query can identify a person as a wording can; Atlas phase 3), and
  `withdraw_finding` records the withdrawal and the erasure of
  every version's wording, the withdrawal's note included, which leaves the
  finding "withdrawn, wording removed" with its date; a finding withdrawn before
  can be erased the same way. The promotion runner applies each erasure as it
  applies any intent: it writes one `atlas_redactions` row per version erased
  (the finding, the version, the reason code, the time and the run) and then
  calls `erase_atlas_wording()`, the only function the append-only guard lets
  change a canonical row, which sets to the fixed marker `[wording removed]`:
  the version's claim texts (its subject among them) and its Atlas texts (the
  usual answer, why it misses, what would change it, who else and what it
  changes), the text labels of its numbers (outcome, option, comparator and
  follow-up; the counts, totals and directions stay), the query of each search
  that found nothing (its database and date range stay; Atlas phase 3, migration 0018), and
  the notes of its change records; its two wording
  keys, set to 64 zeros; the rationale of every link that touches the finding
  and the note of each such link's withdrawal; and the finding's question, only
  when no research frontier asks it and every other finding that answers it has
  had all its wording erased (a question still in use stays, and the owner's
  call names the F numbers that use it). Topic keys and labels are never erased
  (both are screened before they are stored), nor are a
  version's kind, subject type and direction, which identify no one. In the
  same transaction the runner sets the same texts to the marker in every intent
  it has finished with that names the finding (the earlier accept's and
  corrections' texts and wording keys, notes and link rationales, and the
  question when it went), keeping the payload of the correction that made the
  new general version, and records when (`texts_erased_at`); a pending intent
  keeps its texts until it is applied. A `wording_removed` change record dates
  the erasure without any text. The erasure itself holds no card reference, so
  the runner cannot tell which cards still hold the original wording: the
  owner's call names them (cards with a decision on the finding, and open cards
  whose wording keys match the erased ones) and suggests `forget_card` for
  each, and `inspect_finding` repeats it.
- **Forgetting a card** (`forget_card`, decision 7): the owner names the card's
  `ARF-####` id; no reason is needed. The call first reads the private findings
  repository: the person's cards are the named card and every card, open or
  closed, whose hidden marker holds the same research-thread key (the thread's
  earlier, replaced cards among them), plus any card a tombstone of an earlier
  call lists; the person's later saves are the occurrence comments with that
  key on other cards. Everything is read before anything changes: a later save
  on the person's cards that does not read as the library saved it stops the
  call with nothing changed, and so does a named card holding later saves from
  other research threads until the owner confirms (`confirm: true`), because
  those savers were told the card's id too. Then it deletes the person's cards'
  decision rows (`forget_atlas_cards`), and, within the GitHub App's
  `issues: write`, re-files each other person's later save on the person's cards
  as a card of its own (a new issue with that save's record and stamp, whose
  marker notes the forgotten card it came from), deletes the person's later
  saves on other cards, and, the named card last, deletes each of the person's
  cards' comments, replaces its title and body with a tombstone (a hidden
  marker listing the cards forgotten together and the time, nothing else),
  removes its labels, closes it as not planned and locks it. The reply names
  the F numbers that came only from these cards and those also accepted from
  other cards, all of which stay in the Atlas while valid, and asks the owner to
  delete each stripped issue in GitHub, which also removes its edit history
  (choice 5a: the App cannot delete issues). Calling again checks GitHub: when
  every issue answers 404 or 410 and no decision row names the card, the reply
  is `card_forgotten`; until then it is `card_forget_waiting_for_owner`, linking
  each issue still there. A call that fails part way is resumed by calling
  again; nothing done is redone.
- **GitHub additions**: each decision as a comment on the card, such as
  "Finding 1: accepted as F-1007, checked, 4 Nov 2026.", with a hidden marker
  holding the item, the decision, the F number and the time, never the owner's
  reason; the `reviewed` label in place of `pending-review` once every finding
  of the card has a decision, when the card is also closed as completed. A
  GitHub write that fails is redone, matched by its marker, on the next inspect
  or list. `forget_card` removes these with the card (above).
- **Never stored in the Atlas**: the account, the research thread key, the
  finalization receipt or its hash, and the duplicate fingerprint; the `ARF-`
  number outside the decisions table; save times, the reported model, the
  surface and the tool catalog hash; the answer quote, YouTube video IDs or
  counts (other than the watch page of a video that a person named, owner answer
  307b), the comment-audit basis and community text, including the sentence on
  what communities reported (owner decision 4a), which no schema accepts.
- **Stated limits**: a person must name each `ARF-` id they want deleted,
  because their other cards cannot be found from the account alone. The privacy
  screen reads English for some patterns, as it does for cards. A card's record
  is read as GitHub holds it: the hidden marker binds its question, claims and
  save time, and a card stored whole binds every text, source and tag to the
  digest the final check signed, but its verified bases and version stamp are
  as GitHub holds them. An intent the writer refused stays in `list_findings`
  until the owner sends a corrected one, which is recorded as its retry.
  Forgetting finds the person's other saves only through the named card's
  research-thread key: saves from the person's other research threads are
  found only when they are named too. A card whose marker holds no thread key
  (saved before thread keys existed) is forgotten alone. GitHub keeps a
  stripped issue, with its edit history, until the owner deletes it; once the
  owner has deleted every tombstone, a later call for one of the cards can list
  only that card. Erasure replaces wording in the live rows: PostgreSQL keeps
  the earlier row versions in its data files until vacuum reclaims them and in
  its write-ahead log until it is recycled, and the database has no automatic
  off-host backup to hold them. `edit_finding` does not change a version's usual
  answer, who-else or what-it-changes texts, so a new general version keeps the
  earlier version's. When the question is erased, the kept version's accepted
  wording key is still a SHA-256 over the original question with the new
  wording. A search's query must match its receipt, so it cannot be reworded: a
  query the privacy screen refuses at acceptance keeps its finding from being
  accepted as a search that found nothing. During an image rollback below Atlas
  phase 3 the owner's Atlas actions stay closed, since the earlier image would
  leave a nothing-found finding's subject and queries in its intents if it
  erased one (`infra/living-evidence-production/README.md`).

## Atlas publications

Decision 171, section 4B (owner answers 168a and "171 approved", 24 October
2026; plan `docs/superpowers/plans/2026-10-25-171-atlas-publishing-votes-comments.md`),
built, not yet released: the findings of a card saved in free contributor mode
are published in the Atlas as soon as the card is saved, one publication per
finding, marked "Not checked by supervisors yet" until the owner reviews them.
The pages (section 4C) are built, not yet released, and switched off until
`ASKRIGOR_ATLAS_PAGES=enabled`; the bullet "The pages" below covers them.

- **What is published, and when.** Right after a confirmed save, without the
  answer waiting for it, the server publishes the card's findings when every
  exact check holds: the card was saved in free contributor mode by an account
  whose accepted notice is the current one (`RESEARCH_USE_NOTICE_VERSION`),
  a dev account listed in `ASKRIGOR_DEV_ACCOUNT_KEYS` included (owner answer
  196a, 29 Oct 2026: a regression run switches its card saving off, so it saves
  no card); the card does not carry the
  `set-aside` label; and it declares its findings public. A finding drawn from
  YouTube comments (a YouTube video among its sources, the `community_checked`
  tag or a comment-audit basis, the rule the save applies, which also covers
  cards saved before it) is never published. A finding whose published text
  holds contact details (an email address, a phone number or a messaging handle,
  by the structural check in `apps/research-mcp/src/atlas/contact-check.ts`), a
  findings card's number (`ARF-` and four digits or more) or a YouTube link is
  held: stored with the state `held`, shown nowhere, waiting for the owner. (A
  named video's link, owner answer 307b, is a field of its own, `named_videos`,
  and no text; a finding's page writes it in one fixed form, the only YouTube
  link the pages' last check lets through.) A
  later save joining an open card publishes nothing of its own, and a retried
  save publishes nothing twice. Publishing at a save happens only while the
  owner's Atlas actions are open (`ASKRIGOR_ATLAS_REVIEW`), so the owner can
  always unpublish or set aside what was published.
- **What a publication holds** (`atlas_publications`, migration
  `0021_atlas_publications`): a public number (`P-1001` onward, from its own
  sequence, never derived from an `ARF-` number); the card's issue number and
  the SHA-256 the final check signed of the card with the finding's place on it,
  kept apart from the published fields, for moderation and so that publishing
  is idempotent; the published fields, projected from the stored card: the
  card's topic (key and label), or the owner's `publish_cards` topic when the card
  declares none (owner answer 191b), through the same publication privacy screen;
  the finding's claim, certainty, whom it applies
  to, kind, subject and its type, direction, numbers block (each group's counts
  and the follow-up; rates, the number needed to treat and the number needed to
  harm are worked out when the pages render, so the card's are not kept), the
  searches of a search that found nothing, its source identifiers, why the usual
  answer misses it and what would change it; its verified bases; the day the card
  was saved; and the AskRigor version from the card's stamp. A finding published
  unreviewed (a free card at its save, or the owner's choice of card) also holds
  its card's question and usual answer, the card's own general wording ("the
  question in general terms", as notice version 4 says a published card holds
  it), and each source's title and year from its public record (Crossref,
  PubMed, Europe PMC or ClinicalTrials.gov, looked up at publication through the
  source checks' provider calls; a source no provider answers for keeps its
  identifier alone): `askrigor.atlas-publication.v2`, plan
  `docs/superpowers/plans/2026-11-02-atlas-finding-pages-in-context.md`. The
  question and usual answer go through the same hold check as every other
  published text; a title that fails it, or does not fit, is left out. Owner
  answer 252a (`askrigor.atlas-publication.v3`, plan
  `docs/superpowers/plans/2026-11-05-atlas-research-behind.md`), for a finding
  whose stored card holds the research behind it: each backing line's quotes,
  found word for word in a full text AskRigor fetched itself or a PubMed
  abstract (at most three lines, each quote at most 300 characters), with the
  section they were found in and the strongest thing against the finding in
  AskRigor's words; how each source was read and whether its printed figures
  match its own data; which source each figure comes from; each source's
  retraction status, as the title lookup reads it from Crossref's update
  markers and PubMed's publication types (one no provider could read is left
  out); and the forum signal: its communities, how many threads were read,
  people's outcomes counted by person, how good the reports are, a way it could
  work and how studies relate to the reports, in AskRigor's words; and, from a
  card whose saving account's consent covered them (owner answer 253a), the
  threads' links as the card stored them, each only in the forms above, and
  communities only as `r/<subreddit>`, a forum's registrable host (shown in
  Unicode only when its letters are in one script) or "another website". Never a YouTube
  link or video ID, a thread's title or slug, a username or anything a person
  wrote. Owner answer 311a (15 November 2026): a finding of a card whose final
  check left the AI readings to the calling app also carries the one word
  `caller` (`ai_readings`), in any publication version, copied from the saved
  card's stamp, so its page can say who checked what; it names no app, model,
  account or person. A quote found word for word is one or more whole sentences of a
  paragraph, by Unicode's sentence rules, with only marks and citations at its
  ends, and a quote the matching accepts can be published, so its limits are
  these. It can let a part of a sentence through as a whole one: a whole
  sentence quoted out of its paragraph's context; an abbreviation with no full
  stop inside it ("vs.", "incl.", "approx.", "St.", "Dr.", "et al.") before a
  capital letter, which ends a sentence as a sentence's own last word does; a
  JATS list after a lead-in that ends with a colon ("The drug did not:"),
  matched item by item; and a word in a sentence that sits on a line of its own
  and is a section's name (a bold "results"), which starts a new section. It
  refuses, rather than finds, a part of a text with no sentence marks (Thai,
  Lao, Tibetan), of a Greek sentence ending in a question mark (the semicolon
  once a text is in NFC), a sentence an unknown subheading or a table's or a
  list's item without a full stop runs into, and a quote that leaves out a JATS
  superscript citation, which reads as bare digits. Quotes, sections,
  communities and links are provider text: one the hold check
  flags is left out rather than holding the finding; the AI's words go through
  the hold check as every other published text. A finding resting on its forum
  signal alone may have no source. An accepted or edited finding's page shows
  the research behind it from its own Atlas version (owner answer 255a, below),
  else from its publication's fields, showing only its canonical sources, each
  with its newest check's retraction status, so a source the owner dropped
  never shows (the review of 5 November 2026); an erasure of its F number's
  wording erases both. A decided finding's publication, a paid private card's
  too, is made the same way as any other, so a finding resting on its forum
  signal alone gets its page; its page shows its F number's version. Then its state
  (`unreviewed`, `accepted` with its F number, `edited`, `rejected`,
  `withdrawn` or `held`), why it is held (the kinds found, never the matched
  text) or withdrawn (`card_forgotten`, `card_set_aside`, `owner_unpublished`
  or `card_replaced`), the owner's private reason for unpublishing it, and its
  times. A publication never holds the `ARF-` number in its published fields,
  the account or contributor, the research thread key, the answer quote, the
  surface, the reported model, the build, the receipts, YouTube video IDs or
  counts (other than the watch page of a video that a person named, in
  `named_videos`; owner answer 307b), or anything from the public-value declaration. The rows are written
  only through six functions of the research review role; the reader role can
  read every column, as it can read every table today, and the pages read only
  the published fields, the public number, the state, the F number and the
  dates.
- **Who changes them.** The owner's `accept_finding` moves a finding's
  publications to `accepted` with its F number, `edit_finding` before or after
  acceptance to `edited` (the pages then show the Atlas finding the F number
  names, in its latest version), and `reject_finding` to `rejected`, which takes
  them off the pages; a move a decision's own call could not make is made on the
  next read of the card. `unpublish_finding` withdraws one by its number, with
  the owner's private reason; `set_aside_cards` labels cards `set-aside` in the
  private repository and withdraws their publications, and `list_findings` then
  leaves those cards out unless asked; a later save of the same research thread
  replacing a card withdraws that card's publications not yet reviewed; and
  `publish_cards` publishes cards the owner chooses (the owner's own research
  saved before publishing began, or a card whose publishing at its save did not
  complete, which `list_publications` lists), the owner's choice being the
  consent for the owner's own cards, so the notice and dev-account checks do not
  apply; it never publishes a card whose marker says it was saved in paid
  private mode, and it publishes again what was set aside, replaced or
  unpublished. For a card that declares no topic, `publish_cards` can use the owner's
  topic key and label (an existing canonical topic, including a research frontier's,
  supplies its stored label). A live topicless publication is withdrawn as
  `owner_unpublished`, with the private reason `filed under <topic key> (owner answer 191b)`,
  then revived with the new topic and the same P number. The stored card and its
  digest are unchanged. In the same way, `publish_cards` gives a card's older
  unreviewed publications (published before the card's context was) their card's
  question, usual answer and source titles: each is withdrawn as
  `owner_unpublished` with the private reason `to add its card's question, usual
  answer and source titles`, then revived with its stored fields and the context,
  under the same P number; one whose context would hold it keeps its fields.
  Accepting or editing a finding whose card has no publication of
  it (a paid private card, whose findings are published only after the owner
  accepts them, or one of the owner's own older cards that `publish_cards` has
  not published) publishes it in that state, with the card's published fields,
  which its page does not show; a set-aside card and a finding drawn from
  YouTube comments stay unpublished, a finding with a publication in any state
  (withdrawn or unpublished included) gets no other, and a rejection publishes
  nothing. Every action is owner-only, on `review_research_contribution`,
  under the Atlas actions' switch.
- **How they are removed.** Deleting a card (`forget_card`, decision 7, as
  notice version 4 words it): every publication of the person's cards loses the
  card's digest, and each one not accepted (unreviewed, edited, held or
  rejected) is withdrawn with its published fields erased and the owner's
  private reason gone; an accepted one stays, as the card leaves the Atlas
  unless the owner has already accepted its findings. Erasing a finding's
  wording (`eraseWording`, decision 7) erases the published fields of every
  publication that names its F number, whatever its state. A withdrawn
  publication keeps its number, card number, finding place, state, reasons and
  times, so its number is never reused.
- **The pages** (section 4C, `apps/research-mcp/src/atlas/`): the research
  server renders `/atlas`, `/atlas/topics/<topic key>`,
  `/atlas/findings/P-<n>` and `/atlas/changes`, which the apex site proxies at
  `askrigor.com/atlas`. They read through the SELECT-only reader role, in one
  read-only snapshot per page, and select from `atlas_publications` only the
  public number, state, F number, published fields and dates of an unreviewed,
  accepted or edited publication: never the card's number or digest, the
  finding's place on the card, the owner's private reason, or why one was held
  or withdrawn. A finding page lists the card's other shown findings by a read
  that matches the card's digest inside the query and returns only their P
  numbers; the digest never leaves the database, and a forgotten card's
  publications, which keep no digest, list none. An unreviewed publication shows
  its published fields with the label "Not checked by supervisors yet", with its
  card's question and usual answer and its sources' titles when it was published
  with them, or a note that it was published without its question; an accepted
  or edited one shows its F number's latest version from the canonical Atlas (its
  wording, public question, usual answer, fields, numbers, searches and its
  sources' identifiers, with the title and year of each source's newest
  public-record check in `atlas_source_checks`), its F number and the day it
  was checked, and nothing of the card's own wording; held, rejected and
  withdrawn publications, one whose F number the timer has not written yet, and
  a finding withdrawn after acceptance or whose latest wording was erased show
  nowhere ("What changed" lists such a withdrawal by its F number, date and
  public note only). Rates and the numbers needed to treat or harm are worked
  out from the counts as a page renders. Links to sources are built from the
  identifiers (DOI, PMID, PMCID, NCT), never taken from a card's text. No page
  shows an `ARF-` number, an account or contributor, an answer quote, a chat, a
  surface or model name, a link's rationale, or anything from YouTube, not even
  a count; a rendered page that holds a script, a card reference or a YouTube
  link is not served. Every check reads a text as a reader sees it, without its
  format characters (a zero-width space, a joiner, a soft hyphen), and a stored
  row with a text or link the pages would refuse (a finding, a change's note, a
  report, a glance row, another report's link) is left out of every page that
  would show it, its own page answering 404, so no stored text can stop a page
  (the review of #422, fourth round). Nothing about a reader who does not sign in is stored,
  logged or set as a cookie: the pages set them no cookie and keep no request
  log; the per-address rate limit holds, in memory only, a counter per address
  (an IPv6 address counted by its /64; at most 10,000, each dropped after 15
  minutes without a request), as the evidence-gap page's does, with the address
  the apex site's proxy forwards from the connection in `X-AskRigor-Client-IP`,
  believed only on requests for askrigor.com that carry the proxy's shared
  secret; and the 60-second page cache holds
  rendered pages that answered 200 for readers who are not signed in, never
  who asked for them. Signing in to
  vote or comment is mapped in "Atlas votes and comments" below.
- **Stated limits.** The contact-details check is structural: a phone number
  written as words, an address spelled out ("name at example dot com"), or a
  plain run of digits with no separator passes it, and a list of numbers spaced
  like a phone number may be held; the card's privacy screen ran on every text
  at the save as well. The card does not record the saving account's mode for a
  card saved before decision 171, so `publish_cards` cannot refuse such a card
  as paid private: it is for the owner's own cards and free contributors' only.
  A publication's card digest matches the finalization receipt the person's
  chat holds until the card is forgotten. PostgreSQL keeps erased row versions
  until vacuum and the write-ahead log recycle them, as for wording erasure.

- **Kept for research only** (owner answers 229a and 231a; migration 0024; plan
  `docs/superpowers/plans/2026-11-03-atlas-kept-for-research.md`). The owner can keep a publication for AskRigor's
  research: it stays in the research lookup and keeps its page, which says so and is kept out of search engines, but
  no list, topic, home page or search shows it. The row gains when it was kept and the owner's private reason, which
  no page reads. Nothing about a person is added.

- **Challenges the usual view** (the owner, 6 November 2026; migration 0030; built, not yet released). The reviewer
  login can mark a shown or kept publication (`mark_challenge`) as going against the usual view: the row gains the
  usual view in one plain line of at most 300 characters, its source's label and https link, the quick-answer test's
  verdict for the finding (`pass`, `headline` or `fail`), who marked it and when. Who marked it is `reviewer:` and 16
  hex characters of a domain-separated SHA-256 of the reviewer login's OAuth subject, never the subject itself, and
  no page reads it; the pages read the usual view, its source and the verdict, and show a shown finding's mark on its
  page and on `/atlas/challenges`. A mark whose texts hold contact details, a findings card's reference or a YouTube
  link (by the host a browser opens it at, youtube.googleapis.com included), or a control or format character such as
  a text-direction control or a zero-width space, is refused; the zero-width non-joiner and joiner that Persian, the
  Indian scripts and emoji sequences need are taken in the usual view and its label, and each text is checked without
  them. `clear_challenge` removes the mark whole. The usual view is general text about what doctors and
  guidelines advise, written by the tester or the owner; nothing about the person who asked is added.

## Atlas navigation and search

Owner answer 183b: `/atlas/findings` and `/atlas/topics` reuse only the public
publication/canonical fields above. Topic maps add the canonical public question
and unwithdrawn link relations; they never read a card question that was not
published or render link rationale (since the plan of 2 November 2026, an
unreviewed publication's published fields may carry its card's question, above,
which the topic map and lists show like a canonical one). Shown-publication rules
also govern counts, search and map nodes. No new database table, view, function,
grant or migration is introduced.

Search queries (`GET /atlas/search?q=…`, at most 300 UTF-16 code units and 20
words) are request-local input. They are **not stored or logged**, not placed in
an index or cache, not sent to PostgreSQL or a provider, and not associated with
an account, session, address or reader record. The page does not inspect a session
or participant, carries no reader data or tokens, sets no cookie, and uses
`Cache-Control: private, no-store`; the HTML and response use `no-referrer`.
It shows the query only as escaped text and in its GET paging links. The browser
may keep a GET URL in its own history; that is not an AskRigor server record.
Keep proxy request/access/error URL logging disabled or query-redacted as part
of the runbook's page checks. The existing bounded, memory-only address limiter
counts search requests without their query. Other public pages retain their
existing bounded 60-second content cache; no reader identifiers enter its keys.
Search's generic sign-in entry, when enabled, returns to the query-free path.
With participation off the header still has the GET search form.

Ranking by claim strength (the owner, 2 November 2026; plan
`docs/superpowers/plans/2026-11-02-atlas-foundation-223-225.md`): the pages, the
findings map and the owner's `list_findings` order findings by a score worked
out in code from each finding's declared certainty, kind and two-group counts.
It reads nothing about a reader, a contributor, votes or comments, and nothing
new is stored.

Full-text search and the findings map (plan
`docs/superpowers/plans/2026-11-02-atlas-full-text-search-and-findings-map.md`):
search matches the text each shown finding's page shows (its wording, question,
usual answer, whom it applies to, subject, topic, why it isn't the usual answer,
what would change it, its figures' outcome, follow-up, option and comparator,
the research behind it (each quote shown and the strongest thing against it) and
what people report (its communities and AskRigor's words; owner answer 252a),
its searches, its sources' titles and identifiers, and its P and F numbers), never
a label the pages add, a
vote, a comment, or a card's or version's text the pages leave out; its paging
links carry the query and a page number. Searches match against that public
text, read once and kept in memory like a rendered page (60 seconds, dropped on
every change, while it takes at most 32 MiB); it never holds a query. `/atlas/map` draws the same shown
findings, leaving out leads and superseded ones, as circles by topic, sized from
their status, certainty, figures, number of linked sources and dates; it reads no
vote or comment and is cached like the topics page. No new data is read, kept or
shown, and no table, view, function, grant or migration is introduced.

| Atlas page | What it shows or receives | Where the data goes |
| --- | --- | --- |
| `/atlas/comment-maps` (plan `docs/superpowers/plans/2026-11-02-atlas-comment-maps-public-without-approval.md`) | Fixed text explaining what people who commented under a health video say happened when they tried its method and what comment maps can't show. The Atlas home links to it. It reads nothing from the database or YouTube and shows no map, count, video, channel or YouTube link. | The maps made so far are kept privately while AskRigor waits for YouTube's answer (owner answer 208b). Findings drawn from YouTube comments are never published. Nothing is collected, kept or shown that was not before. |
| `/atlas/research-requests` (off by default) | Fixed text listing a proposed study and links to related studies and independent services. Requests are closed until a route for proposing questions from checked AskRigor research opens. | The page collects, stores and sends no submission data. |

The owner's private comment maps (owner answer 227): `atlas/comment-map-pages.ts`
and `scripts/render-private-comment-maps.mts` render a maps file kept outside this
repository into one page kept outside it, for the owner only; the script refuses a
path inside the repository. A maps file holds, per video, its ID, AskRigor's own
labels, the channel's name, how the comments were chosen, and counts (people who
said they tried the method and how it went, how long it lasted, harm kinds and other
methods credited, and comments left out); never comment text, commenters' names or
keys, or comment IDs.

The owner's private Atlas page (the owner, 5 November 2026; plan
`docs/superpowers/plans/2026-11-05-atlas-owner-page.md`), `/atlas/account/private`,
built, not yet released, and there only while sign-in is on: the server reads the
same kind of maps file, which the operator copies from the private owner-pages
repository to a path on the server outside the image
(`ASKRIGOR_PRIVATE_COMMENT_MAPS_FILE`), afresh for each request of the signed-in
owner and never for anyone else, and shows the maps, each linking its video on
YouTube, with links to the owner's private pages on GitHub. The owner is the
participant whose key is the participant key of the connector's owner subject
(`ASKRIGOR_OAUTH_ALLOWED_SUBJECT`) or of another login of the owner's
(`ASKRIGOR_ATLAS_OWNER_SUBJECT`); the server keeps neither subject, only the keys
in memory. A reader who isn't signed in is asked to sign in, as on the other
account pages and with their headers (`Cache-Control: private, no-store`), and
anyone else signed in gets the Atlas's own "Not found", by design with a missing
page's own page and headers. Only the owner's page itself carries
`Referrer-Policy: no-referrer` (with its `<meta name="referrer"
content="no-referrer">`) and `X-Robots-Tag: noindex, nofollow`, beside
`Cache-Control: private, no-store`; the apex site's proxy sets the Atlas's
`strict-origin-when-cross-origin` only where the pages set none, so it leaves
that header as it is. Nothing is logged, cached or stored, and the signed-in
owner's header and account page alone link the page. The maps' video
links are the one exception to the pages' last check, on this page alone: any
other YouTube text, script or card reference still stops a page, and a page of
the owner's that would hold one is shown without the maps. No other route reads
the file.

## Atlas votes and comments

Decision 171, sections 4D and 4E (owner answers 168a and "171 approved", 24
October 2026; design `docs/superpowers/plans/2026-10-25-171-pages-sign-in-design.md`,
sections D and E), built, not yet released, and switched off until
`ASKRIGOR_ATLAS_PARTICIPATION=enabled` with every part configured, the
Atlas's Auth0 application (the owner's step) among them: people who sign in
with an AskRigor account can vote on a published finding and comment on it.
While it is off, the pages show no participation form or sign-in link and keep nothing; the public GET search form remains.

- **Signing in.** The AskRigor login of the apps, through the same Auth0
  tenant, as a regular web application with the authorization code flow and
  PKCE, asking only for `openid`: no email address, name or profile is
  requested. The callback exchanges the code with the application's secret and
  the PKCE verifier, verifies the ID token (signature against the tenant's
  keys, issuer, audience, nonce and expiry) and keeps nothing of it but two
  keys derived from its subject: the participant key, and the research account
  key the connector derives, which goes only into the sealed session cookie
  (below); the token, the subject and every other claim are dropped at once.
  Signing out of the Atlas
  clears its cookie; the page then offers a plain link that also signs out of
  the tenant's own login in that browser, which the Atlas does not do by itself.
- **The login cookie** (`__Host-askrigor-atlas-login`, path `/`, 10 minutes,
  HttpOnly, Secure, SameSite=Lax; the `__Host-` prefix keeps any other host,
  a sibling subdomain included, from setting it): the sign-in's random state,
  nonce and PKCE verifier, the `/atlas` page to return to and its expiry,
  encrypted and authenticated (AES-256-GCM). It is cleared at the callback,
  whether the sign-in completes or not, and expires otherwise. So that a
  callback is taken once, the server keeps each used state value in memory
  until its 10 minutes are over (at most 10,000), and nothing else of a
  sign-in.
- **The session cookie** (`__Host-askrigor-atlas`, path `/`, 30 days,
  HttpOnly, Secure, SameSite=Lax), set only at sign-in: the participant key, a
  random session ID that the forms' tokens are bound to, when the reader signed
  in, its expiry and, since 5 November 2026, the reader's research account key
  (the one the connector derives from the same subject), encrypted and
  authenticated; the reader's browser holds it but cannot read it. A cookie
  whose account key is not the one its participant key was derived from is read
  as no session; one sealed before 5 November has no account key, and its
  account page asks the reader to sign in again to see their features. Signing out clears it; an
  altered or expired one, or a request carrying two of them, is read as no
  session, and the cookie is cleared; changing the session key
  (`ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL`) signs everyone out. A signed-in
  reader's home, changes, topic and finding pages read it for the header and
  are rendered for them with `Cache-Control: private, no-store` and
  `Vary: Cookie`. `/atlas/account` also reads it and is never cached, whether
  signed in or out; it holds the account controls, links to their own votes
  and comments, and lists their AskRigor features (below). Known action notices
  also bypass the shared page cache.
- **Ended sessions** (`atlas_session_ends`): "Sign out everywhere", and
  deleting everything one holds, end every session signed in before them, in
  every browser. The server keeps, for each participant who did, a SHA-256 hash
  of their key (under its own label, so it is not the key) and when their
  sessions ended, and checks it on every form and signed-in page. A row is kept
  for the 30 days a session can last, by the database's own clock (no caller
  sets the time), and deleted at the first check after them.
- **The participant key**: an HMAC-SHA256, under its own secret
  (`ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL`), of the account key the
  connector derives from the same subject (`researchAccountKeyForSubject`). It
  is the only identifier the Atlas stores. No page shows it, and the owner's
  review names a commenter only by a tag (`U-` and 12 hexadecimal characters of
  a SHA-256 of the key). The same person in the apps and the Atlas is one
  participant, but the Atlas tables never hold their research account's key,
  and the research tables hold nothing of the Atlas; only the reader's own
  sealed session cookie carries the account key, for the account page's
  features.
- **Your AskRigor features** (`/atlas/account`, owner request of 5 November
  2026): shown only to the signed-in reader, on their own account page, which
  is never cached. For each AskRigor feature it says whether the feature is on
  for their account, who pays for it and its limit, in words only. At each view
  the page reads one research account, by the account key the session carries,
  through the research access service the connector uses, on the access role
  the Atlas already uses (`askrigor_research_access`: no new grant, migration or
  tool): its status, mode and the current notice version, as
  `manage_research_access` with action inspect reports them, an active
  account's switches (the plain-answer note, detailed lesson reports and
  findings-card saving) and whether a paid private entitlement is still active.
  In memory it compares the key with the dev accounts' references
  (`ASKRIGOR_DEV_ACCOUNT_KEYS`) and with the owner's account key, derived from
  the owner subject (`ASKRIGOR_OAUTH_ALLOWED_SUBJECT`), only to say whether the
  reader is a dev account or the owner. It reads which server features are set
  up (the forum reader, YouTube, Gemini with its no-billing declaration, the
  meaning judge, the owner library, shared answers, the findings library), as
  whether each setting is present, never its value, and whether this month's
  AI budget and today's Gemini video time are used up, from their ledgers,
  without writing to them. The page writes no account key, account reference or
  other identifier; nothing is stored or logged, and no other account is read.
  A reader who is not signed in gets no features; when the account cannot be
  read, the page says so and shows none.
  In the credit-visibility draft of 18 December 2026, only an authenticated
  owner account gets additional credit rows. The page reads the current UTC
  day's aggregate spend from the same running planner and reviewer that serve
  calls (where enabled), including reservations, not their state files. The display
  neither re-reads their files nor starts a new day's count; a valid earlier day or a running feature
  with nothing spent today means zero. An unreadable or malformed starting count
  is unknown for that day. Failed saves do not make the displayed count stale
  while the same process runs; a restart can lose unsaved counts. The amount
  is not a provider bill.
  No account counts, digests, file paths, credentials or research content are
  returned. The existing Gemini ledgers are reused. Provider balances and
  inaccessible quotas are labelled unknown, not estimated from a cap. No new
  requests to providers, ledger writes, storage, new logging fields, payment data
  or other account access are introduced by these rows. The monitor uses the
  same process reviewer as the final check, including its existing configuration
  checks and failure-class logging if initialized on this page. The private, no-store account
  page remains the only surface for this inventory.
- **A participant's row** (`atlas_participants`, migration
  `0022_atlas_votes_comments`): the key, the tag, the random salt of their
  comments' marks, the display name chosen with the first comment, whether and
  since when the owner stopped them from commenting, and its times. It exists only while it holds a vote, a comment
  or the owner's stop: deleting the last of them deletes the row, display name
  and all.
- **The display name**: up to 40 characters, chosen with the first comment and
  changeable; refused, and not stored, when it holds contact details or a link
  (the structural check of `apps/research-mcp/src/atlas/contact-check.ts`), a
  findings card's number, a text-direction control, AskRigor's own name as a
  word or two words side by side (in any case or width, with accents, or a 0 or
  ø for an o; "Task Rigor" passes, and look-alike letters of other scripts are
  not read as Latin ones) or anything the pages' last check would refuse. Each comment
  keeps the name it was posted with, and shows after it a mark of six
  hexadecimal characters: a hash of the author's participant key, a random
  salt kept in their row (`mark_salt`, drawn when the row is made and again
  when they delete everything) and that name. Two people who chose one name
  get different marks; one person's comments under one name share a mark, as
  their name already shows; a new display name gives a new mark, and after
  deleting everything the mark is new, so it links no comments across a name
  change or a return.
- **Votes** (`atlas_votes`): one `agree` or `disagree` per participant and
  publication, with its time, changeable and withdrawable. Pages show only the
  totals, and to a signed-in voter their own vote; their own page
  (`/atlas/account/comments`) lists every vote of theirs, on findings that
  left the pages too, each with a button to withdraw it.
- **Comments** (`atlas_comments`): a public number (C-1001 onward), the
  publication, the participant key, the display name at posting, the body (up
  to 2,000 characters), the state `shown` or `hidden`, how many reports it has,
  and its times. A comment shows at once if it passes the automatic check for
  contact details (email addresses, phone numbers, messaging handles), links
  (URLs and bare domains) and findings card numbers; one that fails is refused
  with the reason ("Comments can't include contact details or links.") and not
  stored. A finding page shows its shown comments newest first, at most 50 and
  64 KiB of text at a time, with a link to older ones: each comment's display
  name, mark, body and date, never its author's key or full tag. A hidden
  comment shows only to its author, on their own comments page
  (`/atlas/account/comments`), which lists every comment of theirs in any
  state, on any publication, newest first, each with its delete button.
- **Reports** (`atlas_comment_reports`): one per comment and reporter, with its
  time. A signed-in reporter is their participant key (`p:`); anyone else is an
  HMAC of their address (the one the apex proxy forwards; an IPv6 address by its
  /64) under a random salt the server draws for each UTC day and keeps in memory
  only (`a:`), so the address is never stored and, once the day's salt is
  dropped, no secret can trace a stored hash back to it. The owner sees how many
  reports a comment has, never who made them.
- **The owner's actions** (owner-only, on `review_research_contribution`,
  under the Atlas actions' switch): list the newest comments, or the reported
  ones, with each commenter's tag; hide a comment (it leaves the pages and
  stays for the review), show it (back on the pages, its reports dealt with and
  deleted) or remove it (deleted with its reports); stop a commenter, named by
  their tag, from commenting, or restore them; and set the home page's picks
  (`atlas_home_picks`: up to five publications that show, each with the owner's
  public reason, which passes the comments' check).
- **How each is deleted.** A vote: withdrawn by its voter from its finding
  page or their own page, deleted outright. A
  comment: deleted by its author from its finding page or their own comments
  page (hidden, older or on a finding that left the pages included), or removed
  by the owner, each with its reports. Everything a participant holds: "Delete everything I hold
  in the Atlas", on `/atlas/account` while signed in, deletes their votes, their
  comments (hidden ones included, with the reports on them) and their own
  reports, then their row; for a participant the owner stopped, the row keeps
  only the key, tag, stop and times, so deleting cannot undo a stop, and it
  goes when the owner restores them. Reports: with their comment, when the
  owner shows the comment, or when their signed-in reporter deletes everything.
  A display name: replaced when changed, deleted with the row. Picks: replaced
  or cleared by the owner. The cookies: at sign-out, at the callback, or when
  they expire. An ended-sessions row: 30 days after, at the next check.
- **Limits, and no logs.** Per participant, 6 comments an hour (3 at once), 60
  votes an hour and 5 display-name changes an hour; per reporter, 5 reports an
  hour; every request also counts against the per-address page limit; form
  bodies at most 16 KiB. The counters live in memory only, keyed by
  participant key or reporter key (each dropped after two hours without a
  request) and by address (after 15 minutes). Nothing is logged about a
  reader, a voter or a commenter.
- **Stated limits.** Votes and comments on a publication that later leaves the
  pages (rejected, withdrawn or held) stay stored and shown nowhere but on
  their author's own page, until the author withdraws or deletes them or the
  owner removes the comments, and show again if the owner publishes the
  finding again. The contact check is
  structural, with the limits stated for publications above. The reader role
  can read every column of these tables, as of every table; the pages select
  only what they show. PostgreSQL keeps deleted row versions until vacuum and
  the write-ahead log recycle them.

## Atlas reports and the Health tree

Owner answer 229a (3 November 2026; plan `docs/superpowers/plans/2026-11-03-atlas-reports-health-tree.md`), built,
not yet released, and offered only while votes and comments are switched on (`ASKRIGOR_ATLAS_PARTICIPATION=enabled`):
people's own reports of what they tried for a health problem and what happened, published once an AI check passes.

- **What a report holds** (migration 0026, `atlas_reports`): the author's participant key (as for comments: an HMAC of
  the account key, never an email address, OAuth subject or account key); the door it came by (the Atlas form, or the
  person's own AI app); the name it is published under, or none; the problem; what was tried, how much, how it was
  used and for how long; what happened and how long it lasted; side effects; anything else that changed; the research
  around it (what others report on public forums, by link and outcome; studies by title, year, identifier and finding;
  safety; what isn't known), from the person's AI or from AskRigor's check; its state; the AI warning when the check
  wrote one; the reason it was held or refused; and its times. Contact details and links are refused at the form and in
  the research's texts, as for comments; the research links only to pages that are not YouTube.
- **Who sees it.** Received and held reports are private: the owner's review sees them without the author's key.
  A published report is public in its author's words, under the name they chose or none, with its AI warning and its
  research. A refused report keeps only its number, state and reason: its text, name and research are deleted when it
  is refused.
- **Answers** (`atlas_report_answers`): "it worked for me too" or "it didn't", one per signed-in participant key and
  report, never from its author, shown only as totals.
- **Deletion.** Its author takes a report down at any time from `/atlas/account/reports`: it is deleted with its
  answers and its place. Deleting everything from the account page deletes the participant's reports and their answers
  on other reports, with their votes and comments.
- **The check.** An AI working for AskRigor (a Claude session on the owner's plan; no API) reads each received report
  through the owner-only review tool and records one verdict: publish, publish with an AI warning, hold for the owner,
  or refuse. The model judges meaning; the server checks the verdict's shape exactly.
- **Where items sit** (migrations 0025 and 0052): one home in `atlas_placements` and up to two additional places in
  `atlas_also_in` per publication, accepted finding or report. The rows hold item numbers and category keys. Removing
  the home removes the additional places. The reader uses these keys to build the category pages and breadcrumbs.
- **Reader places for reports and rows at a glance** (draft, migration 0081): a published report may have a
  separate problem and/or kind key; a proposed glance row may have a separate problem key. The existing
  legacy place stays in its original field for older readers. The new reader sees only the keys for published
  reports and shown rows, with reader pages on; the review role sets these through the existing review decisions
  and can read the private proposed row's place. No additional report or row text is stored, and no existing
  report or row is classified. An explicit review move or removal supersedes the report's new keys. Taking down
  or forgetting the report deletes its keys; withdrawing a glance row deletes its separate key.
- **AI declarations of places and tags** (draft, migration 0079): after a confirmed card save, a separate
  `atlas_classifications` row holds the checked card digest, its private card number, its kept finding ordinal,
  declared place keys, short reasons or suggested names, optional tag names and alternate names, structural fault
  paths (not the refused input), and declaration time. The existing card, receipt, publication and canonical finding
  JSON are unchanged. Reviewers may read the declaration and faults; for places the reader role can read the effective
  keys of visible, non-kept publications without a manual placement, not the raw place declarations. A marker
  records a reviewer's explicit placement or removal. Migration 0080 also grants the reader role access to the
  worker's effective raw tag lists (AI declarations or reviewer corrections, including those of findings kept for
  research), without their private card identity. The public projection is limited to eligible, non-kept, non-erased
  publications; the public runtime applies the W57 list-verdict gate below. The public finding displays a tag only if another shown finding shares a folded
  name; the list uses that exact relation. Search may show the actual matching alternate name after ordinary results.
  The reader checks current visibility, including the Release B sentence view, when loading pages and the search index.
  The same change signal clears both after writes in this process; the 60-second lifetime bounds changes elsewhere. An authorized
  reviewer can replace or explicitly clear one finding's tags independently of places and subsequent declarations;
  its separate P override is erased with the publication texts or card forget. An accepted finding's F override
  follows that exact canonical finding across publications and is erased when its last non-erased, non-forgotten
  publication is gone. No existing findings are tagged by this migration. A finding read before reader pages are
  switched on shows no AI-declared tags until it is read again; an explicit reviewer correction follows the W57
  rules below. With reader pages off the runtime does not read the tag projection, display or search tags. If the full HRP core leaves
  no room for the classification guide, this process remembers only the SHA-256 of the verified plain-answer receipt
  and its delivery bit, at most 4,096 entries, valid only within the 24-hour receipt lifetime, to offer the guide
  once on a later planning result. Expired entries are swept on the next write to this in-memory map, and all entries
  are lost on process restart. No raw receipt, research text, identity or database row is kept.
  The sidecar is removed on card forget or publication text erasure. Valid declarations can be saved with reader
  pages off. These words are screened for recognizable contact details, links, prohibited control characters and
  page-guard patterns; this cannot establish that a name is not a person's name, that an alias means the same thing,
  or identify every disguised contact or bare non-Latin host. The AI is instructed not to include personal details.
  The declaration itself sends no additional request to another service; see W57 below for the list included in
  the ordinary person reading. The existing call-recording rules remain unchanged.
- **Rows at a glance** (migration 0027, `atlas_glance_rows`; the owner, 3 Nov, on GPT's practitioner scorecard): a
  problem's curated rows (a controlled result, a named practitioner's published outcome series, a programme's
  outcomes, a historical lead, or what failed or harmed), each with its result, comparison, follow-up, limits and
  sources. A row is proposed privately and shown only on the owner's yes for it. A row naming a person holds that
  person's published outcomes only, never an allegation; nothing about the people treated is stored.
- **Stated limits.** A report is health information its author chose to publish; the Atlas cannot check that it is
  true. Research attached by a person's own AI is checked for its shape and links, not redone, before it is shown.

## Atlas claims about named people (Release B, 19 November 2026)

Off until `ASKRIGOR_ATLAS_PERSON_MARK` names the instant it was switched on (design: the owner's 352b, 353b and 356a;
`apps/research-mcp/src/atlas/person-claims.ts`). While it is on:

- **The reading call.** After every save, a worker in the research server sends one Claude API call per publication
  (Opus 5.5, low effort, AskRigor's own key and workspace): the finding's sentences as the pages show them (numbered),
  its sources' titles, identifiers and check states, its kept backing quotes with their sections, whether forum threads
  or videos are named (never their content or posters), and the taken-off sentences whose folded names its text holds.
  The reply is labels only; the server writes every public word. No dispute, email address or reader data is sent.
- **Topic tags (W57, migration 0080; draft, not released).** When the reader pages and the person mark are on,
  an ordinary publication reading can include its exact normalized topic-tag names grouped with their other names.
  A separate whole-list verdict (none, person, organization, unsure) is returned alongside the sentence labels.
  The exact list and verdict are stored on the existing reading row with its digest. A body-only save or a
  missing/malformed list verdict keeps an existing verdict at the same digest without discarding valid sentence
  labels; a different digest drops the old verdict. A report does not send a list again at the same digest after
  it was cleared or when it matches a held list; a different declaration after a held list may accompany the report.
  One durable combined-attempt
  digest is set in the ordinary claim transaction before the call; if that call fails or crashes, three ordinary
  body-only attempts remain. The same spend reservation, hint limit and lease apply; a combined reservation refused
  by the cap can fall back to the ordinary call. There is no tag-only reading, no extra queue, and no call on a tag
  change. A separate read-only input projection supplies the worker, including kept findings; the owner-only
  inspection function can return a held list and its verdict. Erasure clears the stored list and overrides.
  The public runtime uses only a cleared exact list at the current body digest or an explicit reviewer correction,
  on an otherwise eligible finding with the mark on. A finding read before reader pages are switched on has no
  AI-declared tags until it is read again. A later nonempty AI declaration does not replace the cleared list at
  that digest; an empty declaration, a matching taken-off name, digest mismatch or reviewer override hides it.
  If the AI later declares a nonempty list again, the previously cleared list may show again. A reviewer correction may
  restore a matching list only when later than the latest matching removal. The same gate is used for tag links,
  partners, filters, other names, search and research lookup. Page and search caches can retain the last snapshot
  for up to 60 seconds. Failed optional tag reads fall back to body-only work, finding pages without tags or
  ordinary search; a failed tag-filtered list answers 503 rather than caching an empty result.
- **Tables (migration 0042),** each row keyed by a general subject (`subject_kind`, `subject_id`): a publication now,
  a news item later with no table change (the Atlas news design v3, 3.8). `atlas_person_readings` (per publication: the digest read, a label per sentence with
  the names as written, folded), `atlas_person_removals` (per disputed sentence: its key, state, folded names, date):
  both readable by the public runtime's reader, which needs them to render. `atlas_person_removed_texts` (a taken-off
  sentence's words), `atlas_person_disputes` (message, optional link and email, a daily key of the sender's address,
  never the address) and `atlas_person_reading_spend`: refused to the reader; the review role reaches them only through
  the migration's SECURITY DEFINER functions. A removal also keeps its finding's context (the topic key and its
  sources' identifiers, no personal data), so findings sharing it are read again with the removed words.
  Folded names of four or more UTF-16 code units match anywhere as before, whatever their grapheme count.
  For shorter folded names, two or three graphemes match anywhere in unspaced scripts (or Korean), otherwise
  only as a whole word; a single grapheme in that shorter group is not kept. The stored-name limit remains 120
  UTF-16 code units. A two- or three-letter name in the whole-word group can still be missed when a prefix or
  ending attaches without an apostrophe, as in Finnish, Hungarian, Hebrew and Arabic. A wider match would also
  match ordinary words, so this is a limit of the rule.
  A name match requests another reading, not a removal by itself. Older readings lack the short names discarded by the old filter;
  they gain them only at their next ordinary reading. Previously stored removal memory is not backfilled.
  This repair does not start a bulk rereading.
  `atlas_person_changes` (the public history: subject, state, date; no words, no names) is the reader's, for the changes
  page. `atlas_person_owner_notices` (kind, subject, dispute number, a class such as `refusal:cyber`, delivery and
  acknowledgement times) is refused to the reader.
- **Reviewer-checked claim sources (migration 0083, owner 578b).** `atlas_claim_sources` holds a P-number,
  sentence key (not its exact words), reading label/kind/folded names, evidence key, fixed source names and HTTPS links,
  server date and any end date/reason. The pages' reader can read these; the note does not change the verdict.
  `atlas_claim_source_details` holds the reviewer's exact confirming words, their place and exact part of the sentence,
  linked by record number; the public reader cannot SELECT it. Only the main reviewer uses the three review functions;
  no provider or model call. The review tool lists bounded short rows, and supplies private confirming detail only for
  a requested P-number, in exact bounded pages if needed. The page marker binds the current view; a changed view
  requires restarting. The database list function and stored data are unchanged. Replacement/removal retains history, identical input keeps the first date.
  A removal anywhere or a stored dispute of a person's sentence ends the record in the same transaction. An erased
  publication deletes both tables' rows, even ended records, and cannot get another record. The dispute retention job
  deletes the private confirming details and empties the folded names 90 days after a record ends, leaving its other
  history and all active records untouched. New owner-review calls do not preserve these details in either
  account call record or in the daily research-record copy: only a known action and call metadata can enter
  the full log. Previously recorded review steps and diagnostic rows are unchanged and follow their earlier
  retention and deletion rules; an existing research-record copy can therefore outlast the 90-day purge.
  A claim about a person stays unverified, out of search
  engines and out of lookup even if a page names the source; the source note is only for eligible main text fields.
- **The owner's notices.** Each notice (a legal letter or data request, a refusal, a parked finding, a claim taken off
  or disputed on a finding the owner checked) stays in `atlas_person_owner_notices` until the owner acknowledges it.
  Nothing is sent anywhere: the review tool's `list_person_notices` (under the owner's login) lists the open ones for
  the daily scheduled check to put in his Inbox, and `ack_person_notice` records his acknowledgement. A notice holds
  only its kind, subject, dispute number and class: never a dispute's message, link, email address, names or the
  sentence. The automatic reading never receives a dispute's message, link or email address; the operator's Claude
  session (Anthropic) reads disputes for the owner from the queue.
- **Deletion.** A dispute's message, link and email go after 90 days (a purge that runs whenever the review role is
  configured, pages or mark on or off); its short record
  (date, publication, sentence, outcome, whether it read as a legal or data request) stays. A taken-off sentence's
  words and folded names go after three years.
- **Pages.** An unverified claim about a person shows with its fixed mark, is never in a title, description or the
  sitemap, keeps its page out of search engines, and is left out of the Atlas lookup with a line saying so. A finding
  first published after the switch-on is not shown until it is read; an earlier one shows its banner wherever its claim
  shows. The owner's public change notes and curated scorecard rows are read the same way; a curated row shows only once
  read, with an unverified claim about a person left out.

## Research data not persistently stored

- Raw OAuth subjects, account email/contact fields, access tokens, passwords,
  authentication sessions, raw chat/prompts, or unrestricted user-entered
  research history. The narrowly disclosed HMAC research-use account and strict
  pending-proposal records are the exception.
- Raw search-result bodies, captions, transcripts, comments, replies, commenter
  identities/display names, return-search result text, full article blocks/text,
  unrestricted provider bodies, Gemini prompts/responses, the meaning judge's
  requests and replies (owner answer 221, dev accounts only), or provider
  interaction IDs. The encrypted Phase G checkpoint can retain the minimum
  bounded controller fields, public source identities, semantic annotations,
  receipts, and hashes enumerated above, but never these raw bodies. The D2
  artifact store remains process-memory only. The separate Retraction Watch
  mirror contains only the public provider dataset's minimized integrity fields
  and verification metadata, never user/session content.
- The plain answer any active research account registers before research (owner answers 140b and 190a), and its
  comparison with the checked answer: they reach only the calls that carry them and the answer, and the
  client-carried receipt holds only their digests. The account row keeps only whether the note comparing them is on.
- A findings card's backing quotes not found word for word in a text AskRigor fetched itself, found only in the AI's
  search copy or the owner's library copy, or failing the privacy screen; a forum signal's thread links as the AI gave
  them (a card under notice version 5 or a paid private save keeps each as published; one under version 4, and every
  kept copy of an unsaved card, keeps none); and the source line's lookups (owner answer 237a), of which only a
  checked card's backing results are signed into its finalization receipt (owner answer 252a).
- Provider API keys, deployment credentials, or ChatGPT connection IDs in tracked repository files or MCP responses.
- Full article text, server-side transcript copies, private/deleted/held-for-review content, cookies, private communities, or generic scraped web pages.

The optional lesson path is one narrow durable-storage exception. It stores
only the screened private candidate (with its screened detailed report, only
when the account turned on detailed lesson reports) and anonymous recurrence
metadata listed above; it does not create a transcript store or user profile. The free
contributor findings library, when deployed, is another: it stores only the
checked, screened cards, stamps and thread keys listed above, with no user
profile, and the held YouTube findings listed above, until deleted. The independently
disclosed living-evidence, frontier, participant-intake, research-access, and
pending-proposal stores have their own strict contracts and authority boundaries.

## Response minimization and security controls

The final-check evidence explorer preview (owner answer 443 3a) adds request-local result data only on a
passing check of a draft from an active development account on the standard or Claude MCP connector and
with `ASKRIGOR_EVIDENCE_EXPLORER=dev`. Its panel field carries both the rows and their plain-text rendering.
The rows contain source names, reading labels from receipts and quote lookups, the AI's declarations, and the final check's
quote locations with their source-line or registered claim numbers. The verified receipts and quote text stay
out of the panel field. The preview adds no requests to outside providers and stores nothing after the check.

- Of 33 MCP operations, 27 are annotated `readOnlyHint: true`. The six
  explicit writes (research-access mode, plain-answer note and detailed lesson reports settings, pending proposal, owner review, lesson
  candidate, `finalize_research`, which saves a free contributor's checked
  findings card, and `save_research_findings`, a paid-private card saved after
  the user's yes) are declared with `openWorldHint: false`, and all but owner
  review with `destructiveHint: false`; owner review is declared
  `destructiveHint: true`, since it withdraws accepted findings and, with
  decision 7, forgets cards (Atlas owner choice 6a). Owner review requires `cases:review`; the others
  require authenticated `research:use`; all ordinary research operations also
  require that scope and an active free-contributor or paid-private mode. The Action-only transcript,
  treatment-landscape, automated Gemini-candidate, and legacy validation routes
  remain read-only; legacy research Actions are omitted whenever OAuth research
  access is active so they cannot bypass the mode choice. The treatment-landscape
  assessor and the automated Gemini scout are also MCP tools; on MCP they sit
  behind the same research-access guard as the other research tools, and the
  assessor accepts videos without transcripts because MCP has no transcript tool.
- Request limits on MCP endpoints count verified accounts under their OAuth
  subjects across surfaces, and requests without accepted sign-in under their
  address. The server's development list takes precedence over active stored
  paid-private access; the single policy table is `MCP_REQUEST_LIMITS` in
  `apps/research-mcp/src/config.ts`. Free and paid accounts also have a
  continuously refilled daily bucket. Account counts contain short and daily
  debt, last refill time and policy; live permits count concurrent requests.
  An in-memory classification cache holds the existing derived account key,
  last successful kind and refresh time (about a minute); it reads the existing
  account and entitlement, never writes them. The cache and each count map
  hold at most 10,000 keys; at most two classification reads are pending.
  Address idle expiry remains five minutes; outstanding account debt is not
  expired merely for five minutes of inactivity. Hard-cap eviction or restart
  can reset the counts. These counts and cache are neither stored durably,
  logged nor sent to a provider. A refusal gives the requesting client its
  wait in seconds, not the kind, entitlement, or other accounts' limits.
- The MCP `audit_youtube_video_community` tool returns its analysis sample as
  compact records: comment id, parent id for a reply, a per-video pseudonymous
  author key (the first 8 hex characters of a SHA-256 over a fixed label, the
  video id and the author's channel id, or the comment id when YouTube gives no
  channel id; display names are not unique, so they never key a person), date, likes, an edited
  flag and the text. Author channel ids and display names are not sent to the
  MCP client; the key only lets the model count distinct people within one
  video. Records are cut to a 40,000-byte response budget in the deterministic
  sample order; retrieval counts, corpus hashes and receipts cover the whole
  corpus. The MCP one-call `audit_youtube_community` tool returns the same
  compact records, with one 40,000-byte budget shared by its videos, each
  keeping the same number of records. The Custom GPT Action output is
  unchanged. `search_youtube_comments` results carry
  `absence_inference_permitted: false`, since a query-bounded search says
  nothing about comments that did not match.
- Optional `product_identity` on `search_youtube`, `survey_youtube_community`,
  `audit_youtube_community` and `audit_youtube_video_community` contains exact
  product names, aliases, maker names and other-variant names. Names remain
  request-local: they are not logged, stored or sent to YouTube. Video and
  comment classes and per-video identity counts are returned. Product-aware
  audit continuations carry only the declaration's SHA-256 and cumulative
  class counts; each continuation call supplies the same request-local names.
  Survey and comment-audit research receipts return only the first normalized
  product name (at most 80 characters) and admitted video IDs grouped by class;
  aliases, maker names and other-variant names do not enter receipts.
- `finalize_research` receives `community_findings.product_corpora` (product,
  admitted video IDs, exact and optionally unresolved signal), review-corpus
  `item_identity` counts, `intervention_identity` (applicability or key-study
  labels, source IDs and resolved registry/maker/current-product identity), and
  `shopping` (request state, destination, product offers/URLs/states/roles or
  international routes searched). These declarations and product names are
  request-local and are not logged or persisted; the gate returns consistency
  problems, reporting requirements and caveats. Only the bounded receipt
  product claim described above is returned as a declared product name in a
  research receipt. Declarations do not cause external verification calls.
- `full_text_read` research receipts sign known DOI, PMID or PMCID identifiers
  and the first 16 hexadecimal characters of the document content SHA-256 after
  coverage is exhausted. They carry no document text; finalization verifies them
  with the same signature and expiry checks as study-audit receipts. When
  AskRigor fetched the copy itself, reading and study or review audit receipts
  also sign its public HTTPS URL (`url`, at most 500 characters), the same URL
  the tool returned; a search-index copy the AI supplied and a lead's unread
  candidate URLs are never signed. For a copy the AI supplied, an audit receipt
  and, since the review of 5 November 2026 (built, not yet released), a reading
  receipt sign the fixed provenance `client_search_index` and the copy's public
  host name, never its URL. Since owner answer 237a (built, not yet
  released), reading and audit receipts also sign the document handle the tool
  already returned, a random reference with no meaning of its own that expires
  with the held text, so the final check can look source lines up in it.
  `resolve_doi` returns the landing page
  Crossref lists as the DOI's registered page (`landing_url`, an HTTP or HTTPS
  URL without credentials, at most 500 characters) and signs it with the
  resolved DOI in a `doi_resolution` receipt. `finalize_research` treats the
  identifiers one receipt names together, and these pages, as the same paper's,
  and compares the answer's links with them for that call only; no URL is
  fetched, logged or stored for this.
  `key_sources.read_depth` records declared reading depth, and `answer_marker`
  records the visible source label (3–80 characters). A missing or misplaced label is advisory; the source's
  receipt and a visible link tied to that source remain blocking checks, without judging the label's meaning. For a lead, `key_sources.other_route`
  (owner answer 147a) records how the model says it used another full-text tool
  the app has connected: `read`, `unavailable`, `cost` or `none`. AskRigor cannot
  see the app's other tools and sends nothing to them; a study declared `read`
  is reported with its declared reading depth and the mark “unseen by AskRigor”. These
  declarations are request-local and are not logged or persisted.
- Public Atlas lookup (`search_research_frontiers`, 26 October 2026) receives bounded query words (300
  characters, 20 words), an optional exact topic key and an optional research target. It reads only the public
  Atlas page reader and stored formal-research plans; the Atlas content is public. No query is sent to an external
  search/model provider. The `atlas_lookup` receipt returns the **normalized words themselves**, not just a digest:
  they can name the user's research topic. It also contains the optional topic key, the usual research-target
  digest (not the target's text), returned public P/F numbers and checked state, the public page origin, fingerprints
  of sources' identifiers and the issue time. The client receives and holds this readable signed token
  and sends it back to `finalize_research`; AskRigor verifies it in memory, expires it after 24 hours, and does not
  persist or log the token or its query words. Atlas and finalization tokens have a 32,768-character ceiling;
  literature-search tokens share that ceiling to carry their returned identifiers; other research receipt kinds retain 2,048. A lookup that could not run signs an attempt receipt marked failed, with
  no findings, which the final check accepts with a stated limit; it is never read as an empty successful search.
  The lookup needs sign-in but not research access: the Atlas content is public, and the stored research plans it
  returns hold research trails, no findings and no personal details.
  `atlas_reuse` sentences and page links are request-local and are not saved. A passing finalization receipt signs
  only the **used public numbers and declared relations**, and the private GitHub findings card and each later save
  retain those pairs as `atlas_basis` for owner review. They contain neither lookup words nor answer sentences.
  `inspect_finding` exposes these pairs to the owner; they do not create canonical Atlas links or expose an account.
- Literature-search receipts also sign the public identifiers actually returned in that result (`ids`: DOI, PMID,
  PMCID, registry or provider record ID). This lets the final check distinguish a source found in this research
  from a caller's unsupported declaration. They contain no query text, article body or additional provider output,
  are returned only to the same caller, expire after 24 hours, and are not stored or logged. A PubMed record's receipt
  also signs whether the record had an abstract (`abs`, `1` or `0`; the review of 5 November 2026, built, not yet
  released), never the abstract, so the final check shows an abstract read only when there was one.
- W78 (25 December 2026, draft): a resolved PubMed record or Crossref DOI with its existing
  registered-page receipt may also sign the public first author's registry family name (`af`), or a group-author
  flag without a group name (`ag`), whether more authors are listed (`am`), and publication year (`ay`).
  No title, given name, full author list or new source lookup is added; unknown fields and values exceeding the
  existing receipt budget are omitted. A missing family leaves the year alone unless the record identifies a group
  author. Older receipts remain valid. These are public citation details but a person's family name is personal data.
  The client receives the readable signed (not encrypted) token and can pass it back to the final check for 24 hours;
  this is verification expiry, not erasure of copies. The check shows the nonconflicting recorded values only for
  papers in the answer's source list and beside its own supplied source label and identifier, in its text and
  structured reading summary. These cues do not change reading counts, checks, or public contribution fields.
  Unless saved by the existing account choices, processing is request-local. The account's private research record,
  when enabled, keeps the receipts, later arguments and summary; the account holder and authorized maintainer can
  read it. It remains until deletion (turning recording off only stops new writes); ordinary backup rotation removes
  deleted copies after 14 days on a successful daily copy, with older copies retained until success if a copy fails.
  The independent full call log, when enabled, may keep the same material within its existing caps and 30-day
  retention, excluded from backups, and deletes it on disable or revoke. Developer defaults and other accounts'
  opt-in settings are unchanged. The normal content-free call record, error log, owner-only review exclusions and
  public contributions gain no author metadata. A connected AI's own copies remain subject to its own policy.
- MCP research receipts (`research_receipt`) are HMAC-SHA256 tokens under a
  domain-separated key derived from the finalization signing secret, or else the
  YouTube continuation secret. They carry only public identifiers (YouTube
  video IDs, DOIs, PMIDs, PMCIDs), the public paper pages described above (a
  DOI's registered landing page; the URL of a copy AskRigor fetched), the random
  handle of a full text AskRigor holds, the bounded normalized product claim above
  when product identity was declared, completion states, a refusal's fixed
  code for a video not read, counts, the publication dates a literature search
  was restricted to (two dates, no query text), and the issue
  time; never comments or source text. The resolved-paper byline values in W78 are the bounded public citation
  details described just above. The Atlas-lookup exception below carries query words that may reveal the user's topic. Other receipt kinds carry no questions or user data. Discovery
  receipts (surveys, searches, scouts, one-call community audits) also carry
  `q`, the first 12 hex characters of a SHA-256 over the round's normalized
  search terms, so the gate can tell rounds from different angles apart, and
  `open`, a count of unread result pages or unchecked candidates; the terms
  themselves are not in the receipt. Discovery receipts and treatment-coverage
  receipts also carry `target`, the same kind of 12-hex digest of the research
  target, never the target itself; `search_youtube` uses its optional
  `research_target` only for this digest and does not send it to YouTube. A
  treatment-coverage receipt also carries the check's answer boundary, lock,
  broad-choice flag and judged video IDs. So that
  `assess_treatment_landscape_coverage` can build its ledger from receipts, a
  per-video audit receipt also carries the audited video's public channel ID
  and the audit's counts and completion flags. A terminal identifier-membership
  error also delivers its signed audit receipt, with a fixed
  `boundary: identifier_membership` marker and counts from the last verified
  frontier; no comment or identifier sample is added. A scout receipt carries the unresolved
  and rejected candidate video IDs and the public IDs it left to the model's
  judgment (reworded titles and YouTube's closest results for a title it could
  not find), a literature search receipt (PubMed, Europe PMC or
  ClinicalTrials.gov) the database, the 12-hex digest of its query, its date
  range when a PubMed or Europe PMC search was restricted to publication dates
  (`dr`, the range the caller sent), and its
  record counts (and, for a Europe PMC query that searches within article
  sections, `ft`: the provider's section field codes it used, such as
  `METHODS` or `TABLE`; and for any Europe PMC search, `rg`: each returned
  record's public identifiers by their places in the receipt's own list, or,
  for a record with no DOI, PMID or PMCID, the provider's source code and the
  place of its own id, so the final check counts the studies a search listed;
  6 November 2026, built, not yet released), a search receipt its access status, and a
  one-call community audit receipt the IDs of the videos whose comments its
  response returned, and a per-video audit receipt how many comments its final
  view returned. A study audit receipt also carries its figures check: the
  status (`fig`), up to 20 of the headline values as the paper prints them,
  non-integer ones only (`figv`), and up to three values the audit marked impossible as printed
  (`imp`), all numbers from the published paper. With W49 (built 10 December 2026, not yet released) the client also receives signed
  area codes for a limitation identified (`lim`) and for an area the audit could not establish (`unc`), plus program
  codes when the paper does not describe the intervention or comparator (`pnd`). These codes pass back to AskRigor for
  the final check. They contain no draft quotes. Survey, search and one-call community audit receipts also
  count their searches that ended incomplete and those stopped by a rate limit
  or the daily quota, so the checks can state that limit themselves; a round a
  limit stopped is signed too. They also carry `pg` and `nx`, the results
  pages a search read and left: the 12-hex digest of the caller's query, then
  YouTube's opaque page token (an offset, not user data; a token that encodes
  to more than 64 characters is not signed). The query itself is never in the
  receipt. A later page's receipt settles the page before it.
  Every MCP receipt carries `t`, its
  issue time in milliseconds made strictly increasing within the server
  process, so the gate orders rounds without trusting the caller. They expire
  after 24 hours. `finalize_research` verifies the receipts the client passes
  back and returns next steps or limits; it keeps no ledger of them (the
  findings ledger below, off by default, is apart), and its optional
  free-text reasons, open-lead topics and its required research target are
  processed for that call only (the target only to compare its digest). Its
  `community_findings`, the model's short summary of what the comments it read
  showed (benefit, no-effect and adverse reports, creators versus commenters,
  effect on the answer, and the public video IDs), are checked against the
  audit receipts and returned in `must_report` for the same call only; the
  summary should not quote commenters or name them. Its `principal_communities`
  and `community_searches` (the names of the communities where people discuss
  the question, the model's own web-search queries, the public thread URLs it
  read, the community's public address when no thread was read, for a review
  site the product reviewed with how many reviews the site shows, how many the
  model read and how it chose them, and a short summary of what they showed or
  the access boundary that stopped it) are
  checked and returned in `must_report` for the same call only,
  and the summary should not quote or name posters. AskRigor fetches none of
  those pages. For each Reddit thread link it asks Reddit's public embed
  endpoint (`https://www.reddit.com/oembed`) whether the thread exists and
  under which subreddit and title, sending only the link; it compares the
  answer, keeps nothing, and discards the poster name the endpoint returns.
  When a thread's public title there differs from the one the model gave, the
  next step quotes Reddit's title (one line, at most 150 characters) so the
  model can check the link. Its `answer_draft`, the
  answer the model is about to give, can contain whatever the user shared; it
  is read in memory for that call only, to find internal labels, bare video
  IDs, a pasted long prompt, the sentences the model copies from it for each
  community lane (`answer_quotes`, inside `community_findings` and each
  `community_searches` entry) and the caveats, which an answer not in English
  gives in its own language (`caveat_renderings`, with the `answer_language`
  tag). When the check passes (`ready` or `ready_with_limits`), `finalize_research`
  returns the exact submitted draft, including its whitespace, as `checked_answer`
  only to the caller that sent it. The final-check panel shows that answer as
  plain text. This adds no recipient, storage or log; the answer remains
  request-local and is never included in a receipt, carried state or debug report.
  The dormant panel-as-answer trial (C) is off, development-only, and requires the signed-in account's own
  active in-memory test window (optional panelAnswer, off by omission) plus the ordinary ChatGPT connector.
  No panel-availability signal is collected. In C a passing
  result uses the canonical trimmed draft as `checked_answer`, the same UTF-8 bytes whose SHA-256 is signed
  in the finalization receipt. Its result adds the full fingerprint, UTC check time and fixed panel
  disclosures; signed round state and the receipt may mark an earlier C pass. The panel displays and
  copies that result in the existing client frame, with no image, connection or frame sources in its CSP.
  It adds no provider or storage path. Existing enabled full-call logs and private research records (both
  default on for development accounts) can retain the arguments and result, including the checked text,
  fingerprints, time and markers. The full log can be deleted by turning it off (otherwise expires within
  30 days); the account can delete recorded research or all steps, subject to the shared-step and backup
  rules below. The chat host can retain an earlier panel and this server cannot withdraw it.
  Caveat sentences and any check or unchecked line inside a `<details>` element must be moved outside it; other
  text may remain inside. This is a structural check of the server's sentences, not a judgment about other advice.
  The draft also supplies the sentences where it says something was not found, not studied
  or has no effect, or calls an intervention's evidence unconvincing, weak, not
  demonstrated or showing no benefit (`absence_claims`, each with its state and the study IDs it
  rests on, and `search_coverage`, the search classes covered beyond indexed
  databases), and reported scale or questionnaire results (`scale_results`,
  each with its quoted explanation, scale name, range, direction, values and
  benchmark), reported yes-or-no results (`binary_results`, each with its quoted
  sentence, the outcome and which direction is better, both groups' names,
  event counts and totals, the follow-up, and any number needed to treat or
  harm, with a number needed to treat the answer's sentence giving the harms
  over the same follow-up, `harms_quote`; next steps name the groups and the
  outcome), whether the question is
  about safety (`safety_question`), the sentences that warn of a harm or call
  something safe (`safety_claims`, each with its direction, the exposure it is about, its
  basis, what the cited evidence measured and the study IDs it rests on), the
  specialized terms a conclusion depends on with the sentence that first
  explains each (`key_terms`), mechanism claims (`mechanism_claims`, each
  with the route of the described use, the route of the evidence, whether the
  evidence came from people or animals, any difference in tissue and its study
  IDs), the interventions the answer puts forward for the person or ranks
  among the treatments it compares
  (`recommendations`, each with its sentence, its name as the answer gives it,
  whether the person's safety conflicts and inputs are resolved, the inputs
  still open in a few words, and for long-term use its longest follow-up and
  whether stopping is covered), and corrections made during the research
  (`corrections`, the wrong statement, the answer's sentence saying what
  changed, and whether the user pointed the error out, `by_user`). Each `community_searches` entry may also say how its threads were
  chosen (`thread_selection`, one of six fixed values), and `report_identity`
  declares counts by exposure and how many gave a measurement after the change.
  `comparison_claims` declares each comparison's quote, both exposures' doses
  and units, and whether the same people used both; `named_by_user` marks
  principal communities the user requested. These counts, doses, short labels
  and other declarations are request-local and are not stored or logged.
  `user_observations` adds short descriptions of what the user or others observed,
  which may be health details; `proposed_tests`, `corrections[].report`,
  `primary_outcome`, `rejected_options` and `reopened` are also request-local
  declarations: checked in the call, not stored or logged, not in the
  finalization receipt, and never saved with a findings card.
  When enabled, and only after the other final checks pass, a second reading sends
  the answer draft (which can contain health details) and its `safety_claims`,
  `key_terms` and `scale_results` declarations to the configured provider. This
  request is not stored or logged. The reading has a one-hour in-memory cache
  of at most 500 entries and a daily usage-based budget; nothing is written to disk.
  `reader_dismissed` is request-local like the other declarations, not stored or
  logged, added to the finalization receipt or saved with a findings card.
  The public privacy notice must describe the provider before the reader is enabled
  in production (owner questions 118 and 119).
  `carry_forward` holds the user's observations and goals, statements taken
  back, options rejected and communities named, and the last check's status
  with the kinds of step it left open (fixed values; AskRigor#354), as a signed,
  compressed token returned in the tool result, alongside the readable `carried`
  state. Version 2 separates `named_communities` enforced from earlier turns from
  `current_turn_named_communities`, the current turn's latest declaration (at most eight names of 120 characters
  each per set). Starting a new turn promotes that latest set; if the union exceeds eight, the check retains the
  previous token and requires explicit withdrawals rather than silently dropping names. Version 1 tokens treat every name as earlier-turn.
  Since 5 November 2026 (not yet released) the token also holds `turn_observations`, the places in its observations of
  those a check of its turn first declared, which a later check of that turn may reword or drop, and `turn_notes`, a
  12-character SHA-256 prefix of each note the checks of its turn gave (at most 80), so a later check of that turn
  gives each note once; neither holds new text. With the dev-only open-work switch on, `work_findings` carries
  scoped keyed fingerprints and normalized quote lengths for at most five current and twenty earlier checked
  findings, not their quotations or cards. The marks include a prefix index and pair of rolling hashes masked with a separately derived key for candidate matching, and the full keyed digest that confirms a match. The key scope binds the account and research target; older formats
  do not carry over. These are returned in the readable `carried` state and signed `carry_forward` token,
  never stored or logged. The readable `carried` state shows these fields; the published output schema
  keeps its earlier shape (owner answer 189a). `user_observations` may also arrive in `later_inputs`, its newer form,
  which adds `not_tried` for a report whose writer never tried what it describes.
  `withdrawn_named_communities` is request-local: up to eight exact enforced names and a reason of 10–300 characters;
  a valid withdrawal removes the name without adding a caveat. Reasons are never carried, stored or logged.
  The state also holds the issuing call's random 16-hex turn id, the first-turn boolean and, only when that turn
  began after an earlier turn's check that did not pass, that check's open kinds (fixed values). These added fields
  contain no personal data. The client
  passes the token back as `carried_state`; AskRigor verifies and rebuilds it
  in memory and never stores or logs it. It has no expiry and is readable by
  anyone who can read the conversation. It is not a research receipt.
  The output's `check_line` is a fixed server sentence for the answer to end with;
  it is not part of the signed finalization receipt. When the check does not
  pass, each next step has a kind (`next_step_kinds`, eight fixed values), and
  `unchecked_line` is a fixed server sentence, worded from those kinds, that an
  answer given before a pass ends with; `previous_check` repeats the kinds the
  carried state holds from an earlier turn's check that did not pass (AskRigor#354), preserved through this turn's
  later calls. A check
  returns `round` (which of the turn's at most ten rounds it was), including on a pass. Passing and not-ready
  results also return `round_token` (owner answer 172a), a signed token the
  client passes back as `round_token` on the turn's next call. The token holds
  the round number, the time it was issued, the research target's 32-hex digest, a random 16-hex turn id,
  and, for each step still asked for or stopped as
  stuck, a 16-hex digest of its kind and text with a count; never the steps'
  text. These token fields contain no personal data. AskRigor verifies it in memory and never stores or logs it;
  it lapses two hours after it was issued and counts for nothing with another research target. Carried state
  does not affect its binding. Steps that came back unchanged three rounds running
  return in `stuck_steps`, and a check that stops (`stopped`, after ten rounds or
  when only such steps are left) returns the steps it could not do and the
  steps the next turn can do, a short reason, and `bug_report`, the first unmet
  rule with inserted values masked, plus the number of other unmet steps. The
  answer shows it before asking whether AskRigor may send it; nothing is sent
  unless the user says yes and the model calls `submit_lesson_candidate` with
  the signed `check_report_token` described below. A stopped check returns no
  finalization receipt. The
  finalization receipt signs the SHA-256 of the answer draft the check read,
  without leading and trailing white space (`answer`), so whoever holds the
  receipt and the answer the user saw can tell whether that answer is the
  checked one. The receipt goes only to the caller;
  a saved findings card and a filed research map store only the receipt's own
  SHA-256, never the receipt.
  The panel resource renders the same result in the client's sandboxed frame; nothing new is collected, stored, logged or sent.
  Its `full_text_search` declaration (`run` with the Europe PMC section
  queries the model ran, or `not_needed` with a short reason) is request-local
  too: each query is compared by its 12-hex digest with a section-search
  receipt, and the reason is not judged.
  Its `lab_preparation` declaration is request-local too: its quotes are compared with the answer for that call only, and nothing from it is stored.
  None of their text is returned: of the answer, the
  result names only the labels and public video IDs it found, and points to an
  absence claim, scale result, safety claim, key term or mechanism claim by its
  position in the list; for a scale result, it also names declared numbers
  missing from the quote, and for a key term used before its explanation, the
  declared term. The caveats it writes for a harm or safety basis and for a
  route, species or tissue mismatch repeat the declared exposure, what the
  evidence measured, the tissues and the study's answer label, and those for a
  recommendation repeat the declared intervention, open inputs and follow-up,
  so the answer can state them; a recommendation's next step names the
  declared intervention. `not_relevant_basis` is one of two
  fixed values, and with `no_real_world_outcome`, `question_about` (owner
  answer 149a) is one of two more: `symptom_or_test_result`, which refuses the
  skip, or `other`. With `no_real_world_outcome`, the caveat the answer must state
  repeats the declared `not_relevant_reason` ("I did not search firsthand
  reports or community discussions for this answer: …"), and a reason showing
  internal labels gets a next step naming them; like the other declarations,
  the reason is request-local: not stored or logged, not in the finalization
  receipt or the carried state, and never saved with a findings card.
- The findings ledger of `finalize_research` (stage 1 of enforcing HRP, 17
  November 2026) is off unless `ASKRIGOR_FINDINGS_LEDGER` is `on`; while off,
  nothing below is made, kept or returned. On, it applies only to the owner's
  development accounts (`ASKRIGOR_DEV_ACCOUNT_KEYS`) unless
  `ASKRIGOR_FINDINGS_LEDGER_ACCOUNTS` is `all`; for any other caller nothing
  below is made, kept or returned either. On, each problem the final check
  finds gets an id and a disposition, returned in `check_findings` for that
  call, and the ledger travels with the AI as a signed token,
  `findings_ledger`, passed back as `later_inputs.findings_ledger`. The token
  is HMAC-signed, not encrypted: whoever holds it can read what it carries,
  with no account. It carries each finding's id; keyed 6- to 16-hex digests
  of the account, the research target, the checked draft, the running
  versions, and each finding's rule, words, cited identifiers and the lines it
  was about; the ledger's lineage, a keyed 16-hex digest made with a chat's
  first ledger and kept by every ledger issued from it; each finding's kind,
  stop rule, disposition, the part of the
  check that found it, and the revisions it was first and last found in; the
  ledger's sequence and revision numbers, the most open findings a ledger of
  the research has had to leave out, and the time it was issued; and, for a
  finding still disputed, the writer's reason (at most 300 characters, which
  the reader is shown anyway), or, when that reason is no longer at hand, its
  keyed 16-hex digest. It carries no words of the answer or of the findings,
  at most 24,000 characters, and at most 256 KiB once inflated. The server
  process keeps in memory only, for two hours at most and at most 2,000
  ledgers, the last ledger it issued of each lineage, for at most 8 lineages
  of each account and research target (beyond them, the lineage least
  recently issued a ledger is forgotten), keyed by the account's and target's
  digests and the lineage: the same digests, numbers and dispositions as the
  token, with each dispute reason's keyed digest in place of its words, and
  16-hex digests of that token, the token it was issued from, the request that
  issued it and the turns (the turn ids round tokens carry) its lineage's
  ledgers were issued in, at most 32. A call passing a ledger of the research,
  however old, uses its lineage's; a call passing none uses the one whose
  turns include its round token's or carried state's; any other call, such as
  a second chat asking the same question, starts a lineage of its own. It
  keeps no words of the answer, the findings or the reasons, and no token. An
  expired ledger is swept at the
  next call or by a timer; none survives a restart. A dispute survives a
  ledger left out; its reason is shown again only from a verified ledger
  passed back whose reason has the digest kept, so an older ledger never
  brings back a reason since replaced.
- The MCP `scout_gemini_youtube_candidates` tool runs the same de-identified,
  population-level scout as the controlled Action route, applying the same
  screen: a target with first-person words, contact details, links, keys or
  record fields is refused before any provider call. Its target also passes a
  stricter screen for anything that could name one person. Since owner answer
  201a (30 October 2026) that screen no longer requires a word naming a group
  of people, which it judged with a fixed English word list (it refused 6 of
  15 runs' scouts on 27 and 28 October, among them two forms of copper "in
  humans"); the tool contract still asks for a group and its goal. The target
  is refused if it has any of:
  - third-person singular pronouns;
  - a single person's age;
  - a title before a name;
  - two capitalized words in a row that are not a medical or method term;
  - a capitalized word followed by a narrative verb, unless it names a group;
  - an identity or example marker ("named", "like …", "such as", "e.g.").

  So a narrative about one named person, even with a name no list knows, does
  not reach Gemini. The screen is heuristic. No pattern check can catch every
  name; a lowercase name with no marker passes. So the tool contract also asks
  the calling model for a population-level target. The screen reads English,
  so the calling model writes the target in English whatever the person's
  language; without the English word list, a target in another language passes
  when nothing in it matches the English markers, so the screen protects such a
  target only through those markers that read any language (contact details,
  runs of digits like a phone number, links, keys and, in scripts with capital
  letters, capitalized pairs). The person's language goes apart in
  `language`: a BCP 47 tag
  (a language, then optionally a script and a region, such as `fr` or `pt-BR`,
  at most 12 characters) whose shape is checked exactly, so it is only a tag,
  never user text. The tag and its English language name go to Gemini with
  the English target, so the scout looks for videos in that language; the
  tag does not change the screen. Under the
  owner's zero-spend policy it starts a new scout only when the deployment
  sets `ASKRIGOR_GEMINI_BILLING=none` for a key without billing. A later round may add up
  to eight rediscovery leads that audited comments mention. A lead is either
  a short public term for a remedy, method or product (at most eight words,
  refused if it could name or describe a person: names, pronouns, ages,
  titles or report verbs such as "says" or "cured"), or `video:<id>`, which
  AskRigor replaces with YouTube's own public title and channel for that video.
  Leads never carry commenter identity or comment text. The screen is
  heuristic in the same way: a name written without capitals can still pass. It runs in Gemini's background
  mode: Google stores the interaction until AskRigor consumes it and requests
  deletion, and the result reports `provider_storage_mode`. While the scout is
  still searching, the tool returns a signed, expiring continuation token that
  carries only that target, its language tag and leads, the diagnosis status, the provider checkpoint
  (opaque interaction identity, executed public search queries, counters and,
  during a correction, the digests it is checked against),
  the budget already charged and its hold (a random hold identity, the amount
  held and its UTC month), which the call that completes the scout settles
  against the aggregate budget ledger; AskRigor stores none of it. The token
  is signed, not encrypted: the caller can read these fields but not change
  them. A scout whose state no longer fits a token ends with
  `gemini_scout_continuation_too_large`; AskRigor tries to delete its stored
  interaction and the result says whether that worked.
  When the scout names a video it could not identify (a title with no visible
  ID, or an ID that does not exist), the tool sends that public title to
  YouTube search, at most four per call (100 quota units each), and returns
  only the matching public video IDs, titles and channels plus the titles it
  could not match.
  When Google refuses the request that would start the scout (an HTTP 4xx
  other than 401, 402, 403 and 429), no search runs and nothing is charged;
  the refusal's text gives the HTTP status and quotes Google's own error
  message, on one line, cut to 300 characters and with the configured key
  removed, for the calling model only. AskRigor stores none of it.
- The MCP `extract_youtube_video_claims` tool ("check this video", AskRigor#248)
  takes a video ID or YouTube link with an optional time, or its own
  continuation token. A fresh whole-video reading can set
  `later_inputs.claim_domain` to `health` (default) or `other` (factual and
  evaluative claims on any subject). This selects a fixed prompt; strict input
  refuses any other field. No question,
  research note or caller-supplied instructions go to Gemini. From a link it keeps only the
  11-character ID. It looks the video up with one YouTube `videos.list` call
  and refuses, before any Gemini request, a video that is not public, is live
  or upcoming, has no known length, or runs over two hours. Under the
  owner's zero-spend policy it runs only when the deployment sets
  `ASKRIGOR_GEMINI_BILLING=none`. Gemini then receives the rebuilt public
  watch URL with agentic video processing and a fixed prompt; a follow-up
  adds only a time in the fixed form "At MM:SS, quote what is said and
  describe what is shown." Gemini's report must pass a strict schema and is
  refused, never repaired, when it does not. While Gemini reads, the tool
  returns a signed, expiring continuation token that carries only the video
  ID, any time, the optional broader domain and model trial, the video's public
  title, channel and length, the opaque interaction identity and poll count,
  and the seconds charged; AskRigor stores none of it. A completed reading returns a research receipt
  signing the video ID, full duration, mode, report coverage (whole video or a
  moment), claim count, claim domain, whether Gemini reported more claims than
  it listed, any empty reason, and the reported times for a moment. A moment
  does not enumerate claims. Old receipts lack the new fields; their absence
  does not establish that the model listed every claim. A call that ends without
  reading a video it identified (any refusal or boundary once the ID is known,
  except YouTube showing no public video under it) returns, in its refusal's
  text, a research receipt of its own that signs the video ID and the
  refusal's code, a fixed identifier such as `gemini_video_not_completed`, so
  `finalize_research` can tell a video that was read from one that was not
  (AskRigor#359). When Gemini no longer has a reading AskRigor polls (an HTTP
  404), the refusal says so in a fixed sentence; nothing from Gemini's reply
  and no interaction identity is kept. It is a connector tool
  only: no Custom GPT Action path, and absent from the Gemini-compatible
  catalog.
- Strict Zod input/output schemas reject undeclared input fields. Pagination cursors are opaque at the MCP boundary.
- Internal external-evidence receipts use a server-held secret of at least 32
  UTF-8 bytes and domain-separated HMAC-SHA256; they bind session, study,
  protocol, provider artifacts/attempts, bundle, issue time, and key ID. Only
  placeholder environment names are checked in, and neither artifact bytes nor
  secret material enters the receipt.
- Adaptive YouTube audit tokens are HMAC-authenticated and expire one hour after
  the chain starts; they disclose neither the server secret nor comment or author
  content.
- Direct MCP clients normally carry a short handle pointing to the signed token,
  or the full token if the store cannot admit it. The Custom GPT Action uses its
  own unchanged short handle. Unavailable handles fail closed; start again from
  the video identifier if more reading is needed, without adding the earlier
  partial counts.
- Transcript cursors bind the public video, selected language, segment offset,
  and a SHA-256 of the selected caption snapshot. They contain no caption text;
  a changed snapshot fails closed and requires a restart.
- Provider access failures remain explicit (`inaccessible`, `rate_limited`, `not_found`, or `error`) and never become negative evidence.
- The automated Gemini route rejects first-person or identifier-bearing targets before credentials, budget, or provider access; uses a fixed model, a compact fixed-column provider shape, unchanged strict canonical validation, reconciled Search-call receipts, at most one no-search correction, one $1-per-scout reservation, and the shared $50 monthly aggregate limit; and never returns the provider key, invalid raw output, thought content, or search-result HTML. The low-level technical route remains a bounded 45-second `store:false` request. Controlled research instead uses resumable background interactions with 20-second start/poll/delete request bounds and at most 120 provider polls, keeps only an opaque encrypted checkpoint, and requests deletion after consumption.
- Transcript access uses an unofficial HTTPS-only, host-allowlisted YouTube interface with one bounded request deadline and bounded provider bodies. `api_visible_complete` covers only the selected caption track; caption text is not independently verified and may be automatic or inaccurate.
- The public route is fail-closed, has bounded request body/concurrency/rate limits, and does not return credentials. Source tests check that a test YouTube key never appears in results.
- Comment retrieval reports API-visible coverage only. It does not claim access to deleted, moderated, private, hidden, held-for-review, unavailable, or never-posted material.
- The lesson Action uses separate Bearer authentication, remains
  `x-openai-isConsequential:true`, and never appears in MCP `tools/list`.
- The dedicated GitHub App is restricted to metadata read and issues
  read/write on one private repository; it has no contents, pull-request,
  actions, administration, secrets, organization, or account permission.
- Only one lesson writer runs in v1. The server serializes duplicate handling
  and returns only an `ARL-####` candidate ID plus anonymous occurrence count.

## Public-policy status

The stable HTTPS policy at `https://askrigor.com/privacy` was independently
verified on 2026-08-12 against immutable release `f928b95e29cd` for the
read-only research service. The August 13, 2026 lesson disclosure from source
commit `56d13b73e74c377cfd6d513a5f4ceeec9949e0bf` was later deployed and
reverified before the lesson Action was enabled. Keep this internal map as the
more detailed implementation inventory. The August 16 Custom GPT research
transport disclosure in `site/privacy/index.html` is candidate source, not a
live-policy claim, until its transactional deployment is recorded. Re-review
the live notice whenever processing changes.

## Masked final-check debug reports (26 October 2026)

`finalize_research` constructs `check_report` in memory when the check stops. The report holds the deployed build
and protocol versions, stop reason and round; each step it could not do and each next-turn step, with its kind,
consecutive round count and masked rule; the last call's receipt counts by kind and verification rejection reasons;
and masked gate limitations, including a known missing-DOI boundary. It contains explicit counts of omitted steps,
receipt groups, limitations and characters. Serialized JSON is bounded to 6,000 characters; each rule to 1,200.

Privacy is enforced at construction, independently of language or privacy heuristics. A tagged rule retains its
fixed server wording separately from inserted values. Each value is shown only if it is exactly a registered tool
name, next-step kind, field path derived from the finalizer input schema (including valid array positions), a
source-derived enumeration code, a whole number, or a protocol version. Everything else is `…`. Untagged dynamic
strings are masked too. No free user prose can enter this report by construction: topics, names, study/video IDs,
quotes, observations and URLs are never copied unless the whole inserted value itself equals one of the explicitly
allowed names or numbers. No raw receipt, signature, research-target digest, account key, turn/conversation ID or
provider response is included. Normal model-facing steps continue to hold the information needed for the research;
the report is a separate masked projection.

The caller receives this report and `check_report_token`, which carries its exact JSON, not the unmasked template
values. Prefix `br1~` uses a domain-separated 128-bit HMAC-SHA256 signature (`askrigor final check report v1`) with
the existing receipt-signing secret. Maximum token length is 34,000 characters; it has no expiry and is readable to
anyone who can read the conversation. The server adds no state store or logging. After consent to the shown report,
the model passes this token unchanged to the connector lesson tool. Invalid, altered, foreign-server or foreign-domain
tokens return `check_report_refused` / `invalid_check_report_token`, without storing anything. After the existing
lesson privacy pipeline passes, the exact verified JSON is added in “The final check's report, as AskRigor recorded
it” in the private lesson issue or repeat comment. The token is not stored. Neither report nor token reaches the
legacy anonymizer, duplicate fingerprint or public receipt. This masked server report needs no detailed-reports
setting; model-authored `detailed_report` still requires it and still passes its existing privacy screen.

For a user's confirmed correction with a report, the finalizer and connector lesson accept `preventing_rule`,
an exact current HRP/Universal element tag or selectable `name`/`id`, or `no_rule` plus a one-line `missing_rule`
(maximum 300 characters). Names are checked against parsed complete protocol files, including lowercase Universal
names; missing-rule prose passes the existing lesson privacy screen. The answer shows the declaration with its
report and the lesson stores it as a separate fixed section, outside generalization and the duplicate fingerprint.
Invalid names or incomplete declarations return `correction_rule_refused` / `invalid_preventing_rule`. These
connector fields do not broaden the Action's request shape or preserve raw incidents.

## Emails, research job requests and payments (7 November 2026)

The owner, 7 Nov 2026: bigger research jobs are asked for by email and quoted by hand.

- The Support page's "Ask for a quote" button is a `mailto:` link to joel@askrigor.com with a fixed subject and four
  fixed questions. The public site runs no scripts and has no forms (its content security policy sets
  `form-action 'none'`), so nothing a person types reaches AskRigor's website, research servers, databases or logs.
- Mail for askrigor.com is forwarded by the domain registrar's email forwarding to the owner's mailbox. Mayan Roots LLC
  uses a request to reply, to quote and to do the job asked for. A quote says, before it is accepted, which AI services
  will read the question and whether anything from the job may be published.
- Stripe processes payments through the Support page's payment link under its own policy; Mayan Roots LLC receives the
  payer's name, email address and the amount. A Bitcoin payment is public on Bitcoin's network.
- The emails and payment details never enter AskRigor's research repository, the Atlas or any AskRigor log; whether
  any research from a job is published is settled in its quote. The privacy notice's section "Emails, research jobs
  and payments" (effective November 7, 2026) says so publicly.

## Research tool error log (owner answers 432, 433a, 434a and 438a, 28 November 2026)

An unsuccessful startup or hourly cleanup writes the fixed event `askrigor_research_sweep_failed` and the sweep name to the service log. Possible names are `call_record`, `error_log`, `full_call_log` and `research_record_notices`. It records no error text, account or call details.

A PostgreSQL connection that ends unexpectedly can produce a service-log warning. The fixed event is `askrigor_postgres_idle_connection_error` for an idle connection or `askrigor_postgres_checked_out_connection_error` for one in use. The `pool` category is `atlas`, `evidence`, `held_youtube_findings`, `public_gap_intake`, `research_access`, `contribution_review`, `dossier_erasure`, `community` or `contribution_promotion`. Each event and pool category can emit one warning per minute. It contains no call details, account key, database address or error message.

The research MCP server saves one row for a failed tool call or a successful call taking more than ten seconds. The row holds UTC time, elapsed milliseconds, MCP route, tool, outcome and a coarse app already known to the server. Every failed or slow call records its route. A sign-in refusal for a name outside the tool list records the fixed name unknown_tool. For a successful lookup or full-text request, it can also hold the normalized PMID, PMCID or DOI supplied as the lookup key when the returned record or the admitted full text’s identity verification confirms that same key. Citation candidates, numbers found through other identifiers, search results and failed responses supply no paper numbers to the log. Failed calls also keep fixed error and source categories, a status class when available, and schema-declared argument presence, word counts and option values, with numeric values restricted to allowlisted search filters. For method-audit/full-text and Gemini run refusals, or a server output-schema failure, the existing shape object may include one allowlisted, fixed server failure reason (such as an unread document or a source mismatch). It contains no identifiers, error prose, or supplied field values. A signed-in account's **Keep my failed searches** setting may allow screened words from a search attempted with an allowlisted provider. The screen removes email addresses, phone numbers, links and similar details, but it can miss identifiers. Retained search words can still include names because the screen does not remove them. Validation, authorization and privacy refusals keep shape only. The preference is a nullable boolean on the existing research account. The database uses the account key to read and lock the preference row in the same transaction as the log insert. The key is absent from error-log rows. The log carries no headers, tokens, URLs, raw errors, tool results, answers or source text.

A sign-in refusal or reconnect challenge records one fixed reason. The values are absent, expired, wrong_audience, wrong_issuer, not_a_signed_token, bad_signature, client_not_allowed, subject_not_allowed, invalid_claims, unverifiable and scope_missing. The expired reason includes a token that expires between transport acceptance and the tool's check. The scope_missing reason covers a tool's insufficient_scope refusal after transport acceptance. The row records whether a reconnect challenge was included through the presence of its fixed code, invalid_token or insufficient_scope. A JWT with a verified signature may also record whether it had expired, the elapsed whole minutes if expired, and two booleans for whether research:use and offline_access were present. A missing expiration claim has no expiry fact. The row keeps no bearer, other token or claim values, subject, client ID, account key, IP address, transport address or header. The reader groups by UTC day, route, tool, kind, source, app, outcome, reason, challenge, and the three yes/no facts. It summarizes whole minutes past expiry with the smallest, median and largest in each group and shows exact minutes on the individual entries. The offline_access boolean does not show whether the client got a refresh token. A sign-in refusal on a cached Gemini final-check call is counted as auth_gate with an empty argument shape.

The research-access role inserts and expires rows in the unlogged PostgreSQL table `research_error_log`. The coordinator runs on the owner's computer and connects to AskRigor's server as root (owner answer 533 2b). The root-owned command accepts a UTC date window, uses a dedicated read-only maintainer login and keeps its password root-only. The command is a convenience, not an access limit for root. Owner answer 533 1a keeps the retained search words visible to the login. The coordinator disclosure and addition of Anthropic to the provider list are approved in owner answer 537 2a (18 December 2026), and the three server-only deletion clarifications below in owner answer 539 1a (18 December 2026). The login, the command and the weekly counts were released on 18 December 2026, and the page words went live that day (`docs/audits/2026-12-18-owner-answer-537a-production-release.md`).

Only AskRigor's maintainers, and the coordinator sessions described next, can read the error log, only to find and fix faults, and AskRigor deletes each entry from its server within 30 days.

AskRigor’s owner uses Claude, an AI model from Anthropic, in coordinator sessions to find and fix faults. The read-only maintainer login shows those sessions the error log’s entries, which can include people’s search words. These enter Claude’s model context, and Anthropic processes them under its own [privacy terms](https://www.anthropic.com/legal/privacy). Those sessions also run with full access to AskRigor’s server, so other data kept there, such as the full call log and research record of an account that has them on, can enter Claude’s model context when a fault needs it. The coordinator’s session transcripts stay on the owner’s computer and are not deleted automatically, so what a session read can stay there after the server’s copy is deleted.

The page's deletion-request paragraph ends: “every entry is deleted from the server within 30 days anyway.”

The hourly call-record sweep expires server rows within 30 days, with a sweep at startup. It does not delete the coordinator’s local session transcripts or data held by Anthropic, whose retention is governed by its own privacy terms. Logical backups exclude the table's data, and physical backups exclude unlogged row contents. See the production runbook for deployment and rollback checks.

The coordinator date-window command omits the sign-in diagnostic fields
(route and sign_in); those details require the interactive terminal reader.

The weekly report holds only counts over the preceding seven days, grouped by UTC day, tool, outcome, kind, source and app. The server keeps the latest report in a root-only file. The coordinator can read that report through the same command and copy the aggregate counts to the daily bug checker's private GitHub input. The weekly query selects no paper identifiers, argument shapes, or search words.

When a person accepts the free-use notice, ticking the notice page's box, which starts unticked, or an explicit yes in chat sets the account preference to true. Accepting without opting in preserves the stored preference. With no saved choice, only development accounts start on; everyone else starts off. The Atlas account page can turn it on or off. The unused general default has been removed in the 26 December source candidate (not a deployment).

## Opt-in full MCP call log (owner decision, 5 December 2026)

Both optional call histories omit reserved follow-up feedback inputs (top-level or inside object/JSON-text later_inputs: `follow_up`, `learn_from_conversation`), malformed text/array or repeated envelopes, and exact echoes of omitted feedback text in saved replies. An oversized collection of private strings omits the reply instead. Exact text matching can also cut a common longer word that happens to match the omitted feedback (for example, not_relevant) from the kept reply copy; the reply sent to the app stays complete. Normal research arguments, nested study follow-up periods, and notes remain subject to existing rules. The projection is before both writers, including refusals, SDK failures and interrupted calls; it does not alter dispatch or wire replies. No schema migration or historical rewrite.

The Atlas account preference is **Keep my full call log**. A saved choice takes priority. With no saved choice it starts on for accounts in ASKRIGOR_DEV_ACCOUNT_KEYS and off for everyone else. This log applies to active research accounts, including a call refused for sign-in when a JWT's verified signature and trusted issuer let AskRigor derive the same account key. A refused bearer with an unverifiable signature or untrusted issuer cannot be used to attribute content to an account. The existing account row stores a nullable choice and when a change of choice or access status last took effect. On an accepted opaque Gemini token the account is known from Gemini's verified link and there are no JWT claim facts.

The private research_full_call_log row holds the account's derived HMAC key, a row number, an optional per-call UUID shared with the private research record, when the tool call was received in UTC, its route, coarse app, known tool name or unknown_tool, outcome, fixed error code when available, elapsed milliseconds, the daily cap used for the row, the sign-in fields described above when available, the tool arguments, and the result text and structured content with its error flag for tools other than YouTube tools. For a YouTube tool the log keeps a marker in place of the whole result, including video details, comments, replies and captions. The log also keeps the receipt, research, target and account-bound conversation fingerprints available for grouping the step. Record-only notes and the raw research ID stay out of diagnostic arguments. For new writes, both stores replace structured YouTube video and channel IDs, addresses, page markers, continuation tokens and YouTube receipts with kind- and version-prefixed HMAC fingerprints, separate for each account, using the existing research identity secret. Earlier full-log rows can still contain original values until deleted or expired under the log’s 30-day retention rule. Legacy SHA-256 continuation markers remain readable. Search words and notes, even when they contain an ID or address, are kept. The raw values remain available to live calls and receipt checks; stored fingerprints cannot be replayed. A transport or RPC error can stand in for the tool result. The server does not copy the transport headers, raw OAuth subject, client ID, or bearer into the row and removes the call's known authentication values from content if it sees them. Arguments and results can still hold private details supplied during research. When the last text block is exactly the JSON copy of structured content, the log stores [same as structuredContent] in its place and keeps the structured content. The combined payload is capped at 256 KiB per row with a visible cut marker, plus the fixed metadata. The per-account UTC day cap is 200 for opted-in accounts outside the developer list and 2,000 for developer accounts. The database bounds the cap to 5,000. The reader marks a capped date before its first displayed row, including a notice when the time window starts after that day's last saved call.

For new calls of either owner-only review tool (`review_research_contribution` or `review_evidence_gap_submissions`), the full log keeps its ordinary call metadata when a row is recorded. From the arguments it keeps only a known action from that tool's input enum, if any (the evidence-gap review has no action input); it keeps no result, error-message text, comment, report, name, source details or other supplied text. This applies even if the call is refused or fails, on every route. The ordinary interrupted-call behavior is unchanged. Older diagnostic rows are not rewritten and expire or are deleted under their existing rules.

The runtime role can append under the account's locked preference and expire rows via database functions. The separate error-log reader group can read a requested account and time window in a terminal. The site, public reports and weekly files never show full rows. This table is unlogged and excluded from logical backups. A startup and hourly sweep keeps rows for at most 30 days. Turning the preference off or revoking the account deletes its full rows in the same transaction and stops new ones for that account. Revoking access also clears a saved on choice and preserves a saved off choice. After accepting research access again, an account without a saved choice uses its default. An ordinary account must opt in again. The ordinary content-free call record and the anonymous error log keep their own retention rules.


## My research record (owner decision, 8 December 2026, draft)

**Whose record.** An active account's saved preference wins. Without one, recording starts on only for accounts in `ASKRIGOR_DEV_ACCOUNT_KEYS`. A free or paid account outside that list must choose it on its own signed-in Atlas account page. Choosing off pauses new writes and keeps the existing record. A separate confirmed action deletes it. The ordinary-account revoke tool offers a download, warns about daily copies retaining deleted steps (normally for up to 14 days, longer after a failed copy), and asks for confirmation before erasing the record, including a paused record. An access change by an older client or a database operator stops recording and preserves the rows unless the person explicitly confirmed erasure in that transaction. Leaving active status clears an ordinary account’s saved on choice. For a developer account, leaving active status stops recording and preserves the record for private readback or explicit deletion. The 30-day diagnostic preference is independent.

**What is written.** Each finished, attributable MCP tool call carries its account key, UTC time, connector route, app, tool, outcome and arguments, with the same structured-input fingerprint rule as the full call log. For a YouTube tool the record keeps a marker and any available error code in place of the result. For other tools it keeps the result with protected structured echoes projected under the same rule. If the app disconnects or the request closes before a reply, the record keeps the arguments under the same rule and the submitted note and marks the reply as undelivered. A tool that finishes later can update that same step under the same rule. The mark describes what the server observed on the HTTP response. If the app stops waiting but leaves the connection open, the server can finish sending the reply without knowing whether the app used it. A call interrupted before its ordinary result was logged may have no separate full-call-log copy. A step that cannot be written uses the same dated failure count. These fields can include private questions, source texts, paper identifiers, receipts and a submitted draft answer. Known sign-in values are scrubbed using the diagnostic log's rules before hashing or storage. The record takes no HTTP headers, raw sign-in subjects, client IDs, bearer tokens or raw conversation identifiers from the transport. AskRigor sees what your app sends in a tool call. When recording is on, your record can include a plain answer your AI registers before the research or a draft it sends in a research note. Either can be saved even if your AI never runs the final check. AskRigor cannot see your AI's own reasoning, the text it writes between calls, or pages it reads with its own browser. ChatGPT and Claude can explicitly send an optional research note with the next call. Its conclusions, stated reasons, outside links and source descriptions are private account research data. A note can contain personal details. Gemini's tool list, with its final check on, offers a note input (`research_note`) on six tools only: `search_pubmed`, `search_europe_pmc`, `acquire_open_full_text`, `continue_open_full_text`, `validate_study_method_audit` and `validate_review_method_audit` (owner answer 499a). Its other tools, and its list with the final check off, do not advertise one. If a Gemini call supplies one anyway, the account record keeps it. The readable section shows a marked excerpt for a note longer than 8,000 characters. Its complete scrubbed text remains in the arguments.

**Owner review is not research.** On every route, new calls of the two owner-only review tools (`review_research_contribution` and `review_evidence_gap_submissions`), all actions included, produce no research-record step, reply guidance or missing-step notice, even for refused, failed or interrupted calls. The daily research-record export therefore contains no new review-call contents. Previously kept review steps and daily copies are not rewritten or erased by this change; they keep their original retention and deletion rules.

**Grouping.** For ChatGPT and Claude, a recording account’s registration returns a signed research ID bound to that account and registration. The app can return it with other steps, including from a new chat after a download. The ID cannot authorize reading, writing or downloading another account’s data. A conversation hint, when supported, is converted to an account-bound keyed digest and used as a fallback. The step has its own event ID. Registration and the final check supply hashes of receipts issued and accepted, plus a short question title and flags for reaching the check and saving findings. Gemini can supply a server-signed research run. For supported receipts, a verified signed research-target digest and a unique registration link can be saved at write time. An ambiguous target or repeated issuer cannot establish a link by itself. Registration dividers keep their own identity in the ungrouped timeline. The terminal can count recorded steps with a supported conversation hint by app for one account and time window. It prints totals without the digest or source content. Research titles and search or paper summaries are derived for display, never used for matching. Where there is no exact link, the account sees a dated ungrouped step. Group information, including whether a check was reached and findings saved, stays private. Its day and counts are private as well.

**Incomplete writes.** The database keeps a pseudonymous account key, UTC day and unique event ID for a missed step. A write the database declines is counted under the same account lock when recording still covers that call. Saving the already-effective preference leaves calls in progress eligible. If the database cannot answer, an empty owner-only file under the persistent research-planner mount can hold the derived account key, time and event ID in its name. A filename suffix can identify a declined write after a successful preference check or a missed late result for an interrupted call. The same event ID makes either failure count once. A saved result clears the notice. If the first save at disconnect failed, a later result without a surviving step leaves the dated failure in place. Creating a new step from that result could restore content that the account holder deleted. It contains no arguments, result, tool name, conversation, subject or bearer. This provisional notice can exist while the account's preference is unknown. On the next account read, startup or hourly replay, PostgreSQL checks the account's eligibility and deletion boundary before counting it, then the file is removed. A slow write that finally succeeds clears a failure for the same event. If both the database and the notice directory are unavailable, only the immediate warning can survive.

**Storage and deletion.** PostgreSQL stores steps and compressed payloads in ordinary logged tables included in database backups. Identical results are shared by hash only within the same account. The record has no daily call cap or diagnostic 256 KiB cut. The one-time migration imports only eligible accounts' surviving diagnostic rows and marks existing cuts. Previously imported steps can still contain original structured YouTube inputs, even after the source diagnostic rows expire. Older saved research steps can keep original values until the steps are deleted; pausing recording does not erase them. New diagnostic cuts keep the stored fragment after the protected fields have been projected. An older cut fragment stays if it contains no protected field names, receipt prefixes or YouTube hosts; otherwise recovery keeps identifiable complete arguments and leaves incomplete values out, never fingerprinting a partial value as if it were whole. The separate migrator-only cleanup was offered, but the owner chose on 28 December 2026 not to run it or count older entries. The command is not a schema migration. If explicitly authorized later, it is restartable from the beginning and preserves step IDs, grouping, consent and erasure boundaries; it also rewrites protected result echoes and removes unreferenced old result rows. A day with a failed write or cut is visible on the account page. The signed-in account can inspect and download one research, download all of its saved steps together, delete one research, or delete all. The whole-account file includes ungrouped steps and lists a shared step only once, in time order. Each private download is one attachable text file. The question, steps, notes and sources come first, followed by the complete data and an integrity check. The account-wide form for deleting Atlas votes, comments and reports has a separate, initially unticked box for the saved record. It states how many researches and ungrouped steps would be erased. Leaving it unticked keeps the record. Turning recording off stops further recording. Removing the last reference removes its stored result. Erasing a step also erases its exact diagnostic copy in the same transaction. New calls share a random event ID between the two stores. At import, an older diagnostic row receives a reserved identifier derived from its row number. The durable step retains its link to the original row, so recycling a diagnostic row number cannot erase a different call. A step that another research still uses keeps its copy until that step is erased. If full logging is on, a diagnostic copy can remain for up to 30 days from the call when AskRigor cannot match it to a saved step. This includes calls for which the research record never saved a step. Turning off the separate full call log deletes that log. Its timings, error codes and sign-in facts can help diagnose a connection even when the research record is on.

The logged `research_full_call_log_erasures` table holds an account key, call UUID and expiry for an erased call while it could still receive a delayed diagnostic write. The writer checks this under the same account lock. Each marker expires 30 days after the original call and is swept hourly. It contains no arguments or results. Diagnostic rows and these markers are excluded from logical backups. The proposed daily private export contains the three record tables, their identity sequence and the pseudonymous key and creation time for each parent account those tables need. The export takes all of these from the same database snapshot. The parent rows restore in an inactive state. The archive includes no other account settings, tokens or sign-in identities. These files can retain a deleted step for up to 14 UTC days when the daily export succeeds. A failed export leaves the last good copy in place until a later success. Daily archives made before or after the change may hold original structured inputs from older steps still in the record. Once a step is deleted, the same daily-export retention window applies; archives are not deleted early. Restore cleans the inactive recovery database with the same projection before access can be restored. Already downloaded files, separate rollback dumps, WAL and snapshots are outside this cleanup. A failed export or an archive older than 26 hours triggers a fixed public maintenance issue for the daily bug checker. Only the fixed issue text leaves the host. The issue reporter has a dedicated Issues credential and records the last reported archive timestamp in separate private state. The archives contain pseudonymous account keys and private research payloads. Separate one-off rollback dumps have their own handling. Reconcile later deletions and consent before restoring any data. The maintainer's dedicated terminal reader can also inspect one account. These rows do not enter public Atlas pages, public findings, standard output logs or model context.

## Planned coverage, review targets and claim matching (owner answer 449, draft)

A coverage plan has client-carried rows and an account/question-bound HMAC; the accompanying receipt carries the
account binding and the target and row digests, not the raw plan's targets or exposure text. No new plan store is
created. The final check processes `research_coverage.results` (including queries, links, draft quotes, reported
counts and reasons), `review_reading_targets` (site, product, count and reasons) and, where the development/trial
experiment applies, `evidence_match` (draft quotations, source ids, fit/layer and chance declarations) in memory.
The new inputs do not themselves write to an account, findings card, proposal, or public Atlas record. Existing
eligible findings-card fields derived through the ordinary finalization path remain governed by the existing
card/privacy rules; none of these declarations independently authorizes persistence or publication. Masked
debugging and ordinary error-log shape/option/count rules are unchanged.

The existing full call log and private research record are important exceptions: on accounts where either is
enabled, the submitted declarations can be retained as part of scrubbed tool arguments, and their resulting notes
and limits as part of the tool result, subject to each store's existing truncation, access, retention and deletion
rules above. This includes external links and quotes carried in final-check calls, not merely their digests. No
new data is sent to a provider by the deterministic final check; a planner call's normal provider processing
continues under its existing rules.

The private Atlas quick-answer comparison record is distinct from those account records. Its local formatter
`scripts/record-atlas-quick-answer.mts` validates stdin and writes the formatted entry to stdout; it does not itself
persist, transmit, or publish anything. The coordinator appends it to the existing restricted quick-answer log:
the public finding id, date, exact problem-only question, complete real baseline answer and its claim comparisons
(including exact matching passages and material decision differences), or unavailable baseline and reason. Keep
identifying/private user details out of the question and record, and never copy the private log into a public
finding, tool output or public repository. It is an internal reviewer trace, not a change to publication authority.

## Off-server locked daily copy (owner decision 501b; built, not installed)

[Owner decision 501b] sends a locked copy of the server's database off it daily. The statements above that there is no automatic off-host backup stay true until the release that installs it: after the owner has set up the storage account, keys and age identity and approved the privacy-page wording, that release changes them before its first copy, and the timers start after the first restore test passes. The runbook's section of the same name has the steps, the proposed privacy-page sentence and an activation step that quotes each of those statements, to be changed in the same release as the privacy page. [Owner decision 508] (12 December 2026) settled five choices: the proposed privacy-page sentence says the storage service normally deletes each copy within 14 days; the service is Backblaze B2 in its EU data centre; the server also sends its own secret files, locked; Gemini's sign-in links stay out of the copy; and the owner can delete a locked copy early with the storage account's master key. The Gemini sign-in row's "the table has no off-host backup" therefore stays true after the release: after a restore every Gemini user signs in once more.

Once a day the server dumps the whole `askrigor_living_evidence` database, accounts, research record, Atlas, proposals, evidence-gap cases and call record included, in one consistent snapshot. It leaves out the table data of the three logs the sections above keep out of logical backups, `research_error_log`, `research_full_call_log` and `research_full_call_log_erasures`, of Gemini's sign-in links, `gemini_oauth_store` ([owner decision 508]), of the 24-hour dossier privacy marks, `dossier_privacy_marks`, and of the private-reader pairing codes and waiting jobs, `dossier_reader_pair` and `dossier_reader_job`, and of the research requests' 24-hour rows, `atlas_research_request_spent` and `atlas_research_request_submissions`. The copy retains `dossier_reader_account`; restore invalidates every recorded reader key hash without removing the account’s enrollment. Main gained 22 tables between 24 and 29 December 2026 (migrations 0052, 0069, 0079 to 0081, 0083 and 0087 to 0089). Their sorting, 20 copied and those two left out, is a proposal of 29 December 2026 that the owner's question about installing the copy confirms or changes. A check of each dump's table of contents fails the run if any of them carries rows, or if the dump holds planner statistics, which could repeat their values (`pg_dump` 18 and later is told to leave statistics out). The dump streams into `age`, encrypted to the public key of an identity the owner keeps offline. The plain dump is never written to disk. The encrypted file, the locked file of the server's secrets described below and a manifest go to a private bucket at Backblaze B2, in its EU data centre. The manifest gives the run time, `pg_dump` version, recipient public keys, the left-out tables, each file's name, size and SHA-256, and how many files the secrets file holds, with no table contents and no secret. Object Lock keeps each copy for at least 11 days, a minimum during which neither the server's key nor the read key can delete it; the owner can delete one early with the storage account's master key ([owner decision 508]). The bucket's lifecycle rule makes a copy due to be hidden 11 days after its upload and due for deletion 1 day after hiding; Backblaze then removes it on its own schedule, without promising how soon, which is why the proposed privacy-page sentence says it normally deletes each copy within 14 days. Data deleted from AskRigor stays in the copies made before its deletion until they are removed: normally 12 to 14 days after their upload, and sooner only if the owner deletes a copy early with the master key. On day 15 after the first copy the owner lists any version still there after it was due, and any older than 14 days. The server's storage key can only add files: it cannot list, read or unlock a copy. Whoever took over the server could still use it to hide copies, upload newer versions under the same names and add fake later runs. Object Lock keeps every version the server wrote for its 11 days, and the restore script can list all versions and restore a named run's own versions. Only the owner holds the separate read key and the identity that unlocks a copy. Database restores run on the owner's trusted computer into a separate, empty throwaway database, never automatically into production. The evidence-gap narratives in the database copy stay encrypted under their runtime key, which travels only in the run's separate locked file of the server's secrets.

With each copy the server also tries to send its own secret files ([owner decision 508]): `/opt/askrigor/runtime.env` and the database password files under `/opt/askrigor/secrets/` that the runbook and its Compose file name, an explicit list. `runtime.env` holds the service's runtime keys and settings, among them the identity HMAC secret that derives account keys, the evidence-gap narrative key, the key that protects Gemini sign-in records, the shared-answers key, and the owner's subject and dev account keys that the sections above name. `tar` archives the listed files straight into `age`, locked to the same public key, and the server uploads the result as one more file of the same run, under the same lock and lifecycle rule. No plain copy of a secret is written anywhere, the server cannot open what it sends, and no secret value goes into a command line, the journal, a stamp, the manifest or the maintenance issue. The backup's own storage keys, the age identity and any TLS private key are never in it. Someone holding both read access to the bucket and the owner's offline identity can open these secrets as well as the database copies; someone who only breaks into the server gains nothing new, since the secrets are already there and its storage key cannot read. If the secrets part of a run fails, that run still uploads its database copy, without the secrets, and files its own maintenance issue. After a secret is changed, the copies made before keep the old value until they are removed. On the owner's trusted computer, the restore script unlocks a run's secrets file into a new directory only the owner can open and prints only the file names; if the unlock fails or is stopped, it removes what it wrote.

On the server, a root-only state directory keeps the time and name of the last completed copy, its manifest, any active size or free-space warning, and the start and exit status of the last run. During a run, staging holds the encrypted file, a fifo (a pipe that stores nothing), the dump's table-of-contents listing, which names its schemas, tables and other objects but holds no rows, the locked file of the server's secrets, and the manifest until its upload. It is emptied after every run that is not killed, and at the start of the next. A failed copy, none within 27 hours, a run whose secrets were not copied (one issue while that lasts), or a copy that first passes half of its 5,000,000,000-byte upload limit or finds less than twice the free space it needs, files the same kind of fixed public maintenance issue as the research-record export, with no run, path, account, size or diagnostic output. The server's journal line for each copy gives its size and how many secret files went with it, or that they were not copied and why. Apart from the listed secret files, files outside PostgreSQL (planner notices, the shared-answers directory, the research-session checkpoints and the Retraction Watch mirror) are not in the copy, nor are the rows of Gemini's sign-in links or the 24-hour dossier privacy marks. PostgreSQL roles are not copied, but their listed passwords are in the secrets file.

[owner decision 501b]: design-decisions/privacy.md#offsite-backup
[owner decision 508]: design-decisions/privacy.md#offsite-backup

## Sense check, read by the person's own AI

The sense check is off by default. `ASKRIGOR_SENSE_CHECK` turns it on for development accounts (`dev`) or for every
active account (`on`); no deployment sets it. The sense-check module makes no model call. Each submission reruns
ordinary finalization, whose own readers run as on any round. The draft review, the second reader and the meaning
judge, each where it is enabled, are tried again when their earlier reading did not complete or is more than an
hour old, and an enabled dossier privacy reader reads a resubmitted dossier before duplicate detection. Each can
be another model call, to the provider that reader already uses and with what it is sent on any round.

**What reaches the server.** Where the check is on for an account, the person's AI can send
`later_inputs.sense_check` with the exact draft at finalization. It holds each reader's findings and verdicts, the
company and optional model name the caller declares, a rubric identifier, and the literal input given to each
reader, which repeats the question and the draft. Preparation or a mismatched second-reader binding returns only
the neutral candidate IDs and already-grounded quotation strings as `second_candidates`, not another copy of
the draft. It consumes no attempt and adds no sense-check history record. A repair resends the previous answer, the entire previous
result, the revised answer and a short writer response to each active finding; `prepare_repair` returns the
packet a repair reader should read. These packets are transient outputs, not new persistent records.

**What the server checks.** In memory, the code checks that each reader input is exactly the input for this draft,
question and rubric; that each quotation occurs exactly once in the draft; that the two readings are declared from
different companies; and, for a repair, the previous answer and result against the history, and the changed span.
Company and model declarations are not authenticated. The results go back to that app in the same response. The
feature adds no draft, question, quotation or reader reply to call records, findings ledgers, dossiers or server
logs; a findings card or research dossier sent in the same call is handled as in any other final-check round.

**What it keeps.** A process-local history holds at most 2,000 records for one hour. Each holds only a digest of
the account, research target and rubric, a random review ID, digests of the reader input and the complete result,
an outcome code, its expiry and whether the one repair has been used. It holds no raw account identifier, target,
question, draft, quotation or reader text. Expiry is swept, a restart loses it, and processes do not share it.
Hashes can still identify known content by comparison; they are not a promise of anonymization.

**Where the draft goes.** AskRigor's instruction asks the person's AI to give the draft and question to a fresh
reader of its own and, for confirmation, to a reader at another company, for example that company's command-line
tool signed in with the person's subscription and no API key. It asks the AI to send them to another company's
command-line tool only where the person has authorized that provider to see these words. That transfer happens
between the person's AI and the other company: AskRigor neither sees nor controls it, and that company's own terms
apply to it. The second reader is not given the first reader's diagnosis or proposed fix.

## No per-account call counts, and ASKRIGOR_OWN_AI_PLANNER dev (draft #650)

**No per-account call counts.** AskRigor's own planning call and its review of a draft no longer count calls per
account, in any mode. The settings `ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS` and
`ASKRIGOR_RESEARCH_REVIEWER_ACCOUNT_DAILY_CALLS` are retired. State files hold the UTC day and shared USD spend,
beneath the same daily caps. A legacy file still loads with its spend; its counts are discarded. For one release the
next write includes an empty `account_calls: {}` field so rollback to the previous strict schema preserves spend.

**ASKRIGOR_OWN_AI_PLANNER.** With `off` (also the result of an unset, misspelt or unknown value), the rows above apply as they say: the paid
planner, meaning judge, reviewer and second reader can make their configured paid calls for development accounts
where enabled. This fallback does not guarantee zero spend. With `trial`, a development
account's own test window chooses who plans its research: its own AI (`own_ai`), or AskRigor's own planning call
(`paid`), which sends what the planning call's row above says. The third, separately authorized trial arm (`ownAiPlanAdditions`) also sends the accepted caller plan to the paid planner for additions, as that row describes. All paid paths remain under the shared caps.
With `dev`, for development accounts only:

- **Planning:** the app that sends the call (or an authenticated local Claude, Codex or Gemini CLI, where that app's
  environment has one) receives the planning rubric and schema, makes the screen and the plan itself, and submits
  `own_ai_plan` with the signed registration receipt. AskRigor checks the plan's structure, its declarations and the
  receipt. The server sends nothing of the question, the quick answer or the plan to Anthropic for it, makes no paid
  model API call for it and does not fall back to one. There is no first look on development accounts, since only
  AskRigor's own planning call makes one.
- **Final AI readings:** a development account's final check leaves the review of the draft, the second reading and the
  meaning judge to the app that sends the call, as a call marked `later_inputs.ai_readings` `"caller"` does (owner
  answer 310a): AskRigor still receives the draft and the declarations for its rule checks and receipts, and sends the
  draft to no model for these readings. In this mode an unmarked check can still pass, but saves no new findings
  card, private card copy or dossier; its receipt signs the existing save-refusal flag (`fs: off`), never a fabricated
  caller declaration, and earlier stored records are unchanged. On the Gemini route the hidden legacy full finalizer keeps the server-side
  readings as configured. The published compact catalog has no plain-answer registration in either version: a
  direct or cached attempt is refused without a receipt or caller planning request. The read-only Gemini final
  check, when published, accepts its slim inputs and does not enter the full finalizer or its three AI readings.
- **Inside the apps:** in ChatGPT or Claude with the plugin, the server cannot reach a command-line AI on the owner's
  laptop. There, "caller-owned readings" means the AI that wrote the draft also reviews it, and AskRigor's own reviewer,
  second reading and meaning judge no longer run on developer accounts.
- **Unchanged:** AskRigor's rule checks, receipts and the published tool list.

### Caller-owned learn-mode history (ASKRIGOR_OWN_AI_PLANNER dev)

With `dev`, learn mode stays available to development accounts, off by default. When the account turns it on,
AskRigor reads that account's newest 20 menu choices and reasons from the research-access store and puts them in the
planning request in the tool result sent to the invoking app, as preference context, not as evidence or as instructions
over the rubric. The app, its chat and its model provider may retain that copy under their own terms. If the account
opted in before caller-owned planning was enabled, its existing history is included automatically on its next
registration in `dev`, without a new opt-in; inspect and the learn-mode menu disclose this use. The exact history is
bound into the signed registration's digest: if it changes before the plan is submitted, the earlier registration no
longer validates, and a new one is needed. While learn mode is off, no history is read or sent. Turning it off deletes
the saved learn-mode history in `research_menu_choices`, not copies already returned to an app, chat or provider.
The full call log and private research record independently keep the registration result, including its history and reasons,
when enabled; both default to on for development accounts. They can also retain the original menu call's reason.
At the signed-in Atlas account, turn off **Keep my full call log** to delete all full-log rows (they expire after
30 days anyway). In **My research record**, turn recording off to stop new writes and use **Delete my entire
research record** to erase the saved steps, including ungrouped ones. Deleting a record step also erases its matched
diagnostic copy; unmatched full-log rows need the separate full-log control or expire after 30 days. Research record
tables are included in database backups; deletion of the live records does not erase backups, downloaded copies,
provider copies or coordinator transcripts. AskRigor sends this history to no model API on the caller-owned path. AskRigor's content-free, account-keyed call record retains the call's metadata
for seven days, including fixed outcome/decision/lane codes where applicable, never the tool result, choices or
reasons. Turning learn mode off does not delete these metadata rows. With `off` or `trial`, learn mode is as the
row "Learn mode" above says.

### Shared planning and review budgets (draft #650)

The planner and reviewer retain the UTC day and shared amount spent or reserved.
They discard legacy daily counters by account when loading state. For one release the next write contains an
empty `account_calls: {}` field for rollback compatibility, not account counters. This also applies to the planner's optional additions. Per-account
authentication, consent, time-limited plan caching and provider quotas are unchanged.

## Account answer preferences (W109, owner answer 474; built for trial, off by default)

Migration 0087: private `account_preferences` table, per verified research account HMAC key, random write revision, fixed terms/length/layout enum values and selected fixed subject/term IDs only (bounded JSON, no free text). No dependency on enrollment, no access or consent write on save, no inferred expertise. The access role reads, inserts, updates and deletes; public/canonical reader and other accounts cannot read through the site. Current catalog reads preserve unchanged IDs and new terms start unticked. The existing research account's check-back number is unchanged in storage; changing it requires active access and compares the displayed previous value. Preferences reach the connected signed-in AI only on the normal active opening result and only when nondefault and the dev switch holds. No new provider transfer by AskRigor or public record field. If the person keeps their full call log or research record, those copies can include these choices; the normal record/diagnostic deletion and retention rules apply separately. Clear deletes the live preferences row with a revision check; it does not clear check-back, logs, the research record, app copies or backups. The ordinary research-record export contains only record tables and minimal parent data, not this settings table; general database backups may retain the row under their own expiry and restoration policy. No new automatic backup, opt-in log or expiry. Revocation or expiry stops delivery, not access to clear. Deleting Atlas votes/comments/reports is not an account erasure. The notice discloses this separately.

An explicit future-answer edit from ChatGPT or Claude first holds the proposed bounded patch, its expected revision, a random one-use confirmation code, the account key and a ten-minute expiry in process memory (at most 512 outstanding proposals; invalid after expiry, pruned on the next edit or lost on restart). Confirmation is checked against that account, the live revision and active access, then the same storage write is read back. No new long-lived record is created by a proposal. As above, a kept diagnostic log or research record may include the ordinary edit calls/results. A different process or expired/replayed code refuses rather than writing. No Gemini edit action.
### Research requests (W114, built off)

The data-backed directory uses separate tables and exact role functions in migration 0088; the existing privacy notice is unchanged while disabled. New proposal, comment and progress text is private, visible to its submitting account and the exact-copy operator reading queue; only operator-approved copies enter public pages, never the Atlas AI lookup. Public authorship is anonymous, vote totals are priority only, progress reports are unverified. The access role stores derived participant keys, body/reference/date, ownership, votes and flags; the review role reads pending copies without keys and can approve exact digests or remove content. The offer ledger keeps an account-derived participant key, exact normalized title and copy digests and offer date; unanswered offers expire after 90 days and are deleted on the next offer or submission anywhere, while submitted offers keep their consumed marker until account erasure, including after withdrawal, to prevent re-submission. The submission ledger counts up to five per day and expired count rows are removed on later offers or submits. The spent receipt digest lasts 24 hours, pruned on later submits; no account or raw receipt in that row. The daily locked copy excludes the data of `atlas_research_request_spent` and `atlas_research_request_submissions`, the tables of those digests and of the count rows (built, not installed; proposed on 29 December 2026). After a restore both are empty: a receipt spent in the 24 hours before the copy could be used once more, and that day's count starts at zero. The directory's other tables are in the copy, so a forgotten or removed contribution stays in the locked copies made before it went until they are removed, normally 12 to 14 days after their upload. The existing opt-in research record and full call log may separately contain the account's own offer or submission. Account-page forget erases contributions, including their ownership keys, and the offer/count rows even if the directory is disabled; proposal removal cascades through discussion and votes. External copies and separately opted-in records remain subject to their own deletion paths. No provider receives new text for review. Privacy notice release copy and settings/grants are in the W114 plan; publish before enabling.

### One research privacy level and conversation learning (W124; development trial, off)

Migration 0063 stores a three-value level under the existing derived research-account key; the default for new and existing rows is Minimal. Migration 0069 stores a separate nullable consent boolean (only true allows learning). An active free-contributor account with a covered notice must explicitly opt in. Paid private, revoked, unknown, missing, or unconfirmed consent cannot contribute. The old-image account writes that change to paid or revoked, or renew a notice after an earlier choice, clear the flag through a row trigger. An earlier yes ends at renewed acceptance in chat and both sign-in routes; a person must opt in again on the account page. Settings compare the previous displayed value and a monotonic per-account choice revision before writing; old-image eligibility changes advance the revision too. Independently chosen full call logs, research records, failed search words, shared answers, findings and Learn Mode for menu choices are unchanged.

In the development trial, only full ChatGPT/Claude final checks can contribute. The caller must submit a fixed gap/effect pair; an explicit off or omission contributes nothing. Minimal permits only category counters (at most 60 pairs); Balanced and Personalized also permit a rule name verified against the live protocol (or no_rule) and a fixed reason code. The AI is instructed to send rule details only after the original answer and a consequential follow-up, and only when the full current names-only directories of both protocols are in the chat; otherwise a category pair alone is complete. The learning-on development account can request the full names-only directory at these levels independently of the relevant-instructions switch; no other selection feature changes. AskRigor validates the closed lists, not whether the AI actually read the directory. These two tables contain no account key, conversation identifier or observation timestamp. They are retained without a set expiry; they cannot be erased by account. Only closed-list values enter these tables. Counters and identical rule details are upserted, not treated as votes or accepted rules. Only the access role can write; the private error-log reader can inspect, not the ordinary library reader. The account key and closed-list values can coexist in database statement parameters; the atomic row lock rechecks consent, mode, notice and level before any insert. Database operational logs, backups and snapshots are governed by their separate retention and controls. No new provider call or automatic rule change. The #838 scrub must already be live in the rollback image; the separate follow-up envelope and its receipt are excluded from opted-in account histories, not ordinary text the AI sends under other fields. Exact non-closed-list echoes may be removed from saved refusals and errors, never from passing answers; fixed categories and live protocol names are not redacted.

Only distinct choices are offered: Balanced when learning can be chosen and Personalized when saved finalized records are available. The stored level does not silently change when a choice is hidden. Personalized additionally permits a private search over recent finalized saved answer steps, only when the person already has a record to search. The topic and selected passages are posted to AskRigor, checked against the current account and level, recomputed for a signed snapshot without new durable storage, and rendered as inert text for manual copying. The AI receives only text the person chooses to paste. No automatic attachment or external query. The public privacy paragraph is static and describes what happens only if the development trial becomes available and the person opts in; it needs no Caddy environment settings. No activation is part of this draft.
## Atlas Traditions metadata (W121; migration 0089)

The primary reviewer can set the tradition labels on an already public, accepted finding with a current reader summary. The table `atlas_tradition_sets` stores its public P and F numbers, canonical version, publication change timestamp, hash of the current public summary/evidence and reading identity (not the reading itself), and one line per section (up to 160 characters) plus the editorial group. It does not store the reader evidence text again, a card reference, contributor, account, provider payload, or a person's details. The reviewer explicitly checks that the new line is public, contains no identifying claim/contact details or withheld text; existing page/contact guards apply on write and public read. The reviewer can replace or clear a set; the revision serializes concurrent edits. Comparison rows hold only two public P numbers, the same binding hashes and a short reviewed comparison line. Stale metadata is inert and can be cleared by the reviewer using its exact stored identity. Erasing a finding’s wording removes its stored label set and comparison lines in the same database transaction; retraction alone does not erase them. The public projection excludes changed bindings, and excludes label text and comparison links when the ordinary finding or reader summary is held, taken off, retracted, superseded, erased or kept for research. The already-gated public catalogue can be retained in one server process for at most ten seconds from the start of its read; its own change signal drops it immediately, while a change in another process can leave the old public catalogue visible for up to ten seconds. A direct finding always rechecks its own binding within its current public snapshot, even when the shared catalogue is warm. A labelled page remains subject to the shared person reading and source checks.

The read-only Atlas role reads these editorial tables within the same ordinary projection snapshot; the review role has only the two bounded inspect/set functions, no direct table write. The label action is primary-reviewer only, not a write for a reader or contributor. No new report form, analytics, cookies or contact collection: the report link uses the existing report route. No live data is included in the implementation or fixtures. Public routes and label/nav display are off by default; both reader pages and the separate Traditions switch must be enabled. No release or setting was changed by this draft.

### W72 — Official warnings declaration
An optional declaration on a new signed findings card (or a reviewer add, replace or remove in the accepted finding's normal version path) records public regulator/product scope, source link, dates, selected paraphrases and the reader/chooser attribution. The existing card digest, GitHub card, Atlas publication and version JSON carry it, not a new table; older records are not rewritten. Only the declaration is shown, never as verified research, and existing removal/erasure and page guards apply. Unreviewed pages cannot be corrected this way: review the finding first, then add the warnings. No warning lookup, additional collection, or provider request is triggered by the declaration.
