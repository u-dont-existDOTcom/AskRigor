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

1. Keep the ordinary catalogs and task state on main. Pass a complete study audit in `later_inputs.audit`; after the 16 December review, send the ordinary top-level review `audit` beside `later_inputs.review_decision_map`.
2. Verify every map citation on the acquired document without increasing independent audit coverage.
3. Identify material alternatives using explicit judgments. Keep analyses of different targets separate.
4. Have the audit result explain how estimates change with analytical choices, as a note that never blocks.
5. Compare paired answers for a published many-analysis study, a sensitivity analysis in a systematic review and a routine trial. Use the same question, sources, model and developer environment in both arms. Preserve full calls and answers separately from the blind judge packet and its key. No paid API.
6. Keep any proposed short form separate pending evidence and review. No protocol edit or deployment.


## Review rounds — 16 December

Round 1: gate the optional invitation on `ASKRIGOR_DECISION_MAP=dev` for development accounts on supported clients only; retain the ordinary review audit beside its separate later map; return a bounded hash and counts in the validation result while preserving the full map in the held contribution; disclose this on the existing privacy surfaces.

Round 2: exercise both registered tools with map lists at their item caps, validate the registered result schemas and byte budget, and compare filed-map hashes to the result summaries. Test both development invitations with and without maps. Refuse a direct review map with only the supported submission path. Correct the state, switch provenance and PR description. The shared contract now caps serialized JSON at 9,500 UTF-8 bytes and tests both boundaries through registered tools. The structured owner review of either capped fixture fits the result limit, but the ordinary proposal is not aggregate-bounded: even without a map it permits 100 program fingerprints with up to 60 component/co-intervention entries each, repeats analysis sections and findings, and sends a second JSON copy to text clients. At the map cap the two synthetic text-client owner results measured 52,241 study and 50,621 review bytes, above the 40,000-byte limit. Retain the 9,500-byte cap: the larger existing realistic (unpadded) study decision-map fixture is 8,219 bytes with two block identifiers, or 8,201 bytes on the staged study’s single block. Its actual text-client owner-review result already measures 49,123 bytes, while the 7,255-byte unpadded review map yields 45,611 bytes. A lower cap that kept both owner results under 40,000 bytes could not admit even these existing realistic maps (Claude’s [second answer](https://github.com/u-dont-existDOTcom/AskRigor/pull/651#issuecomment-7779961799)). Per [Claude’s answer](https://github.com/u-dont-existDOTcom/AskRigor/pull/651#issuecomment-7779856124), measuring real proposals and paging the exact owner-review payload without dropping, refusing or truncating anything is a separate follow-up after this draft lands. The trial remains unrun.
