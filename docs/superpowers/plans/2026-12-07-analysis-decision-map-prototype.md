# Optional analysis decision-map prototype

Date: 2026-12-08

Updated 16 December 2026. Draft under revision, no deployment.

Branch: `task/analysis-decision-map-prototype-20261207`
Base updated to `cebc70586`

## Owner decision — 2026-12-08

The owner confirmed: “yes draft branch is good then i will have claude review and merge”. Implementation/runtime source changes are therefore permitted on this draft branch. This worker may publish the branch and keep PR #651 in draft; Claude review and merge remain with the owner. No merge, release or deployment is authorized here.


## Owner objective

Implement the optional analysis-decision-map proposal from the general AskRigor multiverse-methodology synthesis. Extend the existing source-linked individual-study and systematic-review audit workflows. Make material analytical choices and their consequences explicit without making multiverse analysis mandatory or turning specification counts into evidence.

The general research synthesis remains in draft PR #640, including memo 17, “Multiverse Analysis and Analytic Flexibility.” This implementation branch is based on main and does not depend on merging that documentation PR.

## Revision requested on 8 December

1. Keep the ordinary catalogs and task state on main. Pass a complete study or review audit in `later_inputs.audit`.
2. Verify every map citation on the acquired document without increasing independent audit coverage.
3. Identify material alternatives using explicit judgments. Keep analyses of different targets separate.
4. Have the audit result explain how estimates change with analytical choices, as a note that never blocks.
5. Compare paired answers for a published many-analysis study, a sensitivity analysis in a systematic review and a routine trial. Use the same question, sources, model and developer environment in both arms. Preserve full calls and answers separately from the blind judge packet and its key. No paid API.
6. Keep any proposed short form separate pending evidence and review. No protocol edit or deployment.
