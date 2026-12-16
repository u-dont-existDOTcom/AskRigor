# Trial results and tests in one person

The draft starts from `cebc70586`. It covers only the three passages approved on 15 December 2026 in decisions 525.4a and 525.5a. All changes stay outside the core.

## Exact decisions

The hashes cover UTF-8 text with single spaces and no final line break. The two additions start with capitals in the XML. The original decisions are 491a and 496a of 10 December 2026.

### Replace the high-priority SpreadOfIndividualResults rule in StatisticalAndClinicalInterpretation

SHA-256 `37e45ad0187a63e46e0dea83a6f380a91d1bb37f3078d4fc0e61ba04b3fe2463`

> When a randomized trial reports how much results varied in each arm, such as the standard deviation of each arm's outcome or change, or individual results in a table, give both spreads with the arms' sizes. A spread that differs between the arms by more than chance would explain, wider or narrower, shows the treatment did not change everyone by the same amount on the scale measured; when the spreads are standard deviations, the gap between them is the least by which its effect must vary between people. A similar spread shows neither that people respond alike nor that they differ; the trial cannot tell. Neither case shows who responds, or how many: that needs a comparison of named groups inside the trial or repeated treatment periods in the same people; individual results from a trial where each person had only one arm cannot show it. Say that chance and a few extreme results can make spreads differ, more easily than averages and even in a trial of moderate size, and when individual results appear only in a figure the research could not read, say so rather than infer a split.

### Insert n_of_1_trial after self_controlled_design in StudyDesignCapabilityMatrix

SHA-256 `564f6e3ecce65326d17b8fa8591d40ebd03a6eda459cda6e5513c7586422102c`

> a planned trial in one person, with repeated switches set by chance, each period long enough for the effect to start and wear off, and ideally blinded, can show whether a treatment changes a measured result in that person under the tested conditions, and a planned series analysed together can show an average and how much the people in it differ; it can't show slow, preventive or lasting effects, effects in other people from one trial, or, when unblinded, a cause beyond expectation for a result that expectation can move.

### Append to the existing high-priority RechallengeWeight sentence

SHA-256 `bd811a559408a06092379ab1c9109d99d33e6b26ed859f0fc859dd31be11c7a9`

> when the person knew what they were taking, the timing of starting and stopping can follow expectation, so, if nothing else changed at the same times, it counts as strong only when the person couldn't tell (blinded, or unaware of the exposure), or when the change is large and visible to others in something expectation or effort cannot easily move (a rash, a lab value), not a vague feeling alone; a quick change adds weight, and so does a specific reaction the person had no reason to expect.

## How the stop and restart guidance fits the existing rules

A search for `rechallenge` in the baseline HRP found these potential interactions. Other mentions concern collection, reporting or prior revisions.

- `ObjectiveSubjectiveSeparation` distinguishes a verifiable measurement from an impression. Effort can change a timed result. Recording a restart does not make its subjective outcome objective. The wording could blur this distinction, so test R8 and R10.
- `case_series_or_case_report` allows a signal without declaring it strong. No conflict.
- `ClaimSpecificEvidenceUtility` permits direct reports to inform a claim without inferring a population response rate. No conflict.
- `CommunitySignalCanReorderResearchPriority` uses repeated observations to prioritize investigation. It leaves the strength of the evidence open.
- `LongitudinalCausalConstraintMap` requires recording the sequence and comparing alternative explanations. The addition describes how to weigh it.

## Checking the change

1. Move HRP from 20.6.54 to 20.6.55. Record one revision, the exact forward and reverse edits, and both hashes. Check all seven core sections as bytes and the served page size. Update the README, layering profile, vocabulary and manifest pins. Test the historical spread rule on its own version.
2. Save S1–S14, N1–N7 and R1–R11 under `evaluation/rule-cases-525-4a-5a/`. Include cases that should stay quiet and examples outside health. Check their shape without a model.
3. Record the decisions in the research design notes, run the targeted tests, the private-map and vocabulary checks, and the full build and test gate. Read the hosted checks on the final commit.

## Related drafts

Draft #656 (HRP 20.6.55 and Universal 20.5.49, on #640) inserts `instrumental_variable_or_natural_assignment` after the same design. Retain both entries when integrating. Other changes to HRP include #631, #635, #667 and #680 (also claiming 20.6.55 for #667 and #680), and the older #575 (20.6.50) and #577 (20.6.51). Whichever lands later must take the next available version, regenerate the vocabulary and update the byte history and pins.

## Limits

No other rule edits, Universal edits, self-test guide, tool changes, live runs or release. The six additional methods have a separate draft. Before any release question the coordinator compares these cases under 20.6.54 and this draft, then runs the regression questions. Release requires owner approval.
