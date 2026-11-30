# AskRigor's Venice-first development calls

The owner's 30 November 2026 instruction authorizes one draft from main. This work uses fake providers. A Claude session reviews the draft. Release and installing a key require a separate yes.

- Trace the Claude calls in the MCP server and distinguish them from the local web runner.
- Reuse the second reader's OpenAI-compatible request code for Claude calls through Venice. Keep the requested model and system instructions. Fall back to the same Anthropic request after a credit, quota or service failure. Preserve model refusals as refusals.
- Use the owner development-account boundary, the available expiring credit and the USD 5 default. Keep the Anthropic limits on direct Anthropic sends. Record provider, model and cost without request or provider text.
- Test against loopback fake providers. Check the existing planner, review, privacy and tool tests. Update the data map and record the owner's decision.

Venice documents a web-search switch, while the planner and independent review use an Anthropic-hosted tool with its own query limit and a separate provider-managed refusal rule. Changing those features would change the research process. Keep the existing search and record the direct provider. The Atlas person reader can receive disputed text and runs for all authors. The dossier privacy notice names Anthropic. The second reader already has its own provider, account scope, and daily limit. These paths need distinct decisions before expanding the new route to them.

Before release, verify that the dedicated Venice inference key can spend the expiring credit only, with no cash top-up or other chargeable balance and a provider-side daily ceiling matching the configured credit. Its secret is named `ASKRIGOR_VENICE_API_KEY`. The application reads `ASKRIGOR_VENICE_DAILY_CAP_USD`, which defaults to USD 5 and accepts up to USD 10. The application checks the reported credit and absence of a cash balance, and reserves against its own process-wide daily budget. The provider-side limit is what holds across restarts and parallel processes. The reservation can leave a small remainder when the next call's maximum cost would exceed it. Validate the exact Claude models and structured response format on the authorized account before enabling the route.

Resume with the Claude review of the draft and the owner's release decision.
