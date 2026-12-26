## Request cost and frozen declarations

<a id="w130-frozen-request-declarations"></a>

**Share public declaration JSON, not requests.**

Status: draft experiment on the accepted W130 base. Do not use in a release until the same-host comparison and safety checks pass. No request limits, account rules, settings, or wire contracts are changed.

## Boundary and attack

A stateless MCP request makes its own server, transport, handlers, runtime Zod input/output schemas, SDK validation wrappers, and result adapter. It verifies sign-in, looks up account access and account-specific switches, and dispatches just as before. Sharing that server, a registered operation, its callback, a Zod schema, an account or its service, a parsed input, a result, or even a Zod metadata registry would cross the boundary. Zod can lazily write parser internals; freezing a parser is not a safe substitute for recreating it.

The shared data are **only JSON declaration trees** copied from the existing schema conversion, not a parser or any data seen by a parser. The four stage labels are input publication metadata, SDK-facing input declaration JSON, opened output declaration JSON, and the two connector input conversions. The stored tree is recursively frozen. Every consumer gets a structured clone; no SDK, handler, or validator is given the cached reference.

## What selects a shared entry

1. One of five known public catalogs: ordinary ChatGPT (`/mcp`), lean ChatGPT, Claude, Gemini without the slim final check, Gemini with it. These are public declaration modes, not identities.
2. Unversioned (the version-digest build) or the first known, SDK-derived 16-hex-digit catalog version in that catalog's versioned slot. A different version is built as before, without storing it. This matters because three input schemas publish the version text. The existing version computation and version notice are unchanged.
3. One of the 33 enumerated static tool names in `request-declarations.ts`. The two dynamically registered operation names not enumerated there use the original path.
4. One of the four stage labels above.

No key or value contains an account, language, token, headers, trial setting, request content, account switch state, access decision, or handler closure. No unknown catalog, version, name or stage adds an entry. There are at most five catalogs × two slots × 33 names × four stages = 1,320 declarations (most combinations cannot occur). There is no TTL, growth with distinct accounts, or eviction that can be driven by a request. A declaration is stored only after successful conversion and recursive freezing.

## What is read afresh

The HTTP handler still verifies the request and selects the lean surface and Gemini final-check catalog per request, including developer eligibility and relevant-instructions mode. It passes request-local sign-in, running versions and the existing public catalog version to the fresh server. Registration still reads/result-builds result-size declaration metadata, Atlas review availability, sharing, Atlas reports and research-request doors, safety limits, own-AI planner mode and later inputs, the inspect reminder, receipt configuration, and the access guard. Their values are not inputs to the shared conversion. The two surface-dependent connector input declarations distinguish Claude's strict list from the relaxed list; the Gemini runtime output extension is rebuilt, not shared. Account preferences, kind, trials, developer switches, languages, permissions, and settings used by handlers still follow their prior per-call reads. Startup-only configuration and the existing version memo remain startup/version-memo behavior; this change does not turn them into new dynamic settings.

## Evidence and acceptance

The hosted comparison uses the same locked dependencies and identical network-isolated fixture for both revisions on one runner, independent disposable PostgreSQL stores, the same 18 serial cases (300 requests each, first request separately), 360 mixed requests at each of 1/8/16 concurrency, and memory before and after 1,000 mixed requests. The lowest of the three throughput ratios must be at least 1.8; no widening the cache or implementing a second design if it is lower.

The regression test compares all five catalogs against uncached builds, the existing applicable frozen fixtures and exact version strings; it also checks a warm snapshot, the finite cache count, deep immutability, unknown variants, and fresh result-size settings. The comparison fixture interleaves two synthetic accounts, changes developer eligibility and enrollment while the server remains live, checks valid and invalid manifest inputs, account-specific permission and list replies, and compares exact ordered reply-byte digests and SDK validation call counts between arms. The ordinary deterministic and PostgreSQL suites remain required. An earlier result with a different environment is not sufficient to pass the gate.

The comparison workflow is manual-only after this experiment; it is not part of each normal check. The measured head, actual ratios, per-row latencies, memory and validation evidence belong in the draft review record. If the gate or safety evidence fails, keep the draft held and stop; no deployment.
