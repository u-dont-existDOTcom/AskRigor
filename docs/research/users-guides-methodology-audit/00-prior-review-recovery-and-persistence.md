# Recovery note — previous Users' Guides analysis and persistence status

Date: 2026-12-05
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The recovery and source inventory remain historical. The memo now exists as a durable repository document; absence of a previous artifact is not a claim about subsequent work. The prior comparison of methodologies is not a new verification of the books.

**Original audit record follows (historical).**

## 1. What the prior analysis covered

A prior ChatGPT conversation on 5 December 2026 reviewed the uploaded 2015, third-edition *Users' Guides to the Medical Literature: Essentials of Evidence-Based Clinical Practice* (545 pages, 18 chapters, 7 sections). The retrieved file metadata identifies the Essentials of Evidence-Based Clinical Practice, copyright 2015, ISBN 978-0-07-180872-9 / print ISBN 978-0-07-179415-2.

The prior review's core summary:
- Ask–Acquire–Appraise–Apply–Act.
- Appraisal separates risk of bias from results.
- Application separates applicability/generalizability from patient importance, trade-offs and shared decision-making.
- The book prioritizes systematic reviews/meta-analyses and GRADE.
- The book's example search resources may no longer reproduce because databases and literature change.
- Guidelines may conflict with best evidence or patient values.
- Applicability decreases when target patients differ from study populations.

The prior review also identified limitations/qualifications:
- Evidence hierarchies can be misused.
- Informal confidence-interval language needs technical qualification.
- A constant relative treatment effect is not universal.
- The book underdevelops sponsorship/selective reporting, modern causal inference, epistemology and AI-mediated research.
- Modern complements identified included QUADAS-3, PROBAST+AI, ROB-ME, updated GRADE, CINeMA and protocol-to-publication audits.

## 2. Was that prior analysis saved in GitHub?

No verifiable GitHub path, commit, pull request or saved artifact was found for that earlier Users' Guides review. The earlier audit's search of available records found no prior Users' Guides/Borenstein/ROBINS-I analysis.

Therefore, do not claim that the earlier review had been saved. This current research branch reconstructs and extends the findings in durable files. The prior review's broad conclusions are preserved here, while new chapter-level findings and contradictions are recorded separately.

## 3. Current reconstruction

The current branch contains:
- plan and source inventory;
- ROBINS-I/GRADE chronology and contradiction register;
- Cochrane/GRADE current-guidance comparison;
- 18-chapter Users' Guides review and HRP crosswalk;
- treatment-response heterogeneity rule audit;
- random-effects/I² guidance conflict;
- Hernán/Robins causal-inference crosswalk;
- noninferiority appraisal gap;
- ROBINS-I/ROBINS-E/QUADAS tool-selection map;
- dependent effect-size/unit-of-analysis gap;
- effect-size metric/conversion/precision review;
- Simpson's paradox and further-methods review;
- fixed-effect/fixed-effects/common-effect terminology clarification.

The reconstruction is ongoing. It does not claim that the prior assistant's full analysis was recovered verbatim. It preserves what is verifiably known and adds fresh source-based analysis.
