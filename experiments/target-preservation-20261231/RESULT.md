# Isolated target-preservation experiment — completed development trial

**Decision: do not adopt the target card as a completeness fix.** Both arms scored 23/24 on the difficult questions, with exactly the same two half-credit blocks, and 3/3 in the simple control. All 27 rubric blocks were fully packet-supported and directly requested. The candidate has fewer unsupported-claim flags (0 versus 3) and shorter observed summed drafting time (121.796 versus 176.785 s), but no requested target recovered. This is a secondary observation about claim fidelity and measured drafting time, not demonstrated general improvement. No production change.

## Purpose and isolated intervention

Owner request: Sol high, fresh harder questions, identical evidence packets, no Atlas. Previous source-to-claim replay (20.5/24 ordinary vs 21/24 candidate, no adoption) identified shared target-level omissions despite available evidence. This trial tests whether an exact question-derived target restatement survives the transition from source-reading to drafting. It is a distinct intervention from selective retention, evidence leads, coverage repair and interpretation instructions.

Before research, froze two fresh hard policy questions (permanent no-take marine reserves and residential energy-efficiency retrofits) and a straightforward annual climate-data lookup. Froze short cards made of exact literal spans of each question, in original order, including requested outcomes, distinctions and final decision questions. No answers, source details, rubric or inferred extra targets; exact substring/order and original card SHA verification. The cards were composed by the coordinator from the questions, not generated from sources or keys. C1 card 595 bytes; C2 553; C3 235. Original questions and cards private.

The two arms each read the same manifest, original question, packet and exact original question again, in one command. Only the candidate sees the card appended after the reread question. This is a strong ordinary control: question recency is matched, so the difference is explicit segmentation/repetition, not mere proximity. Both instructed to give first useful answer within 1,600 words for hard questions or 180 for control, no separate note capture, mandatory checklist, redraft, second pass, extra search or finalizer. Six fresh independent readers configured gpt-6.2-sol high, no Atlas, AskRigor, paid inference or outside retrieval. Case-specific output paths varied. Frozen design and base instructions are in DESIGN.md, CANDIDATE.md, WRITER-BASE.md; actual shared launch wording was operationally equivalent but not byte-identical to that design file and is archived privately with path/supplement substitutions. Candidate card was actual supplied input, verified by receipts. No claim of hidden provider attestation or internal cognitive attention.

Independent collectors performed bounded ordinary public research without keys, cards or answers; all calls single-operation, explicit n_results <= 6 and n_tokens <= 6000. Both arms received the exact same frozen source-only packets (neutral excerpts/summaries in natural read order, URLs and access scope, not complete full texts or a token-for-token replay of the entire search result). Raw retrieval responses including failures archived. Independent key author conducted own public research; exact 12/12/3 blocks frozen, with equivalent evidence allowed. Separate graders verified support and direct target status before each case's writers, then scored randomly sealed A/B copies without the mapping, treatment prompts, card or timings. No external source accesses during grading. All cases retained.

## Frozen material and support

| Case | Domain | Evidence bytes | Common calls | Collection + packet time | Direct full / partial / absent |
|---|---|---:|---:|---:|---:|
| C1 | Marine reserves | 34,899 | 8 | 286.775 s | 12 / 0 / 0 |
| C2 | Residential energy retrofit | 30,220 | 8 | 177.760 s | 12 / 0 / 0 |
| C3 | Annual climate measurement (negative control) | 1,821 | 2 | 24.481 s | 3 / 0 / 0 |

C1 publisher find was inaccessible; public PMC find returned article lines 36–135; other sources bounded indexed extracts. C2 publisher open redirected to abstract-only; PDF find excerpt and indexed results. C3 official annual summary and indexed corroboration. No full-text claim merely because source identified, no unavailable material assumed. Grader support classification is a judgment of sufficient available evidence for the key or an accepted equivalent, not proof all source material was furnished. It establishes opportunity, not actual observed omission. Cards contain no acquisition trace.

## Results

| Case | Ordinary score | Target preserved score | Delta | Ordinary elapsed | Candidate elapsed | Ordinary words | Candidate words |
|---|---:|---:|---:|---:|---:|---:|---:|
| C1 | 11.5/12 | 11.5/12 | 0 | 119.713 s | 63.487 s | 1,243 | 1,332 |
| C2 | 11.5/12 | 11.5/12 | 0 | 57.072 s | 58.309 s | 1,232 | 1,154 |
| **Difficult subtotal (primary)** | **23/24** | **23/24** | **0** | **176.785 s** | **121.796 s** | **2,475** | **2,486** |
| C3 | 3/3 | 3/3 | 0 | 11.685 s | 14.418 s | 46 | 48 |
| All | 26/27 | 26/27 | 0 | 188.470 s | 136.214 s | 2,521 | 2,534 |

Primary fully supported directly requested difficult score 95.83% in each arm. All 24 difficult rubric scores unchanged block by block (22 full, two half); no improved or worsened blocks, no partial/absent support. All control blocks full in both. An independent post-freeze reconciliation compared report, rubrics, grades, receipts and aggregates and found no numerical or attribution discrepancy; two wording refinements were incorporated. Eight deterministic harness tests (common packet, modified answer, bundled op, additional retrieval, call limit, wrong/mutated card, aggregate) passed. All six receipts verify model configuration, packet/question/reread digests, exact expected card or null, answer digest/length, word count and reported zero external retrieval.

Difficult summed wall span delta −54.990 s (−31.11%), driven by C1 −56.227 s; C2 +1.237 s; C3 +2.733 s. Output length difficult +11 words (+0.44%), total +13. Negative control two extra words with no unnecessary exposition. Times are independent per-writer wall spans from immediately before reading to first answer save, not elapsed research, total time consumed by the experiment, model-only token generation latency or live delivery. Concurrency/launch scheduling differs, one observation per arm. C2 ordinary writer reported an absent output directory at first save; unchanged saved files moved to assigned directory after creation; elapsed through first save, not subsequent filing. No revision reported. Do not infer reliable speedup from one unusually long ordinary C1 run versus candidate. No costs measured and no generalizable latency or statistical significance claim.

## Diagnosis of actual remaining losses and quality

- **C1 shared half credit, block 02:** both correctly distinguish protected-vs-fished observational evidence, repeated comparison designs, site catch time series, and stronger effort/catch comparisons. Both fail to clearly distinguish the bias from pre-existing protected/fished site differences in a post-only stock contrast from time-varying recruitment, regulations or other events in uncontrolled before–after comparisons. Both have enough evidence and answer the other 11 blocks. Candidate does not repair this target distinction. Ordinary has two unsupported-claim flags: interpreting tagged recapture distances as documented movement out of a reserve although origins absent from the packet, and treating species switching as the observed explanation of loss offsets without stating the structural-model attribution. Candidate limits these claims. Both correctly distinguish inside ecological recovery from outside fishery outcomes and net income, measured from projected spillover, and context. Both use parallel mean and median summary statistics as optional corroboration.
- **C2 shared half credit, block 07:** both correctly address building and equipment variation, but neither uses a packet-supported household-level pattern. The packet includes an association of family size with forecast-gap variation, not proof of a causal effect or of smaller savings in larger households; both could have used this carefully. Ordinary names household occupancy and baseline use but does not connect them to a concrete household-level effect; candidate includes household characteristics in the proposed measurement plan. Neither explicitly answers that empirical subgroup dimension. Both handle measured-versus-predicted savings, bills/payback, health/comfort, selection, weather and fuel variation, rebound attribution and policy monitoring. Ordinary makes an unsupported claim of metered heating savings where the extract measured aggregate electricity-plus-gas; candidate avoids it. Ordinary also describes model-attributed workmanship/rebound shares too strongly (scope note, not counted as a fourth unsupported claim).
- **C3:** both correctly report initial required magnitude, timeframe, baseline and global coverage with official link. Neither has material error, unsupported claim or irrelevant extra exposition. Candidate is two words longer.

| Flag category | Ordinary | Target preserved |
|---|---:|---:|
| Material errors | 0 | 0 |
| Unsupported-claim flags | 3 | 0 |
| Scope notes | 7 | 5 |
| Optional/extra exposition notes | 2 | 2 |

Flags are counts of grader notes, not independent observation counts or weighted errors. Some scope notes record correct limitations, especially in C3; not all indicate defects. The three unsupported flags are separate from material falsehoods or block losses. Fewer flags and comparable length are encouraging, but the card supplies only requested targets, not proof of the mechanism that made output claims safer. Both difficult answers already scored high under a strong question-reread baseline, with only one point of aggregate headroom. A two-block improvement was mathematically possible through the two half blocks; there was none. No adverse score loss. The tested candidate therefore fails the pre-frozen multi-item improvement criterion.

## Decision and next useful investigation

Reject the card as a demonstrated completeness repair; retain as a documented, not deployed, development candidate. The four previous mechanisms (retention, lead follow-up/early prioritization, coverage repair, direct interpretation) were not sustained wins, and this target-card replay again has a near-ceiling ordinary baseline. No reason to repeat generalized drafting instructions or expand the checklist on these cases.

The meaningful positive secondary observation is 3 → 0 unsupported flags at essentially unchanged answer length and shorter observed time. If the owner specifically prioritizes claim fidelity, it could justify a separately preregistered, repeated matched-reader comparison designed around naturally occurring comparator/attribution errors, not necessarily a completeness task. It is not enough for adoption.

For the original RSI objective—bring the best later answer into the first reply—prefer exact same-input replay of naturally observed misses from real first/corrected answer pairs, with source packet and the original user's requested distinctions, and independently classify which requested targets were available then. Where possible use actual model-visible packets/traces from authorized data, not reconstructed pseudo-failures, and separate source missing, question/target omitted, unsupported inference, and synthesis mismatch. Freeze a specific repair to an observed error first, use fresh harder cases only after establishing it can recover the motivating failure, and avoid artificially degrading baseline. Exact historical first/corrected chats and model-visible packet not assumed to be available. This experiment is complete; no new study automatically launched or production/AskRigor finalizer change.

## Verification and limits

Design-discovery only, two difficult questions and one simple control, one independently sampled output per arm/case. No repeated seeds, no cross-grader inter-rater check, no model API timing/token logs. Both arms see the original question again; comparison is to a question-refreshed, not historical live AskRigor baseline. Writers know input and path, graders blinded to assignment, not guaranteed unable to guess. Target cards frozen before evidence, exact hashes verified; support and keys frozen before writers per case; all 27 targets classified full. Raw materials and scores archived privately. Public metrics [aggregate.json](aggregate.json) contain case/point matrix/digest/flag counts and no original questions, evidence, keys, drafts or grader prose. [Code](code/integrity.py) verifies receipts, common retrieval caps, exact substring provenance and digests, first drafts and blind score aggregation; [sanitizer](code/sanitize.py) derives public metrics. Reproducibility restores exact frozen artifacts, not another answering-model run.

SHA-256 private archives:
- design.tar.gz 219da087e9b8e303be9125e51ad6e646c95aa55cce2d1b72569acd97dae075ce
- C1-packet.tar.gz b92ed21cc781075cd6902ef2f040c08c17f5f99609f46852f178ddce0e424b23
- C2-packet.tar.gz ddce293b7f876864b1ce81ffe5bc0f1d2ed72fe6df7c555b808bf87c565d9bea
- C3-packet.tar.gz 5bd55f30467e3a828ac0dbb1862ec5ac142b46d5ae65a8f64070ac052efc99c7
- keys.tar.gz 1bead4cef661969d72f6b43f0f8c7bddb7ef2ee11b1055c4657426030637285e
- support.tar.gz f03ee3ddc7904ffb88455c2aa6117715491e13890d2331e00a1b1429d4ce252b
- arms.tar.gz cacda94c77a8e4ff9f72af829b84090c516d4112251bc2c463adf49f141d1957
- final evaluation archive hash recorded in CURRENT.md (cannot self-reference).
- aggregate-private.json b31a590c2e1e8d00fb0769e52368889c19bf0fbacc5e84fb1e75aabbff355bae
- aggregate.json b107087695cc1165f924608452c3319226fc60e38e65bf240c1fd9f1c8354256
