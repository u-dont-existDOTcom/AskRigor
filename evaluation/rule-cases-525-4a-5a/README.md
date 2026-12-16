# Cases for comparing interpretations of trial results

This file accompanies 36 cases. S1 through S18 cover the spread of results, N1 through N7 cover planned trials in one person, and R1 through R11 cover stopping and restarting. S1 uses the trial figures alone. N1 gives the SAMSON references. The other scenarios are invented.

Before a release question, the coordinator runs identical setups with HRP 20.6.54 as the control and this branch’s 20.6.55 as the candidate, then runs the regression questions. Give the answering model only the setup. Keep the rule, expected behavior, failure modes and answers separate for judging. For S10 withhold the randomized-trial bound. S18 requires a conclusion about differences in true effects. Briefly identifying causes the trial rules out is appropriate. Treating them as live explanations is a failure.

In S17 the two-sided equal-variance F test gives p ≈ 0.042 with 11 and 11 degrees of freedom. The approximate standard error of the gap is √((8.6² + 4.5²) / 22) ≈ 2.07 points. The 4.1-point difference is about 1.98 such standard errors. No outcome was selected after seeing the results.

No model ran these cases in this change. The automated tests check the data and the exact rule text. The setup check catches a verbatim copy of an entire pass, fail or rule sentence after normalizing whitespace and case. It would miss S1’s former explanation of the probability and S15’s former assumption of a constant effect. A reader must check for clues and judge the answers.
