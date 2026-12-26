# Keep final-check state with its conversation

- Check the local runner's continuation against the thread it resumed. Start a separate thread without any saved token.
- Walk the final-check receipts in order. Advance from an exact match and keep the last matching passing token for later use.
- Reproduce missing, changed, and wrong-thread state with synthetic transcripts. Confirm that a retry with the right token can finish.
