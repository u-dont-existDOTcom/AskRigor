# Keep the strict runner's final check in control

The runner asks Codex to classify an answer when no final check ran. The reply can contain both a finalizer call and the literal classification `NOT RESEARCH`. Once a check has run, its result and the checked draft govern what the runner can display. This addresses the local runner case related to #354.

1. Replay a classification round that ends with `NOT RESEARCH` after a rejected check. Confirm that main prints the previously unchecked answer.
2. Allow the classification shortcut only when no finalizer was called. Pass all actual check results through the existing gate.
3. Replay a passing check with a mismatched reply, and the existing no-check classification cases. Run the full verification gate and check the changed lines for private data.
