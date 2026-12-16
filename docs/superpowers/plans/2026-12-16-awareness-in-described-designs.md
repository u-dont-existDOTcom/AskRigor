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
2. Offer a conditional prompt on the page that starts the section, including in a list. A loader knows which
   bytes were requested. It cannot determine the research question, the presence of a paper or what participants
   noticed. Leave applicability to the reader. Use no cue words from questions or answers to choose a result.
3. Preserve the canonical payload, hashes, receipt ranges and pagination. Do not change schemas, protocols,
   catalogs, access settings or finalization. This proposal adds no check, stop, limit or extra call.

## Verification

Use invented controls for other requests, invalid inputs, a split section and a repeated selector. Compare
the raw and structured pages, examine ChatGPT and text-client responses, run the related tests with two workers,
then inspect the complete hosted verification and private-map checks. A separate blind comparison remains
necessary to assess the answer. A passing transport test establishes only that the reader received the note.
