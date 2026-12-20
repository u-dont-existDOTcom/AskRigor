# ChatGPT reminder to type the AskRigor instruction

The [published ChatGPT guide](../../design-decisions/site.md#the-site-and-support) already recommends that people type a full instruction in each research message. The earlier server change added longer instructions for the AI on the existing full-protocol switch. This change gives ChatGPT a reader-facing reminder at the beginning of the research answer when the person has not given that instruction themselves.

## Where the instruction goes

Use the active ChatGPT access check and the existing full-protocol switch. ChatGPT makes the decision from the current research message, including a continuation. A direction with the same meaning as the full phrase is sufficient, even in quotation marks. A mention or example is not a direction. The server does not see the current message at this point, so it does not match words, request a separate declaration, or store the message.

Put the reminder in the answer draft before the final check. The instruction asks for it once at the start of the visible answer, after any urgent action or required opening safety or research-status disclosure. Leave prompts that require the person's reply to their existing flow. The reminder applies to future messages and does not change the work or check due on this turn.

The existing switch controls who receives the instruction. Other clients keep their existing instructions. Keep the source-loading rules, published tool list and final-check requirements as they are.

## Test the reminder and the shortcut separately

- **Placement.** In fresh ChatGPT chats using a review build and made-up sources, run the same question with no instruction, with the full typed instruction, and with a natural equivalent. Include a person quoting the phrase as an example, a follow-up without the phrase, a quick lookup, and a case that requires urgent action first. Read the visible answer to check placement and that the line appears at most once. Check the submitted draft and turn outcome as well. Include one notice or steering response and confirm no reminder appears in that response. Use local source fixtures and keep the server's own paid readers off.
- **Shortcut.** In fresh chats, compare the bare question, the full typed sentence, and `DeepResearch` followed by the question with AskRigor selected. Keep model, effort, sources and settings fixed. First check whether ChatGPT treats the shorthand as an AskRigor instruction, asks AskRigor for its meaning, asks the person, or uses ChatGPT's separate Deep Research mode. Run a second, clearly labelled trial with a test-only AskRigor tool result defining the shortcut. In that arm, direct the AI to read the definition from AskRigor and confirm it made the call. Include the same word when it is mentioned as a topic to catch accidental activation. Avoid using a silent keyword trigger in the product.
- **What counts as a win.** Fix the required research steps, source depth, corrections and final-check expectations before starting. The shortcut must preserve the key results and repairs achieved with the full typed sentence on each case, with no extra wrong mode or needed clarification. Inspect the call record and grade the substantive answers with the condition hidden. An incomplete or refused run counts as an observed outcome. Keep the full typed sentence in the guide until there is evidence that the shortcut works.

The repository tests exercise which clients and accounts receive the guidance. They cannot observe ChatGPT's final answer. Run the chat comparison on a review build before proposing a broader switch setting. Save actual prompts, answers and scores privately.
