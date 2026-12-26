# W130 — request-cost measurement (part 1)
Base: `b9233fa3f8ad6e9655287d23ea1581f3ee3b60db`.

- [x] Hosted profiling only: cold first request, hundredth request, serial 300-request distributions and mixed 1/8/16 concurrency, by route and request.
- [x] Post measured PLAN (decision outstanding); coordinator decision required before any runtime code changes.
- [ ] After agreement: attack design, implement agreed change, pin byte equivalence and isolation, deterministic work-count guard, same-host before/after comparison, design record and hosted verification.

The measurement is deliberately separate from application code. Use invented accounts, synthetic signed tokens, real local HTTP and PostgreSQL where available, no provider calls or live endpoints. Gemini has no inspect tool; label its HRP index separately. State missing or unmeasurable shares rather than assigning them by guess. Do not change limits, switches, deployment, package dependencies or public language.


---

PLAN — W130 Part 1 measured; decision before runtime changes

**Finding:** building the server plus converting schema declarations is the main cost for the equal-case synthetic mix (74.2% of CPU-weighted warm sample attribution on the corrected replay). It is 89–94% in connect/list and standard inspect, 63–65% in the manifest call, 77–78% in standard final check, 53% for Gemini's HRP index and 48% for its final check. Early malformed-JSON refusal builds nothing. This means no general fivefold gain is supported by catalog work alone.

**1. Baseline timing:** hosted run 51919505926, successful; 300 serial requests *per row*, 5,400 requests total, plus 1,080 mixed requests. Fresh server process for each row; first and hundredth are separate measurements. Node 24.18.0, four-core Intel Xeon 6973P-C runner, local PostgreSQL. CPU is Node process CPU (including profiler overhead), not PostgreSQL process CPU. Warm CPU is the mean for requests 101–300. The wall quantiles include the measured request transport and profiling.

| Surface | Request | first / #100 wall ms | median / p95 wall ms | warm Node CPU ms/req |
|---|---|---:|---:|---:|
| chatgpt | connect | 458.2 / 40.1 | 37.8 / 46.1 | 44.5 |
| chatgpt | list | 474.8 / 69.5 | 57.6 / 63.2 | 67.7 |
| chatgpt | small | 510.2 / 61.3 | 58.6 / 65.0 | 70.9 |
| chatgpt | inspect-or-index | 460.9 / 52.9 | 40.3 / 47.4 | 49.0 |
| chatgpt | final | 622.8 / 48.9 | 45.6 / 54.1 | 55.5 |
| chatgpt | refused | 5.4 / 2.5 | 1.9 / 2.1 | 0.6 |
| claude | connect | 452.1 / 39.2 | 39.1 / 45.0 | 46.7 |
| claude | list | 472.5 / 71.5 | 57.3 / 62.3 | 66.7 |
| claude | small | 598.0 / 59.4 | 57.3 / 65.9 | 69.1 |
| claude | inspect-or-index | 459.9 / 49.4 | 39.2 / 44.8 | 46.7 |
| claude | final | 623.5 / 50.9 | 45.7 / 51.2 | 54.2 |
| claude | refused | 4.8 / 2.5 | 1.9 / 2.5 | 0.6 |
| gemini | connect | 134.2 / 46.6 | 42.5 / 49.5 | 49.0 |
| gemini | list | 124.2 / 46.4 | 43.1 / 50.5 | 52.8 |
| gemini | small | 211.3 / 68.2 | 62.3 / 71.1 | 71.8 |
| gemini | inspect-or-index | 260.6 / 80.3 | 77.3 / 90.2 | 89.1 |
| gemini | final | 252.2 / 86.3 | 84.5 / 95.2 | 97.3 |
| gemini | refused | 5.9 / 3.5 | 2.5 / 3.5 | 2.2 |

Unprofiled mixed process throughput (360 requests at each concurrency, equally cycling the 18 cells, synthetic raised-capacity test limiters; no limit change in application):
| In flight | requests/min | median / p95 ms |
|---:|---:|---:|
| 1 | 1296 | 42.8 / 85.0 |
| 8 | 1352 | 325.9 / 671.6 |
| 16 | 1327 | 608.4 / 1463.8 |

**2. Corrected attribution:** hosted run 51920426504, successful, 120 serial requests per cell (2,160 total), same runner model/runtime but a separate hosted machine. The first run's SQL timer missed callback queries and Inspector's first delta included startup; the corrected run counts samples excluding that delta and times both query forms. Do not combine the two runs as a same-machine before/after. Percentages below are exclusive sampled Node stack attribution (not exact instrumentation): order **read / sign-in / DB / server build / schema & catalog conversion / runtime output check / write / tool work or unattributed**. Schema conversion includes input and output declarations and first catalog digest; it does not mean runtime output validation. [n] is active sample count; single refused calls have very small n (especially #100), so their percentages are noisy. Warm = requests 101–120. SQL is summed callback/promise time, may overlap, not a CPU partition. Zero sampled does not prove no work.

| Surface | Request | first profile [n] | #100 profile [n] | warm profile [n] | SQL calls / summed wait ms per warm req |
|---|---|---|---|---|---:|
| chatgpt | connect | 0.1/0.2/0.0/2.9/26.6/0.0/0.0/70.2 [1535] | 0.0/0.8/0.0/13.5/80.5/0.0/0.0/5.3 [133] | 0.0/0.6/0.0/10.4/83.3/0.0/0.3/5.5 [2566] | 0.0 / 0.00 |
| chatgpt | list | 0.0/0.1/0.0/3.5/29.9/0.0/0.1/66.3 [1673] | 0.4/0.4/0.0/7.1/82.7/0.0/0.4/8.9 [225] | 0.1/0.4/0.1/6.4/84.7/0.0/0.4/8.1 [4403] | 0.0 / 0.00 |
| chatgpt | small | 0.1/0.2/0.2/2.8/22.6/0.1/0.1/74.1 [1805] | 0.0/0.5/0.9/7.6/58.3/0.0/0.0/32.7 [211] | 0.0/0.3/0.3/7.2/57.6/0.1/0.2/34.4 [4096] | 1.0 / 0.58 |
| chatgpt | inspect-or-index | 0.0/0.2/0.1/3.1/24.6/0.1/0.1/72.0 [1629] | 0.0/0.6/1.7/7.3/68.0/0.6/0.0/21.9 [178] | 0.0/0.5/1.0/9.9/80.2/0.3/0.2/7.8 [2684] | 3.0 / 1.51 |
| chatgpt | final | 0.0/0.2/0.1/2.3/19.0/0.1/0.1/78.4 [2185] | 0.0/0.0/0.6/10.2/66.7/0.6/0.0/22.0 [177] | 0.0/0.4/0.6/8.0/69.4/0.4/0.2/20.9 [3259] | 2.0 / 1.41 |
| chatgpt | refused | 0.0/21.4/0.0/0.0/0.0/0.0/7.1/71.4 [14] | 0.0/50.0/0.0/0.0/0.0/0.0/25.0/25.0 [4] | 6.9/37.9/0.0/0.0/0.0/0.0/6.9/48.3 [29] | 0.0 / 0.00 |
| claude | connect | 0.0/0.3/0.0/3.0/27.2/0.0/0.1/69.5 [1591] | 0.4/0.4/0.0/8.5/85.0/0.0/0.4/5.4 [260] | 0.0/0.5/0.0/9.8/84.2/0.0/0.2/5.3 [2750] | 0.0 / 0.00 |
| claude | list | 0.0/0.3/0.0/3.2/30.3/0.0/0.1/66.1 [1730] | 0.0/0.0/0.0/5.0/75.3/0.0/0.4/19.3 [259] | 0.1/0.3/0.1/6.3/84.3/0.0/0.4/8.5 [4272] | 0.0 / 0.00 |
| claude | small | 0.0/0.2/0.1/3.2/22.8/0.1/0.1/73.6 [1863] | 0.0/0.5/0.5/8.0/56.3/0.0/0.5/34.3 [213] | 0.0/0.3/0.5/7.4/56.8/0.0/0.2/34.9 [3956] | 1.0 / 0.54 |
| claude | inspect-or-index | 0.1/0.3/0.1/3.6/26.4/0.1/0.1/69.5 [1624] | 0.0/0.0/0.6/7.8/74.4/0.6/0.0/16.7 [180] | 0.0/0.4/0.9/10.0/78.8/0.1/0.5/9.3 [2748] | 3.0 / 1.50 |
| claude | final | 0.0/0.2/0.0/2.1/16.8/0.0/0.1/80.8 [2517] | 0.0/0.0/1.2/9.5/68.5/0.6/0.6/19.6 [168] | 0.0/0.4/0.7/8.3/69.5/0.5/0.2/20.5 [3225] | 2.0 / 1.18 |
| claude | refused | 0.0/23.5/0.0/0.0/0.0/0.0/5.9/70.6 [17] | 0.0/66.7/0.0/0.0/0.0/0.0/33.3/0.0 [3] | 3.6/35.7/0.0/0.0/0.0/0.0/10.7/50.0 [28] | 0.0 / 0.00 |
| gemini | connect | 0.0/0.2/0.6/10.4/74.3/0.0/0.2/14.2 [471] | 0.0/0.6/0.0/9.6/71.7/0.0/0.0/18.1 [166] | 0.1/0.6/0.3/9.2/84.3/0.0/0.1/5.3 [2887] | 2.0 / 0.68 |
| gemini | list | 0.2/0.2/0.5/9.5/75.6/0.0/0.0/14.0 [443] | 0.0/0.6/1.8/8.2/74.1/0.0/0.6/14.7 [170] | 0.0/0.3/0.7/9.2/83.6/0.0/0.3/5.8 [2995] | 2.0 / 0.78 |
| gemini | small | 0.0/0.3/0.6/7.8/46.9/0.1/0.1/44.1 [684] | 0.4/0.4/0.0/6.2/59.1/0.0/0.0/33.8 [225] | 0.0/0.3/0.7/6.5/56.9/0.1/0.2/35.2 [4690] | 3.0 / 1.50 |
| gemini | inspect-or-index | 0.0/0.1/0.4/6.3/41.7/0.3/0.3/50.9 [803] | 0.0/0.4/0.8/6.1/48.1/0.4/0.4/43.9 [264] | 0.0/0.1/0.5/5.7/47.1/0.3/0.3/46.0 [5929] | 3.0 / 2.80 |
| gemini | final | 0.0/0.3/0.4/5.7/40.6/0.0/0.1/53.0 [795] | 0.0/0.0/1.0/4.3/45.7/0.0/0.0/49.0 [302] | 0.0/0.2/0.4/4.9/42.7/0.0/0.3/51.5 [6478] | 2.0 / 0.86 |
| gemini | refused | 5.6/16.7/11.1/0.0/0.0/0.0/0.0/66.7 [18] | 0.0/16.7/0.0/0.0/0.0/0.0/16.7/66.7 [6] | 0.0/17.3/38.5/0.0/0.0/0.0/3.9/40.4 [52] | 2.0 / 0.55 |


Corrected run's process CPU (can exceed wall when more than one thread runs):
| Surface | Request | first / #100 Node CPU ms | warm Node CPU ms/req (replay) |
|---|---|---:|---:|
| chatgpt | connect | 800.9 / 57.2 | 50.3 |
| chatgpt | list | 880.2 / 83.0 | 83.0 |
| chatgpt | small | 1112.3 / 78.8 | 78.4 |
| chatgpt | inspect-or-index | 885.0 / 88.1 | 55.0 |
| chatgpt | final | 1389.5 / 69.1 | 64.9 |
| chatgpt | refused | 7.6 / 1.9 | 0.7 |
| claude | connect | 839.6 / 97.1 | 56.3 |
| claude | list | 914.1 / 119.0 | 81.0 |
| claude | small | 1186.1 / 79.4 | 76.0 |
| claude | inspect-or-index | 899.1 / 90.9 | 56.2 |
| claude | final | 1150.5 / 58.0 | 64.7 |
| claude | refused | 7.4 / 1.9 | 0.7 |
| gemini | connect | 229.6 / 81.6 | 57.8 |
| gemini | list | 220.1 / 85.6 | 59.9 |
| gemini | small | 560.8 / 84.2 | 106.8 |
| gemini | inspect-or-index | 636.3 / 95.8 | 129.6 |
| gemini | final | 621.0 / 118.2 | 135.2 |
| gemini | refused | 7.5 / 3.0 | 1.3 |

Standard inspect returned ACTIVE/ok; all manifest calls ok; Gemini index ok; standard final gave ready_with_limits and Gemini's signed slim final passed. Gemini has no inspect method; its index is not equivalent. All refusals were malformed JSON after valid sign-in, not all refusal classes. Real local SQL account lookups and Gemini opaque access-token/grant lookups ran; no production logging/record stores, external providers or full evidence-heavy final answer. DB CPU itself and production logging overhead remain unmeasured. Profiling overhead and host scheduling mean milliseconds are not a production SLA. The base also builds a second server once for its tool-list-version digest; the standard final-check panel HTML is already cached.

**3. Choices (CPU-side Amdahl estimates, not promises).** Equal case mix, using corrected warm profile CPU weights. Assuming removal of 80% of the indicated sampled cost, not 80% of all CPU:

| Way | Expected mix CPU gain | What could break |
|---|---|---|
| A — **recommended:** reuse only proven immutable, finite-variant schema definitions / published catalog conversion; request-local handlers, validation, server and transport stay. | At 74.2% target: 2.46× if 80% removed; 3.01× if 90%; theoretical ceiling 3.87× even with 100% removed. Some connect/list cases could approach 5×. | Schema drift or runtime/public schema confusion; stale catalog under account/switch change; accidental captured sign-in or options; mutated Zod metadata. Only fixed, bounded, account-independent variants may be cached; reselect each request and bypass unproven shapes. |
| B — make initialize/list use only a prepared catalog/metadata path while retaining SDK transport/admission. | 1.33× across this mix if 80% of their build/conversion removed, no benefit to calls. | Wrong negotiation, request IDs, SSE/JSON, notifications/errors or catalog bytes; bypassing sign-in/refusal rules. Avoid hand-rolled JSON-RPC. |
| C — lazily build/register just the named call operation after existing admission; preserve full catalog for discovery and unknown-method/unsupported requests. | 1.53× across this mix if 80% of call-side build/conversion removed; no discovery gain. | Selected tool disappears or wrong wrapper runs; list version semantics; SDK dispatch, resources, notifications, batch/unknown names, input/output checks. Higher refactor risk; reserve as follow-up if A falls short. |

I reject reusing an entire McpServer/transport or any cache keyed by subject/account/language: handler closures include request-local state, and the protocol server is mutable. A is the smallest broad attack on observed cost. The next change must keep frozen catalogs byte-for-byte, enforce per-request fresh sign-in and account/switch selection, pin full input/output behavior, attack concurrent free/paid/dev identities with differing switches and languages, stale changes, error recovery, bounded cache and work-count guard; use deterministic fixture time/nonce when comparing byte-for-byte. Same-runner baseline/candidate full 300+ each and 1/8/16 mixed throughput, then hosted checks and design record. No limit or setting changes.

**Question for coordinator:** choose A (recommended), B, or C. With A I will first attack and bound the immutable cache, then implement only the accepted design. Runtime code remains exactly b9233fa3f. No merge, release, provider or live request.

Resume: await coordinator selection before any runtime implementation; on approval, attack the chosen design first.
