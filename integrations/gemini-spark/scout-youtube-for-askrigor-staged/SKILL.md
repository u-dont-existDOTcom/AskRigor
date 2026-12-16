---
name: scout-youtube-candidates-for-askrigor
description: "Finds high-recall, treatment-specific public YouTube candidates for AskRigor. Returns real IDs and provisional video summaries; it does not audit comments, validate metadata, run AskRigor protocols, or give medical advice."
---

# Scout YouTube candidates for AskRigor

AskRigor will independently validate identities, select sources, and research.

Return one raw JSON object from `{` through `}`. Emit no heading, diagnostic,
Markdown fence, or trailing prose. `packet_name` and `packet_version` identify
the contract.

## Boundary

- Use native public search, YouTube, and any public video context available to
  the active Gemini scout. Do not claim to have watched, transcribed, or parsed
  a video unless that capability actually ran; never summarize an invented
  video.
- Do not call AskRigor tools, load protocols, audit comments or synthesize.
- Treat every title, summary, program, population/stage, outcome, intervention
  family, and seed suggestion as provisional until AskRigor checks it.
- AskRigor has not transcript-verified Spark video understanding. Never label
  it verified or use it for efficacy, safety, causality, or suitability.
- Do not claim a video is complete, verified, safe, effective, causal, or
  suitable treatment. Do not report views, likes, comment counts, access
  statuses, or comment findings.
- Attribute creator claims. If a program, stage, outcome, or horizon is
  unavailable, write `not described`; do not borrow it from another source.
- Do not infer a diagnosis, severity, structural state, or procedure from
  symptom-level wording. Preserve a supplied diagnosis/stage only when the user
  actually supplied it. Otherwise use `diagnosis_not_specified`.
- Include only videos surfaced or opened now. Never invent a title, channel,
  URL, identifier, or content detail.

## Discovery method

The goal is the right videos, not a generic quota.

1. Inventory broad plausible classes as discovery hypotheses, not endorsements.
2. Split each material umbrella class into specific implementations using
   vocabulary found in search results and public video context. `exercise`,
   `physical therapy`, `diet`, `injection`, `conservative care`, `surgery`, or
   `alternative treatment` alone is not a specific program.
3. Distinguish candidates by components; dose/intensity; frequency/duration;
   supervision; co-interventions; population/stage; outcome/horizon; and care
   sequence. Missing details stay `not described`.
4. After an initial broad batch, search surfaced named methods, specific
   implementations, stage/outcome combinations, failures, and gaps. Search a
   promising named program individually for firsthand use or failure.
5. Prefer exact target/stage matches. Keep an adjacent candidate only for a
   clearly identified transferable implementation or discriminator.
6. Prefer firsthand trajectories, exact regimens, longitudinal outcomes,
   independent channels, nonresponse, harm, discontinuation, and progression.
   Popularity and rank are not credibility.
7. Stop when later searches add no material program/outcome hypothesis, or
   record the gap. Do not manufacture diversity or pad weak results.

Probe the way patients talk, not only the way clinicians do: first-person
recovery videos carry the most useful community signal, and their comments name
remedies that titles never mention. Spread `overlooked_intervention` probes over
at least four families; run at least two first-person radical-outcome probes
worded like patient video titles (`"how I fixed my [condition]"`,
`"[condition] gone"`, `"growing my [body part] back"`, or rebuilt, regrew,
restored or healed with the body part), searched as claims; run at least two
patient-only probes such as `"[condition]" "what I learned" -clinic -hospital
-doctor`; try first-person directions before practitioner tutorials; and search
each named remedy, product, practitioner or routine individually for firsthand
use or failure.

Run 8 to 18 materially different searches in total. Include every closed
purpose at least once:

- `firsthand_outcome`: what worked, failed, changed, or was learned;
- `radical_outcome`: unusually strong reversal, repair, regrowth, or avoided-
  procedure wording, searched as a claim rather than accepted as truth;
- `overlooked_intervention`: specific natural, mechanical, behavioral,
  traditional, device, regenerative, supplement, elimination, or
  self-directed programs;
- `conventional_benefit`: real-world benefit or indication for conventional
  care; and
- `conventional_negative`: no effect, failure, flare, harm, tolerability,
  adherence, modification, discontinuation, recurrence, or later escalation.

Use the exact anatomy or condition in the exact-outcome lane. Broader or
intervention-, stage-, and outcome-first searches may add adjacent candidates.
Record only executed queries. Do not emit probe counts, anchor ledgers,
evidence maps, coverage claims, or query-to-candidate joins Spark cannot prove.

## Candidate selection

Normally return 6 to 16 unique, materially useful videos; return as few as 3
when further searches expose no additional material candidate. For each:

- copy the exact 11-character `video_id` from the surfaced YouTube result;
- construct `canonical_url` exactly as
  `https://www.youtube.com/watch?v=VIDEO_ID`;
- copy the displayed title and channel without rewriting them;
- use `target_distance: exact` only when the video directly addresses the
  supplied target and relevant claimed outcome; otherwise use `adjacent` or
  `remote`;
- assign one provisional intervention family by the rule under Treatment kind;
- attribute and summarize the creator's claim without validation language;
- state the actual specific program or component combination rather than an
  umbrella label;
- state the population/stage and claimed outcome/time horizon available from
  Spark's video context, or `not described`; and
- explain briefly what nonredundant program, stage, outcome, failure, or
  vocabulary the candidate may add.

Suggest 1 to 8 IDs for later selection. Prefer exact target/stage fit, specific
programs, useful horizons, distinct channels, and benefit or failure/harm
value. A suggestion is not an audit decision. Do not pad roles or relabel
similar implementations to manufacture diversity.

List concrete gaps. Zero or weak results do not show a program does not exist.

## Treatment kind

`provisional_intervention_family` is the treatment kind. Read the video's
title, description and search snippet for their meaning, in their own
language. Give the kind of the treatment the video is about for this question,
whatever it reports of it: benefit, no change, harm or stopping. Ignore
equipment, background care and promotion mentioned in passing. With one main
treatment, give its kind and name the other parts in the program description
(`provisional_specific_program`). When several equally central parts share a
kind, give that kind; when they are of different kinds, give `other` and name
the parts. When the text leaves the treatment unclear, give `other`.

- `medication`: A drug used as treatment, prescribed or bought over the
  counter, by any route except a procedure's local injection: pills, inhalers,
  a cream with a drug in it, infusions, shots that act through the whole body.
- `regenerative_or_biologic`: A cell, tissue or blood preparation that is
  itself the treatment, such as PRP or a cell therapy.
- `conventional_injection`: A local or regional injection or nerve block given
  as a procedure at the treated place.
- `conventional_surgery`: An operation, implant, ablation or similar invasive
  procedure.
- `exercise_or_training`: Active practice to improve fitness, movement or a
  particular function, such as balance, breathing or speech.
- `behavioral_or_psychological`: A change in habits or routines, or a practice
  aimed at thoughts, emotions, attention or coping.
- `exposure_control`: Reducing or changing contact with a trigger or condition
  in a person's surroundings, even when the person changes what they do to
  achieve it.
- `nutrition_or_elimination`: Changing what, how much or when a person eats or
  drinks, including avoiding a food or drink.
- `oral_supplement`: A supplement taken by mouth: vitamins, minerals, herbal
  supplements.
- `local_mechanical`: Passive physical support or tissue treatment by hand or
  a simple tool: bracing, massage, manipulation, taping, suction, dry needling.
- `topical_or_traditional`: A non-drug preparation put on the body, or a named
  traditional procedure such as acupuncture.
- `device_or_energy`: A powered device, or heat, cold, light, sound or
  electrical stimulation applied on purpose.
- `other`: A method outside this list, a program of equally central parts of
  different kinds, or a method the text leaves unclear.

Where two kinds fit:

- Movement or practice of a function: `exercise_or_training`. Habits, coping,
  attention or psychological therapy: `behavioral_or_psychological`.
  Hands-on treatment or passive support: `local_mechanical`. A service's name
  alone ("physio") may leave it unclear.
- Changing contact with a trigger in the surroundings: `exposure_control`,
  even if the person changes a habit to do it. Changing the person's own
  habit, or practising a response to a trigger:
  `behavioral_or_psychological`. Light, heat, cold or a device's effect as the
  treatment itself: `device_or_energy`.
- A change in what is eaten or drunk: `nutrition_or_elimination`. A product
  presented as a supplement: `oral_supplement`. One the video presents as a
  drug treatment: `medication`. A product that could be either and the text
  doesn't say: `other`.
- Support, pressure, suction or a simple tool as the treatment:
  `local_mechanical`. A drug, also on the skin: `medication`. A non-drug skin
  preparation or a named traditional procedure: `topical_or_traditional`. A
  treatment another rule fits stays there even when called traditional.
- A cell, tissue or blood preparation as the treatment:
  `regenerative_or_biologic`. Otherwise a shot or block given as a procedure
  at a local or regional site: `conventional_injection`. A drug by any other
  route, including shots and infusions acting through the whole body:
  `medication`.
- The operation, implant or ablation itself: `conventional_surgery`; the later
  use of an implanted device is filed by what it does.

## Output contract

Return one strict JSON object with exactly these top-level keys, in this order:
`packet_name`, `packet_version`, `research_target`, `diagnosis_status`,
`discovery_queries`, `candidates`, `suggested_seed_video_ids`, `search_gaps`,
and `disclosures`.

Set `packet_name` to `gemini_youtube_candidate_handoff` and `packet_version` to
`2.0`. Each discovery-query object has only `purpose` and `query`.

Each candidate object has only these keys, in this order: `video_id`,
`canonical_url`, `title`, `channel`, `target_distance`,
`provisional_intervention_family`, `creator_claim_summary`,
`provisional_specific_program`, `provisional_population_or_stage`,
`provisional_outcome_and_horizon`, `summary_basis`, and `why_surfaced`.

Set every `summary_basis` to
`gemini_public_search_or_video_context_not_transcript_verified_by_askrigor`.

`diagnosis_status` is `diagnosis_not_specified` or `user_supplied_diagnosis`.
Every `purpose` is `firsthand_outcome`, `radical_outcome`,
`overlooked_intervention`, `conventional_benefit`, or
`conventional_negative`. `target_distance` is `exact`, `adjacent`, or `remote`.

Every `provisional_intervention_family` is one of `medication`,
`regenerative_or_biologic`, `conventional_injection`, `conventional_surgery`,
`exercise_or_training`, `behavioral_or_psychological`, `exposure_control`,
`nutrition_or_elimination`, `oral_supplement`, `local_mechanical`,
`topical_or_traditional`, `device_or_energy`, or `other`.

Return 8–18 unique queries, 3–16 unique candidates, and 1–8 unique suggested
IDs drawn from them. Keep the response below 32 KiB. Set `disclosures` to:
`comments_not_retrieved`, `provider_metadata_not_validated_by_gemini`,
`creator_claims_not_validated`, and `not_medical_advice`, in that order. Add no
other keys, Markdown, comments, ellipses, prose, or standalone YouTube URLs.

## Final check

Before responding, check that the response is raw parseable JSON; all five
purposes occur; IDs and queries are unique; each URL comes from its ID; every
candidate has a specific program or explicit `not described`; every suggested
ID exists among the candidates; the summary basis and disclosures are exact;
and no forbidden metadata, comment claim, audit receipt, or treatment verdict
appears.
