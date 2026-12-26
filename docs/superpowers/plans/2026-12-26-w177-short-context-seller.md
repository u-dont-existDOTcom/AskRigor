# W177 — short context and seller directions (draft)

Base: `3260078220bcaff706f0b236017b2fdac6b1c18a` (#828); plan and ruling on #828. No canonical protocol change, merge, release, live calls, or laptop work.

## Design and limits

The prior measurement found unchanged seller advice, but the reason why a missing record proves no safety appeared in 9/9 with the long rule and 0/9 without. For missing common-measure comparisons, the two judges found acknowledgement without ranking in 5/6 and 3/6 with the rule versus 0/6 without. Neither judge found more available comparisons with the rule. A server delivery test cannot show that a short direction is as useful; the owner will rerun the paired model and judge trial and count delivery separately. In the saved earlier runs, the planning step was called in 34/38 seller-question runs and 30/36 context-question runs; not all calls are go-aheads.

The switch remains `off` by default; `trial` is the measured long arm and `short` uses the same existing active signed-in dev-account window. In short mode the ordinary plan and check parser stay ordinary, including if an AI tries to send an older declaration. No additional loading, plan task, menu, limit, schema field or round. The control window still has its existing boolean; the server setting selects the arm.

The seller direction applies after the AI's own official-record search, which is not an AskRigor tool or typed event. The nearest exact server result is `plan_research`'s go-ahead. A goes there, including a light go-ahead; B goes only beside the instruction to compose and check the answer, not after checking its draft. `planResearchText` carries the directions for ChatGPT (whose text has no JSON mirror); `planNextStep` carries them in the existing structured `next_step` for Claude Code. The pinned base already mirrors the structured result in non-ChatGPT text, so the short arm does not repeat the direction in its free-text block. No import or merge from #853. Claude Code's observed structured-half choice does not establish that all Claude clients choose that half.

| Path | Delivery |
|---|---|
| Ordinary research menu genuinely goes on | A and B once per readable half. |
| Light lookup menu goes on | A only. It does not ask for another search. |
| Menu asks / waits / is refused / target mismatch | No A or B. A later genuine go-ahead can deliver them. |
| Replan goes on | A and B again at the same point (A only if light). Ask/wait paths are unchanged. |
| Straight answer or step-aside lookup: e.g. simple arithmetic, straightforward named fact, ordinary answer without a research menu | Neither direction by design. |
| First-look that asks before research, clarification or urgent action prior to planning | Neither on that reply; possibly later if a research menu goes on. |
| Menu asks with no recommended tasks and its “you decide” exit goes straight to the final check after consent | Can miss both if there is no later go-ahead call. |
| Official record lookup done outside AskRigor before/without its planning result | May miss A; no classifier or forced call to cover it. |
| No active development window, non-development or unsigned/inactive account, Action or Gemini | Neither by design. |

An exact structural check cannot establish that the AI actually read, obeyed, or applied the sentence in the answer's language. In particular a direct answer to a sanctions-list question can be complete with “no” and no further inference; a narrow question can need no comparison; already stated explanations are not to be repeated.

## Approved text

- A (35 words, 212 UTF-8 bytes): After checking official records for a named seller, brand or maker, say which records and what you found. If absence could look like proof of safety, explain why once: public records may omit inspection findings.
- B (28 words, 151 UTF-8 bytes): Give the relevant size if you can. If comparing causes or options matters and you found nothing on a common measure, say so once and leave it unranked.

The full long rules and their previous text are untouched. This is not a proposal to adopt either arm in production.

## Hosted evidence

`tests/context-and-seller-parity.test.ts` compares ordinary complete results and their serialized bytes before/after exact removal of only the two named short spans, exercises both connectors, light, correction, blocked and ask/go-ahead/replan paths, control/expiry/inactive/excluded account/surface gates and catalog parity. In hosted CI the two synthetic planning questions print **whole** result objects with `W177_CAPTURE` labels for off, trial and short on each connector, with byte totals for text, structured content and wire JSON. This is a transport fixture, not a fresh trial with a model. Results and exact check links will be recorded once hosted runs finish.
