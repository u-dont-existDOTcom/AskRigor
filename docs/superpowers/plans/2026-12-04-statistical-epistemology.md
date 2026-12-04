# Statistical epistemology improvements — review proposal, 2026-12-04

Owner request: archive the KCOR investigation, make it discoverable under Statistical evaluation of data and Vaccines / Steve Kirsch, improve the study-analysis page and integrate durable epistemic lessons into AskRigor's protocols.

## Changes

Amend existing HRP quantitative risk audit QA8 and QA9 and CausalInferenceDiscipline; amend Universal epistemics. No new hard gate, evidence hierarchy override, medical recommendation, or universal distrust of observational studies. The method's statistical precision, validation, causal identification and decision relevance must be assessed separately. Existing null-evidence and evidence-weighting requirements remain in force. Exact proposed wording is in the two canonical protocol source diffs. This is a draft scientific-method change; owner/independent review and normal protocol version, manifest and release checks are required before deployment. Existing version labels are retained during draft review; final release must increment and repin them as required.

## Case study and website

The draft adds an editorial statistical-evaluation collection and a Steve Kirsch/KCOR topic cross-linked from the Vaccines health subcategory. One evidence archive; no duplicated accepted findings or invented review status. The existing five Louisiana findings remain at their own topic and URLs. The case study is expressly unreviewed and noindex; a response is not claimed until explicitly approved for publication. The public how-to-research page explains estimands, identification, uncertainty, independent validation and endpoint limits in lay terms.

## Acceptance examples (semantic review required)

- Equal randomized null arms: an accepted reported interval should achieve nominal empirical coverage, not merely have its median near one. Report every generated dataset, diagnostic acceptance and failures; do not generalize a particular simulation's frequency to other configurations.
- Deterministic original inputs repeated 500 times with varying bootstrap draws: distinguish fixed-input resampling from repeated-sample coverage. Do not claim the bootstrap method itself failed without testing it.
- Two different causal stories giving identical observed mortality: name unresolved alternatives; do not claim the confounder exists or assume its direction. A well-designed adequately powered randomized comparison can identify a causal effect, and observational identification remains possible under justified assumptions.
- A case-only study estimating the distribution of death timing does not estimate population death risk; an odds ratio is not automatically a risk ratio.
- A persistent proportional effect removed by a baseline anchor is a limit of that contrast, not automatically a computational error.
- A study of a specific disease outcome or short follow-up cannot establish overall net benefit or absence of rare or delayed harms. State what was measured and what remains unresolved in the main answer, in both directions.
- A source's reported confidence interval is not proof of identification. Check uncertainty in the baseline and fitted adjustments when material, and do not conflate different estimands.
- Positive control: well-supported causal evidence warrants proportionate confidence; do not add ritual skepticism, require synthetic tests for ordinary literature, or bury the key limitation at the end of the answer.

## Verification and release

Run the relevant protocol, manifest, topic route, Atlas health and public-site checks, and independent review of the scientific wording. Update root versions and all required release manifests, pin snapshots and generated bundles in the normal authorized release workflow. Verify actual live routes after deployment. No production publication or protocol activation is implied by this draft.
