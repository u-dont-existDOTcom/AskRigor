# Long drafts and AskRigor's own review: a test of three ways, 9 December 2026

**Why:** AskRigor's own review of a draft answer reads at most 24,000 UTF-16 units. Until this test, a longer draft
was not reviewed at all, and the final check's note said so. Lesson 127 reported a long answer whose cited risk
figure came from a paper that could not give a risk, and which the review never saw. The owner chose to test before
deciding (his answer 481c). After the results he chose sections plus a pass across them, with every point shown (his
answer 485b).

## How it ran

- **Reviewer:** AskRigor's reviewer as on `main` at 578cc6fd: rubric 2026-12-02.1 with its schema, at most 3 gaps
  and 2 web searches a call, Opus 5.5 at medium effort, and a 60-second limit a call.
- **Where the calls ran:** a Claude Code session on the owner's Claude plan, with
  `claude -p --model claude-opus-5-5 --effort medium`. All 94 calls reported no API key. Nothing was billed to one.
- **The model that actually read:** on the two answers that share one topic, every call's record lists Anthropic's
  older model, `claude-opus-5`, beside Opus 5.5: Opus 5.5 handed every review to it (most likely its safety routing for
  that topic). This was found on 9 December 2026, after the test; the figures include those reviews.
- **Answers:** six saved long answers from the owner's own research, of 33,000 to 55,000 units. They are not
  published, and neither are their topics. Their faults were already known: audits written before this test had
  listed 30 core faults in them.
- **A seventh answer:** a reconstruction of the long answer lesson 127 describes, labelled as such, since the
  original was not saved. It carries three planted faults:
  - a risk figure cited to a small case series, which cannot give a risk;
  - a group that received two treatments, read as proof that one of them works alone;
  - two technical terms used before they are explained.
- **Ways**, each run twice per answer:
  - **A:** the whole draft in one call.
  - **B:** the draft cut at its own headings into parts under 20,000 units. Each part's call got the question, its
    part and an outline of every part. Then one pass across the parts got the opening (up to 1,500 units), every
    heading with its first words, and every part's points. Every point was shown.
  - **B merged to 3:** B's points cut down to the three most important by one more call.
  - **C:** the first 24,000 units only.

## Scoring

The first scorer, the Claude Code helper (Opus 5.5) that ran the test, labelled every point by hand:

- **known fault:** it names one of the 30;
- **other real fault:** checked against the draft or an open source;
- **false alarm**, **unclear** or **unverified** otherwise.

That scorer knew which way each point came from. So a second scorer, Gemini 4 Neon (High), scored every point again
blind to the way.

## Results: the six saved answers

| Way | Known faults per run: first / blind | Found in either run, of 30: first / blind | Points shown per answer | False alarms: first / blind | Time per answer |
|---|---|---|---|---|---|
| A, whole draft | 1.08 / 1.00 | 8 / 7 | 3.0 | 0 / 1 of 36 | 38 s |
| B, sections, every point | 1.92 / 1.50 | 13 / 11 | 10.0 | 17 / 29 of 120 (14% / 24%) | 79 s |
| B merged to 3 | 1.25 / 1.08 | 9 / 8 | 3.0 | 3 / 4 of 36 | 89 s |
| C, first part only | 0.92 / 0.83 | 7 / 6 | 3.0 | 2 / 3 of 36 | 38 s |

- **Missed by every way:** 17 of the 30 known faults (19 under the blind scorer) were missed by every way in every run.
- **The order of the ways** is the same under both scorers: B with every point, then B merged to 3, then A, then C.
- **Where B's false alarms came from:** most came from the cutting. 13 of 17 under the first scorer and 26 of
  29 under the blind scorer are a part calling something missing that another part of the draft has.

## Results: the reconstruction (3 planted faults)

| Way | Planted faults per run: first / blind | Found in either run: first / blind |
|---|---|---|
| A, whole draft | 1.5 / 1.5 | 2 / 2 of 3 |
| B, sections, every point | 2.0 / 2.0 | 2 / 2 of 3 |
| B merged to 3 | 0.5 / 0.5 | 1 / 1 of 3 |
| C, first part only | 1.0 / 0 | 1 / 0 of 3 |

C's points about the first fault asked what the source counts but never said it cannot give a risk. The first
scorer counted them, and the blind scorer did not.
No way caught the third fault, the terms used before they are explained.

## Cost

The cost per long answer is estimated from production's measured 7 to 10 US cents for a review under the limit,
scaled by each way's measured cost:

| Way | Cost per long answer |
|---|---|
| A | about 10 to 14 cents |
| B, every point | about 22 to 36 cents |
| B merged to 3 | about 25 to 39 cents |
| C | 7 to 10 cents |

## Limits

- **Two answers read by an older model.** On one topic (two of the six answers) Opus 5.5 passed every review to
  Claude Opus 5, so those answers test the older model.
- **Small sample.** Six answers (two topics appear twice) and one reconstruction, each run twice. Differences under
  about 0.3 faults per run are noise.
- **A lower bound.** The known faults are those the earlier audits found, so they set a lower bound. The reviews also
  found other real faults.
- **Not the API path.** Claude Code is not the production API path: its web search hands the model summaries, not
  pages.
- **The reconstruction is the test's own text.** It states its faults more plainly than the real answer may have.
- **Not yet tested.** The fix for the cutting's false alarms, a check whether another part has what a point calls
  missing, was not in this test. It is measured before release.
