# Evaluating whole-answer reasoning and clarity review

This is a development evaluation for the [whole-answer review reliability work](superpowers/plans/2026-12-03-whole-answer-review-reliability.md).
It describes what the evidence supports, what the fixtures exercise, and how to
measure reader benefit later. It is not a claim that the pilot already improves
answers or that a model's verdict establishes correctness.

## What the research changes

A review should allow a valid no-change outcome, identify a specific problem,
and preserve correct content during repair. The first-generation instructions
should include the same clarity criteria, so the review is compared with a
competent initial answer. A second model's agreement is useful criticism, not
independent factual evidence. Corrections that depend on facts need the existing
source checks; corrections that depend on arithmetic need exact computation.

Clarity includes whether the reader can identify the actor, action, comparison,
condition, uncertainty and implication. Sentence length, vocabulary familiarity
and reading-grade scores can help locate text to inspect, but do not establish
understanding. A model paraphrase is another development signal. Real reader
comprehension requires real readers.

One focused repair pass is an engineering bound to test, not an established
optimum. Likewise, the studies below do not establish that readers from two
companies outperform one reader, or that any current model pairing is reliable.

## Research map

### Reasoning and critique

| Source and actual reading | What it adds | Limits and funding |
| --- | --- | --- |
| [Huang et al., ICLR 2024](https://proceedings.iclr.cc/paper_files/paper/2024/file/8b4add8b0aa8749d80a34ca5d941c355-Paper-Conference.pdf), *Large Language Models Cannot Self-Correct Reasoning Yet*. Complete extracted 17-page paper and appendix read. | Some prompted correction workflows change correct answers into wrong ones. A test that allows revision only when a ground-truth label says the original is wrong can conceal that failure. | Tested models, prompts and reasoning tasks; not a verdict about all current models. Authors primarily at Google DeepMind; no separate funding declaration found in the extracted text. |
| [Gou et al., CRITIC, ICLR 2024](https://proceedings.iclr.cc/paper_files/paper/2024/file/fef126561bbf9d4467dbb8d27334b8fe-Paper-Conference.pdf). Main text and selected limitation, verification and error-analysis appendices read; remaining appendices not fully read. | Feedback from search, execution or another task-specific tool can improve correction on the tested tasks. Incorrect corrections still occur. | Tool evidence can be missing or misread; gains do not cover every model/task. Several authors employed by Microsoft; two authors report Chinese public research support. |
| [Madaan et al., Self-Refine, NeurIPS 2023](https://proceedings.neurips.cc/paper_files/paper/2023/file/91edff07232fb1b55a505a9e9f6c0ff3-Paper-Conference.pdf). Main text and selected human-evaluation and failure-analysis appendices read; remaining appendices not fully read. | Positive evidence for specific, actionable feedback and refinement on some tasks; useful counterevidence to rejecting all self-feedback. | Erroneous feedback remains a failure mode. Human judgments were primarily author ratings and preferences, not independent comprehension measurement. English-only experiments; multiple academic/industry affiliations and partial Air Force Research Laboratory sponsorship. |

These conference PDFs were retrieved from their proceedings and their identities
checked. AskRigor did not admit them for its method-audit path. They are external
readings, not AskRigor-audited studies.

### Reader understanding

[Stephan et al., 2026](https://europepmc.org/articles/PMC13614978), DOI
`10.1007/s10006-026-01643-4`: the complete extracted article body and table text
were read and a source-linked method audit was validated. Figure images and
supplementary material were not inspected.

The study randomly assigned adult readers to original or simplified versions of
five actual German medical documents. Researchers generated ten simplifications
per document, checked completeness, then selected one version for the reader
comparison. Most document types showed better immediate comprehension after
simplification; the overall pathology comparison was not statistically
significant. This shows that selected, reviewed simplification can help under
those conditions. It does not establish unattended fidelity or performance
across subjects, languages and models.

Important limits are the five document pairs, one recruiting department,
incomplete comprehension responses and no detailed independent semantic expert
validation of every output. The methods describe five comprehension questions
while a figure caption describes four. The analysis reports question-response
counts that must not be mistaken for numbers of independent participants.
There was no long-term retention or decision outcome. Authors report no funds,
grants or support during manuscript preparation and no competing interests.

[Guo et al., 2026](https://pubmed.ncbi.nlm.nih.gov/42044823/), DOI
`10.1016/j.jbi.2026.105038`: the published abstract and publisher snippets were
read. The published full text was not admitted after public-copy searches.
The author's [May 2025 preprint](https://arxiv.org/pdf/2505.10409), version
`arXiv:2505.10409v1`, was inspected separately for methods, results, discussion
and appendix passages. It is not the audited full text of the later publication.

The published abstract reports that participants often judged AI summaries
similarly clear and coherent to human-written summaries, while comprehension
questions favored human-written summaries. The preprint compared six GPT-4
prompting strategies with human summaries across 50 abstracts. Another model
generated comprehension questions, which people checked before use. This is a
useful design pattern, not proof that generated questions are always adequate.

Do not reduce this paper to “automated metrics never work.” In its stringent
analysis subset, a question-answering metric was associated with comprehension;
several more metrics were associated in the full dataset. Association is not a
guarantee that a particular reader understood a particular answer. The sample,
topic set, question design and data-quality filtering limit generalization.
Published metadata reports National Library of Medicine funding and
National Science Foundation-supported computing.

The two studies use different comparisons. AI simplification can improve on
dense originals while still underperforming expert plain-language summaries.
A fair product evaluation needs both comparisons.

### Developer reports used to find failure cases

These three pages were read with complete returned page text. They are selected
reports and discussion, not estimates of how often a failure occurs.

- [An evaluator alternates decisions on unchanged input](https://community.openai.com/t/evaluation-result-flip-across-turns-under-identical-input-in-specification-constrained-tasks/1374313):
  motivates unchanged-input and rejected-finding tests. The author's explanation
  of the evaluator's internal cause is unverified.
- [Production-agent evaluation discussion](https://news.ycombinator.com/item?id=44712315):
  includes reports that apparently helpful prompt changes worsened an evaluation
  suite. This motivates testing clean answers as well as seeded errors.
- [Langfuse user and maintainer discussion](https://news.ycombinator.com/item?id=42444382):
  motivates distinguishing attempts and visible revision differences, while
  avoiding unnecessary retention of private drafts.

Formal research directed the search for critique failures, retries and
evaluation practices. Those reports prompted further screening of evaluator
calibration work. Screened leads without a full reading do not support the
implementation claims above.

## Development fixtures

[The fixture file](../tests/fixtures/sense-check-clarity.json) contains fictional
English, French and Spanish cases. It includes confusing passages, repairs that
change meaning, and correct text that should be left alone. Expected outcomes
describe the substantive behavior; they do not require an exact critique phrase.

A deterministic test can establish that an exact quotation, input binding,
finding identity or attempt state is handled correctly. It cannot establish
that the model recognizes every confusing sentence. Replaying a fabricated
reviewer reply tests software behavior, not reviewer quality.

For a small model probe, begin with an ambiguous referent, an unchanged clean
answer, a successful repair and a repair that changes a number or negation.
Keep the question, source facts and rubric fixed within a comparison. Give the
reviewer the complete answer, including headings and lists. Preserve the first
result before examining revisions.

Record for each case:

- Input identity, rubric, actual reviewer model when observable, and supplied
  question/context; do not imply that caller-declared identity is authenticated.
- Initial findings and whether each was confirmed, disputed or unresolved.
- Writer changes and whether the focused repair review actually ran.
- Correctly identified defects, unnecessary edits, unresolved defects and new
  errors introduced by repair.
- Coverage, skipped or partial states, elapsed time, attempts and observed cost.

Inspect mistakes case by case before adding more cases. These fixtures are
development material and may shape prompts and implementation. Passing them
does not confirm generalization. Keep examples used to tune a system separate
from a later independent evaluation.

## Later human comprehension comparison

Recruit readers from the intended audience and languages. Use consented,
deidentified or fictional material with enough subject diversity to challenge
the intended use. Include a strong initial-answer baseline, the reviewed
revision and an expert plain-language edit where feasible.

Use the same independently checked questions across versions. Ask about the
main conclusion, actors, conditions, comparison, quantities and uncertainty.
Add a brief open-ended explanation or application question; multiple-choice
accuracy alone can miss deeper misunderstandings. Measure perceived clarity
separately from comprehension and factual fidelity.

Randomize and conceal the version's origin where feasible. Avoid giving the
same person both versions of the same answer when that would teach the answer.
Have someone independent check whether the rewrite preserved the source facts
and whether a proposed clarification added unsupported information. Account
for responses clustered within people and documents when estimating uncertainty.

Choose sample size and acceptance margins for the actual decision before the
confirmatory comparison. Do not adopt a convenient numerical target from a
small development run. Report the uncertainty, language and audience limits,
new errors, unnecessary changes, time and cost alongside any improvement.

No human comparison has been run by this document or its fixtures. A model
answering comprehension questions is a simulated-reader probe and must be
reported as such. Enabling the product remains subject to the existing pilot
and release decisions.
