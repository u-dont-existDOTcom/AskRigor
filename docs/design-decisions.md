# Design decisions

How to use this:

1. Read the entries for an area before you redesign anything in it.
2. Each entry says what we chose, why, what we decided not to do, and when.
3. When a decision changes, edit its entry, keep the date of the change, and say briefly what it replaced.
4. Owner answer numbers (such as "240a") point to the owner's private decisions page; the protocols, docs and release records here hold the detail.
5. Add an entry whenever the owner decides something a later change could undo by accident. Add it to the file for its area below.
6. Put a unique subject name such as `<a id="research-planner"></a>` above the bold opening line. Keep that name when editing the decision.

- [Atlas research requests](design-decisions/requests.md)
- [Atlas topic privacy](design-decisions/topic-privacy.md)
- [Research and sources](design-decisions/research.md)
- [The final check](design-decisions/final-check.md)
- [The Atlas and cards](design-decisions/atlas.md)
- [People's reports and forums](design-decisions/reports.md)
- [Video and YouTube](design-decisions/video.md)
- [Privacy and safety](design-decisions/privacy.md)
- [Spending and models](design-decisions/spending.md)
- [Releases, the tool list and apps](design-decisions/releases.md)
- [The site and support](design-decisions/site.md)
- [Research tool error log](design-decisions/error-log.md)

**Ten research methods the rules lacked are now rules, each beside the passage on the same subject, in wording two models agreed after red teams.**\
Why: a check of the rules against current research methods on 8 Dec 2026 found ten that no rule and no open draft covered, and the owner decided "480a: all ten". A ChatGPT reasoning chat drafted each rule with its own red team, a Claude session red-teamed each independently, a text went in only where both agreed, and the last four disagreements were settled by worked counterexamples. HRP adds three entries to StudyDesignCapabilityMatrix (earlier detection; test-negative or care-seeking samples; natural assignment and instrumental variables), a paragraph to step QA9 (treatment chosen because of the condition) and one to SupportingChecks (exposure recalled after the outcome), and the rules StudyTrustworthinessScreen, UnmeasuredCauseStrength, AdjustmentForMediatorsAndCommonEffects and MissingOutcomeHandling. Universal adds the Conclusion-versus-result check beside the Citation-entailment check. The always-loaded core of each file is unchanged. Five cases in `docs/owner-regressions.md` test three of the rules. The research style's adjustment setting (owner answer 279a) is unchanged: on its default the answer still mentions only adjustments that look doubtful, and AdjustmentForMediatorsAndCommonEffects says which kinds are.\
Not done: rules for robustness across analyses, what a trial's effect means when people stop treatment, tool-name updates, small-study effects, non-inferiority and unit-of-analysis errors, which draft 640's methods audit discusses; none is a rule yet; a named statistic or tool made mandatory; a seventh blocking final check. · Decided: 8 Dec 2026 (owner answer 480a); texts agreed 9 Dec 2026; in a draft, not released.
