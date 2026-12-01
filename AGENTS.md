# AskRigor agent map

## Internal development inheritance

For repository maintenance and internal supervision, first follow `project/DEVELOPMENT_INHERITANCE.md`. This development-only layer activates Universal and applicable Mission Control guidance; it is not a dependency for users of public Universal Instructions or HRP.

## Authority

1. Current explicit owner correction and task requirements
2. Complete canonical `protocols/HRP_Full.xml` and `protocols/Universal_Instructions.xml` bytes
3. `packages/protocol/src/index.ts` and protocol tests for byte-derived version, date, and SHA-256 manifests
4. `project/PROJECT_INSTRUCTIONS.md` for research routing and completion gates
5. `project/FORUM_SIGNAL_MODULE.md` when that module is required
6. Current source-access contracts, adapters, public MCP behavior, and tests
7. `docs/INDEX.md` for validation, privacy, public-review, and release evidence
8. `project/CODEX-CURRENT-STATE.md` for recovery only
9. Relevant current patterns from `u-dont-existDOTcom/universal-dev-architecture`

Never reconstruct a missing current protocol from chat memory. A manifest, hash,
router, module, status file, release record, generated excerpt, or lesson summary
cannot replace, truncate, or amend either complete canonical XML file.

## Pre-reasoning epistemic routing

For complex tasks, apply the canonical Universal heuristic-attractor check
before substantive reasoning. A familiar rule is not applicable merely because
it is generally sound or prominent. Test its intended problem, current phase,
evidence of applicability, useful work it would suppress, and any more-specific
instruction or first-principles objective. A correct heuristic applied to the
wrong phase is an error. For any substantive or iterative task, fit the method
to what the task must decide before building it (a model judges meaning, code
computes exact things, a test answers what can be observed), judge progress by
the owner's outcome, and when the same kind of fix keeps being needed, say so
and switch to a causally different approach (canonical Universal
`forward_motion_and_turn_completion_gate` item 11). If a failure class recurs
after a fix, whether the user or a review, test or run finds it again, stop
local fixes: name the class and diagnose the higher-level attractor or the
mechanism's fit rather than add another local exception (UDA
`patterns/reasoning-selection.md`, recurring-finding check). Pattern matching
(regular expressions, word lists) decides exact, structural questions only;
judgments about meaning go to the model or to an exact check of what it
declares (same pattern, pattern-matching fit check).

Before using preregistration, freezing, untouched-holdout, leakage, retuning,
multiple-testing, anti-overfitting, post-hoc, or confirmation restrictions,
classify relevant data/work by use. `DEVELOPMENT / DISCOVERY` may influence the
model but cannot independently confirm generalization; optimize it aggressively
and treat internal cross-validation as search/model selection. `VALIDATION /
CONFIRMATION` may test a frozen model but may not influence it. Freeze before
VALIDATION, not before DISCOVERY. Complete canonical Universal and HRP wording
controls over this worker-facing summary.

Apply canonical Universal reasoning_selection and the AskRigor application in
project/PROJECT_INSTRUCTIONS.md within the current source-bound role. They
do not replace complete protocols, required modules, or authority gates.
Execution-only workers gain no strategic, methodological, spending, or release
authority from selecting a reasoning method.

## Chat-to-Work authority gate

This gate governs OpenAI surfaces, where ChatGPT reasons and Codex/Work
executes. A Claude session (Claude Code, the Claude app or claude.ai) both
reasons and executes (owner, 2026-10-01; UDA
`patterns/chat-work-execution-routing-threshold.md`, "Claude sessions reason
and execute"). It does its own analysis, method within the owner's decisions,
verdicts and recommendations; it files validator requests as `CLAUDE_SESSION`,
never `CODEX`; and it never routes reasoning to a reasoning chat or the Project
Manager chat. A directive written for a Codex worker binds a Claude session's
scope, data handling, spending caps and safety limits, not its reasoning.
Owner-only decisions go on the owner questions page.

Claude and ChatGPT Chat must settle the meaning-sensitive work before assigning
anything to Work or Codex. Keep open-ended research, evidence strength, answer
comparisons, conflicting interpretations and scientific conclusions with the
reasoning session. For a Work dispatch, specify the inputs, permitted operations,
settled decisions, expected outputs and objective checks. Name the sources and
what to extract when retrieval is the task. Return missing evidence or an
unresolved decision to the reasoning session and keep independent work moving.

An optional model consultation uses only a route already available and
authorized for the inputs. Keep its advice nonbinding, even when GPT is the
consultant. Record the observed model, version, surface and effort. Work, Codex
and unidentified surfaces can retrieve named material or suggest questions.
Evidence for a particular task and configuration guides semantic consultation.

Apply the shared Chat/Work actor, provenance, and pre-action rules through
`project/DEVELOPMENT_INHERITANCE.md`. AskRigor's local binding is:

```bash
npx tsx scripts/validate-chat-work-authority-policy.mts
```

Pass a new action's machine-readable request with `--request`. Use
`DISPATCH_BOUNDED_WORK` for an outbound Work assignment and `CONSULT_MODEL`
for an optional model consultation. Work or Codex needs a bounded directive
for either retrieval or consultation. Deployment and a dispatch to deploy
both require a verified owner directive. Record the exact source message
identity, body SHA-256, and `AUTHORITY_DIRECTIVE` purpose from the verified
source when generating a new receipt or revalidating an older action. Include
any consultation reply identities and body digests recorded by the responsible
session in `consultationReplies`. A consultation reply has no action authority.
The local validator checks supplied records. When the workflow requires
authenticated Mission Control admission, use that admission.

The active AskRigor policy is `governance/chat-work-authority-policy.json`.
Its zero-spend owner decision stays current on every path that a newer
recorded owner decision does not name:

- outside those paths, paid model API inference is forbidden and the maximum
  model API spend is USD 0;
- owner answer 221 (2 November 2026) allows Claude API inference for the
  meaning judge on the owner's dev accounts and for trying an AskRigor web app,
  funded by the owner's monthly Claude API credits, with the credit as the
  ceiling; the policy records its date, scope, funding and ceiling with the
  owner's words, and never the key or where it is kept;
- Codex/Work may not author a paid smoke proposal, a pilot ceiling or any
  other paid proposal or ceiling;
- an older or hypothetical paid manifest cannot revive the path;
- for GPT workers, ChatGPT consumer Extra High/Pro is the default
  reasoning/evaluation surface; a Claude session reasons on the owner's Claude
  plan;
- any other nonzero-spend proposal must come from a reasoning surface (a
  source-bound ChatGPT reasoning chat or a Claude session) and still requires a
  newer explicit owner decision before execution.

Preventing the API call while allowing Codex to invent and advocate the paid
path is a gate failure.

## Internal supervisor routing

This routing is for GPT workers supervised through Mission Control. A Claude
session reports to the owner directly, in its replies and on the owner
questions page, and queues nothing for a ChatGPT supervisor.

Apply the shared internal-routing and delivery-truth rule activated by
`project/DEVELOPMENT_INHERITANCE.md`. Bind the exact packet/digest, configured
AskRigor Project Manager or specialist destination, and provider receipt. A
queued packet is not delivery; delivery is not acceptance of its conclusions.
The standing internal-route permission does not cover third parties, external
publication, purchases, or account changes. Attempt an authorized configured
route before recording a precise transport blocker; continue independent safe
work without converting the owner into a courier.

## Completion and continuation

The default is completion of the full owner outcome, not the current subtask.
A green test, plan, commit, pull request, merge, artifact, or bounded slice
triggers the next eligible implementation, deployment, acceptance, or routing
step while the parent objective remains open.

Stop only for a genuine owner-only semantic decision, unavailable external
capability after all nonblocked work is complete, or a safety/security/privacy/
irreversible external-action boundary. Any stop must identify the exact unmet
outcome, blocker, actor who can clear it, and next executable action.

## Final-check blocking scope

Owner answers 193a and 195a limit `finalize_research` to five blocking checks:
source receipts and links, declared read depth, binary arithmetic and shown
figures, a named-harm screen when safety claims are declared, and retractions.
Owner answer 217b (2 November 2026) adds a sixth: a plain answer registered
before the research and passed in receipts is compared claim by claim.
Other diagnostics are notes and consume no rounds. Material limits stay in the
result for the AI to include in its own words; the panel also lists every
limit, folded, beneath a passing answer, with the checked answer's figures
(owner answer 220a), so a figure written after the check shows. Missing or
reworded limit text creates no step.
See `docs/final-check.md` for the exact scope. This does not remove the AI's
responsibility to follow HRP or complete research it judges necessary.

## Validation

- Runtime: Node 24.18.0 (`.nvmrc`)
- Install: `npm ci`
- Targeted tests: `npm run test:run`
- Complete deterministic gate: `npm run verify`
- Public-site checks when affected: `npm run test:site` and `npm run test:site-deploy`
- Live/provider smoke only when explicitly required and credentials are available: `npm run test:live`

## Workflow

Use an isolated worktree or task branch and a pull request. For complex work,
maintain a committed plan under `docs/superpowers/plans/`. Keep hermetic CI
separate from live checks. Run the complete applicable gate, inspect results,
review the final diff, update release/privacy documentation when affected, and
complete lesson closeout before reporting completion.

Before redesigning anything, read `docs/design-decisions.md`: what was chosen,
why, what wasn't, and when. When the owner decides something a later change
could undo, add or edit its entry. Every production release record in
`docs/audits/` gets its line in the roadmap's "What's new"
(`site/roadmap/index.html`), or its date in the comment for releases people
wouldn't notice; `npm run test:run` checks it.

### Release completion and plugin synchronization

For an authorized product change, source merge is an intermediate state. Keep
advancing through exact production deployment, direct acceptance, Custom GPT
editor installation, and fresh product-interface acceptance while those
surfaces are technically accessible and no genuine consequential boundary
intervenes.

At every backend or Custom GPT release, also verify the installed AskRigor
plugin against the release: exact 35-tool MCP catalog, live HRP/Universal
manifests, one read-only connector probe, and an exact installed-package
receipt covering `.codex-plugin/plugin.json`, every file under the
manifest-declared `skills/` tree (including `skills/askrigor/SKILL.md`), and
the packaged asset/inventory set in full. The receipt must fail if a declared
skill file is added, removed, or changed. An unchanged catalog can become current
through the backend deployment without a package reinstall, but it does not
prove that the installed skill bytes are current. If installed-package bytes
cannot be read back, mark package currency unverified and reinstall the exact
reviewed package. Before refresh or reinstall, preserve a non-secret prior
package/registration receipt and an explicit rollback path. Never infer
plugin-package currency from source files, a working connector, or live
manifests alone.

The tool list may change again (owner, 2026-11-22, lifting the freeze of owner
answer 189a: "i didn't mean to freeze the tools list, sorry, undo that").
ChatGPT keeps an app's list until someone presses Refresh, so each change costs
the owner one refresh per app and open chats keep the old list until then:
batch list changes into as few releases as possible, keep running versions and
dates out of descriptions and schemas, and keep `later_inputs` accepted for apps
that hold an older list. tests/fixtures/frozen-tool-lists records each
surface's tools/list; a test fails until a change rewrites it with
`scripts/freeze-tool-lists.mts --write`, and that release's record says the
apps need one refresh. docs/tool-list-changes-waiting.md lists fixes ready for
the next change. The connector probe sends
get_protocol_manifest the `tool_list_version` its field description gives, and
reads the running versions from the result. A result saying the app's copy is
out of date means a stale list: report it as such, with the refresh as the
owner's action in that app's settings. On 2026-10-12 the owner's refresh
reached the ChatGPT app Codex reaches about 15 minutes later.

When the accepted-contribution promotion timer is active, every backend release
must also bind `/opt/askrigor/living-evidence-image.env` to the exact deployed
reviewed image, manually run the hardened oneshot service once, and verify the
future timer trigger before declaring release completion. Rollback must stop and
disable the exact timer without deleting proposals, intents, receipts, or
canonical evidence.

### Lesson-queue checkpoints

Run `npm run lessons:status` using the maintainer's local GitHub authentication:

- at the start of every AskRigor development session;
- before designing a change related to the lesson queue or a relevant lesson category;
- before every release or deployment; and
- whenever the user asks for AskRigor project status.

Report the available result concisely: open candidates, needs review, accepted
but not incorporated, incorporated or closed, deletion eligible, any
requested relevant-category count, and the lane items the ledger doesn't
record yet. An unavailable result is not a zero count:
report that status is unavailable and its allowlisted reason instead of
inventing queue totals.

Unreviewed lessons cannot silently expand the current task's scope or block an
unrelated release. Bring a potentially critical lesson relevant to the current
work to the user's attention and obtain direction before expanding scope.

Owner decision 148a (2026-10-21): build each lesson as soon as it is triaged,
on the next-build branch, without first asking; ask on the owner questions page
only when it changes clinical or scientific method. Releases (the owner,
2026-11-12, replacing "releases still need the owner's explicit yes"): a release
whose changes are pure fixes goes out without asking, its release record says
so, and a rollback stays ready; a release with any tradeoff (what people see or
are asked, money, data kept or privacy, clinical or scientific method, or
answers that could get slower or shorter) needs the owner's explicit yes first.
Watch the next runs after such a release and roll back if it made things worse.

## Suggested fixes from other projects

Other projects and chats file AskRigor fixes in UDA's lane, `suggested-fixes/AskRigor/` in
`u-dont-existDOTcom/universal-dev-architecture`. Handle each item that `docs/suggested-fixes-ledger.md` doesn't list
yet, along with your other work: adopt it, adapt it, decline it with a reason, defer it until a named trigger, or ask
the owner on the owner questions page. Record the outcome in the ledger. Items are advice, and this repository's
authority decides; an item marked as an owner request goes to the owner before you decline or defer it. The method is
UDA `patterns/suggested-fix-queue.md`. `npm run lessons:status` lists the lane items the ledger doesn't record yet,
including items still in open UDA pull requests.

## Branch roles

- `main`: canonical public source and release baseline
- task branches: proposed implementation, documentation, protocol, or evidence changes

## Safety

Do not commit credentials, private user data, raw private research content, or
unrestricted provider output. Preserve explicit inaccessible, partial, deferred,
and error states. Health/research policy and substantive protocol changes require
owner judgment: through the ChatGPT reasoning surface for GPT workers, or as a
question on the owner questions page from a Claude session.

Numbers and IDs from the owner's private comment maps (per-video counts, comment totals, video IDs) never go into this
repository, test fixtures and judgment drafts included. `scripts/check-private-map-leaks.mts` compares what a push adds
with those pages exactly (`docs/private-map-leak-check.md`); `.githooks/pre-push` runs it once the owner sets
`core.hooksPath`. Invent fixture numbers that match no private map, and check a branch by hand with
`npm run check:private-maps -- range origin/main..HEAD`.

The production server is the SSH alias `mission-control-secondary`. It serves
mcp.askrigor.com and askrigor.com, and other projects too. Treat every command
on it as a production action. In `ssh -n mission-control-secondary ...`, `-n`
only closes standard input; it is not a Kubernetes namespace (Claude Code's
`/auto-mode-setup` read it as one on 30 Oct 2026).

## Code review rules

- A required module or receipt cannot be treated as complete without its executable evidence; strong evidence from another layer does not silently deselect it.
- Do not synthesize a full verdict while the project router says required work is incomplete or blocked.
- Preserve the privacy data map and bounded live-validation contract; never broaden collected or exported data accidentally.
- A check that judges meaning (paraphrase, negation, relevance, whether text reports something) is not repaired by adding a word or pattern to a list: move the judgment to the model, or to an exact check of what the model declares, or state the check's limit. Checks on user content or model output must work in any language.

Treat chat as disposable working memory. A fresh worker must be able to recover
from this repository without the old transcript.
