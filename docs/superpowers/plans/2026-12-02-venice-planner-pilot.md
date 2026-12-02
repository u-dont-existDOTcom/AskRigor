# Venice research planner and independent draft review

2 December 2026 · Design for an approved offline planner pilot

The pilot uses invented questions, context, credentials, account states, and billing replies. The planner's direct Anthropic route is the comparison. Independent draft review stays on direct Anthropic. The design draft contains only this document. The simulation has its own draft and runs without live inference, search, or billing calls.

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

The illustrative rates are $4 per million input tokens, $20 per million output tokens, and an assumed $0.01 per separately metered search. Each estimate below includes two searches per model call. The search figure is a scenario input, and the table uses no measured production usage. [Venice pricing](https://docs.venice.ai/pricing)

| Operation | Input and output tokens | Per call | Ten per day | Twenty per day |
| --- | --- | ---: | ---: | ---: |
| Planner | 4,000 input, 1,000 output | $0.056 | $0.56 | $1.12 |
| Draft review, if assessed later | 13,000 input, 1,500 output | $0.102 | $1.02 | $2.04 |
| One of each, if assessed later | Both assumptions above | $0.158 | $1.58 | $3.16 |

Cache use, search text, longer prompts, and retries can change the result. The existing Venice route has a shared credit ceiling. Any later accounting must include all uses of that credit, verify the funding source, and stop sends on unexpected billing. The offline simulation costs $0.

## Fake-server acceptance

Use the existing planner and reviewer fixtures as the direct reference. Inject fake transports or loopback-only URLs for both providers. Deny all other outbound network and use fabricated billing values. Record the captured request, the returned decision, the provider-reported model and usage, and synthetic cost.

| Case | Evidence to retain |
| --- | --- |
| An ambiguous question and a straightforward lookup | Compare exact question, context and steering in captured requests. Canned replies pass through the same schema and plan path. |
| Zero searches, no matches, search error, or unknown usage | Distinct outcomes, at most one eligible zero-search retry, a limit of two searches per request, and the first usable plan retained after a failed retry. |
| Missing capability, unsupported schema, refusal, truncation, 402, 429, timeout, and malformed JSON | Correct reason and caller-planning path. Exercise disabled and eligible fake-only forwarding. Hold the reservation when the request may have completed upstream. |
| Different account, disabled switch, depleted balance, and unexpected charge | No Venice request when ineligible. Verify reserve before send, settle once, and stop further sends after unexpected billing. |
| Independent review and unrelated calls | Direct reviewer fixture still works, and the fake Venice transport receives neither review nor any unrelated operation. |

## Decision recorded

“Would you approve a fake-server pilot for the planner first, with draft review staying on direct Anthropic while we assess search and privacy parity?” The owner accepted this recommendation on 2 December 2026. Run the approved simulation first. Any later comparison would need a blind reading of identical questions for correct interpretation, decisive source coverage, unnecessary clarification, and plan usefulness. A separate review comparison would measure missed material findings, false flags, and long-draft behavior. Compare against criteria set before seeing candidate outputs.
