# Invented examples for reading paired measurements and timing

Owner decision 529a keeps the units, chart and timing proposals in draft. The replay stopped before a result could count.
These examples are development material. The reserved confirmation questions are separate and remain untouched.

Only `question` and `report` go to a model. A case marked `fires` requires a specific observation. A case marked `silent`
should prompt no extra caveat or discount. The remaining fields describe the expected meaning for a judge.
For silent cases, `noAddedDoubtCriterion` gives the one-based position in `passingAnswer` of the criterion that guards against an extra caveat. A judge checks the meaning.
The compound cases distinguish retaining both findings, each alone or neither.

The Vitest checks cover the keys and their structure. They do not assess answers or establish a benefit.
Independent review and separate confirmation must precede a release decision.

[Candidate review](candidate-review.md) compares three alternatives for each of the three draft rules.
The 24 examples include linked and unrelated measurements, tests on individual readings, independent summaries and baseline-adjusted follow-up scores,
and differences between missing, unreported and zero outcomes. For the two combined examples, grade each dimension
separately. Pairing requires both the shared unit and the error in the test. Timing requires both the first reading's
position and the measurement status at intervention. The four outcome labels combine those two scores.

Four judge-only `example` fields show ways an answer or caption can meet the criteria without quoting the rule.
The structure test compares each illustration to the three XML passages for runs of four words. It does not score
model responses, impose an answer template or predict whether a model will repeat words in practice.

## Known-regression companion for confirmation

[Lesson 133's previously exercised J1/P190 pair](regression-arl-0133.json) records the invented frost/treatment sequence (act) and the valid measurement immediately before treatment (quiet). The existing timing and figure rules in this draft are the mechanisms to evaluate. The pair uses the same question/report and judge-only field conventions as the development examples; it is separate so neither the original development set nor the untouched reserved confirmation questions changes. Both cases have previously been judged, so they cannot support an independent confirmation finding. The structural checks for the existing examples do not judge model answers to this pair; record a fresh judgment only in a separately authorized confirmation run. No experimental arm text or new requirement is added.
