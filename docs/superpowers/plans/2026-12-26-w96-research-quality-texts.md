# W96 — what a caller's AI reads in draft 589

Compared with the exact current line, `daf6f064250d30bb30848870b45228f800a5fa82`, after the single merge into this draft and the W96 attack. Capture revision: `efebc34034c8e040ebe0c0418ff288287327a99c`. The [hosted paired print](https://github.com/u-dont-existDOTcom/AskRigor/actions/runs/51883086243/job/160406923215) ran the same synthetic fixture against both revisions; find each named case between W96-BEGIN and W96-END. These are excerpts of the **printed** full results and runtime schema, not proposed replacement text or a list of source-code literals. In the examples, site, product, DOI, query and results are invented solely to exercise the contract. The prose below quotes exact returned wording; surrounding heading/interpretation is mine. Identical guides are quoted once and their places named; the individual cases record their own changed diagnostics. Receipt proofs, account bindings, opaque round tokens, timestamps and IDs are data rather than instructions and are not copied into this inventory.

## 1. Claim-level review OFF — changes a person's AI may receive regardless of that switch

These branches are conditional on the question, the tool call, and the client's existing planner mode: they are not all sent to every conversation. No trial instruction to inspect evidence fit is included here.

### 1.1 Registration, ordinary plan and source-first plan

`manage_research_access / register_plain_answer`, ChatGPT content text and, with a supplied source, the compact menu-shape text (cases `registration-chatgpt`, `registration-source-first`). Old surrounding words:
```text
discovery, true only for the open discovery search of an open request (HRP OpenDiscoveryBeforeShortlist), which AskRigor then always recommends too; and minutes, [low, high], only for a task of kind other or one much longer or shorter than its kind's usual time}
```
New:
```text
discovery, true only for the open discovery search of an open request (HRP OpenDiscoveryBeforeShortlist), which AskRigor then always recommends too; coverage {kind: historical_route or regional_product, target} or {kind: principal_community, target, why, exposure, route, duration, outcome} when older routes, regional products or specialist communities could change the answer; and minutes, [low, high], only for a task of kind other or one much longer or shorter than its kind's usual time}
```
On registration-text-client, structured `next_step` instead; text content's shape remains the old one. Old:
```text
Fill in menu_outline for your plan_research call.
```
New:
```text
Add a task with coverage {kind: historical_route or regional_product, target} or {kind: principal_community, target, why, exposure, route, duration, outcome} when older routes, regional products or specialist communities could change the answer. Fill in menu_outline for your plan_research call.
```
On registration-source-first-text-client, structured `next_step` instead; text content's shape remains the old one. Old:
```text
discovery, true only for the open discovery search of an open request (HRP OpenDiscoveryBeforeShortlist), which AskRigor then always recommends too; and minutes, [low, high], only for a task of kind other or one much longer or shorter than its kind's usual time}
```
New:
```text
discovery, true only for the open discovery search of an open request (HRP OpenDiscoveryBeforeShortlist), which AskRigor then always recommends too; coverage {kind: historical_route or regional_product, target} or {kind: principal_community, target, why, exposure, route, duration, outcome} when older routes, regional products or specialist communities could change the answer; and minutes, [low, high], only for a task of kind other or one much longer or shorter than its kind's usual time}
```
The `menu_outline` example itself is unchanged. The richer registrations still preserve their previous rules (urgent action, source inspection, open discovery, steering). The optional new shape has a response-size boundary: in the prior synthetic HRP-core sizing regression the old core could fit when the extra guide could not; the guide is omitted rather than ejecting the core. This remains an owner decision, not a guarantee that every response contains the guide.

### 1.2 Planner's own-AI request and task input

In the existing own-AI planner's `rubric`, after the open-discovery paragraph and before “When the question takes something for granted”, the old text had no coverage paragraph. New:
```text
Add a task with coverage {kind: historical_route, target: the exact route} when older terms, primary
books, citation trails and specialist studies could change the answer. Keep routes and populations distinct.
For a regional product, use coverage {kind: regional_product, target: the product or question} to check
local names, the maker, studies, trial registrations and official records. Distinguish measured outcomes,
dispensing and legal permission. Before sampling firsthand reports, use coverage {kind: principal_community,
target: the specialist community, why, exposure: the dose or exposure, route, duration, outcome}.
Say why the community matters and keep other exposures separate.
In your structured reply use null for coverage when it does not apply.
```
Rubric version changed from `2026-11-27.3` to `2026-12-01.1`. `reply_schema.properties.tasks.items` adds coverage (required, with null allowed); prior required list: ["task","kind","could_change","person_asked","sources","discovery"]. New required list: ["task","kind","could_change","person_asked","sources","discovery","coverage"]. New property:
```json
{
  "anyOf": [
    {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "historical_route"
          ]
        },
        "target": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "target"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "regional_product"
          ]
        },
        "target": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "target"
      ],
      "additionalProperties": false
    },
    {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "principal_community"
          ]
        },
        "target": {
          "type": "string"
        },
        "why": {
          "type": "string"
        },
        "exposure": {
          "type": "string"
        },
        "route": {
          "type": "string"
        },
        "duration": {
          "type": "string"
        },
        "outcome": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "target",
        "why",
        "exposure",
        "route",
        "duration",
        "outcome"
      ],
      "additionalProperties": false
    },
    {
      "type": "null"
    }
  ]
}
```
In the runtime manual `researchMenu.tasks[].coverage` schema (case `plan-task-schema`) previously absent, new description:
```text
Add a task with coverage {kind: historical_route, target: the exact route} when older terms, primary
books, citation trails and specialist studies could change the answer. Keep routes and populations distinct.
For a regional product, use coverage {kind: regional_product, target: the product or question} to check
local names, the maker, studies, trial registrations and official records. Distinguish measured outcomes,
dispensing and legal permission. Before sampling firsthand reports, use coverage {kind: principal_community,
target: the specialist community, why, exposure: the dose or exposure, route, duration, outcome}.
Say why the community matters and keep other exposures separate. Leave coverage out when it does not apply.
```
Same three object shapes, but optional rather than null, and nonempty string bounds. The submitted own-AI request uses the same rubric and schema as the server planner; that does not switch on own-AI planning for a person who did not already have it.
The intentionally invalid own-AI submission (the existing mode was enabled in the synthetic fixture after registration of handlers): same complete error on both lines; no new words here.

### 1.3 Plan_research — permitted plan, refusal and ask

When the plan says go_on and contains a coverage task (historical, regional or community), the content and structured `next_step` both append the following; before, neither had this guide. The prior content ended “say nothing about the rest unless the person asks.” The prior next_step ended “In the answer's What I did lines, say what the timed-out task reached.” New:
```text
This plan records intended searches, not searches already done. Pass researchMenu.coverage_receipt unchanged with your other receipts in finalize_research. Carry researchMenu.coverage_plan unchanged as later_inputs.research_coverage.plan. Give research_coverage.results with task (the task number), source, state searched, limited or pending, and the actual query and answer_quote for searched work. For an external search give link (the AI's declared source, not verified by AskRigor); trial_registrations requires a matching ClinicalTrials.gov receipt even with a link. For incomplete work give reason. Use historical_terms, primary_books, citation_chains and specialist_studies for a historical route, and local_names, maker, studies, trial_registrations and official_records for a regional product. Use community for the principal specialist community and give matching_reports and the same query in community_searches. Say what the sources establish and bound missing reports to the searches and material reached.
```
A new additional content text block and matching fields in `structuredContent.researchMenu` provide the signed plan/receipt; previously absent. Exact field names in the text block (the values are specific to the synthetic run):
```text
researchMenu.coverage_plan: [synthetic value omitted]
researchMenu.coverage_receipt: [synthetic value omitted]
```
Example rows from printed structured plan:
```json
[
  {
    "task": 1,
    "coverage": {
      "kind": "historical_route",
      "target": "leaf infusion"
    }
  }
]
```
The regional and specialist scope objects are respectively:
```json
[
  {
    "task": 1,
    "coverage": {
      "kind": "regional_product",
      "target": "Synthetic product"
    }
  }
]
```

```json
[
  {
    "task": 1,
    "coverage": {
      "kind": "principal_community",
      "target": "Specialist Forum",
      "why": "Specialist reports",
      "exposure": "rinse",
      "route": "oral rinse",
      "duration": "two weeks",
      "outcome": "continued use"
    }
  }
]
```
In `plan-refused`, the existing instructions remain and the echoed menu (in text and `corrected_later_inputs`) adds the coverage object. Old task:
```json
{
  "task": "Search the synthetic historical or specialist records",
  "kind": "<study_search|abstract_screen|full_text|method_audit|forum_thread|video_comments|video_claims|trial_registry|other>",
  "sources": 1,
  "could_change": "conclusion"
}
```
New task:
```json
{
  "task": "Search the synthetic historical or specialist records",
  "kind": "<study_search|abstract_screen|full_text|method_audit|forum_thread|video_comments|video_claims|trial_registry|other>",
  "sources": 1,
  "could_change": "conclusion",
  "coverage": {
    "kind": "principal_community",
    "target": "Specialist Forum",
    "why": "Specialist reports",
    "exposure": "rinse",
    "route": "oral rinse",
    "duration": "two weeks",
    "outcome": "continued use"
  }
}
```
In `plan-invalid-coverage`, the before fixture omits the new field because it did not exist; the after fixture sends a bad coverage kind. Result text (the unchanged prior successful-plan instructions are not a counterpart to this validation error):
```text
AskRigor could not read this plan_research call's menu, so it planned nothing: later_inputs.researchMenu.tasks[0].coverage.kind: Invalid discriminator value. Expected 'historical_route' | 'regional_product' | 'principal_community'.
Call manage_research_access with action plan_research again with these later_inputs, built from yours, after replacing each <...> with one of the values it lists (a task's kind, and could_change: whether the task could change the conclusion, how sure the answer is, or only detail); the allocation, once the person gives one, goes inside researchMenu: {"researchMenu":{"research_target":"What is known about the synthetic shrub's leaf infusion?","steering_choice":"none","tasks":[{"task":"Search the synthetic historical or specialist records","kind":"study_search","sources":1,"could_change":"conclusion"}]}}
```
In `plan-ask`, the existing instructions remain and the echoed menu (in text and `you_decide_later_inputs`) adds the coverage object. Old task:
```json
{
  "task": "Search the synthetic historical or specialist records",
  "kind": "study_search",
  "sources": 1,
  "could_change": "conclusion"
}
```
New task:
```json
{
  "task": "Search the synthetic historical or specialist records",
  "kind": "study_search",
  "sources": 1,
  "could_change": "conclusion",
  "coverage": {
    "kind": "historical_route",
    "target": "leaf infusion"
  }
}
```
Refusal and ask do not issue a coverage receipt or authorize search. An accepted marked plan can still carry the old forum-trigger reminder: mark a real community task as a forum_thread (not the intentionally generic study_search used by these synthetic fixtures). A scope label is not a substitute for the actual task or a person's approval.

### 1.4 Finalize_research — accepted later inputs

Runtime `later_inputs` shape, previously absent: `research_coverage` (optional plan plus results, as above; same description as the printed accepted-plan guide), and `review_reading_targets` (optional list of site/product/positive target/optional shortfall). New written-review description:
```text
When rare experiences matter, give a written-review reading target for each relevant site and exact product, and the reason for any shortfall. AskRigor compares it with the count you declared in review_corpora.
```
The exact `evidence_match` property is absent with the switch off. The actual unknown-input note printed by the final check advertises the two new always-on field names.

**final-unknown-later-input** (ready_with_limits → ready_with_limits):
- `notes` old (removed/replaced):

```text
later_inputs.w96_probe: dropped. Unknown later input "w96_probe" for finalize_research. Its later inputs: effect_review, balance, full_research_pending, community_reading, material_identity, reported_execution, textual_absences, community_evidence, treatment_choice, open_leads, another_pass_estimate, findings_card, source_lines, study_map, user_observations, community_leads, source_reading, audit_limits, name_forms, key_name, search_coverage, claim_coverage, findings_save, safety_limits, asked, ai_readings, research_dossier, news_card, open_discovery, health_question.
```
  New:

```text
later_inputs.w96_probe: dropped. Unknown later input "w96_probe" for finalize_research. Its later inputs: effect_review, balance, full_research_pending, community_reading, material_identity, reported_execution, textual_absences, community_evidence, treatment_choice, open_leads, another_pass_estimate, findings_card, source_lines, study_map, user_observations, community_leads, source_reading, audit_limits, name_forms, key_name, search_coverage, research_coverage, review_reading_targets, claim_coverage, findings_save, safety_limits, asked, ai_readings, research_dossier, news_card, open_discovery, health_question.
```

**final-trial-off** (ready_with_limits → ready_with_limits):
- `notes` old (removed/replaced):

```text
later_inputs.evidence_match: dropped. Unknown later input "evidence_match" for finalize_research. Its later inputs: effect_review, balance, full_research_pending, community_reading, material_identity, reported_execution, textual_absences, community_evidence, treatment_choice, open_leads, another_pass_estimate, findings_card, source_lines, study_map, user_observations, community_leads, source_reading, audit_limits, name_forms, key_name, search_coverage, claim_coverage, findings_save, safety_limits, asked, ai_readings, research_dossier, news_card, open_discovery, health_question.
```
  New:

```text
later_inputs.evidence_match: dropped. Unknown later input "evidence_match" for finalize_research. Its later inputs: effect_review, balance, full_research_pending, community_reading, material_identity, reported_execution, textual_absences, community_evidence, treatment_choice, open_leads, another_pass_estimate, findings_card, source_lines, study_map, user_observations, community_leads, source_reading, audit_limits, name_forms, key_name, search_coverage, research_coverage, review_reading_targets, claim_coverage, findings_save, safety_limits, asked, ai_readings, research_dossier, news_card, open_discovery, health_question.
```

### 1.5 Final-check coverage diagnostics

These are actual `notes` and `limits` (also shown in the full content's notes and panel limits, respectively). **Wording repair after the accepted join:** the coverage limits below replace the earlier print's “The plan still leaves … open” wording. The registered-tool regression asserts the revised lines for every source in both structured limits and text content, with no declaration, a declared incomplete search with reason, an unmatched declared search, and an identifiable but invalid search declaration. The original paired print predates this repair. Old result had no corresponding line unless explicitly shown. A passing status is not proof of a complete search.

**final-missing-plan** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
plan_research issued a coverage plan. Pass it unchanged in later_inputs.research_coverage.plan and report the searches in later_inputs.research_coverage.results.
```

**final-plan-receipt-retry** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
plan_research issued a coverage plan. Pass it unchanged in later_inputs.research_coverage.plan and report the searches in later_inputs.research_coverage.results.
```

**final-open-historical** (ready_with_limits → ready_with_limits):
- `limits` old — no corresponding line.
  New:

```text
No completed search of older names and terms for leaf infusion was reported.
No completed search of primary books for leaf infusion was reported.
No completed search of citation trails for leaf infusion was reported.
No completed search of specialist studies for leaf infusion was reported.
```

**final-open-regional** (ready_with_limits → ready_with_limits):
- `limits` old — no corresponding line.
  New:

```text
No completed search of local names for Synthetic product was reported.
No completed search of the maker's records for Synthetic product was reported.
No completed search of studies for Synthetic product was reported.
No completed search of trial registrations for Synthetic product was reported.
No completed search of official records for Synthetic product was reported.
```

**final-open-community** (ready_with_limits → ready_with_limits):
- `limits` old — no corresponding line.
  New:

```text
No completed search of the principal community (Specialist Forum) was reported.
```

**final-bad-coverage-entries** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
The search entry at research_coverage.results[0] is incomplete or invalid: task.
The search for maker records does not match a source planned for task 2.
Give one search entry for older names and terms in task 1.
For older names and terms in task 1, give the matching search and the answer's own words on what it found.
Give the reason the older names and terms search was reported as incomplete in task 1.
```

- `limits` old — no corresponding line.
  New:

```text
A search of older names and terms for leaf infusion was reported, but AskRigor could not match the required search declaration and answer quote.
No completed search of primary books for leaf infusion was reported. Reported reason: The archive was closed.
No completed search of citation trails for leaf infusion was reported.
No completed search of specialist studies for leaf infusion was reported.
```

**final-wrong-community** (ready → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
For the principal community (Specialist Forum) in task 1, give the matching search and the answer's own words on what it found.
```

- `limits` old — no corresponding line.
  New:

```text
A search of the principal community (Specialist Forum) was reported, but AskRigor could not match the required search declaration and answer quote.
```

**final-wrong-coverage-proof** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
Use the coverage_plan from plan_research for this question and account.
```

- `limits` old — no corresponding line.
  New:

```text
The search coverage plan could not be matched to this research.
```

The receipt-only retry printed `round={"number":1,"limit":10}` (old {"number":1,"limit":10}), `turn_already_passed=true` (old true). The extra plan receipt increases receipt count only, not work or round. The prior and after result headers are, respectively: 
```text
Research finalization: ready_with_limits; 0 next step(s), 1 limit(s) to state; 2 receipt(s) verified.
```

```text
Research finalization: ready_with_limits; 0 next step(s), 1 limit(s) to state; 3 receipt(s) verified.
```
 The unchanged retry summary is: 
```text
The submitted research inputs are unchanged. The required fixes and limits are unchanged. Required fixes: 0 new, 0 resolved, 0 unchanged. This draft needs no further check.
```
The ordinary last-check instructions stay as they were.

### 1.6 Final-check written-review counts

These are printed declarations, not a count verified by AskRigor. Corrected count and target handling can alter the product identity/report and the community lane. The old warning that ratings and written reviews differ stays; do not interpret a rating total as review reading.

**final-missing-review-corpus** (ready_with_limits → ready_with_limits):
- `notes` old (removed/replaced):

```text
community_searches for Synthetic Reviews lists reviews read on a review site: give review_corpora, with each product, how many reviews the site shows, how many you read and how you chose them.
```
  New:

```text
community_searches for Synthetic Reviews lists reviews read on a review site: give review_corpora, with each product, how many reviews the site shows, how many you read and how you chose them. When rare experiences matter, give later_inputs.review_reading_targets as a list of {community, product, target, shortfall}: name the review site and exact product, give the number of written reviews you aimed to read, and explain any shortfall.
```

**final-invalid-review-count** (ready_with_limits → ready_with_limits):
- `notes` old (removed/replaced):

```text
Give outcome_search or outcome_search_boundary for Synthetic tea 200 mg in Synthetic Reviews: the searches run within the review text for the outcome and their directions, or why that search could not run.
```
  New:

```text
Explain the written-review reading shortfall for Synthetic tea 200 mg in Synthetic Reviews in review_reading_targets.
```

- `limits` old — no corresponding line.
  New:

```text
The research aimed to read 20 written reviews of Synthetic tea 200 mg in Synthetic Reviews and the number reached is unconfirmed.
```

- `must_report` old (removed/replaced):

```text
Synthetic Reviews, Synthetic tea 200 mg: 893 exact-product review(s), 0 variant-unresolved review(s), 0 other-variant review(s) excluded.
Synthetic Reviews, Synthetic tea 200 mg: 893 star ratings shown; 12 written reviews shown; 893 reviews read; selection all; outcome-search boundary: not given.
```
  New — no corresponding line.

**final-target-shortfall** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
Explain the written-review reading shortfall for Synthetic tea 200 mg in Synthetic Reviews in review_reading_targets.
```

- `limits` old — no corresponding line.
  New:

```text
The research aimed to read 20 written reviews of Synthetic tea 200 mg in Synthetic Reviews and 12 were reported read.
```

**final-target-shortfall-explained** (ready_with_limits → ready_with_limits):
- `limits` old — no corresponding line.
  New:

```text
The research aimed to read 20 written reviews of Synthetic tea 200 mg in Synthetic Reviews and 12 were reported read. Only twelve written reviews were accessible.
```

**final-target-no-read** (ready_with_limits → ready_with_limits):
- `notes` old (removed/replaced):

```text
Give outcome_search or outcome_search_boundary for Synthetic tea 200 mg in Synthetic Reviews: the searches run within the review text for the outcome and their directions, or why that search could not run.
```
  New:

```text
Explain the written-review reading shortfall for Synthetic tea 200 mg in Synthetic Reviews in review_reading_targets.
```

- `limits` old — no corresponding line.
  New:

```text
The research aimed to read 20 written reviews of Synthetic tea 200 mg in Synthetic Reviews and the number reached is unconfirmed.
```

- `must_report` old (removed/replaced):

```text
Synthetic Reviews, Synthetic tea 200 mg: 12 exact-product review(s), 0 variant-unresolved review(s), 0 other-variant review(s) excluded.
Synthetic Reviews, Synthetic tea 200 mg: 893 star ratings shown; 12 written reviews shown; 12 reviews read; selection all; outcome-search boundary: not given.
```
  New — no corresponding line.

**final-target-invalid** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
review_reading_targets[0].target: dropped: needs at least 1 as its value.
review_reading_targets[0]: dropped as a whole, since its required target could not be used: send it again with that field usable, or leave it out.
```

**final-target-reached** (ready_with_limits → ready_with_limits):
- `must_report` old — no corresponding line.
  New:

```text
The research aimed to read 10 written reviews of Synthetic tea 200 mg in Synthetic Reviews and reported reading 12.
```

**final-target-duplicate-corpora** (ready_with_limits → ready_with_limits):
- `notes` old (removed/replaced):

```text
Give outcome_search or outcome_search_boundary for Synthetic tea 200 mg in Synthetic Reviews: the searches run within the review text for the outcome and their directions, or why that search could not run.
If this chat's AskRigor tool has no such field, its tool list is outdated: tell the user, in their language, that AskRigor has been updated since this app loaded its tools, and that refreshing AskRigor in the app's settings and starting a new chat loads the current list. If it has the field, its tool list is current: give the field, and say nothing to the user about refreshing.
```
  New:

```text
Give one combined written-review count for Synthetic tea 200 mg in Synthetic Reviews so a review is counted once.
```

- `limits` old — no corresponding line.
  New:

```text
The research aimed to read 20 written reviews of Synthetic tea 200 mg in Synthetic Reviews, but the distinct number reached is unconfirmed.
```

- `must_report` old (removed/replaced):

```text
Synthetic Reviews, Synthetic tea 200 mg: 12 exact-product review(s), 0 variant-unresolved review(s), 0 other-variant review(s) excluded.
Synthetic Reviews, Synthetic tea 200 mg: 893 star ratings shown; 12 written reviews shown; 12 reviews read; selection all; outcome-search boundary: not given.
Synthetic Reviews, Synthetic tea 200 mg: 12 exact-product review(s), 0 variant-unresolved review(s), 0 other-variant review(s) excluded.
Synthetic Reviews, Synthetic tea 200 mg: 893 star ratings shown; 12 written reviews shown; 12 reviews read; selection all; outcome-search boundary: not given.
Synthetic Reviews (12 review(s) of Synthetic tea 200 mg read; 12 review(s) of Synthetic tea 200 mg read): Benefits: Two reported a change. No effect: Two reported no change. Adverse: One reported nausea. Effect on the answer: These reports alone cannot establish an effect. Report this lane in the answer, naming Synthetic Reviews and linking a thread you read, even if its signal is weak. Then copy the sentences that report it into the entry's answer_quotes.
```
  New:

```text
Synthetic Reviews (written-review count unconfirmed for Synthetic tea 200 mg): Benefits: Two reported a change. No effect: Two reported no change. Adverse: One reported nausea. Effect on the answer: These reports alone cannot establish an effect. Report this lane in the answer, naming Synthetic Reviews and linking a thread you read, even if its signal is weak. Then copy the sentences that report it into the entry's answer_quotes.
```

**final-target-conflicting** (ready_with_limits → ready_with_limits):
- `notes` old — no corresponding line.
  New:

```text
Give one written-review reading target and shortfall for Synthetic tea 200 mg in Synthetic Reviews.
```

- `limits` old — no corresponding line.
  New:

```text
The declared written-review reading targets or shortfall reasons for Synthetic tea 200 mg in Synthetic Reviews disagree; intended coverage is unconfirmed.
```

No target does not mean no reviews were read; no count with an unread or ambiguous corpus becomes reliable because the person aimed for a large number. A target may be reached, short with/without a reason, or unconfirmed. Identical target declarations do not multiply the report. No extra mandatory search or proof of actual web reading was added.

## 2. Shorter list — what the developer's claim-level review switch adds

### 2.1 Active plan and runtime declaration

When the switch holds for the account at a go_on, non-light plan for the same question: `plan-trial-on` appends this to the content and structured next_step, and the active runtime `later_inputs.evidence_match` schema has the same description. Prior line and switch OFF: absent.
```text
Use this in your existing review of whether the sources support the claims, not as a separate AI reading or another final-check round. Reuse passages that already give the required setting, comparison or limits for another check; do not repeat them just for this declaration. Before summarizing a result that could change the answer, compare its setting, population, exposure, comparison, outcome and follow-up with what the person asked. State the study setting and exact comparison beside the result. Say which parts apply and which remain unanswered. Give animal and laboratory results their measured outcomes and distinguish what is known in people within the same prose block as that result. If you offer chance as an explanation for firsthand reports, use a sourced estimate from a comparable untreated group over the same period or state that the rate is unknown. Record one later_inputs.evidence_match entry per result, with claim_quote, scope_quote, the source_ids when cited, fit direct, indirect or unknown and fit_quote when limited, layer human, animal, laboratory or community and human_quote for animal or laboratory evidence. For a chance explanation give chance {state matched or unknown, quote, source_ids when matched}. Copy every quote from the draft. You judge whether the evidence fits. AskRigor checks the declared passages and source identifiers.
```
The runtime schema adds the optional array `evidence_match`; 1–20 entries when supplied; each entry has required claim_quote, scope_quote, fit and layer, optional source_ids, fit_quote, human_quote and chance. The unknown-input note while ON lists the same existing fields plus `evidence_match` at its end.

### 2.2 Trial setting

In the dev-only `set_research_trial` result (trial-window-on), before this switch there was no clause or `researchTrial.evidenceMatch` member. New:
```text
the claim-level review of how the evidence fits is on
```
In the dev-only `set_research_trial` result (trial-window-off), before this switch there was no clause or `researchTrial.evidenceMatch` member. New:
```text
the claim-level review of how the evidence fits is off, with no window
```

### 2.3 Final check, notes only

Old/disabled: no claim-level notes, and attempted evidence_match was unknown (see 1.4). New enabled output in the complete `final-trial-on` and `final-trial-missing-claim` cases; the latter reports the absent claim instead of meaningless same-block checks. Exact unique notes:
```text
later_inputs.w96_probe: dropped. Unknown later input "w96_probe" for finalize_research. Its later inputs: effect_review, balance, full_research_pending, community_reading, material_identity, reported_execution, textual_absences, community_evidence, treatment_choice, open_leads, another_pass_estimate, findings_card, source_lines, study_map, user_observations, community_leads, source_reading, audit_limits, name_forms, key_name, search_coverage, research_coverage, review_reading_targets, claim_coverage, findings_save, safety_limits, asked, ai_readings, research_dossier, news_card, open_discovery, health_question, evidence_match.
evidence_match[0] should show the study setting and comparison beside the result.
evidence_match[0] should say beside the result what applies and what still needs evidence.
evidence_match[0] should say what is known in people within the same prose block as the result.
evidence_match[0] cites a source outside key_sources. Give this result's key source identifiers.
evidence_match[0] should show the sourced estimate for a comparable untreated group over the same time or say that its rate is unknown.
Claim-level declaration feedback only: use these notes with an ordinary review or correction already needed, or for a later answer. They do not by themselves justify changing a passing draft or another finalize_research call.
evidence_match[0] needs the result's exact words from the draft.
```
Both cases passed with no next steps. Identical entries do not repeat the feedback. A missing claim does not then produce three more notes about its missing setting/applicability/human result. The existing review and six blocking checks are separate; no new reader, compulsory second review or trial-specific final-check round.

## Reading the complete results as the person's AI

- Ordinary registration, including text-only and source-first: I see several existing planning requirements before the new field. I might read ‘coverage’ as yet another task to add for every question; the qualifying words say when it matters. Source-first remains source-first. On a tight response the optional coverage instruction can be absent.
- The own-AI planner request, through the end of the rubric and reply schema: I might turn each named source into its own task. The unchanged ‘Never list as two tasks what will be done as one piece of work’ and the new scope object mean tag the relevant task; use null when none applies. The planner's step 1 is not new.
- Complete plan, refusal, and ask: I might equate a signed plan or planned minutes with completed work, or think the receipt proves a specialist forum was read. The new first sentence says the opposite; do the already authorized tasks, carry the declaration, report actual work. A refusal plans nothing; an ask waits for a person.
- Complete final result, including the closing checked line, carry state and round token: I might count every verified receipt as research. The reading sentence counts only actual study-reading receipts; planning proof is not research. The final check expressly covers six checks, not coverage or the truth of every claim. A coverage limit says only what was reported or could be matched, not whether a search actually happened; a supplied reason is explicitly attributed. A panel limit is not to be copied word for word; the person needs the material limit in the answer. The original final-check instruction permits one last recheck if the draft omits a material limit or really is wrong. It does not require a new round just because a new declaration is absent.
- Complete review count result: I might conflate total ratings, written reviews shown and written reviews read, or sum overlapping samples. The target reports the distinct written review count only when the declaration supports it. The underlying selection process is still the caller's account, not a rate estimate. The first readback also rejected a zero target while saying it needed at least zero; the corrected print now says “needs at least 1 as its value,” matching the actual validation.
- Complete enabled trial result: I originally read the declaration note below the existing ‘fix wrong draft and check once more’ instruction as another order to rewrite and recheck. The attack added the explicit feedback-only sentence quoted above. The ordinary source-reading rules and material corrections still stand, and the trial asks to reuse passages already present.
- One other limit: a proof binds plan rows, question and account, not the fact or meaning of a search. An externally declared link and a matching answer quote cannot establish the search happened or was complete; a one-character quote may still match. Older valid plans are not required to be the newest, and absent plan receipt/declaration cannot retroactively reveal an unmarked task.

## Verification boundaries

The paired capture (35 baseline and 41 draft results, including schema/request prints) uses built TypeScript and the actual MCP handlers plus runtime schema/request builders. No real caller, real external search, model/API call, account setting or release was involved. The own-AI invalid-reply fixture was deliberately rejected on both revisions at the existing later-input parser, so it does not show a successfully submitted own-AI plan. The real Claude planner exercise remains owed; this is not an AI compliance rate or a claim that all clients will follow every note. The Atlas quick-answer comparison recorder is for the reviewer, not new instructions sent to a person's AI. The temporary CI capture step was removed before the final handoff; the opt-in harness remains for reproduction.
