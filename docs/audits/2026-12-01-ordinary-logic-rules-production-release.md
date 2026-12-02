# Production release, 2026-12-01 (ordinary-judgment rules)

Status: canonical protocol released, connected delivery and exact catalog verified,
and installed plugin updated. Roadmap entry recorded in source; public site unchanged.

- **Owner request** — On 1 December 2026 the owner asked to add the fourteen
  previously collected ordinary-reasoning rules where AskRigor did not already
  cover them, then look for further rules suggested by reported everyday logic
  errors.
- **Release authority** — The current owner request and the standing 12 November pure-fix release rule authorized this bounded protocol clarification without another permission request. A rollback was prepared, and the running service was checked again after release.
- **What changed** — Ten rules were substantively covered. Universal 20.5.47
  clarifies four existing sections: current authoritative task and artifact state,
  including intentional removals; prerequisite validity when needed and material
  downstream commitments or exit costs; preserving what success means when
  evaluating a result; and coherent factual judgments and rankings when only
  framing changes. A further comparison report sharpens the existing comparison
  rule: establish the relevant basis and direction, then reconcile figures,
  tables, prose and the recommendation. New evidence may justify changing a plan
  without undoing an intentional exclusion. Mistaken criteria or conclusions may
  be corrected explicitly. See the [coverage audit](2026-12-01-ordinary-logic-coverage.md).
- **Scope** — The changes extend existing normative owners. HRP, server review
  behavior, permissions, the six blocking final checks and the published tool
  definitions are unchanged. No new review module or paid model call was added.
- **Reviewed source** — PR #598 merged as
  `b75c13d93e94895983f0bbb5673d619e25c0dec3`. Its exact reviewed head was
  `35c9be2fc13ea71fbe6f28f50d978fc342c9a073`. Both identify tree
  `a3b5692b766a890a8cb857fb643c16a05d4e3e45`. Hosted verification and all seven
  checks passed for the reviewed head. Full CI also passed on the merge, run
  `46562519111`. Earlier local Docker and tsx IPC environment failures remain
  recorded as local failures; obsolete protocol expectations were updated without
  weakening assertions.
- **Production** — The quiet-window preflight passed. The apply transaction exited
  zero and returned `RELEASE_OK` for the merge above. It checked that the
  environment, Caddy and Compose configuration stayed the same; only the build
  identity and promotion image selector changed. No migration ran. Direct and
  public manifests were healthy and matched the canonical versions and hashes
  below. The live container started at `2026-12-01T02:49:28.288785216Z`; follow-up
  direct/public manifest checks remained exact.

## Artifact identity

| Artifact | Exact value |
| --- | --- |
| Universal | 20.5.47; revision 2026-12-01; 215,841 bytes |
| Universal SHA-256 | `771c9d8319650617ac62caeb1c2eb1e658f43736db6b6d261933458ebae55ad8` |
| HRP, unchanged | 20.6.49; SHA-256 `6b202fd71285681899ad1a6ef5498cb5b4d5237697689b3a9362e9c06dc5abee` |
| Deployed image | `sha256:75f60325aef832cbc57aad0ffee5fbac01af9b47f99c0e4350b44a6385dc6757` |
| Image archive | 124,776,452 bytes; SHA-256 `c07a2ac2197f83a39b5ef59c3d4998ae18f95207238a86d65780b5a08be481e4` |
| Source archive SHA-256 | `fad42260e78925219f3afcf25291a0ab160d80e2c91a3db577b2fbc00c5e6516` |

## Acceptance and remaining boundaries

- **Connected app** — The read-only connector reported build
  `b75c13d93e94895983f0bbb5673d619e25c0dec3`, both matching protocol manifests,
  sign-in accepted and research access ready. The five changed Universal sections
  were actually returned in one complete page: 22,921 bytes, SHA-256
  `018da89459ea0aa7e25d5b8ab859a057888c96a2e0c6973e24d9a05c977f2ecf`.
  The returned text was independently hashed. This verifies delivery of the
  changed instructions, not that a model follows them.
- **Installed plugin** — Official reinstallation succeeded as
  `0.1.0+codex.20261201.hrp.20.6.49.universal.20.5.47`. The eight-file package
  receipt records SHA-256
  `856dd2f9501e5a21c233b7890d4a6b9ef8facd98703f76c6cdc7a578b8b632f1`.
  The prior package copy and registration were retained, and the active Codex
  registration is enabled.
- **Public catalog** — Exact equality of the live public 35-tool catalog with the
  reviewed release was verified, accounting for the three documented
  `tool_list_version` description fields. The live catalog version is
  `0d6016087ee4bc5a`. This comparison is separate from the successful manifest
  call and installed-package receipt.
- **Custom GPT** — The five installation artifacts are byte-identical between the
  pre-release baseline and this merge. No editor write or new GUI behavior run
  was performed. The effective `/actions/openapi.json` exposes two lesson routes,
  while the installation packet has six routes. This is the pre-existing OAuth
  research-access policy in `apps/research-mcp/src/server.ts`: when an OAuth
  resource server exists, the Action catalog excludes both public and controlled
  research routes. That source file and the settings were unchanged by this
  release; `ASKRIGOR_RESEARCH_ACTIONS_ENABLED` was true before and after. This is
  an effective route exclusion, not a disabled research-actions flag. Enabling
  the Custom GPT research path would change access policy outside this release.
  No fresh Custom GPT research-interface or model-behavior acceptance is claimed;
  this boundary is separate from the completed MCP protocol release.
- **Promotion scheduler** — The active promotion image selector was bound to the
  deployed image. A manual promotion run returned `no_pending_promotion` for both
  queues. At release acceptance, the next timer trigger was verified as
  02:50:08 UTC on 1 December 2026. Follow-up found the timer active, enabled and
  waiting, with its next trigger at 02:55:09 UTC. These are recorded scheduled
  triggers, not claims that their later executions were observed.
- **Roadmap/site** — The visible 1 December entry records this release in
  `site/roadmap/index.html`, satisfying the repository's release-record linkage.
  The live site still identifies release
  `a062b10472360e4f76023c128ae3b0cbecc108e0`. Publishing the complete current
  site would also publish other site routes, content and deployment-script
  changes. That separate bundle is outside this protocol-only release; no live
  website update is claimed.
- **Lesson status** — Connector readback found 86 open candidates, 53 needing
  review, one accepted but not incorporated, 47 incorporated or closed, and four
  deletion-eligible; the categories overlap. No unrecorded suggested-fix lane or
  lane-PR item was found. No unrelated lesson was triaged or deleted.
- **Rollback** — The prior image and settings for build
  `35457322235fc5f77eaa77ac56d624b7cd430533` are preserved at
  `/opt/askrigor/rollbacks/pre-b75c13d93e94895983f0bbb5673d619e25c0dec3`.
  Restore that recorded image and settings through the release rollback path;
  retain the prior plugin package/registration receipt. Scheduler rollback must
  stop and disable the exact timer without deleting proposals, intents, receipts
  or canonical evidence. No rollback execution is claimed here.

## Evidence limits

The public reports motivate preventive guidance; they do not establish an
internal model mechanism, representative failure rate, or that these rules
prevent errors. Deterministic tests verify exact source preservation, packaging
and delivery contracts. The [paired evaluation cases](2026-12-01-ordinary-logic-evaluation-cases.md)
are synthetic specifications and have not been run against models. No behavioral
improvement or full model test is claimed from this release.
