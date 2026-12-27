// W200 measurement only: canonical protocol text is not changed.
// The full old/new wording and counterexamples are in docs/superpowers/plans/2026-12-27-w200-audit-steps.md.
export const AUDIT_STEP_INTRO = "Where the paper's facts fit a line below, do its step and put the result into that heading's finding: own sums with the printed numbers, marked approximate; if a number is missing, say which. No fit: nothing extra. Tell the person only what changes the conclusion or how far to trust it.";
export const AUDIT_STEP_HEADINGS = {
  "denominators_crossover_attrition_and_missing_data": [
    "A paper claims one assigned treatment is better for a yes-or-no result per person at the same time, but fewer people have a result than were assigned: count the missing as bad in the group the claim favors and as good in the other. Show the assumed counts and crude risks. If the point advantage disappears, say how many missing results it takes; if it holds even then, say so. Do it even if the paper reports its own check. Not for averages, unequal follow-up, equivalence or noninferiority trials.",
    "Group sizes and event counts stand in text, tables and flow chart: add them up and compare counts for the same people, outcome and time. A serious gap nobody explains: give the conclusion with and without this study. A gap alone is no sign of wrongdoing."
  ],
  "outcomes_measurement_and_selective_reporting": [
    "The methods name a main outcome or several: set their results and ranges beside what the abstract concludes (check the registration if available). If the conclusion leans on another outcome, a subgroup or a change within one group, lead with the main results. No clear difference doesn't mean equal. In an intervention study with no named main outcome, say so.",
    "The exposure was asked about after the person answering or asking knew the outcome: look for a check against earlier records. None: the link may partly reflect how people report or are asked, in either direction.",
    "Earlier detection is judged by survival from diagnosis, cases found or stage: look for outcomes in both groups, among everyone assigned by lot to the offer or its comparison, counted from assignment. None: these figures alone can't show benefit."
  ],
  "results_uncertainty_and_analysis_flexibility": [
    "No assignment by lot, and a consequential association is read as cause (positive risk ratio R; odds or hazard ratio only if the outcome is rare): with M the larger of R and 1/R, an equally strong hidden cause would need ties of M+sqrt(M*(M-1)) to exposure and outcome to explain the estimate; the same for the interval end nearest 1 (1 if the interval includes 1). Is such a cause plausible here, compared with measured causes or outside evidence on that scale? No suitable inputs: say what is missing. This covers hidden causes only, not proof of causation.",
    "For a causal estimate, something adjusted for, matched on or required for entry could itself be changed by the exposure, or be a common effect of causes of the exposure and outcome: explain what conditioning could change and give comparable results with and without it if shown; neither is surely right. That it was measured later isn't enough."
  ],
  "population_selection_and_transport": [
    "Everyone got in by seeking care or a test: find how many went untested, by exposure if shown. Check whether seeking care or testing differs with exposure and outcome, or whether the exposure affects comparison illnesses. Say whom the figure covers; explain how selection could change it, if supported."
  ],
  "comparator_program_and_competence": [
    "A treatment was started, switched or stopped without assignment by lot for a health reason that could also predict the outcome: find a comparison with people starting a plausible alternative for the same reason. Check former against never-users and whether early signs prompted treatment. If reasons or timing are unmeasured, they may explain the link."
  ],
  "allocation_blinding_and_deviations": [
    "Groups were set by an offer, rule, cutoff or gene: work out how much the exposure really differed. Report the comparison by assignment; call it causal only if justified. An effect of exposure itself also needs the assignment independent of outcome causes, no other causal route and assumptions for that effect (such as no opposite uptake or cutoff continuity). A local or lifelong effect need not hold for everyone."
  ]
} as const;
