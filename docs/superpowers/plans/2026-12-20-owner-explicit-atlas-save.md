# Explicit Atlas saves by the reviewer

A saved findings card can still have no recorded review. The owner has already
reviewed the findings when explicitly asking to save them to the Atlas.
The connected assistant can see that instruction. The server only sees the
card and its authenticated caller, so it cannot infer an instruction from
the account or the fact that the card was saved.

1. Retain the reviewer's instruction at access inspection and when returning
   a confirmed card to the authorized developer account. Cover a request
   after an earlier automatic save as well as the first save.
2. Exercise the existing review path on the exact requested card. Inspect
   each matching item, submit its checked hash and verify the completed
   decision and public page. Keep open leads separate. Record synthetic
   examples only in this repository.
3. Test the guidance with the primary and additional findings logins, missing
   scope, unrelated accounts, private and disabled saves. Verify that a
   background save still has no review side effect and the tool lists stay
   unchanged. Dossier publication has a separate permission and consent path.
