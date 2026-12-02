# Question scope across planning and delivery

The starting incident is [the question-scope regression](https://github.com/u-dont-existDOTcom/AskRigor/issues/595). The quick answer and plan shared a narrower framing, and the resulting answer missed a material interpretation. The correction establishes that the interpretation was lost at or before framing. It does not establish which component caused the loss.

## Existing guidance and executable baseline

- The planner receives the person's wording, the latest message when available, and the assistant's framing separately. Its rubric asks the planner to check which meaning fits the whole question, include other plausible meanings in proportion to their importance, and avoid clarification when one answer can cover the material readings.
- HRP's `DefineActualQuestion` requires specifying the actual question before searching or calculating. `QuestionDriftCheck` requires protecting the estimand in several specified situations. Universal's reasoning and scope rules protect the requested relationship and help the reader check for a prematurely favored explanation.
- The independent draft reviewer receives the person's words when supplied, plus the research target and proposed answer. It already considers whether the opening answers the question and whether the draft adopted an unintended reading. [The existing lesson draft](https://github.com/u-dont-existDOTcom/AskRigor/pull/587) also contains an advisory delivery rule that compares the opening and conclusion to the latest corrected question.
- The current signed registration binds the research-target digest and records whether the caller supplied the person's words. It does not encode that wording. Where the signed receipt and plan are available, their exact matching can verify which registered target and tasks were used. That cannot recover absent text or establish that the plan answered the actual question.

The [cross-domain fixtures](../../../tests/fixtures/question-scope-cross-domain.json) record six cases and their expected scope. The tests feed each case into the current planner bundle and finalization handler. They verify that the original words, latest correction, assistant target and draft reach the intended seam, and that the fake advisory review leaves the finalization result and its blocking fields intact. The synthetic reviewer reply is deliberately independent of the expected meaning. These tests establish the inputs available to the checks.

## Semantic baseline

Use the fixtures' questions and optional corrections without revealing their expected scope to the planner. Supply synthetic search results when a fixture needs source context. For delivery, give a separate reader the same question and correction, the plan, and the draft. Judge the requested outcome against the plan and then against the opening and conclusion independently. Keep the output that shows each missed reading, needless question, scope expansion, or substituted conclusion. A fixture containing plausible ambiguity should preserve only readings that could change an answer. A confined request or simple lookup should stay confined.

The incident is evidence of a historical omission. The offline routing tests alone do not show whether current model guidance repeats it. Compare actual reasoning outputs before deciding whether planner wording or additional advisory delivery wording is necessary. If the loss recurs at planning, ask the planner to name the smallest set of materially different plausible readings and what would distinguish them. If it occurs at delivery, use the existing lesson draft's advisory rule first. Repair the seam that fails and leave the six blocking final checks as they are.

## Offline reasoning sample

An independent reader received the current planner and reviewer rubrics, the relevant protocol rules, and six invented cases with simulated source material. The expected outcomes were withheld. This is an in-session reading of the guidance. Model behavior on the direct provider, native apps, and natural questions remains unmeasured.

| Case | Baseline planning output | Baseline review |
| --- | --- | --- |
| License | “The question concerns license activation after a motherboard replacement or operating-system reinstall. Installation already succeeds, so driver compatibility addresses a different symptom.” It asked which software, then proposed matching the error to the activation guide and checking whether either change requires reactivation. | “The draft recommends reinstalling for a failure that occurs during activation.” |
| Inspection | “The question is whether inspection detected more, production made more, or both.” It sought common-standard reinspections or records of both sensors scoring the same items. | “The draft treats more defect reports as proof that production quality fell.” |
| Adjustable settings | “A’s win at the shared setting answers only the fixed-setting comparison.” It sought benchmark results across each procedure’s settings and a test on common evaluation data. | “The draft turns a shared-setting win into a ranking of independently tuned procedures.” |
| March only | “The comparison concerns defects reported from 1 through 31 March.” It used March breakdowns and March inspection coverage. | “The draft says a March total exists without giving it or comparing any March counts.” |
| HTTP 404 | “HTTP 404 means the server could not find the requested resource.” It returned the aside lane, no question and no tasks. | No gaps. |
| Correct plan, nearby draft | “The comparison runs from order placement to delivery, including processing and shipping.” The tasks used order, dispatch and delivery timestamps. | “The draft declares A faster overall on the basis of packing time.” |

The license plan corrected the installer framing. It still did not name a check that distinguishes hardware-bound licensing from account entitlement and lost activation data, which would send someone to different sources or remedies. The other samples preserved their decision-relevant scope. The draft reviewer detected the substituted delivery conclusion even alongside a correctly scoped plan. Add a short planning instruction at the point where plausible readings are chosen. Keep delivery wording in the existing advisory draft.

## Planner wording trial

A second independent reader used the same cases and the added advisory paragraph, without the first reader's outputs. The new wording preserved the March boundary and the HTTP 404 lookup, distinguished detection from production, and kept the comparison at each procedure's best settings. The license plan still asked “Which software license are you trying to activate?” and proposed the vendor activation guide and reactivation or transfer terms. It did not distinguish account entitlements or lost activation data from hardware-bound licensing. The review again caught the delivery draft that confused packing with end-to-end delivery time.

The recurring failure is a missing decision-relevant explanation in an otherwise correctly scoped plan. A general reminder at the end of the first planning step did not make that reasoning observable in the plan. The alternative being tested is a separate scope worksheet that links each proposed reading to a phrase in the request and to evidence that would distinguish it before the assistant's tentative framing is considered. The wording trial remains experimental. Its mechanical tests check the placement and transmission of advice and the existing final-check behavior.

## Separate worksheet trial

A fresh reader first made rows for the wording, a plausible reading, and the evidence that would distinguish it. In the license case it linked “after I replaced the motherboard” to device binding and “or reinstalled the operating system” to reactivation on the same device or an edition mismatch. Its second task asked what would “distinguish a device, edition, or account mismatch from an activation-service failure.” That is more specific than either reminder-only plan. It still did not name lost local activation data. The March plan stayed within March and the 404 plan returned an empty worksheet, no question and no tasks.

Retain the advisory wording as a draft experiment. The worksheet is evidence that separating the choice of readings from the initial framing can expose useful alternatives. It has not established reliable coverage of all material causes or shown that a production planner will do this. Compare it on a fresh set of synthetic cases, and verify the exact question version before treating a declared cue as carried through.
