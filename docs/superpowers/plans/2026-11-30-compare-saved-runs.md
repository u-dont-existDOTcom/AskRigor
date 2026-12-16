# Compare page excerpts from saved runs

## Goal

Show four questions on `/compare`, each with short excerpts, a plain account of what the longer answer added and links readers can use to check the evidence. Keep the original full-length plant comparison. Use the existing responsive answer cards and static page policy.

## Work

1. Extract the saved responses and review the answer text with model and connector labels removed where feasible. Record missing captures and differences in prompts, context and available sources.
2. Verify the points selected for the page against primary material. Attribute theological judgments and distinguish a corporate control right, advisory role and agreement to deploy. Preserve the strongest point in the regular answer and any material limitation shared by both answers.
3. Keep the full audit and follow-up Claude prompts private. Include a Gemini pair where available and describe the unpaired Claude example accurately.
4. Validate the page and deployment bundle locally, review the public diff for private data, and open a draft pull request from `main` for owner review.

The draft uses the saved runs as examples. Several assisted runs received a longer prompt. The owner's yes was to publish after paired Claude runs on the four questions, each asked with and without AskRigor. Those eight fresh Claude chats are not yet done, so do not merge until their paired results have been added, a second company's review is complete, and the owner has given the release yes. Use the same question in each pair and record the connector invocation and web access. Claude (the coordinator) owns those runs.
