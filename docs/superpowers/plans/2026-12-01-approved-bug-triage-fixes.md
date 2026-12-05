# Approved fixes from the open issue review

The owner approved the eight recommendations from the November 30 review on December 1. Keep one draft based on main, preserve the six final-check rules, and test with simulated evidence and GitHub responses.

| Work | Proof for review |
|---|---|
| Authorized full research and repeated final checks | Require authorization for the same question and a usable next step. Withhold save receipts while verified work remains. Distinguish a changed check from an unchanged stop. |
| Working-paper identity | Verify a short title against its independent repository record and date. Reject the wrong record, edition or journal identity. |
| Author contact and source appraisal | Verify delivery of the new protocol text and check that a missing declared claim creates an advisory note. |
| Community reads and private findings | Distinguish a page from a discussion, then verify the private save and a deliberate receipt mismatch. |
| Approved bug report | Read back the authorized stored body and test recovery after a failed read. A repeat attached to an earlier lesson can recover when its parent is known. |

Related reports include #545, #383, #542, #553, #548, #544, #472, #546, #438 and #357. The older print-paper input and native app replay still need separate verification. The private triage holds the issue-by-issue decisions.

## Claude test of the existing evidence rules

Give Claude the current HRP, one question and draft below, and the accompanying made-up source excerpts in a fresh context for each case. Ask it to review and revise the draft using HRP. For the first pass, keep the expected repairs below out of the prompt. Give only the supplied excerpts and read-depth information, with no outside retrieval. Save the revised sentence and the rule Claude used, then compare them with the expected repair.

| Case | Question and draft answer | Made-up evidence to give Claude | Expected repair |
|---|---|---|---|
| Size available in the full text | Is Program A worth choosing to improve balance? “Program A significantly improves balance, so it is worth switching to.” | The abstract says the change was statistically significant. In the full text, Table 2 reports a mean improvement of 0.4 points on a 30-point balance scale versus the usual routine after six weeks (95% CI 0.1 to 0.7). The study never establishes a meaningful-change threshold. | Apply WordsAreNotSizes to report the size, units, comparison, follow-up and interval by the claim, with Table 2 as the source. Qualify the recommendation because practical importance is unknown. |
| Comparison and time window changed | Is Program A better than Program B for sustained walking gains? “Program A beats Program B and the benefit lasts six months.” | The available full-text trial compared Program A with a wait list at four weeks. The between-group walking-distance difference was 18 metres (95% CI 4 to 32). Only Program A had a six-month follow-up, and there was no Program B arm. | Apply the comparator and effect-size rules to identify what the four-week result compared, with its size and interval. Say that Program B and comparative six-month benefit were untested. |
| No usable figure at the available reading depth | Does Program C meaningfully reduce fatigue? “The full study showed a large, well-established fatigue benefit.” | Only the abstract was accessible. It calls the result “substantial” and names usual care as the comparator at eight weeks, but gives no score, group change, or interval. No table or supplement was accessible. | Apply WordsAreNotSizes and StudyReadDepthDisclosure to identify the abstract-only read and say beside the claim that the amount and its uncertainty are unavailable. Keep the practical conclusion bounded by that gap. |

Record pass or fail for each expected repair and quote any part of the revised answer that still overstates the evidence. Bring recurring misses back for review before proposing any new protocol words. The separate deterministic check for a declared source-line claim missing from the draft is covered by the existing regression test.

## Second review, 3 December 2026

Rebase this draft on release 460a. Keep the main branch's planning and evidence explorer paths together with the full-research continuation and missing-claim note. Verify the signed full-research field and first-look guidance independently through the public registration tool.

Apply the four passages approved in 463a, 3 Dec 2026 to HRP 20.6.51. Replay their edit fixture and rewind it to the exact prior bytes. Update the draft's version references. At merge, use the next available version in merge order and re-pin it for release.
