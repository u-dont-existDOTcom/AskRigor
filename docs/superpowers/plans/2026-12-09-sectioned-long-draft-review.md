# Sectioned review of long drafts

Owner decision 485b adds coverage for drafts above 24,000 UTF-16 units. The final check keeps its six blocking
checks. The runtime adds advice and the caller can collect it before sending the answer.

## Implementation and verification

1. Cut the draft losslessly at its headings, then at paragraph, line, sentence and scalar-safe hard boundaries.
   Give each part the question, target, its own text and position, and the outline of every part.
2. Ask for up to three points per part. Read the opening and the indexed part findings together for whole-answer
   issues and duplicates. For a missing claim, ask the other full parts, or all parts for a whole-answer claim.
   Suppress it only on a positive judgment with a literal, whitespace-normalized quote. Keep the covering indices.
3. Show whole-answer advice first and part advice in draft order. Identify incomplete coverage. Run at most three
   sectioned calls at once, each for at most 60 seconds, within a 240-second overall deadline.
4. Deliver from process memory once, for up to one hour after completion. The preceding signed token identifies an
   interrupted review after a restart. Only a pending review and unchanged verified check inputs qualify for
   collection without advancing a round or stuck count. A genuine revision uses the ordinary check.
5. Reserve USD 1.80 once, charge one account count, and settle received usage at each reply's actual prices. An abrupt
   process exit can leave an outstanding reservation in the day's persisted budget. Measure counts, cost, elapsed
   time and covering indices without logging the draft, prompts, findings or quotes.
6. Exercise the path with fake clients, synthetic papers and drafts, a fake clock and a fresh reviewer instance.
   Verify concurrent admission, expiry, retry, full draft reconstruction across scripts, quote matching, partial
   failure, ordering, signed round state and short-draft compatibility. Run the affected suites, the locked full
   gate on Node 24.18.0, the private-map check and hosted verification.

The production Compose overlay declares one research MCP service and the Dockerfile starts one Node process.
The job and delivery tables belong to that process. Independent replicas would need routing or shared coordination.

## Owner's comparison before release

Import `scripts/sectioned-review-measurement.mts` using the repository's `tsx` runtime. Its `runSectionedReview`
accepts the source, date, a supplied `SectionCall` and a redaction key. The callback receives the exact prompt,
schema, bundle, search allowance and any effort override for each packet. It returns parsed JSON and a search count,
or an unavailable reading. The same module exports the cutter, rubric, part addendum, cross and presence prompts and
schemas, quote check and final ordering function.

The owner runs the earlier answer set and reconstruction on the owner's plan and compares known faults, false alarms
and coverage with the public baseline. The fake-client gate verifies mechanics. The change in false alarms from the
new presence pass awaits that comparison. [Baseline results and limits](../../audits/2026-12-09-long-draft-review-test.md)
