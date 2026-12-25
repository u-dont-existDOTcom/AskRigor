# Research-record deletion speed — migration 0082

Base `b3b91cade39b014fc84df1253ffa35458f2a1aba`. The opening sections record the pre-approval scratch plan; the later sections record the approved draft implementation and measurements. Nothing is merged or released; all database measurements use disposable synthetic data.

## Reproduction (PostgreSQL 17.6, disposable local cluster)

All migrations on main through 0078 were applied to an empty database. Only invented data: one target account, one other-account sentinel, 20,000 target steps and distinct result hashes (10,000 in one conversation group, 5,000 in another, 5,000 ungrouped). Test-table autovacuum disabled; ANALYZE on two rows (one per account), followed by bulk insertion; pg_class reported reltuples=2 and relpages=1 for both steps and results. Each deletion was in its own transaction rolled back afterward; statement_timeout=8s. These are local synthetic observations, not claims about production or final implementation.

Actual main `delete_research_record` returned SQLSTATE 57014 (statement timeout) for all, group and ungrouped: 8,002 ms, 8,003 ms and 8,001 ms respectively.

Actual EXPLAIN (COSTS ON) of main's final orphan cleanup, after all or partial steps erased (identical plan shape in both cases):

```text
Delete on research_record_results r  (cost=0.80..16.85 rows=0 width=0)
  ->  Nested Loop Anti Join  (cost=0.80..16.85 rows=1 width=12)
        Join Filter: (s.result_hash = r.result_hash)
        ->  Index Scan using research_record_results_pkey on research_record_results r  (cost=0.40..8.42 rows=1 width=104)
        ->  Index Scan using research_record_steps_result on research_record_steps s  (cost=0.40..8.42 rows=1 width=104)
```

Both index conditions restrict account_key only; each result still joins against the steps selected by account. The actual all-branch step DELETE alone took 173 ms.

## Candidate and actual EXPLAIN

For all, steps and failures are erased under the existing account lock, so erase results directly by account key (no step lookup). Keep the preference, both clock marks and return/confirmation behavior.

```text
Delete on research_record_results  (cost=0.40..8.42 rows=0 width=0)
  ->  Index Scan using research_record_results_pkey on research_record_results  (cost=0.40..8.42 rows=1 width=6)
```

That cleanup alone deleted 20,000 results in 338 ms.

For group/ungrouped keep the existing belonging logic and then subtract the set of result hashes used by remaining steps of this account from all result hashes of this account, once. Proposed predicate (prototype only):

```sql
DELETE FROM living_evidence.research_record_results r
WHERE account_key = p_key::char(64)
  AND result_hash = ANY(ARRAY(
    SELECT result_hash FROM living_evidence.research_record_results
      WHERE account_key = p_key::char(64)
    EXCEPT
    SELECT result_hash FROM living_evidence.research_record_steps
      WHERE account_key = p_key::char(64)
  ));
```

This slightly differs from using only deleted-step RETURNING hashes: the old function sweeps any pre-existing orphan result too, including a group deletion with zero exclusive steps. Set subtraction of the full account preserves that behavior while still retaining shared results and never reading or deleting another account's rows. The array explicitly makes the difference once; check the plan and scaling on the requested fixtures. Actual EXPLAIN, trimmed only to omit the synthetic account literal and repeated index conditions:

```text
Delete on research_record_results r  (cost=17.27..64.98 rows=0 width=0)
  InitPlan 1
    ->  HashSetOp Except  (cost=0.40..16.87 rows=1 width=36)
          ->  Append  (cost=0.40..16.87 rows=2 width=36)
                ->  Subquery Scan on "*SELECT* 1"  (cost=0.40..8.43 rows=1 width=37)
                      ->  Index Only Scan using research_record_results_pkey on research_record_results  (cost=0.40..8.42 rows=1 width=33)
                ->  Subquery Scan on "*SELECT* 2"  (cost=0.40..8.43 rows=1 width=37)
                      ->  Index Only Scan using research_record_steps_result on research_record_steps  (cost=0.40..8.42 rows=1 width=33)
  ->  Index Scan using research_record_results_pkey on research_record_results r  (cost=0.40..48.11 rows=1 width=6)
```

The last index condition includes account_key and result_hash = ANY ((InitPlan 1).col1). Partial cleanup after 10,000 synthetic group step deletions took 171 ms. Prototype transactions using the actual main account lock, all-branch marks, group membership/step DELETE and the two candidate result statements (not a replacement function or migration) measured:

| Mode | Nearly-empty stats | Full stats | Steps/results remaining (target) |
| --- | ---: | ---: | --- |
| all | 629 ms | 536 ms | 0 / 0 |
| group | 726 ms | 539 ms | 10,000 / 10,000 |
| ungrouped | 440 ms | 364 ms | 15,000 / 15,000 |

Other deletion-chain checks, provisional local synthetic measurements:
- Group step deletion main EXPLAIN: `CTE belonging -> Function Scan on research_record_memberships`; `Hash Join (cost=35.93..39.20 rows=1 width=38)` with `HashAggregate` grouping step IDs and bool_and(group_id = target). Actual group/ungrouped step statements: 523/280 ms with nearly-empty statistics, 341/257 ms full statistics.
- Membership function count of 20,000 steps: 300 ms with nearly-empty stats. The preliminary fixture has simple conversation membership and empty receipt arrays; before completion also test shared/verified receipts and measure full plans, including p_expected's list path.
- `purge_research_record_on_change` confirmed non-developer revoke (20,000 steps): 468 ms; direct account-key deletes already avoid the offending anti-join. Measure again with all three stats states and diagnostic copies.
- `expire_research_full_call_log` retention job (20,000 expired diagnostic rows and 20,000 expired markers): 20 ms. Both are time predicates, not result↔step joins. Measure both kept and expired rows with all three stats states. No durable record automatic expiry will be introduced.

## Build only after explicit go
1. Extend the existing real-PostgreSQL contributor-access acceptance, especially `scripts/research-record-large-deletion-acceptance.mts`. Use fresh disposable databases/tables and 20,000 invented steps; disable autovacuum on fixture tables only; exercise three distinct stats states (ANALYZE nearly empty then insert, ANALYZE full, no ANALYZE ever). Keep the existing role, application-route, concurrency, save-lock and retention coverage. Bound each delete with an 8s local statement_timeout, report milliseconds and aim under 5s. Prove the exact new regression fails against the unchanged 0055 function on main first; record failure and EXPLAIN. The preliminary scratch above is evidence, not that formal regression.
2. Migration 0082 only (never edit installed migration hashes). CREATE OR REPLACE delete_research_record with the same signature, SECURITY DEFINER, search_path, grants, p_expected checks, account validation/lock, group membership and diagnostic erasure triggers, both clock updates and return values. Add it to PostgresEvidenceRepository.migrate in sequence. Do not alter planner flags or application/server settings. Assess whether other functions require repair based on measurement, not speculation; signal findings before scope expansion.
3. Compare before/after on small identical fixtures by sorted remaining account/step/result hashes, including shared result hashes across retained and removed steps, cross-account same hash, existing orphans, multigroup steps, ungrouped, malformed/stale p_expected, no-op cases, diagnostic/log erasures, failure rows, preferences and both timestamps. Check confirmed revoke, membership and retention separately with timings; verify lock/concurrent append behavior and no other account affected. Verify new migration idempotence/ACL and exact hosted tests plus complete gates. Push each approved step and comment on the draft. No production, live provider, storage, setting, release or merge.

## Approved build: receipt-bearing baseline (step 1)

The review requires measuring the receipt/registration path before writing 0082. Ran the new reproducible `scripts/research-record-speed-acceptance.mts` on the unchanged migrated PostgreSQL 17.6 functions in separate disposable schemas. Each contains 20,000 distinct 8,316+ byte results, 20,000 steps with one unique receipt and a registration, 10,000 bound steps, two final steps verifying all 20,000 receipts, and 4,000 exact diagnostic copies. Autovacuum is disabled only on synthetic fixture tables; the three catalog states were verified (steps reltuples -1, 1, 20,000 respectively). Rolled back every timed query; local statement timeout 5 seconds.

| Statistics | Memberships | List | Group deletion | All with exact expected groups |
|---|---:|---:|---:|---:|
| Never | 332 ms | 382 ms | 1,172 ms | 1,558 ms |
| Nearly empty | 5,006 ms timeout | 5,002 ms timeout | 5,003 ms timeout | 5,002 ms timeout |
| Full | 5,011 ms timeout | 5,002 ms timeout | 5,002 ms timeout | 5,004 ms timeout |

The second fault is real, including with full statistics. The grouping rewrite is now within the approved migration scope. Preserve the exact memberships, including ambiguity, explicit/bound and cross-research verified receipt cases; compare the small fixture step/group pairs and list output against main before claiming equivalence. No planner setting changes.

## Step 2 — red regression, before migration

The acceptance now asserts all receipt-bearing operations finish within the five-second timeout, and is called by the existing contributor-access PostgreSQL acceptance. Run against unchanged main functions using the standalone `--verify` path, exit 1 (`ERR_ASSERTION`), precisely eight failures: the four nearly-empty measurements (5004, 5001, 5026, 5004 ms) and the four full-statistics measurements (5001, 5002, 5004, 5003 ms). Never analyzed passed. No migration changed before this evidence.

## Step 3 — migration 0082, green regression

The first candidate fixed membership and list queries (328–455 ms), but the two nearly-empty deletion queries still timed out. EXPLAIN ANALYZE of the all-step DELETE isolated 14,215 ms in the existing per-step diagnostic trigger (20,000 calls), versus 57 ms for the DELETE node itself and 248 ms for the self-FK. Its UUID DELETE used the account/time index and filtered call_id, removing 4,000 rows by filter in a probe for an absent call. The final migration preserves the trigger and its exact UUID/legacy and erasure marker logic; the UUID predicate uses an expression index on the account text and call ID, which cannot use the competing account/time index. bpchar-to-text strips only the trailing padding already ignored by bpchar equality. The original unique writer index remains. No planner option is changed.

The receipt-bearing regression now passes under 0082:

| Statistics | Memberships | List | Group deletion | All with exact expected groups |
|---|---:|---:|---:|---:|
| Never | 382 ms | 457 ms | 976 ms | 1,545 ms |
| Nearly empty | 390 ms | 428 ms | 1,078 ms | 1,565 ms |
| Full | 375 ms | 463 ms | 1,358 ms | 1,895 ms |

Membership associations are resolved by windows over keyed receipt, bound-ID, draft and final events, not stale-estimate joins between materialized CTEs. The actual deletion signature, access rights, account lock, confirmation and marks remain unchanged. All deletes results directly by account; partial deletes use the whole-account set difference. Exact semantic comparison and two-size measurement follow in separate commits.

## Step 4 — exact semantic comparison with today's functions

Run `node --import tsx scripts/research-record-speed-acceptance.mts --compare` against disposable PostgreSQL. The test loads the original 0055 membership, deletion and diagnostic-trigger bodies verbatim into a rolled-back transaction; it compares those to the installed 0082 bodies on the same records. The small record has 20 primary-account steps, 23 membership pairs across five groups (including four ungrouped), distinct and ambiguous receipts, explicit versus bound precedence, Gemini, conversation fallback, a final without a hint, cross-research verified receipts and a saved finding verifying another final. It also holds a result shared by remaining and removed steps, an old orphan, failure notices, and another account with the same result hash and diagnostic UUID.

All nine trials match exactly: confirmed all (reverse-order expected groups), confirmed group, ungrouped, nonexistent group with old orphan sweep, nonexistent confirmed group, stale confirmation, malformed confirmation, invalid group, invalid key. Before/after snapshots include step IDs and result hashes, membership pairs and list JSON, diagnostic IDs and erasure expiries, failure rows, preferences and whether each clock mark is set. The group trial explicitly retains the shared step and result; the no-op sweeps only the old orphan; all deletes retire all target rows and keep the other account. Function catalog rights/security/configuration match; reapplying 0082 preserves them. Existing lock/route/role/retention tests remain in the contributor-access acceptance. All trials passed locally.


## Step 5 — two-size deletion and plan acceptance

Disposable PostgreSQL 17.6, receipts/registrations/verified receipt arrays and results of at least 8,316 bytes, same three catalog states (confirmed -1, 1, N rows). Each timed deletion rolls back; setup, verification and rollback are excluded. The acceptance asserts actual remaining steps/results/copies and erasure markers, flags, confirmation cleanup and retention. For ungrouped, remove grouping hints from the second half before timing, leaving the first final's own verified receipts intact. Revocation uses the existing transaction-local confirmation; retention separately seeds N diagnostic rows and markers with half expired. No live setting or server is used.

All 48 timed operations passed:

| Deletion | Never 20k | Never 40k | Nearly empty 20k | Nearly empty 40k | Full 20k | Full 40k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 1,059 ms | 2,951 ms | 957 ms | 2,259 ms | 1,400 ms | 2,455 ms |
| all-confirmed | 1,605 ms | 2,874 ms | 1,445 ms | 3,653 ms | 1,832 ms | 3,604 ms |
| group | 1,048 ms | 2,339 ms | 1,084 ms | 2,452 ms | 1,317 ms | 2,566 ms |
| group-confirmed | 1,561 ms | 3,767 ms | 1,912 ms | 4,084 ms | 1,619 ms | 3,436 ms |
| ungrouped | 848 ms | 1,522 ms | 983 ms | 1,878 ms | 922 ms | 1,940 ms |
| ungrouped-confirmed | 1,266 ms | 2,488 ms | 1,253 ms | 3,164 ms | 1,328 ms | 2,726 ms |
| confirmed-revoke | 1,134 ms | 2,566 ms | 1,081 ms | 2,552 ms | 1,372 ms | 2,880 ms |
| diagnostic-retention | 14 ms | 34 ms | 12 ms | 44 ms | 13 ms | 26 ms |

Record deletion/revocation ratios range from 1.75× to 2.79×, rather than the old near-quadratic growth. Retention was 12–44 ms in the stale case (3.67× for this very short operation), 14–34 ms never analyzed and 13–26 ms fully analyzed. The ratio gate is 3.5× plus 50 ms fixed scheduling tolerance, with a five-second timeout at 20k and ten seconds at 40k; observed all under 4.1 seconds, including 40k. These are synthetic measurements, not production latency guarantees.

All six actual orphan cleanup EXPLAIN plans use `result_hash = ANY ((InitPlan 1).col1)` in the target primary-key index condition; never-analyzed uses Bitmap Index Scan, both stale and full use Index Scan. The full-statistics EXCEPT inputs may use sequential scans (one pass each), but no plan applies the array as a per-row deletion target filter. The acceptance explicitly checks those two properties. No planner flags were changed.

Local standalone scale command exited zero; workspace typecheck passed. Hosted exact-head acceptance and deterministic verification are the final gate.

## Coordinator's last read-path round (comment 8029469503)

The review of the previous head confirms semantic equivalence and points out the remaining statistics-sensitive reader. Do not modify the deletion or trigger again. In the same unreleased 0082, select the ordered, paginated metadata/IDs before text lookups, never access results for ID-only reads, and retain the exact existing contract. Compare old/new on reproducible random accounts and all store query shapes. Measure the real seven read paths (five requested plus the paged and whole-record timeline variants) at 5k/20k, all three statistics states; print timings against the live 1.5s reference, with a broad five-second safety timeout and a fourfold-size ratio/plan gate rather than a fixed 1.5s failure on shared CI. No new setting or planner option.

### Read round 1 — regression against the accepted deletion-only 0082 head

Using the same PostgreSQL 17.6 synthetic 8 KiB fixture, half the steps belong to one receipt-bearing research and half have no valid grouping hint. The first final verifies its half, and the timeline includes registration dividers. The actual store query projections and metadata/ID/text assertions run; EXPLAIN reads the installed SQL function bodies (not opaque outer Function Scans). Here are the unmodified reader timings, ms; timeout is the test's five-second safety stop (the coordinator independently measured over 60s).

| Read | Never 5k | Never 20k | Nearly-empty 5k | Nearly-empty 20k | Full 5k | Full 20k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| list | 82 | 306 | 87 | 423 | 88 | 390 |
| steps-first-50 | 74 | 331 | 133 | 517 | 75 | 423 |
| exportIds | 80 | 423 | 2432 | 5005 timeout | 79 | 405 |
| ungroupedTimelineIds | 72 | 479 | 1995 | 5004 timeout | 81 | 440 |
| stepsById | 3 | 12 | 6 | 28 | 4 | 12 |
| ungroupedTimelinePage | 71 | 411 | 107 | 627 | 86 | 297 |
| wholeRecordIds | 29 | 126 | 3465 | 5006 timeout | 32 | 102 |

The new regression exited 1 against the unchanged reader. The three large stale ID exports timed out, and ID-only reads accessed the results table even in the faster plans. Stale first-50 plan used an account-only result index condition (50 loops × 8,375 rows = 418,750 result rows); the corresponding 5k whole-record plan processed 12.5 million rows. The regression also detects repeated non-keyed table scans, repeated membership scans, and reads of more result rows than selected text IDs. No runtime function changed in this commit.

### Read round 2 — migration 0082 reader

The reader now combines filtered step metadata and qualifying membership IDs into a single ID-keyed window; this avoids an estimate-dependent membership subplan or join. The chosen IDs/metadata are materialized in the original timestamp/ID order after all time/ID/group predicates, limit and offset. Only the chosen rows get arguments/results through their exact unique keys. The result FK already guarantees a matching result, and the ID-only CASE evaluates neither text subplan. The signature, output columns, sorting, grants and search path are unchanged. No deletion or trigger code was changed.

Green local read regression (ms):

| Read | Never 5k | Never 20k | Nearly-empty 5k | Nearly-empty 20k | Full 5k | Full 20k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| list | 76 | 397 | 103 | 351 | 76 | 312 |
| steps-first-50 | 68 | 457 | 93 | 318 | 67 | 340 |
| exportIds | 72 | 409 | 74 | 334 | 70 | 333 |
| ungroupedTimelineIds | 71 | 405 | 91 | 361 | 69 | 319 |
| stepsById | 3 | 12 | 3 | 15 | 3 | 10 |
| ungroupedTimelinePage | 65 | 400 | 75 | 333 | 75 | 302 |
| wholeRecordIds | 17 | 82 | 16 | 77 | 22 | 85 |

All 42 measurements and actual plan checks pass; maximum 20k read 457 ms, growth 3.33–6.72× across the fourfold size increase (fixed 150 ms tolerance for small samples). The ID-only plans access zero result rows in all six fixtures; first-50 and five-ID batches read exactly 50 and 5 result rows by the account/hash index. Group and timeline membership scans run once; the all-ID batch skips membership. The exact old/new read contract comparison follows.

### Read round 3 — randomized equality, verified old bodies, final plan checks

The reproducible seed `0x7900082` produced 192 invented accounts and 3,133 steps with overlaps, repeated/missing/null receipts, registrations, bound IDs (including another account), tied times, differing apps/flags, final checks, saved findings and shared result hashes. Read the actual 0055 reader and grouping bodies into distinct schema-qualified scratch functions and confirm their installed source and configuration. Compared every column in order for **10,814 calls / 27,429 returned rows**, zero differences: every group and all/ungrouped/unknown groups, steps, offset, from/to, cursor including equal timestamps, export IDs, ungrouped timeline (paged/unpaged), whole-record IDs, stepsById (including duplicated, reordered, unknown, empty and cross-account IDs), and invalid/missing keys. No runtime function added outside 0082.

An earlier comparison harness left replacement declarations unqualified: its admin connection need not inherit the migration connection's search path, so its claim of actually replacing the old bodies was not sufficiently established. Qualify the declarations explicitly and assert the installed scratch bodies differ before each old trial. The corrected nine-case deletion/23-pair membership comparison and ACL/reapplication checks pass; the coordinator had also independently found no differences in the earlier randomized deletion/grouping review. Production deletion and trigger SQL are unchanged.

The final speed acceptance adds the ungrouped page's 51-ID text fetch alongside the five-ID download batch, tests the exact store text projection, asserts the argument and result lookup counts separately using EXPLAIN VERBOSE, and asserts the all/ID batch never computes memberships. All **48** timing/plan cases passed locally:

| Read | Never 5k | Never 20k | Nearly-empty 5k | Nearly-empty 20k | Full 5k | Full 20k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| list | 105 | 313 | 104 | 354 | 82 | 327 |
| steps-first-50 | 115 | 302 | 110 | 356 | 69 | 312 |
| exportIds | 102 | 318 | 105 | 387 | 73 | 325 |
| ungroupedTimelineIds | 104 | 332 | 98 | 341 | 73 | 392 |
| stepsById | 5 | 9 | 6 | 15 | 3 | 16 |
| stepsById-page | 5 | 15 | 7 | 22 | 5 | 25 |
| ungroupedTimelinePage | 123 | 302 | 95 | 346 | 70 | 470 |
| wholeRecordIds | 26 | 85 | 22 | 87 | 16 | 109 |

Read growth 1.80–6.81× with fourfold record size; largest 20k read 470 ms. For text paths the actual plans retrieve exactly 50, 5 or 51 argument and result rows; ID-only paths read no result rows. No repeated non-keyed scan or membership evaluation. Local `--reads`, `--compare-reads`, and corrected `--compare` each exited zero; hosted exact-head checks remain the final gate.

### Read round 4 — generic plan and fixed-size export batch selection

A further direct `EXPLAIN (GENERIC_PLAN TRUE, VERBOSE, FORMAT JSON)` of the read body discovered that the previous candidate had exact argument/result lookups, but in all three statistics states used `($9 IS NULL OR s.id = ANY($9))` as a filter on an account-wide metadata scan. This matters for the store's five-ID export batch repeated across an entire record, not just a single query. Preserve the already-correct read semantics and split candidate selection: the account scan runs only when the ID array is NULL; a non-NULL array is deduplicated (like ANY) and each supplied ID is looked up by the globally unique primary key, with the exact account test still enforced before selecting it. The bpchar-to-text comparison is equivalent for the validated 64-hex account key. No planner settings, no new index, no change to deletion/trigger.

The six generic plans at 5k/20k now show both one-time guards `$9 IS NULL` and `$9 IS NOT NULL`, the latter with `s.id = requested.id` primary-key probes. Both text subplans retain exact keys. The hosted acceptance asserts the mutually exclusive generic-plan guards, the actual explicit-ID metadata row count, selected argument/result rows, ID-only result non-access, and all prior scaling checks.

All 48 read measurements and generic/actual plan checks passed locally; exact metadata counts from all twelve five-ID/51-ID actual plans were 5 and 51 respectively. The randomized 10,814-call/27,429-row comparison reran with no differences. Timings after the split (ms):

| Read | Never 5k | Never 20k | Nearly-empty 5k | Nearly-empty 20k | Full 5k | Full 20k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| list | 88 | 357 | 76 | 521 | 77 | 317 |
| steps-first-50 | 73 | 301 | 85 | 526 | 71 | 303 |
| exportIds | 75 | 323 | 76 | 542 | 68 | 318 |
| ungroupedTimelineIds | 77 | 411 | 74 | 452 | 72 | 314 |
| stepsById | 2 | 2 | 2 | 4 | 2 | 2 |
| stepsById-page | 3 | 3 | 3 | 3 | 3 | 4 |
| ungroupedTimelinePage | 76 | 388 | 71 | 506 | 63 | 303 |
| wholeRecordIds | 16 | 84 | 19 | 107 | 19 | 168 |

Every 20k read was below 542 ms or equal to it. Five-ID and 51-ID batches were 2–4 ms at 20k, essentially fixed with record size. Timings on the shared synthetic executor fluctuate: the largest grouped read ratios were about 7.13× (stale, 76→542 and 71→506 ms), and whole-record IDs 8.84× on a small 19→168 ms sample; both pass the documented 7× plus 150 ms scheduling allowance. These are measured times, not a production latency guarantee. Crucially the generic and actual plans avoid account-size work per explicit-ID batch, and never scan the results table on IDs-only paths.
