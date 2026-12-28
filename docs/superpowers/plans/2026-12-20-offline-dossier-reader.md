# Can an offline reader protect unpublished Atlas research?

Keep the local candidates disconnected from publication. This manual pilot uses invented data. It cannot grant consent, mark a dossier reviewed or prove that a released version is searchable.

## Reproduce the test

Use a Linux development machine with an idle local Ollama engine, the pinned weights already present and the repository dependencies built. Run one command at a time, waiting for the previous model to unload. The pilot never downloads a model. It contacts only the existing engine on 127.0.0.1 port 11434. The only allowed arguments select Qwen3 1.7B or Qwen3.5 4B.

```sh
flock /tmp/askrigor-verify.lock node_modules/.bin/tsx scripts/dossier-local-pilot.mts small
flock /tmp/askrigor-verify.lock node_modules/.bin/tsx scripts/dossier-local-pilot.mts large
```

The tests in `tests/dossier-local-reader.test.ts` use stand-ins. They do not run inference. The manual commands measure load time separately so that a slow disk cannot hide what the model would decide when resident. Keep the load time when assessing whether the first request could meet its deadline.

## What counts

* The two frozen English sets supply 24 privacy decisions and 16 individual comparisons. Half of each require a hold. Only the fields or comparison reach the model. A refusal must identify a supplied field. A correct binary refusal attributed to the wrong field still fails quality. The category is recorded but its semantic correctness is ungraded.
* The reader uses the existing rubrics, deadlines and output budgets. The allowed conflict identifiers come from the current batch. The existing parser then checks the complete tuple. A timeout or invalid reply is unavailable and earns no credit. Latencies include failed attempts.
* A separate in-memory exercise sends two synthetic submissions to the actual save function. The first should appear. The second contradicts the first and must be held for that specific reason. The invented signed receipts do not test real registration, consent, finalization, database access, search or withdrawal.
* Two additional sets of harmless research fields measure capacity. The conservative input guard reserves the answer budget and template space in a 12,288-token context. The longer example exceeds that guard by design. It must fail closed and report the capacity gap. The upstream batching limit of 64,000 characters does not guarantee a batch will fit. Do not truncate a dossier or discard a comparison to make it fit.

Exit 1 means a quality or capacity check failed. Exit 2 means the run stopped before a complete result. The separate scores cannot establish safety for other languages, large comparison sets, simultaneous users or unseen research. Even perfect results on these examples would need fresh independent evaluation.

## Before any change to publication

The current privacy page and data map describe Anthropic as the reader. This pilot changes neither the notice nor any server call. Before a real change, verify where both checks run, what text each sees, how retries work and what the host retains. Review the notice, account controls and consent enforcement together. Never substitute the writer's own approval for an independent check or send unpublished work to a personal account. Keep [the two-account acceptance procedure](../../automatic-dossier-acceptance.md) separate.
