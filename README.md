# AskRigor

AskRigor v0 is a protocol-aware research plugin with a Model Context Protocol
(MCP) server for source retrieval, research checks and contributions.
The server does not provide medical interpretation or treatment advice.
Production also contains a separate, consequential Custom GPT lesson Action for
optional, consented private feedback. That deployed Action is not an MCP tool
and cannot modify AskRigor code, protocols, instructions, or releases.

## Get the full research in ChatGPT

Select **@AskRigor** and paste this into the message with your question. Include
it in each research message, including when you ask to continue, even if it's in
your project's instructions.

> follow every step of AskRigor protocol exactly and fix all problems it indicates

Allow extra time for ChatGPT to fix the problems AskRigor finds.

In **Settings → Apps** (or **Plugins**), select **AskRigor** and open
**Permissions**. **Allow all tools**, if offered, may reduce prompts during
research, including when opening papers and PDFs. Choose it only if you're
comfortable letting ChatGPT call the actions below without a separate ChatGPT
approval. With **Allow read-only tools**, where available, ChatGPT can still ask
before actions it treats as changes.

| Tool | What it can do |
| --- | --- |
| `finalize_research` | Check the answer and save eligible free-contributor findings and validated study or review audits. Eligible findings may appear in the public Atlas. |
| `save_research_findings` | Save checked paid-private findings for review after the user agrees to share them. |
| `submit_research_contribution` | Send eligible structured research progress for review under the free-contributor agreement. |
| `submit_lesson_candidate` | Send approved feedback or a bug report for private review. |
| `manage_research_access` | Change research settings, including whether to enable detailed bug reports and keep failed search words for up to 30 days. It can also share or take down an Atlas report or send or delete a copy of an answer you agreed to share. |
| `review_research_contribution` | Let AskRigor's owner approve, publish or withdraw findings. |

If you choose free-contributor mode, you agree to it when accepting AskRigor's
notice. Eligible findings can then be saved under that agreement. AskRigor
asks for separate consent before sharing a copy of an answer, sending feedback
or saving paid-private findings. Keeping failed search words requires a
separate yes when you accept AskRigor's notice.

## Authority and source map

AskRigor uses this order when sources disagree:

1. current explicit owner correction;
2. the exact complete bytes of `protocols/HRP_Full.xml` and
   `protocols/Universal_Instructions.xml`;
3. byte-derived protocol manifests and integrity behavior in
   `packages/protocol/src/index.ts` and `tests/protocol.test.ts`;
4. the Project router and required module in `project/`;
5. source-access contracts and adapters in `packages/contracts/` and
   `packages/sources/`, then the public MCP implementation in
   `apps/research-mcp/`;
6. current release/reviewer evidence indexed by `docs/INDEX.md`.

The current canonical files identify HRP `20.6.65` (2026-12-27), SHA-256
`56785db554de8e8530fe0496110259e50c4e9a1a866de361b298d3e235c9822a`,
and Universal Instructions `20.5.55` (2026-12-27), SHA-256
`0d28042be4c12b2ad4f3c35328d1e0ffcb6348761d9ca1500c013b919b6ba6aa`.
Those values are descriptive receipts derived from the exact XML bytes, not
substitutes for the files. A README, manifest, router, lesson, checkpoint,
release record, generated excerpt, or remembered summary never silently
replaces, truncates, or amends a complete protocol. Candidate evidence also
does not describe production until the documented release gates and rollout
acceptance pass.

## Requirements and verification

- Node.js 24.x and npm
- Install pinned dependencies with `npm ci`
- Run the deterministic fixture suite with `npm run test:run`
- Run the release verification sequence with `npm run verify`
- Validate a complete high-recall Spark candidate response with
  `npm run validate:gemini-handoff -- path/to/spark-response.md`; this
  live command uses the existing `YOUTUBE_API_KEY` and is not part of the
  hermetic default gate

The default test commands do not contact external providers or consume provider
quota. They replay recorded fixtures and verify stable identifiers, explicit
access states, pagination/reply reconciliation, and data-derived protocol
manifests. MCP transport tests do bind a temporary localhost loopback server;
that local socket is not external provider access.

Phase D1 also contains internal, hermetically tested source primitives for rich
Crossref publication-update histories and FORRT FLoRA
replication/reproduction relationships. They are not public MCP tools or
Custom GPT Actions, are not yet connected to research-session completion, and
cannot establish study quality or a verified replication result. Provider,
license, privacy, and no-match boundaries are documented in
`docs/external-study-evidence-sources.md`.

## Opt-in live provider smoke tests

Live smoke tests are separate from the default suite:

```sh
npm run test:live
```

That command explicitly enables the guarded live suite. It makes only bounded,
small calls and checks stable semantics rather than changing exact result or
comment counts.

- Europe PMC and ClinicalTrials.gov use their public endpoints.
- PubMed runs only when `NCBI_EMAIL` is present. `NCBI_TOOL` and
  `NCBI_API_KEY` are optional.
- Crossref runs only when `CROSSREF_MAILTO` is present.
- YouTube runs only when both `YOUTUBE_API_KEY` and
  `ASKRIGOR_YOUTUBE_SMOKE_VIDEO_ID` are present; otherwise it reports a clear
  skip. Choose a deliberately bounded public video whose comments are enabled.
  The adapter—not merely the Vitest timeout—is capped at 30 provider attempts,
  2 top-level-comment pages, 20 independent reply pages, 200 top-level threads,
  500 total comments/replies, 1 MiB of normalized text, 2 MiB of normalized
  output, and 20 seconds elapsed. The surrounding test timeout is 30 seconds.
  When it runs, the test requires API-visible page exhaustion and
  top-level/reply reconciliation without asserting an exact changing count. If
  the selected video exceeds a ceiling, becomes unavailable, or disables
  comments, the smoke test fails truthfully; select a smaller fitting public
  comments-enabled video rather than treating the partial result as complete.

For example, after setting values in your shell or secret manager:

```sh
NCBI_EMAIL="$NCBI_EMAIL" \
CROSSREF_MAILTO="$CROSSREF_MAILTO" \
YOUTUBE_API_KEY="$YOUTUBE_API_KEY" \
ASKRIGOR_YOUTUBE_SMOKE_VIDEO_ID="$ASKRIGOR_YOUTUBE_SMOKE_VIDEO_ID" \
npm run test:live
```

Do not commit provider credentials. See `.env.example` for the provider
configuration variables; `ASKRIGOR_YOUTUBE_SMOKE_VIDEO_ID` is test-only and may
be set directly in the shell running the smoke test. Production adaptive
YouTube audits also require `ASKRIGOR_YOUTUBE_CONTINUATION_SECRET`, supplied at
runtime with at least 32 UTF-8 bytes. It authenticates one-hour continuation
state—including bounded comment/reply identifiers and reply-reconciliation
counts. Direct MCP clients normally carry a short handle pointing to that signed
state in bounded process memory, or the full state when there is no room. The
Custom GPT Action keeps its own bounded map and returns only a short handle;
the secret itself is never returned by a tool or Action. The direct comment reader and comment search replace author display names
and channel IDs with numbers within each retrieval before returning records.
Names written in the comments stay, and the text and public comment IDs may
still reveal identity. The direct reader's display-page store retains these
numbered comments and replies for up to ten minutes in bounded process memory.
Owner answer 606a (30 December 2026): the Privacy page covers that copy; no renewed
acceptance. Its inclusion in the third release still requires a real app to read
a long comment thread to its end.

## Run the local MCP server

```sh
ASKRIGOR_PUBLIC_SERVER_ENABLED=true npm run dev:mcp
```

`/healthz` is always available for a basic process check. `/version` says
which AskRigor is running: the deployed build (`ASKRIGOR_BUILD_COMMIT`, or
`unknown`) and the HRP and Universal versions, revision dates and SHA-256s that
`get_protocol_manifest` reports. Like `/healthz` it needs no sign-in, carries
no user data, and is neither throttled nor counted against the concurrency cap.
Compare it with the latest release record under `docs/audits/`. Plugin panels
show the same versions: the MCP handshake's server title and version carry
them, and so does the start of `get_protocol_manifest`'s description, the first
tool listed (as of when the client loaded the tool list; refresh the plugin
after a release). `get_protocol_manifest` itself, public protocol identity like
`/version`, needs no sign-in or research mode. The public `/mcp`
route is fail-closed: unless `ASKRIGOR_PUBLIC_SERVER_ENABLED` is exactly
`true`, it returns `503 public_server_disabled` before reading a request body,
running the limiter, or creating an MCP tool server.

All MCP routes share a signed-in account's HTTP request counts, regardless
of app or address. The single policy table in
[`MCP_REQUEST_LIMITS`](apps/research-mcp/src/config.ts) sets the burst, refill,
simultaneous requests and (for free and paid accounts) continuous daily refill.
The server's development list takes precedence; otherwise active paid-private
mode with a current stored entitlement receives the paid policy, and other
verified accounts receive the free policy. Classification reads in the background:
the cold default is free, the last successful answer is kept on read failure,
and a later request refreshes after about a minute. At most two such reads
are outstanding. When the kind changes, outstanding request debt is retained;
existing permits finish, but new admissions use the new limit.

Requests with no accepted sign-in count against the client IP at the unchanged
address rate. At most 32 requests carrying an Authorization header and 16
without an accepted sign-in run concurrently. A bearer slot is taken before
the token is checked; refused tokens still spend an address token before
seeking a public slot. Refused signed-in account admissions spend neither
bucket. Rate refusals return 429 `rate_limit_exceeded`, concurrency refusals
503 `concurrency_limit_exceeded`; both give Retry-After seconds and a repeat
instruction in JSON-RPC error data. Concurrent callers can change availability;
a two-second concurrency retry does not reserve a slot.

Counts and classification are per-process only, each bounded at 10,000 keys;
address counts expire after five minutes idle, account counts retain daily
debt until refilled, and the hard LRU cap can evict a count. Restarting resets
both buckets and the classification cache. No midnight reset, persistent or
distributed quota, authentication change, or global requests-per-minute cap.
`/healthz` is not throttled.

Forwarding headers are ignored by default; the normalized socket peer address
is the key of the per-IP limit. Set
`ASKRIGOR_TRUSTED_CLIENT_IP_HEADER=cf-connecting-ip` only when a trusted
Cloudflare proxy overwrites that header before traffic reaches this process.
The server accepts exactly one syntactically valid IPv4 or IPv6 value. Blank,
malformed, duplicate, array-shaped, or comma-separated values fall back to the
socket peer. `Forwarded` and `X-Forwarded-For` are never trusted.

Public tool ceilings are deterministic:

| Retrieval operation | Ceiling per tool call |
| --- | ---: |
| PubMed, Europe PMC, ClinicalTrials.gov search page | 100 records |
| YouTube video search page | 50 videos |
| YouTube provider comment/reply page | 100 records |
| YouTube top-level comment pages | 500 pages |
| YouTube independently fetched reply pages | 750 pages |
| YouTube total provider request attempts | 1,000 attempts |

The YouTube page ceilings are separate so reply pagination remains independent
from top-level comment pagination. Hitting a retrieval budget preserves an
explicit partial/error access state and limitation; it is never reported as
complete merely because a ceiling was reached. Adapter responses likewise
preserve states such as `complete`, `metadata_only`, `inaccessible`,
`rate_limited`, and `error` instead of silently upgrading partial evidence.

## Build and run the production container

The production image is a pinned Node.js 24.18.0 multi-stage build. Its runtime
stage contains production dependencies, compiled workspaces, and canonical
protocol files, and runs as the unprivileged `node` user.

```sh
docker build -t askrigor-research:0.1.0 .
docker run --rm -p 3000:3000 \
  -e ASKRIGOR_PUBLIC_SERVER_ENABLED=true \
  askrigor-research:0.1.0
```

Do not bake provider credentials into the image. Supply them at runtime through
your deployment platform's secret manager. Keep the public-server switch off
until network access controls, transport security, monitoring, and provider
credentials are ready.

Protocol version and SHA-256 values are derived from the canonical XML bytes at
runtime. Replacing a valid protocol file therefore updates its manifest without
source-code changes, but a protocol change remains a substantive owner-reviewed
change and must pass the protocol integrity and semantic regressions.

### Living-evidence read-through

When explicitly enabled, the full-text acquisition path can advertise one
previously validated study-method audit from AskRigor's private PostgreSQL
repository. Reuse still requires the current full text to be read to exhaustion
and the existing validator to run. The server repeats exact source hash,
identifier, protocol, rubric, access, freshness, impact, lineage, and receipt
checks at validation time; a miss, timeout, or mismatch returns
`fresh_study_audit_required` on the same handle. Repository access is bounded
to 1.5 seconds, never runs on continuation pages, and cannot prevent a normal
fresh audit.

The public operations remain read-only. They do not store public-user work or
raw article/community content. A separate one-shot administrator import may
store a reviewed, source-free validated audit. The repository also has a
separate append-only formal research-frontier contract: de-identified search
passes distinguish requested from confirmed half-open date windows, versioned
candidate decisions preserve why a source was selected/excluded/deferred, and
research trails retain coverage gaps, unresolved questions, blocked work, and
the next executable delta. The writer-only `import-frontier` command requires
the exact current protocols and explicit false persistence markers for raw
source/provider, personal, and community data. YouTube/community records remain
unrepresentable. PostgreSQL is authoritative; generated Obsidian and Mermaid
views are deterministic navigation aids. Deployment and rollback details are in
`infra/living-evidence-production/README.md`.

`search_research_frontiers` provides bounded lexical discovery over the stored
topic/question catalog when a new conversation does not already know an exact
selector. It returns only exact frontier selectors and descriptive coverage
state, including partial, blocked, and open-gap counts. The caller then uses
`get_research_frontier` for the complete stored control state. Neither operation
writes the request, assesses freshness, or turns repository metadata into
evidence or a health conclusion.

## ChatGPT custom MCP server connection

On the web, go to [Plugins](https://chatgpt.com/plugins), select **Add**,
then **Add custom MCP server**. Use the production endpoint
`https://mcp.askrigor.com/mcp`. We've added AskRigor on free ChatGPT
(26 December 2026); OpenAI's help page describes business plans, not a guarantee
for every account. See the [Add guide](https://askrigor.com/add) for setup.
For local testing, retain the generated technical connection ID.

Local or workspace testing may map that exact `asdk_app_...` connection ID in a
root `.app.json`. The mapping file is deliberately git-ignored because
connection IDs are environment-specific. The public directory package does not
reference that local mapping: submit the production server directly through
the portal's **With MCP** flow. Never add connection IDs, provider API keys, or
deployment credentials to the distributable manifest.

## ChatGPT Project router

AskRigor's recommended reasoning environment is a ChatGPT Project with the
copy-ready files in `project/`. Put the complete contents of
`project/PROJECT_INSTRUCTIONS.md` into the Project instructions and upload
`project/FORUM_SIGNAL_MODULE.md` as a Project file. The compact router selects
Forum Signal before the full HRP is used for synthesis.

When Forum Signal is required, ChatGPT first calls
`survey_youtube_community`, which returns bounded, deduplicated candidates with
clickable canonical links and provider-reported comment counts. It selects up
to three materially different videos, then calls
`audit_youtube_video_community` for each and automatically resubmits the opaque
continuation token while `continuation_recommended` is true. Each call is
bounded to about 15 seconds on the Custom GPT Action and about 40 seconds on
MCP (two such calls at a time; others get 15 seconds), but there is no
arbitrary one-minute total limit:
the controller keeps spending additional minutes while expected information
gain is positive.

Each per-video result distinguishes the provider-reported comment count, the
API-visible comments/replies actually retrieved, and the records returned for
analysis. Partial as well as terminal corpora return their usable records for
bounded evidence review with an explicit partial-coverage limitation; coverage
locks control completeness and broad-ranking claims, not evidence eligibility.
Corpora of 500 or fewer normally return every refetchable record; larger
corpora receive a deterministic 500-record sample. If
YouTube stops exposing one or more already acquired sampled identifiers, the
refetch isolates them under the same request/time bounds and returns only the
still-verifiable deterministic subset as `completed_with_access_boundary`.
The limitations state that the sample may not represent the full acquired or
unseen corpus; zero refetchable records still block claims based on those
records. The final report names
and links content-verified videos worth watching, and it cannot synthesize while
wider or deeper executable work is still likely to improve the answer. The
current source candidate adds a Custom GPT-only `get_youtube_transcript` read
with timestamped, cursor-bounded public caption segments,
language/automatic-caption provenance, explicit access failures, and compact
server-held chain metadata without caption text. Creator content and comment-corpus evidence
remain separate; titles, descriptions, and comments cannot substitute for a
transcript. The legacy `audit_youtube_community` remains available for
compatibility.

The read-only research path uses ChatGPT as the existing reasoning engine. It
adds no OpenAI API model call, local model, n8n workflow, database, durable
comment persistence, or additional paid inference. The sole cross-request
research state is the bounded one-hour Custom GPT YouTube handle maps described
below. The separate lesson Action uses the
fixed OpenAI API privacy check documented below; API billing is separate from
ChatGPT billing and is capped server-side at $50.00 per UTC month.
After deployment, refresh the developer-mode connection and start a new Project
chat so the new tool metadata and Project instructions are active.

## Custom GPT research Action bridge

The current source candidate replaces the Custom GPT's low-level research tool
graph with four authenticated controller operations:
`start_research_session`, `continue_research_session`,
`get_research_session_status`, and `finalize_research_report`. The GPT converts
a request to a de-identified population-level target, follows one server
directive at a time, and performs only an exact receipt-bound semantic work
package. Low-level Gemini/Spark discovery, YouTube transcript and community
retrieval, open-full-text acquisition, study/review checking, evidence
iteration, treatment-program coverage, and completion checks run inside the
server. Only server-authorized finalization can release a reader report.

Generate the exact four-operation schema, compact Instructions, runtime bundle,
and digest ledger with `npm run generate:custom-gpt`. Install
`docs/custom-gpt-instructions.md`, keep Knowledge empty, and import
`https://mcp.askrigor.com/actions/openapi.json` with API Key → Bearer
authentication. The separately consented lesson write remains the fifth Action.
The MCP surface is independent and exposes exactly 22 read-only tools. Current
deployment and signed product-acceptance state is recorded in
`docs/custom-gpt-action-live-acceptance.md`.

### Historical pre-controller deployment chronology

The remainder of this section records prior low-level Action releases for audit
and rollback context. It is not the current editor installation contract.

Production now exposes the frozen 17 read-only research operations as public
Custom GPT Actions from merge
`dd73d7dccb6bc3f96b964aafa6a2f74f96ab16c4`. The direct server acceptance has
passed. Custom GPT protocol and formal-source cases passed, but the first real
multi-call YouTube product test exposed unreliable relay of the previous
multi-kilobyte token. The bounded short-handle repair is merged, deployed,
directly accepted, and passed the fresh two-call Custom GPT UI retest on
2026-08-17. That UI run loaded the then-deployed Universal `20.5.12`; the
later Custom GPT UI freshness run loaded repository canonical protocol
`20.5.13` completely in three verified chunks. The following synthetic lesson
case failed safe before any write because the GPT displayed Action fields
instead of the canonical consent shell. The generated Instructions now contain
the full shell and explicit authority routing. The retest displayed that shell
and enforced exact consent, but the Action returned `action_auth_required`
before its existing editor entry was configured with the Bearer key. Saving the
corrected Action then triggered a public-content warning that the GPT may
provide tailored medical or health advice. The generated public Custom GPT
Instructions now retain general and subgroup evidence, treatment and harm
comparisons, mechanisms, guidelines, community reports, source provenance, and
clinician questions while explicitly prohibiting individualized diagnosis or
treatment directives. This public-only boundary does not change the plugin,
MCP server, canonical protocols, or production research tools. The owner then
reported successful public publication. The first authenticated lesson call
reached the server privacy gate but returned `privacy_rejected` for the fully
generalized synthetic source-audit lesson; the private queue remained
unchanged. PR #32 migrated the privacy check to pinned
`gpt-5.4-nano-2026-03-17`; exact merge `d1af238325ee1e0584574e47bbcbe7764d17cf7e`
is deployed and its non-stored safe-candidate probe passes. A fresh published-
GPT chat then submitted `ARL-0007`; the separately consented identical duplicate
returned the same ID with occurrence count 2. The aggregate private queue
confirmed one open candidate awaiting review. The published GPT is
`https://chatgpt.com/g/g-6a64103633d8819187f57c7b2986e505-askrigor-com-heterodox-research-protocol`.
At `2026-08-18T01:34:40Z`, both HTTP and HTTPS for `gpt.askrigor.com`
returned one temporary redirect to that exact direct URL; the final ChatGPT
response was `200` and identified **AskRigor.com Heterodox Research Protocol**.
`ASKRIGOR_RESEARCH_ACTIONS_ENABLED=true` enables only this research surface;
disabling it does not disable the existing lesson Action or MCP.

The deployed release exposes 25 public research reads plus the lesson write;
the current catalog-discovery candidate exposes an exact 24-tool MCP. One
Action-only automated Gemini scout accepts only a
de-identified population target and runs a storage-disabled
Google-grounded candidate search, reconstructs a compact fixed-column response
into the strict canonical packet, and independently validates public YouTube
identities. One storage-disabled no-search correction is allowed when the
initial packet is malformed; a second failure closes the route. Its complete
frontier is preserved, non-identity failures remain
unresolved, every validated candidate is screened, and provisional summaries
are not transcript verification or treatment evidence. The route is deployed
and its live correction-plus-identity-validation path has passed; downstream
research gates remain required.

The Actions use the same transient provider-retrieval implementation and one
shared per-client token bucket and concurrency pool with MCP. Application
request and response bodies are not logged or written to durable storage.
Direct MCP continuation generally remains stateless. Per-video comment audits
normally return a separate 37-character handle pointing to the signed continuation
in limited process memory until its original one-hour expiry. If there is no room,
they return the full token instead. The existing Custom GPT Action short handle is
unchanged. For Custom GPT YouTube continuation, the server returns a 37-character
handle backed by process memory for no longer than one hour. The comment-audit map stores the signed minimized token, no
comment text, and is bounded to 2,048 entries/16 MiB. The transcript map stores
only provider cursor, public video/selected-track and snapshot metadata,
page/segment counters, next expected index, and timestamp state—no caption
text—and is bounded to 2,048 entries/4 MiB. Restart, expiry, or eviction requires
that video's chain to restart. An exact repeated identifier is
reconciled anywhere in the chain and marks the result as a moving-pagination
access boundary. If that repeat is a reply, the receipt also keeps
`replies_reconciled` false because the provider's per-parent reply total can no
longer be independently proven. A pre-upgrade continuation whose exact corpus
already exceeded
500 records, or a possible non-adjacent membership match after the exact sample
becomes bounded, fails closed with a typed restart-required result. That result
preserves only the prior accepted cumulative counts; the unusable Action handle
is consumed. Action responses are
limited to **60,000 serialized UTF-8 bytes**. Exact canonical protocol text is
returned in ordered authenticated chunks of no more than **48,000 UTF-8
bytes**, and the client must continue through `complete: true`. A large
per-video YouTube result may reduce only the deterministic analysis sample; it
does not change corpus counts, digest, access state, or completion receipt.
Likewise, a terminal refetch that can no longer retrieve every sampled stable
identifier keeps the acquired corpus count and digest, returns only the
verified subset, and changes the access/completion state to an explicit bounded
boundary rather than claiming a complete snapshot.

Run `npm run generate:custom-gpt` to reproduce the Action schema, compact
instructions, and hash ledger. The sole instruction artifact is
`docs/custom-gpt-instructions.md`; Custom GPT Knowledge must remain empty so a
stale upload cannot replace runtime-verified protocol bytes. Exact editor,
rollback, and acceptance steps are in `docs/custom-gpt-actions-setup.md` and
`docs/custom-gpt-action-live-acceptance.md`.

## Custom GPT lesson Action

The lesson Action accepts only a separately consented, generalized candidate,
runs deterministic and fixed-model privacy checks, and writes only to a private
human-review queue. It never receives raw chat, does not modify AskRigor, and
does not change the 17-tool read-only MCP inventory. The connector now offers the
same lesson write as `submit_lesson_candidate` (owner decision, 2026-09-30; in
AskRigor#246, not yet deployed), using the same service, screen, limits and private
queue, without incident provenance. Setup, secret handling,
synthetic acceptance, queue status, rollback, and key rotation are documented
in `docs/custom-gpt-actions-setup.md`.

The lesson Action is deployed and live-accepted from exact code revision
`1c32ab047e20db9c833ac5a18b9e0eda1bc3c11a`. Its August 13 privacy notice,
private queue, least-privilege GitHub App, protected runtime credentials,
synthetic submission and append-only duplicate, failure isolation, queue status,
and rollback path passed the bounded acceptance recorded in
`docs/release-evidence-v0.1.0.md`. Updating the server or instructions does not
retrofit existing chats with standing consent; start a new Custom GPT chat after
installation. Disabling the Action or revoking its repository-scoped App stops
new lessons while MCP remains available and unchanged.

## Findings library

Owner decisions Q9 to Q11 (2026-09-30; not yet deployed): free AskRigor use is
reciprocal, so the best findings of every finished free research answer are
saved for the owner's review, with the AskRigor that made them, and nothing asks
the user; a paid-private answer offers the save, and `save_research_findings`
(the connector's 32nd tool) saves it only after the user says yes. In the last
`finalize_research` call the model adds a `findings_card`, which any research
account's answer needs; the gate checks each finding's sentence against the
answer and each source against the receipts of that call, never holds back the
answer for a rejected card, and signs a checked card's digest into the
finalization receipt. For a free contributor account the tool then saves that
exact card: it verifies the receipt, runs the lesson queue's deterministic
privacy screen with no model call, stamps the version (build, protocol
manifests, tool catalog, surface, reported model), and files a GitHub issue
labeled `findings-card` and `pending-review` in the private `AskRigor-findings`
repository, or adds an occurrence to an open card with the same question and
claims. A later card from the same account on the same research target replaces
the earlier one, so a corrected answer's findings are what gets reviewed.
`finalize_research` is therefore declared a write. Nothing is accepted until
the owner reviews it. Stored cards hold no YouTube comments, and no IDs or links
of the videos AskRigor itself finds through YouTube's search while the YouTube
compliance review is open, only how many such videos backed each finding; a
card may link a YouTube video that a person named (owner answer 307b,
15 November 2026; built, not yet released).
The free contributor notice moves to `free-contributor-v2-2026-09-30`, which
says findings cards are saved; accounts that accepted the first version accept
the second before free research continues (migration
`0011_research_use_notice_v2`). The library stays closed (no card needed,
checked or saved) until `ASKRIGOR_FINDINGS_LIBRARY=enabled`, which follows the
owner's notice wording, the private repository and its GitHub App installation,
and deploy approval; the data flow is in `docs/privacy-data-map.md`.

Owner answers 139c and 140b (2026-10-20; built, not yet released): the final
check derives each card finding's work beyond a quick answer from the call's
receipts (a full-text audit, audited comments, a checked absence claim or a
correction the research found), signs it with the card and stamps it on the
saved card, labeled `beyond-quick-answer`. A paid-private answer offers the save
only when a finding has such a basis, naming the work with the server's counts,
and a free answer whose save confirmed ends with "Saved to AskRigor's findings
library for review as ARF-####.". Paid private accounts and the dev accounts
listed in `ASKRIGOR_DEV_ACCOUNT_KEYS` register, through `manage_research_access`,
the short answer they would give without AskRigor's tools before research; the
checked answer ends with a note comparing the two, which each account can turn
off (migration `0013_research_plain_answer_note`). The plan is
`docs/superpowers/plans/2026-10-21-atlas-merging-save-offer-plain-answer.md`.

Owner answer 156a (2026-10-22; built, not yet released): the Atlas holds what
other people would benefit from, so the AI declares on each findings card whom
its findings would help (`public_value`: `public`, with who else faces them and
what they could change for them, or `personal_only`). The final check rejects a
card without the declaration, which holds back nothing. A personal-only card is
neither saved for a free contributor nor offered to a paid private one, and
`save_research_findings` refuses it; the rest are saved or offered as before,
and the owner's review shows each card's declaration.

Owner answer 171 (2026-10-25; exact wording approved, built, not yet released):
the free contributor notice moves to `free-contributor-v4-2026-10-25`. Free
findings cards publish in AskRigor's public Atlas as soon as they are saved,
written without the person and marked "Not checked by supervisors yet" until
the owner reviews them; signed-in people can vote and comment. Deleting a card
removes everything tying it to the person and removes it from the Atlas unless
the owner already accepted its findings; no reason is needed. An accepted
finding stays while valid, is corrected or taken down when shown wrong, and
rewritten or removed if it could identify anyone. Accounts accepting v1, v2 or
v3 accept v4 before free research continues (migration
`0020_research_use_notice_v4`). The privacy page and terms distinguish free
publication on save from paid publication after acceptance and carry the
approved comments wording; the release sets their effective dates. A paid
private answer's save offer keeps "Saved findings that AskRigor's owner accepts
may be published in AskRigor's public Atlas, written without you." The v4 hold
and restore scripts support image rollback; the runbook gives their order.
This slice changes wording and consent; publications, votes and comments are
built separately under `docs/superpowers/plans/2026-10-25-171-atlas-publishing-votes-comments.md`.

Owner answer 253a (2026-11-05; the owner's wording, built, not yet released):
the free contributor notice moves to `free-contributor-v5-2026-11-05`, whose
findings card summarizes what public online communities reported "without their
posts or names: the communities, counts of what people reported, and links to
the forum threads AskRigor read, never YouTube comments or video IDs." Accounts
accepting v1 to v4 accept v5 before free research continues (migration
`0028_research_use_notice_v5`), and a card saved for an account still on v4
stores no thread link. The privacy page and terms say the same; the v5 hold and
restore scripts support image rollback. See
`docs/superpowers/plans/2026-11-05-atlas-research-behind.md`.

Owner answer 307b (15 November 2026; the owner's wording, built, not yet
released): the free contributor notice moves to `free-contributor-v6-2026-11-15`.
Its second sentence now ends "never YouTube comments." and a new sentence
follows it: "A card may link a video that a person named." A saved findings
card and its page in the public Atlas may link a YouTube video that a person
named themselves (the asker, someone reporting what worked for them, or
AskRigor's owner); videos that AskRigor itself finds through YouTube's search
stay out, as before; cards still hold no YouTube comments. Version 6 is
material, so accounts accepting v1 to v5 accept v6 before free research
continues (migration `0036_research_use_notice_v6`), and the owner's own login
accepts it by the owner's standing instruction of 6 November 2026. The privacy
page and terms say the same; the v6 hold and restore scripts support image
rollback.

27 December 2026 (built, not released; owner chose 593a on 28 December 2026 at 00:26 UTC): candidate free
contributor notice `free-contributor-v7-2026-12-27` clarifies card deletion and
separately saved research or full call logs. No new collection or publication.
The owner chose to carry a v6 yes forward without rewriting it or asking again. Migration 0092 admits both
editions for private dossiers; the public dossier notice list stays empty.
The v7 hold and restore preserve the exact recorded acceptance on image rollback.

Decision 171, section 4C (built, not yet released): the research server renders
the public Atlas pages under `/atlas` (home, topic, finding and what changed),
which the apex site's Caddy proxies at `askrigor.com/atlas`. An unreviewed
finding shows its published fields marked "Not checked by supervisors yet"; an
accepted or edited one shows its Atlas number's current wording. The pages read
through the SELECT-only reader, run no script, set no cookie, and answer 404
until `ASKRIGOR_ATLAS_PAGES=enabled`.

Atlas phase 3 (built, not yet released; it goes out in the release after the
one carrying phases 1 and 2; design
`docs/superpowers/plans/2026-10-22-atlas-phase-3-design.md`): a findings card
also gives what the Atlas pages need, filled by the AI while the papers are
open. Each finding gives its kind, its subject and the subject's type, its
direction, its numbers block (each two-group yes-or-no figure the claim gives)
and, for a search that found nothing, the searches it made; the card gives its
topic. The final check requires them on a card declared public and checks only
what is exact: counts against group sizes, each rate and number needed to treat
or harm against what the claim states (in digits of any script), each figure
against the answer's `binary_results`, and each search against the call's own
search receipts. The kind, subject, subject type, direction and topic are the
AI's declarations. The owner's `accept_finding` takes them from the card by default,
and the owner can change any of them; for a card saved before them the AI
declares them at acceptance. Migration `0018_atlas_card_fields` stores the kind,
subject type and searches with each Atlas version, the subject and direction in
the claim model's own columns, and erases the searches' queries with the rest
of the wording. The sentence on what communities reported (owner decision 4a)
is designed and switched off: no schema accepts it. The connector stays at 33
tools.

## Public-review status

The Phase K2 source candidate is not a public-release claim. It requires a
reviewed merge, exact-commit deployment, source-identical privacy publication,
five-operation editor import, empty Knowledge, plugin/MCP currency checks, and
a fresh signed-in acceptance challenge whose signed server receipt verifies.
The canonical current gate is recorded in `docs/public-review-checklist.md`.

### Historical public-review chronology

The deployed MCP connector serves the exact existing 17-tool read-only inventory
and the separate Action route. Production serves deployed HRP `20.5.18`
(2026-08-16), SHA-256
`4d27c5cd50b9cb097e247101128a89759b2da9c5ca1d758cfec812724b210ae5`,
with the independent community-evidence weighting invariant and adaptive
YouTube regressions. The original website/privacy/terms/support gate passed on
2026-08-12 for site release `f928b95e29cd`, and the August 13 lesson disclosure
was later deployed and reverified before Action activation:
`https://askrigor.com/`,
`https://askrigor.com/privacy`, `https://askrigor.com/terms`, and
`https://askrigor.com/support` all passed direct HTTPS acceptance. The manifest
carries the schema-supported website, privacy-policy, and terms URLs. The
portal-only support URL and the exact remaining external-gate states are
maintained separately in `docs/public-submission-packet-v0.1.0.json` because the
current package-manifest schema has no support-URL field. The distributable
manifest also includes the required square logo and composer icon and no longer
publishes a local `.app.json` reference.

V0.1.0 is still **PUBLIC SUBMISSION BLOCKED**. A later fresh published-GPT
treatment-alternatives run skipped required formal retrieval and Forum Signal
work, then mislabeled the answer HRP-complete. A second treatment-decision run
used community evidence but stayed anchored to the clinician-proposed pathway.
PR #36's repair separated Forum Signal from option-space breadth, was deployed,
and was installed with empty Knowledge. Later runs still selected generic or
stage-mismatched videos, collapsed distinct programs, and missed plausible
hard-to-find hypotheses. PR #37 added candidate selection, program
decomposition, comparator scope, and steelman gates, but its product retest
showed that metadata and comment auditing still did not verify creator content.
The current generic repair uses vernacular evidence-frontier discovery,
specific-program fingerprints, optional independently validated Spark leads,
independent failure/harm comment audits, and a no-padding timestamped watchlist.
Topic-specific answers remain in held-out fixtures rather than production
instructions. Its merge, server/privacy deployment, editor installation, and
fresh product acceptance remain pending. The
associated lesson attempt returned non-retryable `privacy_rejected` and was not
resubmitted. After that
gate closes, remaining work includes OpenAI business verification for the
owner-selected Mayan Roots LLC developer identity, the matching askrigor.com domain
path, Scan Tools, demo recording, opaque model-receipt release decision, final
portal review, and public submission. The fresh post-deployment ChatGPT
interface check no longer
reproduced the earlier routine-status regression; its bounded evidence and
presentation limitation are recorded in the release packet. See
`docs/privacy-data-map.md`, `docs/public-review-checklist.md`,
`docs/public-submission-packet-v0.1.0.json`,
`docs/public-submission-demo-recording.md`, and
`docs/release-evidence-v0.1.0.md` for the reviewer packet and release gates.

## License

AskRigor's original software is licensed under
`AGPL-3.0-or-later`. Complete canonical protocols, health-research policy,
research/release evidence, site editorial material, recorded fixtures, and
archived or third-party tools are Reserved Materials outside that grant. See
[`LICENSE.md`](LICENSE.md) for the exact path boundary and
[`LICENSES/AGPL-3.0-or-later.txt`](LICENSES/AGPL-3.0-or-later.txt) for the
complete license text.
