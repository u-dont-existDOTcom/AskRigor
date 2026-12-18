# Reviewed-study checks — review follow-up

Scope: Claude's #733 review, 18 Dec, comment 7830498260; base 3d17b6bf. One draft, no release or live action. Preserve the dev-only account boundary, exact source receipt, model-declared meaning and advisory-only arithmetic. Do not guess ambiguous numeric forms. No package/tool-list or protocol changes.

- [x] F1: separate location, unsupported form, ambiguous form and ambiguous neighbour skip details.
- [x] F2: interval dash between exact selected limits only.
- [x] F3: mean ± spread syntax, not arbitrary expressions.
- [x] F4: conservative treatment and explicit docs/guidance for grouped numbers, commas, adjoining letters.
- [x] F5: sentence/coverage delimiters, not ratios or partial numeric tokens.
- [x] F6: pooled rates with explicit complete fractions and fixed denominators.
- [x] F7: distinguish one-last-digit gaps without clearing disagreement.
- [x] F8: exact occurrence addressing and verified locations.
- [x] F9: measure real reading-result sizes, no code change.
- [x] F10: distinguish a handle acquired without study checks, with no cursor advance.

Use the review's real requestStudyChecks probe on exact main and each candidate, and pin ordinary and failing forms at the consumer seam. Push/comment each point after focused tests and private-map check; one full local gate with maxWorkers=2/flock at the end. Coordinator reviews; production stays off. UDA live root/index and applicable development, test-budget, durable handoff and isolation patterns activated by AGENTS.md. Lesson disposition follows actual evidence; no new assurance or scientific policy.

### F9 measurement (18 Dec 2026; no product code change)

The first three papers in the previously committed W48 selection, PMC12837986, PMC12788596 and PMC12833218, were replayed from real PMC open-data JATS v1 files (Europe PMC returned HTTP 500; public S3 copies from `https://pmc-oa-opendata.s3.amazonaws.com/PMCID.1/PMCID.1.xml`, PMCID confirmed in each article). SHA-256 of source bytes respectively: `02685f1e97795d5d0366882f8fdcfe6a3c66c200341becbf14125eaf9f21c02b`, `11b980626231ac5f6fddb68dda72589e22588dfc6718502128406950c91fa955`, `fdd6687207ee8136e129c378547a33a30685bc2850c5a3e445e78b244bd511`.

Used the existing table-facts tool-chain test harness (in-memory standard MCP server and client, real acquisition and continuation, provider fetch mocked to the same XML; no live AskRigor or paid call). Compared a table-facts-on trial window (no study-check guidance) to eligible dev mode (same tables plus guidance). Read to the end in both modes and asserted equal block/segment/text/hash sequences. Measured UTF-8 bytes, not token estimates: JSON.stringify of actual CallToolResult (includes structured result plus text copies), structured JSON, and sum of literal text-block bytes. Each mode gave the same page count and cell index availability.

| PMCID | Pages / segments / tables | First result, trial → dev (bytes) | All result JSON, trial → dev (bytes) | First structured / text bytes, trial → dev | Largest continuation JSON (both) | Largest page under route's count (both) |
|---|---:|---:|---:|---:|---:|---:|
| PMC12837986 | 3 / 57 / 2 | 75,826 → 81,031 | 178,937 → 184,142 | 35,971 / 37,607 → 37,706 / 41,077 | 74,410 | 33,935 |
| PMC12788596 | 1 / 19 / 2 | 37,465 → 42,670 | 37,465 → 42,670 | 17,176 / 19,379 → 18,911 / 22,849 | none | 14,854 |
| PMC12833218 | 4 / 64 / 5 | 73,872 → 79,077 | 267,963 → 273,168 | 35,558 / 37,122 → 37,293 / 40,592 | 75,072 | 33,692 |

The final guidance at F8 adds 1,735 UTF-8 bytes to structured content, 3,470 literal text-block bytes, and 5,205 bytes to serialized first/tool-reading total per paper. It is absent from continuations. The 34,000-byte route count is unchanged and not the actual MCP envelope size; the largest observed serialized result is 81,031 bytes. This is three real papers on a local standard surface, not a production latency/token estimate or proof for every paper/client. The temporary measurement harness was removed; this record is the only committed F9 change.

### Review round 1 fix (Claude #735 comment 7835818119)

Same draft at 789d232fb, exact-main comparison 3d17b6bf. These failures share the problem that a separator's shape does not determine a number's meaning; refuse ambiguity or require exact confirmation, not language-specific heuristics. One full gate after scoped red/green replay.

- [x] F2: detached dash touching upper numeral could be its sign; skip, preserve actual dash-paired limits and ordinary signed intervals.
- [x] F5: require explicit per-reference sentence-stop declaration instead of assuming a decimal split is two counts.
- [x] F4: refuse both decimal conventions in a single check.
- [x] F8: distinct refusal when a supplied exact occurrence has an ambiguous numeric boundary; retain exact addressing.

Replay: 42 targeted rows on exact main source (all four imported files byte-compared with git show 3d17b6bf), reviewed head and final candidate. All nine previously non-skipping main controls are byte-identical; 15 targeted rows change from the reviewed head, only the named points and new explicit sentence-stop inputs. The original 56-line coordinator replay retains every previously non-skipping main sentence outcome/arithmetic; only the formerly implicit sentence-stop acceptance changes from the reviewed head. F8 deliberately does not auto-select the only parseable occurrence: explicit occurrence numbers keep their original substring semantics. Final six-file focused gate: 87 passed.

F9 measurement refreshed solely because the necessary review repair changes the guidance text. Replayed the identical three already cached public PMC source XML files (same three SHA-256s above) in the same in-memory MCP harness; no new fetch or paid call, no product change for the measurement. Exact pages/segments/tables and route count remain unchanged. Results are actual UTF-8 serialized CallToolResult bytes, not estimates:

| PMCID | First result, trial → dev | All results, trial → dev | Largest continuation (both) |
|---|---:|---:|---:|
| PMC12837986 | 75,826 → 81,583 | 178,937 → 184,694 | 74,410 |
| PMC12788596 | 37,465 → 43,222 | 37,465 → 43,222 | none |
| PMC12833218 | 73,872 → 79,629 | 267,963 → 273,720 | 75,072 |

Updated guidance adds 1,919 structured bytes, 3,838 literal text-block bytes, and 5,757 serialized first-result bytes per paper, or 552 bytes more than the previous draft. No continuation increase. Largest route count 33,935 unchanged; largest actual MCP result 81,583. The earlier figures above describe the earlier head, not this new one. Temporary measurement harness removed again.
