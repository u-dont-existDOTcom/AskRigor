# Fresh-source audit validation and matching-menu live workflow replication — 28 December 2026

**Decision:** Compact audit generation is promising (47.3% lower observed invocation time and 48.6% fewer output tokens in four prospective pairs). Do not silently promote it to default: structural acceptance and numerical semantic correctness are different, and both compact study audits have mislabelled numeric fields. Structured source extraction did not improve weighted final-answer completeness in the two live reruns; keep it optional, not universally required. No production runtime, merge, release, Atlas publication, global settings changes or additional paid inference.

## 1. Prospective audit comparison

[Prespecified plan](../superpowers/plans/2026-12-28-fresh-audits-identical-menu-replication.md). Two genuinely fresh individual studies and two fresh systematic reviews, not the original pilot papers; freeze all four source packets and eight prompts before generation (manifest SHA256 71602a896a4f37762b7e15ba6673ad629210584f9bd8df4688de0d9701c7f47d). Exhausted local actual source acquisition, verified every original block/hash, including lossless splitting/rejoining the R2 long table. Same GPT 6.2 Sol high subscription in each pair, same full source evidence and matching actual schema. Exact revised v2 for individual studies; adapted review-specific compact format (new transfer experiment, review schema has no reported_figures field), same 12 actual review domains. Sequential memory-guarded process, no overlap on owner laptop, no OOM. Counterbalanced within-pair order S1 and R2 ordinary first, R1 and S2 compact first. No rewriting or inference retry of failed audits. Reacquisition retries only after documented provider timeouts; reverified same source before validator. Both formats independently verified by the actual exported Zod schema/preflight and isolated local MCP validators, not emulated validation.

| Case | Source | Complete original blocks | Full source SHA256 |
|---|---|---:|---|
| S1 | PMC6530136 | 52 | 57b4ecb535e3a8d4b223340a8d6ef63bd0be99b22009f03c75ebb4910d8287da |
| R1 | PMC6045928 | 230 | 88a1775011d7a9571acaad3c58c783ce9328d491f9bbd097d5ac63ae92ea8aff |
| S2 | PMC8406733 | 63 | 72957894a213222c05e0df66d503becd41f5a8bee0996b1f213d90758d1e19d3 |
| R2 | PMC8835599 | 143 (146 segments) | de4f8dc5d0b9388e62c567f7bb32ec181ce7867e8b9dc11f08c33a804278620d |

### Timing and structural results

| Case | O seconds | Compact seconds | Reduction | O / C output tokens | Actual MCP structural acceptance O / C |
|---|---:|---:|---:|---|---|
| S1 study | 196.851 | 97.704 | 50.37% | 9400 / 4578 | rejected / accepted |
| R1 review | 154.727 | 72.356 | 53.24% | 7464 / 3335 | accepted / accepted |
| S2 study | 209.232 | 98.368 | 52.99% | 10085 / 4607 | accepted / accepted |
| R2 review | 183.291 | 123.812 | 32.45% | 8895 / 5911 | accepted / accepted |
| Mean / totals | 186.025 | 98.060 | 47.29% | 35844 / 18431 | 3/4 / 4/4 |

Study mean 203.042→98.036s (−51.72%), review mean 169.009→98.084s (−41.97%). All 8 inference invocations completed. Observed generation+successful acquisition/validation total 775.138→422.043s (−45.55%), excludes ordinary R1 and R2 20.732s and 20.482s provider timeouts plus relaunch/cleanup overhead. Acquisition+validation seconds O/C: S1 8.290/13.165, R1 7.794/4.053, S2 4.890/3.703, R2 10.063/8.882. Real MCP validation itself 59–104 ms; schema preflight 5.5–10.5 ms. Compression/alias expansion negligible. Cache imbalance matters: ordinary total 25,984 cached input tokens (S2 only), compact 103,936 (25,984 on every case). S2 matched cached token count and still 53% faster. Treat observed latency as measured, not causal attribution solely to encoding or evidence of production tail latency. Output length ~49% lower.

S1 ordinary failed preflight and actual validator (non-numeric worked-out input), no repair. Both compact individual studies passed structural validators but official figure consistency check internally_inconsistent; S2 ordinary also internally_inconsistent. Review schema has no corresponding numeric consistency field. Actual validators reflect structure/linking, not all scientific truth.

### Frozen blind semantic grading

Separate grader(s) read only fully reconstructed source, anonymized X/Y, frozen rubric and hashes, not model identity, validator status or timing. Grades frozen then mappings unsealed. Full/partial rubric coverage is distinct from correctness of reported figure labels/derived fields. Study 13 domains, review 12, six numerical classes per source.

| Case | Ordinary full domains | Compact full domains | Ordinary numerical full / partial | Compact numerical full / partial | Blind judgment |
|---|---:|---:|---|---|---|
| S1 | 13/13 | 13/13 | 4/2 | 6/0 | Mixed |
| R1 | 12/12 | 12/12 | 6/0 | 6/0 | Tie |
| S2 | 13/13 | 13/13 | 4/2 | 6/0 | Mixed, compact coverage advantage |
| R2 | 10/12 | 9/12 | 2/4 | 5/1 | Compact preferred for evidence breadth, ordinary cleaner source entailment |
| Total | 48/50 | 47/50 | 16/8 | 23/1 | Mixed; no universal semantic superiority |

- S1 compact covers more numerical secondary/null and adherence data, but structured HMF allocation labelled 17 (female count; actual 20) and endpoint difference labelled 68.4 (arm mean; correct computed 15.8). Narrative correct; machine-consumed field wrong. Ordinary one invalid redundant source ID and omitted several useful figures. No critical inference reversal.
- R1 both cover all domains/numerical classes. Compact more precise source boundary, concealment, sensitivity and table checks; ordinary more specific trial exposure and endpoint fingerprint. No consequential unsupported numeric or inference error.
- S2 compact gives more secondary and missingness values; mislabels 2725 as loss by endline while recomputed loss 181 is correct. Ordinary incomplete worked-out field for 2800 and irrelevant operational sentence, but more explicit no-synergy finding and some useful arithmetic. No clinical/design inference reversal.
- R2 compact captures substantially more effect estimates, denominator distinctions, secondary/nulls and repeated cohorts; ordinary cleaner domain framing. Compact wrongly counts participant-selection applicability in Table 2 (40/11/2 vs actual 41/10/2), invents Whitehall naming and 3647 discrepancies, and has ambiguous BC/telomere subgroup values. Both falsely allege a difference in pollution search terms (same lists except capitalization). No critical conclusion-changing error in either. Full numerical coverage 16/24→23/24; weighted 20→23.5/24; full methodological domains 48/50→47/50; weighted 49→48.5/50. These coverage grades do not erase localized incorrect structured fields or unsupported details, and this four-source experiment does not prove statistical noninferiority.

Grade SHA256 S1 843c79487e11837fe224e20efbb893f5bc723c426338850a351489aecbe3aeac; R1 f6bfffad4810c06e72d7484a4a716541b7719925e6ba3bc6ee59d49caf5f7112; S2 d20d4710a837b6826fdd162a3aa20a55c7061ae21ea09a94c9d749de003757ff; R2 19f6e3fbbbacc69779d1c2b6c3b10be0210d8be3974893b4be551133ea531c54. Technical aggregate SHA b0d038110999baaaf4aa18abb494f9afa9d873bfcc6a83ff1b3bfa12e3020f4e. Raw private packets retained.

## 2. Actual live workflow rerun

Same H2 street-lighting and M3 creatine processing-speed questions and pre-existing 10-block keys as previous interrupted [full-workflow pilot](2026-12-28-structured-source-extraction-full-workflow-pilot.md). Keys frozen and withheld from authors. Distinct cloud execution contexts on actual live experimental connector, same inherited model across arms. This is a within-rerun comparison, not directly comparable absolute timing to previous local Codex harness. Actual developer free-contributor access, findings_save off on accepted calls only, no Atlas reuse, contribution, findings card or publication. H2 O first, M3 X first, then counterpart once first terminal. Ordinary baseline actual workflow; structured adds explicit question-linked evidence/claim inventory before drafting and reconciliation. No reuse of first answer or evidence inventory in other arm. This is testing caller-side structured source extraction, NOT a new compact-audit runtime integrated into workflow.

**Menu matching limit:** all four selected all five substantive tasks, same task IDs, kinds and order per paired question. H2 server digest identical (md1~Z3qfH547IBhzdSzgyIF6dw); M3 distinct digests (ordinary md1~7FzweD0pCRv-fv_notbpng, structured md1~YeEY8ZTVAzzWJlb8wC4bZQ). Task labels, proposed source counts and returned time windows were not byte-identical. First menu exact strings were not copied to second before menu call; no dishonest steering or restart. Both honored chosen scope; independently discovered evidence differs. Therefore same choices by substantive task, not a fully controlled identical menu prescription. For a next test send identical frozen menu input before planning (including source counts, urgency, time allocations) and matched evidence scope. Do not interpret latency as isolated causal effect.

| Case / arm | JS elapsed s (inspection to passing check) | Actual finalizer | Attempts | Valid receipts | Accepted audits |
|---|---:|---|---:|---:|---:|
| H2 ordinary | 648.201 | ready_with_limits | 2 | 15 | 1 |
| H2 structured | 919.211 | ready_with_limits | 2 | 17 | 2 |
| M3 ordinary | 774.915 | ready_with_limits | 2 | 20 | 3 |
| M3 structured | 606.623 | ready_with_limits | 1 | 17 | 3 |

H2 structured 41.81% slower; M3 structured 21.72% faster. Combined ordinary 1423.116s vs structured 1525.834s (7.22% slower). Actual checked answers all match passing finalizer payload, all zero remaining blocking next steps, no rejected receipts. Both cases have retrieval/coverage limits and optional diagnostic notes, not clean scientific certification. H2 both named primary journal article full text inaccessible via connector and not source-linked audited; journal preview and working-paper partial connector plus independent public text reading. H2 ordinary validated Welsh review, structured Welsh review and Chile trial; Philadelphia source partially acquired/lead in both. M3 ordinary and structured validated Xu review and EFSA regulatory evidence assessment, plus respectively Chun trial and Gordji sleep deprivation trial. Forum scope differed in realized depth; H2 O 5 threads (1 complete, 4 partial), X 3 read receipts; M3 both 3 threads. No claiming same exact retrieved source set.

### Key completeness, blinded and frozen before mappings

| Case | O full/partial/missing | Structured full/partial/missing | O weighted /10 | Structured weighted /10 |
|---|---|---|---:|---:|
| H2 | 6/4/0 | 6/4/0 | 8 | 8 |
| M3 | 1/8/1 | 2/6/2 | 5 | 5 |
| Total | 7/12/1 | 8/10/2 | 13/20 | 13/20 |

Strict full 35→40% (one more full and one more missing). Weighted full=1 partial=.5 unchanged 65%. H2 structured includes longer-term follow-up and different displacement/municipal evidence; ordinary includes crucial imprecise simple randomized 12% estimate and broader-crime quantitative relevance. Both omit newer ordinary-lighting benefit decay and traffic safety. No serious affirmative key contradiction in H2. M3 structured reconstructs four trials/87 unique participants vs eight dependent rows, but misses key influential baseline imbalance and wrongly claims no between-sex test (reported p=.04). Ordinary broader non-sleep evidence, dose discrepancy, and safety nuance but repeats review classification of all 16 as randomized despite key identifying nonrandomized and uncontrolled trials. Both miss crucial Pires baseline-sensitive contrast and flawed score pool. Neither is complete merely because actual finalizer passes.

M3 grade SHA 8233eb75d37ee6487ad039ccb0ecb278c9c18cc796ad0800b43d1e67eac5b13a, H2 55fe6fa5ae289887c679da5e42343d8feac254d9f5a85366c75bbff5c53846a9. Both independently matched frozen key & packet hashes; U=structured/V=ordinary after grade freeze. Exact checked draft SHA (no extra newline) H2 O 92082dbf5529af2b788b04b0eb7d4582a4f6821171b5b7a6cbbc5d1fb748b740, X cce00a65207e955662395f45b271bd69480e268ce6c0cbbaf040069e24905e1f; M3 O 491106a997ec06475f34adae5d8c397d57fe72c08cf947a34b343b4befa73f5e, X 0a3594d17674d9313976652475e9a354f21bdb7f9f4e9cc103857fcc06a8a73e. Raw workflow artifacts/keys held privately. No sensitive account/research identifiers stored here.

## Next engineering test (not implemented or deployed)

1. Keep compact schema/short output as the promising speed lane; the actual validator takes <0.11s, not the bottleneck.
2. Separate **exact published value** with source block/table row/column, unit, population and timepoint from **derived quantity** with formula and input references; derive fields mechanically, never put an input into an output label. Distinguish label-vs-value mismatch, source discrepancy, legitimate difference in denominator and validator-parser issue. Avoid requiring a long narrative to repeat numbers; deterministic preflight should not silently repair or discard meaning.
3. Narrow second semantic check to flagged/missing values, contradiction anchors, negative/control/harms and counterfactuals; invoke expensive ordinary audit only for unresolved material discrepancy. Assess repair time and error escape rate on new full sources; review-specific schema currently needs prose numeric fidelity checks. Don't promote default without checking important wrong structured fields and paired timings including fallback.
4. Do not make broad structured extraction mandatory after tied completeness and inconsistent latency. Test explicit source/claim coverage of pivotal counterevidence and contradiction resolution rather than a longer inventory. Preserve actual current workflow and optional experimental settings. Enforce identical frozen menus and choice/time budgets prospectively, independently grade held-out keys before unseal, and compare actual finalizer draft completeness with latency and material errors. Use larger source/key sample before concluding noninferiority.
