# Venice research planner and independent draft review

2 December 2026 · Design for a capability probe and an offline planner pilot

The proposed pilot uses invented questions, context, credentials, account states, and billing replies. The planner's direct Anthropic route is the comparison. Independent draft review stays on direct Anthropic. The fake-server simulation runs separately from the capability probe and uses no live inference, search, or billing calls.

## What the current calls need

The [planner](../../../apps/research-mcp/src/research-planner.ts) sends the research question and, when present, the latest message and steering history. The Anthropic Messages request specifies reasoning effort, a JSON schema, ephemeral system-prompt caching, Anthropic's default refusal fallback, and the hosted search tool `web_search_20260209` with a limit of two searches per request. It reads the search count from provider usage. If a usable first plan has zero searches and the remaining time and budget allow it, it asks once more. It keeps the first usable plan if the retry is unavailable or adds no search. If the planner is unavailable, the caller has the usual planning instructions. [Anthropic web search reference](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)

The [independent draft reviewer](../../../apps/research-mcp/src/research-reviewer.ts) sends the research question, draft, and supporting context. It uses the same general Messages features, with its own limits and review validation. If it is unavailable, the ordinary final check can stand on its own. An independent review must catch wrong claims, material gaps, and misleading comparisons. Receiving valid JSON tests request and response handling. Measuring those judgments requires a separate comparison.

## Search and request handling

Venice's documented Claude Code integration translates Anthropic Messages into OpenAI-compatible chat. Venice also documents structured responses, chat search augmentation, and a separate search endpoint. Those documents leave open whether the exact planner model and route honor the schema, reasoning effort, cache marking, refusal reporting, and per-request hosted search controls together. Record unsupported or unverified capabilities as such. [Venice Claude integration](https://docs.venice.ai/guides/integrations/claude-code) · [Structured responses](https://docs.venice.ai/guides/features/structured-responses) · [Search API](https://docs.venice.ai/guides/tools/web-retrieval)

- Test built-in augmentation as a candidate only where the dedicated search limit, trustworthy count, and search failures can be represented. A result limit limits returned documents. It does not show how many queries ran.
- Separately test caller-counted search, preserving when the query was sent, whether it succeeded, and what results reached the planner. Search snippets are discovery inputs. The application can enforce the number of calls, while the effect of changing search timing and coverage remains a quality question.
- Report zero searches, an executed search with no matches, a search error, and unknown usage distinctly. Only confirmed successful searches support a successful search receipt. Preserve a refusal's outcome. Test any optional forwarding on eligible transport or credit failures with fake endpoints and with forwarding disabled. An unavailable candidate leaves the usual caller-planning path available.

## Privacy and illustrative credit use

A live route would involve Venice, the upstream model provider, and potentially a search provider. Removing account metadata leaves personal detail written in a question or generated query. Venice lists Claude Opus 5.5 as Anonymized and states that third-party providers for that class may retain or use prompts or outputs under their own policies. Any later live decision needs the terms of the exact route, the prompt and query fields sent to each party, and the handling of a fallback that might resend the question. Keep trial logs to outcome, model, search count, and cost fields. [Venice model catalog](https://docs.venice.ai/models/text) · [Venice privacy policy](https://venice.ai/legal/privacy-policy)

The table uses Anthropic's list prices for Claude Opus 5.5, $4 per million input tokens and $20 per million output tokens. The exact Venice price still needs confirmation. Each estimate assumes two separately metered searches per model call at $0.01 each. [Planner rate table](../../../apps/research-mcp/src/research-planner.ts)

The planner's 4,000 input tokens are a placeholder. The rubric alone is about 5,000 tokens, and hosted search adds its results to the model's input. Use the planner's call records (`ResearchPlannerCall.usage`) for measured input, output, cache reads and writes, and search counts, including retries.

| Operation | Input and output tokens | Per call | Ten per day | Twenty per day |
| --- | --- | ---: | ---: | ---: |
| Planner | 4,000 input, 1,000 output | $0.056 | $0.56 | $1.12 |
| Draft review, if assessed later | 13,000 input, 1,500 output | $0.102 | $1.02 | $2.04 |
| One of each, if assessed later | Both assumptions above | $0.158 | $1.58 | $3.16 |

At ten or twenty calls per day, the planner estimates are $0.56 or $1.12. The combined estimates for ten or twenty calls of each kind are $1.58 or $3.16. Each estimate is below the owner's $5/day Venice credit on its own. The meaning judge and dossier comparisons already draw from that same credit, so compare their daily usage plus any proposed new calls with the $5 total. Any later accounting should verify the funding source and stop sends on unexpected billing. The offline simulation costs $0.

## Capability probe before the fake-server pilot

With the owner's approval for the probe, a Claude session uses the owner's Venice credit and sends two invented questions through the proposed planner route. Use the exact configured planner model and record the route, the requested model ID, and the model ID Venice reports. Use the same planner rubric and request settings for both questions, with invented context if needed.

- Ambiguous question — “Is a small telescope better?”
- Lookup — “On what date was Python 3.0 released? Check the release page, the announcement, and the documentation history for independent confirmation.”

Record whether Venice honors each setting and what in the reply or usage shows it. Keep only the fields needed to substantiate each observation. Mark a setting unverified if the probe cannot exercise it or the reply provides no evidence. A successful request alone only shows that Venice accepted it.

| Observation to record | Open question it answers |
| --- | --- |
| Whether Venice applies the planner's JSON schema and the reply validates against it. | Can the planner use Venice's structured output for the existing plan validator? |
| Whether Venice honors the requested reasoning effort, using any explicit setting or usage evidence for the exact model. | Can the planner carry over its effort setting on this route? |
| Whether Venice honors the rubric's ephemeral cache marking. Check for a cache write and a cache read across the two requests with the same rubric. | Can the planner reuse its rubric through the provider cache and measure that reuse? |
| Whether Venice reports a refusal separately from a normal reply or a transport error, with a category or fallback model if exposed. If neither question produces a refusal, record this as unverified. | Can the planner preserve a refusal and handle it through the existing refusal path? |
| Whether the hosted search limit is enforced when the lookup calls for more checks than the planner's limit of two. Look for a limit signal or search trace. A short result list alone leaves enforcement unverified. | Can Venice cap hosted searches per request, or does AskRigor need to count and cap searches itself? |
| Whether Venice reports a search count in usage that tracks executed queries. Check whether an explicit zero can be distinguished from a missing count. | Can the planner use Venice's count to decide when to retry and to account for search usage? |

Run the fake-server pilot after Claude records these results. Use them to model supported behaviors and exercise the planner's fallback when a capability is unsupported or unverified.

## Fake-server acceptance

Use the existing planner and reviewer fixtures as the direct reference. Inject fake transports or loopback-only URLs for both providers. Deny all other outbound network and use fabricated billing values. Record the captured request, the returned decision, the provider-reported model and usage, and synthetic cost.

| Case | Evidence to retain |
| --- | --- |
| An ambiguous question and a straightforward lookup | Compare exact question, context and steering in captured requests. Canned replies pass through the same schema and plan path. |
| Zero searches, no matches, search error, or unknown usage | Distinct outcomes, at most one eligible zero-search retry, a limit of two searches per request, and the first usable plan retained after a failed retry. |
| Missing capability, unsupported schema, refusal, truncation, 402, 429, timeout, and malformed JSON | Correct reason and caller-planning path. Exercise disabled and eligible fake-only forwarding. Hold the reservation when the request may have completed upstream. |
| Different account, disabled switch, depleted balance, and unexpected charge | No Venice request when ineligible. Verify reserve before send, settle once, and stop further sends after unexpected billing. |
| Independent review and unrelated calls | Direct reviewer fixture still works, and the fake Venice transport receives neither review nor any unrelated operation. |

## Question for the owner

Would you approve the two-question Venice capability probe by Claude, followed by a fake-server planner pilot, with draft review staying on direct Anthropic?

I recommend that sequence. Use the probe to find out which controls Venice supports, then use the simulation to test how AskRigor handles them. Sending real research to Venice would be a separate decision. Any later planner comparison would need a blind reading of identical questions for correct interpretation, decisive source coverage, unnecessary clarification, and plan usefulness. A separate review comparison would measure missed material findings, false flags, and long-draft behavior. Set the comparison criteria before seeing candidate outputs.
