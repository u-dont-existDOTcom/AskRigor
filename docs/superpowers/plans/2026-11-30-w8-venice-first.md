# AskRigor's Venice-first development calls

The owner's 30 November 2026 instruction authorizes one draft from main. This work uses fake providers. A Claude session reviews the draft. Release and installing a key require a separate yes.

- Trace the Claude calls in the MCP server and distinguish them from the local web runner.
- Reuse the second reader's OpenAI-compatible request code for Claude calls through Venice. Keep the requested model and system instructions. Fall back to the same Anthropic request after a credit, quota or service failure. Preserve model refusals as refusals.
- Use the owner development-account boundary and the available expiring credit, up to the recorded USD 5 ceiling. Keep the Anthropic limits on direct Anthropic sends. Record provider, model and charges in DIEM and USD separately without request or provider text.
- Test against loopback fake providers. Check the existing planner, review, privacy and tool tests. Update the data map and record the owner's decision.

Venice documents a web-search switch, while the planner and independent review use an Anthropic-hosted tool with its own query limit and a separate provider-managed refusal rule. Changing those features would change the research process. Keep the existing search and record the direct provider. The Atlas person reader can receive disputed text and runs for all authors. The dossier privacy notice names Anthropic. The second reader already has its own provider, account scope, and daily limit. These paths need distinct decisions before expanding the new route to them.

Keep Venice off until the owner approves the relay and direct fallback described in the [privacy data map](../../privacy-data-map.md#venice-for-development-accounts). After that decision, set `ASKRIGOR_VENICE_DATA_FLOW_APPROVED=on` only for the approved configuration.

In Venice's dashboard or using its read-only key details endpoint from an operator's separate admin session, verify the dedicated key is **Inference Only**, `limitPeriod` is `EPOCH`, and the limits match `consumptionLimits.usd: 0` and `consumptionLimits.diem` equal to the configured daily cap. Venice's USD limit also covers bundled and earned credits. Its epoch resets daily at midnight UTC. Compare Venice's displayed key suffix to the inference secret before recording the limits. Use this same dedicated key across instances so Venice enforces the total across concurrent requests and restarts. Keep the admin key out of AskRigor. [Venice key limits](https://docs.venice.ai/guides/getting-started/managing-api-keys), [key details endpoint](https://docs.venice.ai/api-reference/endpoint/api_keys/get).

Install the inference secret as `ASKRIGOR_VENICE_API_KEY`. In private deployment configuration, set `ASKRIGOR_VENICE_KEY_VERIFICATION` to a JSON object with `apiKeyType`, `limitPeriod` and `consumptionLimits` from the verification. Generate a fresh 16-byte salt with Node's `randomBytes(16)`. Set `keySalt` to that salt in lowercase hex and `keyFingerprint` to `scryptSync(key.trim(), salt, 32).toString("hex")`. Compute this in the operator's private environment without printing the inference secret. The runtime requires the record to match that key and checks the verified limits against `ASKRIGOR_VENICE_DAILY_CAP_USD` (default and maximum USD 5). Keep the key and verification record out of Git and logs. The per-call balance check and reservation help avoid submitting calls that cannot fit. Venice's per-key limits enforce billing.

If limits need changing, disable Venice and replace the key and its verification together. If Venice reports a USD charge, it raises a separate billing alert and stops new Venice sends from that process. Disable the route before restarting and check the limits in Venice before enabling it again.

Review the exact models, structured response format and behavior with Claude before deciding whether to enable this route. Real key verification and installation remain pending.

Resume with the Claude review of the draft and the owner's release decision.
