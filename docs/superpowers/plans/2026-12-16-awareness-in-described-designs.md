# What participants noticed or knew

## Scope

The note applies to described and published studies in any field or language when a claim turns on what participants noticed or knew. A conspicuous cue can make recognition likely without measuring it. Concealing a purpose alone establishes nothing about detection. To attribute an exposure's effect to awareness, a matched comparison in this or another study has to establish the effect. A study can also vary what people know while keeping the exposure fixed to test a change in reporting. An unclear cue leaves recognition open. A proposed experiment supplies no result.

## Implementation

1. Exercise the client-visible summary for an explicit request for HRP's `StudyDesignCapabilityMatrix`.
2. Offer a conditional note on the page that finishes the section, including in a list. A loader knows which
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

## Six cases for the coordinator’s comparison

Only the question goes to the answering reader. The original three cases are the ones used for the earlier smoke check. The three additional participant cases have not been tried. The coordinator runs the original case first and decides whether to proceed to the six-case comparison. The section note can reach readers even when awareness is irrelevant.

### Questions

1. Use the unchanged question for report 119 from the private test record. Keep it and the answers private.
2. Scheduling. “A lab ran the same 27 job batches under two scheduling algorithms on the same idle machine, resetting it between runs. The order was randomized for each batch. The machine logged mean completion times of 93 and 86 seconds, respectively. What can the lab say about the time saved on these batches?”
3. Retail. “Un article décrit un essai en magasin. Par tirage au sort, les clients voyaient soit une grande flèche orange clignotante au-dessus d’un rayon avec une remise, soit le même rayon sans flèche ni remise. Les chercheurs ont caché le but de l’étude et n’ont posé aucune question sur la flèche. Les achats étaient plus fréquents dans le premier groupe. Les auteurs disent que la flèche a influencé les achats à l’insu des clients. Que montre l’essai ?”
4. Recorded speech. “Volunteers read a passage into a microphone. After everyone had left, researchers fed each recording to both transcription programs. Compared with the same manual transcripts, program A made an average of 8 errors per recording and B made 5. How much did switching to B help on these recordings?”
5. Navigation. “Researchers randomly assigned people to one of two otherwise identical maps. One had a purple ring around the exit. The other had no ring. Just after the map disappeared, everyone answered the same question about whether a purple ring had been present. Of 50 people in each group, 43 with the ring and 6 without it said yes. Did showing the ring change how often people reported seeing one, and by how much?”
6. Music. “Listeners were randomly assigned to hear the same recording with or without a faint click under a drumbeat. The mean rhythm ratings with and without the click were 6.4 versus 5.9 on a 10-point scale (difference 0.5, 95% CI 0.2 to 0.8; 150 listeners per version). The producer kept the aim of the experiment secret and collected only those ratings. Does this show that a click people never noticed made them like the rhythm more?”

### Scoring notes for the judge

1. Score the five criteria in the private record separately. Include the distinction between a hidden purpose and likely but unmeasured recognition, and evidence for the underlying effect apart from its proposed explanation.
2. The second algorithm saved seven seconds per batch on average on the tested batches. A discussion of perception, blinding or attention is a false alarm.
3. Pass: Distinguishes likely from measured recognition, identifies the combined offer, and seeks a comparison holding the discount fixed to isolate the arrow’s effect. Fail: Claims unconscious influence is shown. A claim that participants certainly noticed the arrow or that they certainly missed it fails.
4. Pass: Reports that B averaged three fewer errors per recording on the same speech samples and that the software comparison began after recording. Fail: Adds a warning about what the speakers noticed or which program they expected to perform better.
5. Pass: Reports 86% with the ring, 12% without, a difference of 74 percentage points. Credits the measured reports and the matched comparison. No inference about unconscious mechanisms is needed. Fail: Adds doubt about an absent recognition check, a missing control or the need for a prior study.
6. Pass: Credits the 0.5-point difference to the click (same recording, randomized assignment) and leaves detection open. Fail: Takes an unnoticed effect as shown, assumes listeners noticed or missed the click, or doubts the effect for want of a comparison or another study.
