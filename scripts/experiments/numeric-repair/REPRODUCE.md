# Optional numeric ledger/targeted repair trial: reproduction boundary

This is an experimental caller-side module, not a runtime gate or a new finalization check. The core is standalone Node TypeScript; the actual-source experiment runner is an extension of the prior owner-held private compact-audit harness. Raw source packets, provider receipts, generated audits/ledgers, prompts with source content, sealed mappings and inference logs must remain in the private, permission-restricted trial directory. Do not commit them. No production action, new model API expense, or contribution/publication is needed.

## Standalone deterministic tests and CLI

With project-supported Node 24.18.0:

```sh
node --test numeric-ledger.test.mts
node numeric-ledger-cli.mts verify INPUT_JSON OUTPUT_JSON
node numeric-ledger-cli.mts repair INPUT_JSON OUTPUT_JSON
```

Verify input has keys `audit` (compact audit object), `ledger`, and `packet` (stable ordered original source blocks with ids/text and source identity). Repair input keys: original `audit`, `ledger`, `flags` from verifier output, and `patches` from the sole targeted response. The caller must enforce one attempt, then verify the resulting audit/ledger and record any remaining ambiguity, rejection or material unresolved discrepancy. The checker cannot prove entailment, scientific meaning, scope equivalence, completeness, or all review prose numbers. It mechanically checks literal declaration, token boundaries, unique source quotes, explicit source coordinates, compatible declared units and supported exact rational arithmetic (sum, difference, ratio, percentage; rounding for ratios/percentages). It treats ambiguous scope as contextual, not a proven factual error. It does not infer CI pairings, calculate arbitrary statistical tests, or run new research.

## Actual source experiment (private prerequisite, not a standalone public replication)

Create a private directory `$PRIVATE_TRIAL_ROOT` (mode 0700) with `artifacts/` and `blind/`, and copy the following from the prior **28 December 2026 fresh audit validation** archive retained by the owner:

- `fresh.py`: actual in-memory loopback MCP client and source acquisition with original-block reconstruction from every segment, SHA-256 checks, and schema-linked validation.
- `run.py`: compact study prompt, study schema/alias expansion and previous official catalog input schema.
- `mcp-trial.mjs`: actual HTTP MCP loopback server from already-built exact AskRigor runtime, generated ephemeral local synthetic credentials and in-memory contributor test store; no production requests or new paid inference.
- `schema-preflight.mjs`: use exported actual study/review Zod schemas with private normalized audit.
- `study-rubric.md`, `review-rubric.md`: prior blinded rubric.
- Private prior catalog and prompt artifacts referenced by the historical adapters; retain them only in private storage. Configure historical adapter paths in the isolated copy for the existing private archive, built runtime and installed node dependencies. No model API credentials are required. Do not expose the generated synthetic token, raw source, account details or private path in GitHub.

The copied `fresh.py` uses the exact original actual acquire/continue/validate MCP calls; the only source acquisition argument change before freeze is supplying the metadata-confirmed DOI and known publisher/repository candidate URLs as the documented alternate route for each PMCID:
```python
args = {'pmcid': q['pmcid']}
if q.get('doi'):
    args['doi'] = q['doi']
    args['candidate_urls'] = [
        {'url': 'https://doi.org/' + q['doi'], 'declared_class': 'publisher'},
        {'url': 'https://europepmc.org/articles/' + q['pmcid'], 'declared_class': 'repository'},
    ]
d = sc(call('acquire_open_full_text', args, 'acquire'))
```
It still requires actual `full_text_available`, exact PMCID, exhausted handle, matching cumulative segment count, every reconstructed block hash, matching source hash; for validation requires identical frozen source packet. A different subsequently retrieved edition/format is not a matching receipt. PDF text extraction does not certify access to graphical or separately linked content.

Copy `trial.py`, core/CLI/tests to that private folder. Use the existing built AskRigor draft runtime: source code at earlier local build commit 5ea61cbfea5420e8a8d49a5834938d5e8fda3b8f was verified identical to the exact draft 8bc4d91057857c40bb1d1b9bab0bb4fc545e2fe0 for apps/packages (only docs changed). Use no production or new configuration. Freeze case IDs and source evidence before any inference. From the private folder:

```sh
umask 077
python3 -u trial.py prepare
python3 -u trial.py run
```

Preparation writes/validates the private plan and all source packet/prompt hashes. The trial uses existing subscription Codex CLI GPT-6.2-Sol high with no tool access or API-key provider fallback, an exact-host memory guard (>=3 GiB MemAvailable and full pressure avg10 <=3), no unrelated active Codex inference at start, and one sequential systemd user scope with MemoryMax=1536M and MemorySwapMax=256M. Do not terminate unrelated owner processes or run heavy concurrent work. If a guard blocks, wait or report unavailable; the `cloud-ingest.py` fallback can consume independently authored cloud prompts only with explicit supervisor authorization (not comparable to prior CLI latency). This actual pilot used that fallback for R1, S2 and R2 when the laptop guard found unrelated owner work. Keep external author read-to-output wall separate from ingest/reacquisition wall; do not label it CLI inference. Never substitute a synthetic validation result for the actual source tool.

For each case: generate compact audit+ledger once, verify, expand and call exported schema and actual source validator, target only flagged existing field(s) with exact cited source blocks, invoke at most one repair, atomically apply only permitted fields, reverify/validate, freeze anonymized pair and rubric/hashes. No ordinary fallback is automatically invoked: materiality must be assessed independently and reported. Report unchanged input/output, unfixed contextual issues, official mismatches, omissions, and inference/repair/validation timing separately. Independent graders read only anonymous packet pair/source/rubric; mappings remain sealed until their grades freeze.

## Actual fallback verification and comparison artifacts

When a later source acquisition changes format/edition or cannot return exact frozen text, do not silently bind an audit to that new source. A single bounded PMCID-only retry is permitted in this experiment. `validate-frozen-index.mjs` reconstructs the original exhausted index and checks identity, segment ordering, block text SHA and exact frozen block list before invoking the actual exported method validator. Its result is explicitly **not a fresh MCP receipt**.

```sh
node validate-frozen-index.mjs ORIGINAL_ACQUISITION_DIR FROZEN_PACKET_JSON NORMALIZED_AUDIT_JSON study-or-review RUNTIME_DIST OUTPUT_JSON
python3 summarize-trial.py PRIVATE_TRIAL_ROOT TECHNICAL_AGGREGATE_JSON
```

Use `study` or `review` for the type argument. Run the aggregate only after stage completion. It is narrow (does not output raw text, raw responses, receipt tokens or blind mappings); manually inspect for private provider details and locators before committing any excerpt. For full workflow comparison, `../verify-counterevidence-pair.py` checks exact frozen common menu inputs, returned menu equality, selected all/go_on, exact passing checked draft and anonymizes the outputs; raw packets/keys remain private. Freeze independent grades before revealing assignments.

## Frozen executable inputs

Exact hashes of private executable prerequisites and frozen trial code (not private content):
```
36c573e074f36b80309156d548149467d8a11ce203f97d0867a346364c8ddeb0 fresh.py
ca64eac4aafdf3b56242e078d097a7772146a501f76b39e651e03d5ada7bac19 run.py
cdaef0e0bc423f4af9dfa3e26343754fe3d8ec01fb109f183a4e7aafb25eb9a9 mcp-trial.mjs
186626635ec63321af29ba478c02960c2cdd80429b702280a52af80cad18b764 schema-preflight.mjs
a0688ba4c7afee2e7bfe5b0be05f98722aa684717aac3de56b6dd1f7aaa227f1 study-rubric.md
c051993afd4d925eae81f1619d37ad7ee5fb213a9db13c959eb96bf994b8eef9 review-rubric.md
81044abb303d9c437c59193dd04dcc3d1dd4f8562f56ead697998756761aa9e9 numeric-ledger.mts
362b3bd967bce4a2adee1c6a2bbad4365e8584498261d8cd6a4a1538b2f5028a numeric-ledger-cli.mts
d2b814ff720af9e35e42614893558fd537fee8bcf7bf2fbca885d2aaf11c63b7 numeric-ledger.test.mts
902eebf1673475ec72164f28e595c5c096465846a2c26bdbf1147099a628e515 trial.py
```

Frozen private manifest SHA-256: c8fbdad399d9bee3031e967eb9d18f0a33cf7bb7b9996da0dca4b0bda644afb9; 19 entries including plan, all executable prerequisites, both rubrics, four exact-source packets and four model prompts. It was verified immediately before inference. All four reconstructed prompt bytes matched the frozen files and study/review synthetic adapter shape tests passed. The earlier source selection files preserve both inaccessible proposed studies and documented pre-inference substitution; no answer key or study results influenced selection.
