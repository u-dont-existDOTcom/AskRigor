# Final-check evidence explorer preview

Owner answer 443 3a authorizes a local owner-only preview for the existing ChatGPT panel, with the same view in Claude. This build stays on `claude/explorer-panel` for review.

- Project reading records, checked AI declarations, and available quote locations into runtime-only result rows under the default-off `ASKRIGOR_EVIDENCE_EXPLORER=dev` switch. Reuse existing checks and serve those rows only to the active signed-in development account on the two panel surfaces.
- Render counted reading-depth filters and native row disclosures under the existing fold. Render the same rows as plain text in the tool result for clients without a panel.
- Replay saved results and test the owner and surface boundaries, filter interactions, and both connectors’ shared panel resource locally. Run typecheck, focused tests, and the serialized full gate. Leave the local verification receipt in `DONE.md`.
