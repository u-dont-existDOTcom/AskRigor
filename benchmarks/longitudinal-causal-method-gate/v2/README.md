# Longitudinal causal-method benchmark — v2 model inputs

**Status:** prepared / not frozen / not run. This directory contains model-facing inputs only. It does not contain expected diagnoses or scoring labels.

- File: MODEL-INPUTS.jsonl
- Git blob SHA: e6e50d274b0afc78799a090c9f545f310323fb8b
- Cases: 22 unique case IDs
- Record fields: case_id, case_text only
- Composition in the private grader key: 9 core causal-method defects, 1 source-version interpretation case, 7 adequate-method trigger controls, 4 no-trigger controls, 1 target-trial-only control.

The private grader key and evaluation protocol are stored in u-dont-existDOTcom/owner-pages, branch research/askrigor-longitudinal-causal-benchmark-v2:
- research/askrigor-longitudinal-causal-benchmark-v2/GRADER-KEY.json
- research/askrigor-longitudinal-causal-benchmark-v2/EVALUATION-PROTOCOL.md
- research/askrigor-longitudinal-causal-benchmark-v2/MANUAL-CHAT-EXECUTION-PACKET.md
- research/askrigor-longitudinal-causal-benchmark-v2/CASE-REVIEW-DIRECTIVE.md

Do not attach the private grader key to either producing chat. The manual packet is the only current execution procedure. It requires four separate Temporary Chats: an independent case-review chat, two matched producing chats, and a third blinded grading chat, with no paid model/API inference. The private CASE-REVIEW-DIRECTIVE.md defines the mandatory pre-freeze review. The assistant has no verified tool to create these separate contexts; owner UI action is pending.

Version 1 is retained as history and is superseded. Do not mix v1 inputs with v2 grader keys or protocols.


## Pre-run gate

The 22-case v2 packet is **not frozen and has not been run**. Before either producing arm, complete the independent fresh-chat case/key review in the private `CASE-REVIEW-DIRECTIVE.md` and obtain PASS. The private key, protocol, manual execution packet, reviewer directive and run-receipt template are pinned in the AskRigor task lock. The producing chats must have external retrieval tools disabled/unavailable; if that cannot be enforced and verified, do not run. No model outputs or scores exist.

Private workspace: `u-dont-existDOTcom/owner-pages` branch `research/askrigor-longitudinal-causal-benchmark-v2`, commit `145a6c62edb0097687b1ec92054c20fd5489bf18`.
- Private grader-key blob: `acd9e516ca56f12db872bcee11217aa2a3827fe7`
- Private protocol blob: `7d7441d6512425b76445e4d1ac4185d4ce961c9f`
- Private manual-packet blob: `377fd816b9ed9f4819d85001215405461f2bc691`
- Private case-review directive blob: `d474e4b797662c377b3a7f7adfe5fb5b52cc574b`
- Private receipt-template blob: `eb6ad17631e2d2f98674a4d7e99510561d514128`
