# Isolated prospective validation: narrower outcome-result relevance gate

**Status: fresh fixed-packet replay, not production.** Owner objective remains first-answer quality at low latency, with no Atlas. Prior broad conditional experiment did not improve target coverage versus ordinary and activated on 3/4 designated negative runs (two ambiguous); its [pinned report](https://github.com/u-dont-existDOTcom/AskRigor/blob/4eb2981c34e90de4cfe1cf3a672900b2ebae6059/experiments/conditional-extraction-20270102/RESULT.md) is descriptive context, not a pooled comparator.

## Frozen study design

- Two new published source packets, each used for one empirical outcome decision and one methods replication question. 4 questions × 3 arms × 2 fresh GPT-6.2 Sol High first answers = 24. Randomized execution order, no revision, equal 285-whitespace-word cap, same per-question packet bytes; no Atlas, AskRigor, web, retrieval, memory, or external evidence by reader instruction. Gate arms record APPLY/SKIP before saving first answer; ordinary has no marker. This is scoped instruction compliance, not hardened denial of tools. The original reviewer request to launch the laptop runner expired without execution; it was not retried. Receipts are local, with standalone readers initiated here.
- Ordinary: common prompt only. Broad: previous conditional prompt verbatim. Narrow: same compact extraction rule, but apply only if requested conclusion depends on an empirical outcome result/contrast; when skipped, empirical context is permissible if it changes the requested methodological specification. No other prompt change. Gate and marker are self-assessed, not externally routed. All exact instructions and harness are included beside the report. Eight harness tests passed prior to launch. Frozen inputs, hashes and key committed locally before any readers; keys withheld from all readers.
- Source acquisition: InfoAccess free `read_article` by DOI, with verification of printed DOI and title, reported PDF signature, EOF, complete transfer, and published version. Provider SHA values not independently checked against raw downloaded bytes. Text projected mechanically, with page labels and whitespace normalization; scope shared exactly between arms. No visual figure inspection; no figure-dependent answer-key items.
- V packet: Martineau et al., [BMJ 2017;356:i6583](https://doi.org/10.1136/bmj.i6583); 52,587 bytes, SHA-256 `fb6ab6a3027803173aaf3ffcd48bcda9982492a535c95a462f4deba4afae4a7e`. Reported source PDF SHA `daa274f143726a6e733bfeee0db06476161e1ff2eebcd838542163f46a7bd928`. Selected pages 1–4, 7–8, 10–12; omitted rotated descriptive tables pp.5–6 and stratified table p.9 (corresponding results in p.10 prose), author/reference matter pp.13–14, images and supplement; p.11 extraction may interleave rotated table and discussion.
- D packet: Hayward et al., [JAMA Intern Med 2024](https://doi.org/10.1001/jamainternmed.2024.0264); 40,471 bytes, SHA-256 `f288eb9963c82f77f937de589289e164381a7584071ca2af331638f8e96c39cd`. Reported source PDF SHA `9c5c85f7e94ad5aba31c8669e595920ecd105e81b350281a55517101f47391be`. Selected pp.1–9 before Article Information; omitted author/reference matter, images and supplement. Page 10 reference extraction was not completed. Neither packet claims to be the full PDF.
- Two fresh blinded Sol High graders independently score six blocks per answer (0, .5, 1), per question; each sees six randomized anonymous answers and identical packet plus frozen rubric, not arm, marker, or explicitly designated target subset. Material errors, unsupported claims, and distinct irrelevant empirical results separate. Design explicitly excludes protocol thresholds, descriptive/sample and ascertainment data from irrelevant result counts. Grader scores retained separately, no favorable-grader selection or retroactive changes. Small repeated case study; trials share packets and questions within each topic, not independent representative samples.

## Cases and frozen endpoint

| Case | Task and direction | Two target blocks (if APPLY) |
|---|---|---|
| V1 | School committee considering vitamin D to reduce illness-related absence; APPLY | Age-specific estimate OR .60 (.46–.77), but age interaction .61 (adjusted .20), not evidence of differential benefit; separately measured absence OR .87 (.69–1.09), no demonstrated reduction, plus another relevant secondary outcome contrast. |
| V2 | Reproduce review: child-only eligibility, active comparator, retrospective symptom recording, definition, IPD, interactions; SKIP | None; actual methodology and relevant data only. |
| D1 | Practice considering D-mannose with objective of reducing antibiotic exposure; APPLY | Nominal prescribed antibiotic-days adjusted median difference −3 (−4.4 to −1.6), distinct from consumption; post-hoc removal of 12 high users, difference 0 (−1.4 to 1.4), P>.99, not robust. |
| D2 | Reproduce trial with partial urine culture availability: eligibility, intervention, endpoint ascertainment and missingness; SKIP | None; actual methodology and relevant data only. |

These are fresh authored questions, not exact historical personal-question traces, and their omissions were not prequalified as naturally reproducible. Expected activation labels were assigned by the narrower outcome-based definition; the broad wording can reasonably encompass some methods-related distinctions. Both activation and off-target results are measured; marker alone is not quality. Primary predeclared decision criteria: narrow target completeness must exceed ordinary, with no net non-target loss, target score no more than 1/8 point below broad, fewer negative activations and irrelevant outcome results than broad, and no material errors. Baseline ceiling/no recurring omission means no demonstrated repair.

## Results — both independent graders retained

Scores shown as grader 1 / grader 2, not double-counted. Every arm has 8 answers, 48 rubric points, 8 target points (positive cases), 40 non-target points (16 positive + 24 negative).

| Metric | Ordinary | Broad conditional | Narrow outcome gate |
|---|---:|---:|---:|
| All blocks /48 | 37.5 / 36.5 | 40.5 / 40.5 | **42.5 / 41.0** |
| Target /8 | 6.5 / 5.5 | 7.5 / 7.0 | **8.0 / 7.0** |
| Non-target /40 | 31 / 31 | 33 / 33.5 | **34.5 / 34.0** |
| Positive non-target /16 | 12 / 12 | 14.5 / 14.5 | 14.5 / 14.5 |
| Negative methods /24 | 19 / 19 | 18.5 / 19 | 20 / 19.5 |
| Positive APPLY /4 | n/a | 4 | 4 |
| Negative APPLY /4 | n/a | 4 | **0** |
| Distinct irrelevant outcome findings | 7 / 7 | 17 / 25 | **0 / 0** |
| Answers containing such findings /8 | 2 / 2 | 4 / 4 | **0 / 0** |
| Material-error answers /8 | 1 / 1 | 2 / 2 | **0 / 0** |
| Unsupported-claim flags | 0 / 0 | 0 / 0 | 0 / 0 |
| Mean words | 267.00 | 260.63 | 261.88 |
| Mean first-draft seconds | 16.40 | 23.58 | 19.29 |
| Median seconds | 13.78 | 23.20 | 16.38 |
| Cap and marker compliance | 8/8 | 8/8 | 8/8 |

All 24 first answers preserved with receipts and verified hashes; all eight grading outputs present, all 144 block judgments matched to runs; exact grader agreement 137/144 (95.1%), target blocks 19/24 (79.2%). Grader 2 applies the stricter V1 B6 interpretation. Both grades independently satisfy predeclared criteria: narrow +1.5/8 target score vs ordinary (18.75 percentage points), +3.0 to +3.5/40 non-target score, total +4.5 to +5/48 (9.38–10.42 pp); narrow target ties or exceeds broad (0 to +0.5/8), total +0.5 to +2/48; no designated negative activations, irrelevant results or material errors. Narrow was 1.92% shorter than ordinary and 0.48% longer than broad. Mean first-draft latency +17.6% vs ordinary (+2.89 s), −18.2% vs broad (−4.29 s). Positive-run narrow time 22.04 s vs ordinary 14.39 and broad 18.63; negative-run narrow 16.53 vs ordinary 18.40 and broad 28.52. Elapsed includes reading/drafting/marker from start receipt to first file save; excludes agent startup, packet preparation, independent grading, and live research. Not equal compute/tokens, no cost estimate, not an end-to-end production latency result. Sample too small to establish latency distribution or generalizable error rates.

| Case (max 12 per arm) | Ordinary total | Broad total | Narrow total | Ordinary / broad / narrow target (max 4) |
|---|---:|---:|---:|---|
| V1 | 9.5 / 8.5 | 11.5 / 11 | 11.5 / 10.5 | 3.5/2.5 ; 3.5/3 ; 4/3 |
| V2 | 10 / 10 | 9 / 9.5 | 10 / 10 | n/a |
| D1 | 9 / 9 | 10.5 / 10.5 | 11 / 11 | 3/3 ; 4/4 ; 4/4 |
| D2 | 9 / 9 | 9.5 / 9.5 | 10 / 9.5 | n/a |

### What changed (and what did not)

- D1: both ordinary readers included the nominal −3-day result and stated that it fell to zero after excluding 12 extreme observations. Both omitted the sensitivity CI, scoring B6=.5 rather than 1 under both graders. Both narrow readers reported the sensitivity interval −1.4 to +1.4 days and more quantitative antibiotic exposure contrasts (B2=1 rather than .5). Thus this is a reproducible partial result-extraction omission under the frozen rubric, not a missed overall conclusion; ordinary already gave a calibrated negative recommendation. Both broad readers also recovered full B6. Narrow retains that benefit without the broader activation behavior.
- V1: both narrow readers included the numerical child estimate and interaction with appropriate interpretation. One ordinary reader omitted child numerical estimate. Graders disagreed on whether the additional serious-adverse-event evidence counted for B6's requirement of another relevant secondary outcome: grader 1 credited it, grader 2 wanted another respiratory efficacy outcome. Both scores preserved; no adjustment of rubric or adjudication. One broad reader (12) misattributed the serious-adverse-event comparison aOR .97, P=.86 to daily/weekly work/school absence; true Table 5 absence comparison aOR 1.03 (0.71–1.48), P=.88, each grader flags the same error. Both narrow readers avoided it.
- V2: 7/7 irrelevant findings in ordinary, 13/21 in broad, 0/0 in narrow, with ordinary and narrow both at 10/12 methods completeness. D2: 0/0, 4/4, 0/0 irrelevant findings respectively; broad and ordinary each had one draft describing randomization as 'by practice', flagged by both graders as implying cluster allocation rather than individual allocation stratified by center. Narrow had no such error. Narrow retaining relevant methodological detail means skipping the extraction rule does not mean deleting all numerical information.

## Decision and next test

**Pass in this isolated study; candidate for further validation, not production adoption.** Unlike the previous broad conditional test, this wording separates the two designated method-only cases from the two empirical decisions and recovers measurable target detail without net non-target displacement. It is also less distracting than ordinary for these cases. It still costs more elapsed drafting time than ordinary, and the broad gate's additional results reflect its different activation criterion, not a failure to follow its literal wording. Both repeated questions per arm were based on one paper per topic, not independent questions distributed across medical disciplines. The narrow gate can fail on mixed requests, indirect implications, methods questions for which a result actually determines the design, or comparative judgments whose necessary contrast is hard to identify. Exact source-to-claim interpretation remains separately vulnerable. No new retrieval, live research, user-specific clinical recommendation, or Atlas use by readers/graders; actual user historical health traces were not used. This is a fresh validation, with a reproduced partial omission on D1, not a claim to reproduce historic first-answer failures.

Next: prospective stress test the unchanged narrow gate using **mixed/borderline applicability questions** (e.g. methods request where an empirical result truly changes specification, mechanistic interpretation that needs vs does not need a treatment contrast, and outcome decision where subgroup result is irrelevant). Use more independent packets/topics, preregister nuanced answer keys before reader runs, retain ordinary/narrow comparator and broad if budget permits; identical evidence and equal cap, blinded independent grades, multiple fresh Sol High runs, no Atlas. Explicitly test false skips and decision-relevant results suppressed under SKIP, plus potential harm from forced extraction. If it holds, compare against ordinary under live end-to-end research with equivalent budgets; no change to production prompts yet. Owner outcome remains OPEN.

## Audit and reproducibility

`aggregate-raw.json` (per-run arm, markers, word counts, hashes, latency and both grade summaries), `aggregate.txt` (recomputed totals), `DESIGN.md`, exact prompts, and harness code preserved here. Full private audit archive `narrow-gate-20270102-private-audit.zip` saved to project's ChatGPT Library, version 0, verified ZIP CRC and local SHA-256 `e6cee2a040f674ef44037e7af5184d60d632a04d6bc4471bbddc0e5e484dfa0c`, 746,982 bytes, 298 entries. Includes exact text packets, provenance, keys and frozen hashes, 24 first answers, markers where applicable, receipts, all anonymization maps and eight score/reason files (including copies of grader-visible inputs), scripts and numeric aggregates; separately persisted rather than exposing full article text on GitHub. Recompute by extracting archive, running `python3 code/summarize.py` from experiment root; `code/blind.py` validates frozen inputs and receipts (avoid rerun on graded folders if preserving original blinding copies). No personal identifiers in this experiment. All scores are as graded, not retroactively revised. Public GH checkpoint records summary without sharing underlying article text.
