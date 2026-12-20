# Question-specific protocol delivery

A fixed combined instruction packet is a poor control for a research assistant that can select modules. A run needs the rules that govern its current work, including mandatory safety and evidence checks. A lookup should not acquire treatment advice just because that advice appears in the same source file.

- [x] Use one delivery index for explicit protocol loads, registration, delayed plans and coverage checks. Keep the canonical XML, exact byte ranges, revision history, and explicit full-file requests intact.
- [x] Show clients how to select by meaning at each step, including safety and scope changes. Exercise the real tool handler with unrelated, mixed, and safety-sensitive questions. Test stale receipts, pagination and held-core behavior.
- [x] Compare fresh difficult evidence packets against a plain baseline. Use the same questions and evidence. Keep all retrieval disabled. Record the delivered bytes and separately count fixes and regressions.

This is a delivery change. Model selection is semantic. The server can check a declared selection and the bytes it supplied. It cannot infer the user's intent from a list of words or prove the client applied the text. The comparison measures answer quality under the selected instructions, not all research operations or clinical safety. Review the change to automatic delivery before release.

## What the comparison measured

All 18 new cases had fixed evidence, four integer answers and a scoring key checked independently before model calls. Twelve involved evidence reconstruction, quantitative inference or evaluation of a research system. Six tested interpretation. A separate reader chose rules from the server's index and rule directory without the keys. Each model got the same selection for a given case. The only difference in each pair of answer prompts was the exact XML returned by the draft server. No Atlas or web retrieval was available. The answer prompts and the served bytes replayed with matching hashes.

The initial HRP request returned 355 bytes and the Universal request 2,180. The median instruction text including selected rules was 5,808 bytes across 18 distinct packets, with a range of 4,506 to 7,808. The previous combined starter was 69,865 bytes. These counts exclude discovery. Asking for all the indexes and directories anew is expensive. Reuse the current index and ask for individual sections' rule names when needed.

| Model | Plain fields out of 72 | Selected fields out of 72 | Corrected | Lost | Fully correct cases, plain to selected |
| --- | ---: | ---: | ---: | ---: | ---: |
| GPT-6.2 Sol | 69 | 72 | 3 | 0 | 16 to 18 |
| GPT-6.3 Astra | 69 | 63 | 0 | 6 | 16 to 14 |
| GPT-6 Luna | 16 | 19 | 4 | 1 | 2 to 3 |
| DeepSeek V4.1 Flash | 48 | 52 | 4 | 0 | 12 to 13 |
| Qwen 4 35B A3B | 32 | 36 | 4 | 0 | 8 to 9 |

The GPT comparison used fresh isolated sessions after the first batch showed unrelated setup instructions. A pair with a tool event was replaced in both conditions. The two hosted models each used the same provider in both conditions, a 12,288-token limit and low reasoning effort. Empty and truncated answers counted as misses. In each hosted model the gain came from finishing one extra problem. Both arms answered those two problems correctly in a separate replay with a 32,768-token limit. Qwen also finished below the original limit in that replay, so run variation matters. Turning reasoning off in a separate diagnostic left neither model above 14 of 72.

## Release considerations

The server can verify what it sent. A signed starting rule cannot establish that the model chose every applicable safeguard. In a separate selection check, some clients missed one protocol's health safeguards or the AI evaluation check. A full batch and one question at a time also had different completion rates. A model that answers correctly with modules chosen by another reader cannot be assumed to choose those modules reliably. Check selection and delivery separately before deploying. Keep the existing release live pending review.

The 18 questions are the paired observations. Four answers from one question are related. These single runs do not establish a consistent advantage or measure end-to-end research quality.

## Follow-up on selection and individual rules

- [ ] Let a client declare needs once. Resolve both protocols, give exact loads, keep plans separate from proof of delivery and test failures.
- [ ] Check the previously missed combinations and new questions against actual server replies. Include a client that previously missed a safeguard.
- [ ] Measure individual rules on fresh open answers with source choice, a fixed-evidence check and blind review. Keep Atlas out.

A missed declaration, an incomplete load and a poor answer are three different failures. Test them separately. Preserve direct named requests and receipt provenance. Compare the same model with and without each rule, and report any disagreement between judges and any loss in answer quality. Keep private test materials out of the public tree.
