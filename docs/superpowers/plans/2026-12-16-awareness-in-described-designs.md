# Awareness claims in a described experiment

## Scope

A reader can judge a described experiment without having a paper to audit. Concealing its purpose leaves
open whether people recognized the exposure. An obvious cue can make recognition likely without establishing
who noticed. An unmeasured response cannot establish lack of awareness. If a question concerns attention or
awareness changing an effect, first establish that effect independently against a matched comparison.
This reflects the distinction in the existing RR-0001 research question. A proposed experiment is not evidence
of a result.

## Implementation

1. Exercise the client-visible summary for an explicit request for HRP's `StudyDesignCapabilityMatrix`.
2. Offer a conditional prompt on the page that finishes the section, including in a list. A loader knows which
   bytes were requested. It cannot determine the research question, the presence of a paper or what participants
   noticed. Leave applicability to the reader. Use no cue words from questions or answers to choose a result.
3. Preserve the canonical payload, hashes, receipt ranges and pagination. Do not change schemas, protocols,
   catalogs, access settings or finalization. This proposal adds no check, stop, limit or extra call.

## Verification

Use invented controls for other requests, invalid inputs, a split section and a repeated selector. Compare
the raw and structured pages, examine ChatGPT and text-client responses, run the related tests with two workers,
then inspect the complete hosted verification and private-map checks. A separate blind comparison remains
necessary to assess the answer. A passing transport test establishes only that the note reached the result summary.

The section ends with `DesignClaimMatch`. A combined request for the core and design matrix leaves only
a few bytes of the design section on the first page. Give the aid where that section ends, once per traversal.

## Invented review controls

- A lab hides why it compares an audible chime with silence. Nothing checks whether listeners heard it.
  If the authors claim a response to an unnoticed signal, distinguish likely recognition from actual checks
  of hearing the chime. Independently establish its effect with other conditions matched before testing
  whether attention changes the effect or changes what listeners report.
- A lab compares two scheduling methods using a machine's recorded completion time. No claim involves
  awareness. No commentary on perception belongs in that answer, even if the same section was requested.
- If participants' detection rates and a separate matched effect comparison are both reported, assess that
  evidence. Do not assume recognition, label a measure missing or ask for work already done.
