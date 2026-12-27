# AskRigor strict runner

The strict runner is a local command-line wrapper for the owner's personal use.
It runs Codex on the owner's signed-in ChatGPT subscription and reads its JSON
events. It displays a research answer only after AskRigor's `finalize_research`
passed and the final message matches the draft supplied to that check.

## Installation

Use a checkout of AskRigor with Node 24.18.0. Install its dependencies with
`npm ci`. Install the Codex CLI separately, ensure `codex` is on `PATH`, sign in
with the owner's ChatGPT subscription, and enable the AskRigor app in Codex.
Use subscription sign-in rather than API-key billing. This runner makes no
model API calls of its own.

Run commands from the AskRigor checkout:

```bash
npx tsx scripts/askrigor-strict.mts "Your question"
npx tsx scripts/askrigor-strict.mts --continue "Your follow-up"
```

## Options

| Option | Behavior |
| --- | --- |
| `--rounds N` | Allow N fix rounds after the initial attempt; default 3. Zero is allowed. |
| `--show-unchecked` | Also print an answer that failed, under `Unchecked answer:`. |
| `--keep-log` | Retain the raw Codex JSON event log in the state directory. |
| `--no-second-reading` | Turn off the local second reading, which is on by default. |
| `--state-dir DIR` | Use a different directory; default `~/.askrigor-strict`. |
| `--help` | Print usage without running Codex. |

`--continue` resumes the last saved thread in the chosen state directory and
passes that thread's stored carry-forward token. A new thread starts with no
token. Use separate state directories to retain multiple conversation histories.
Exit status is 0 for a checked or model-declared non-research answer, 1 for an
unchecked answer or runtime failure, and 2 for invalid arguments.

## While it runs

A research answer usually takes 5 to 15 minutes. While Codex works, the runner prints progress to the
terminal's error stream: the time, the number of AskRigor calls (every ten), each final-check status, and when it
sends the AI back or runs the second reading. Progress lines never contain the question or the answer; the answer
itself comes at the end, on standard output.

## The runner's own messages

When the runner sends the AI back (a check that has not passed, a final message that is not the checked draft,
a missing carried state, or the second reading's findings), its message is marked as automated and not from the
user, and asks the AI not to treat it as the user's correction, not to offer a bug report for it, and not to mention
it in the answer. Without the mark, the AI took a second-reading message for the user's correction.

## What the gate checks

The runner reads local MCP server names and enabled flags at runtime and disables
every listed local server that Codex lets it switch off for one invocation (a
server that config.toml does not define, such as a plugin's or a built-in one,
refuses that override and is left as it is). AskRigor arrives through
`codex_apps`. Browser and computer-use features are disabled. Prompts go to Codex
on stdin, and raw event output is withheld from the terminal.

The gate accepts AskRigor app tools with a slug beginning `askrigor` before the
first dot, on server `codex_apps`, and Codex's built-in web search. Any other app
or MCP tool makes the turn unchecked and is named, and that remains in force
through all fix rounds. Shell commands (the AI may read the clock for its
timestamp line, for example) are reported by count only and do not make the turn
unchecked: a research answer rests on the final check's receipts, which only
AskRigor's tools issue.

If there is no finalizer call, the runner asks the model once whether its last
answer is research. Only an exact `NOT RESEARCH` reply allows the earlier answer
to be shown as `Not a research answer (no final check).` The runner uses no
language or length heuristic to decide what research means.

Otherwise, the latest finalizer must return `ready` or `ready_with_limits`. Failed
calls and `not_ready` checks send the model back to complete the returned next
steps. For a usable call, only the [six integrity checks](final-check.md) can
return `not_ready`. Other diagnostics are notes and do not consume finalizer
rounds. Limits stay in the result for the AI to include in its own words; a
missing or reworded limit is not a step, and the panel displays every limit
beneath a passing answer. The final message must match that call's `answer_draft`, allowing only
line-ending normalization to `\n`, trailing whitespace removal on each line, and
trimming the whole text. No words, internal spacing, punctuation, case or Unicode
characters are otherwise normalized. After the draft, the message may give only the
closing lines that call gave for the answer's end, which it writes after reading the
draft: the old full plain-answer note if the server still asks for it, its saved line,
its check line and its share offer when it gives them.
Each must stand on a line of its own, exactly as the check wrote it, in that order.
The runner asks the AI to put its one- or two-sentence quick-answer comparison
in the last paragraph of the draft before the first final check, headed
`Quick-answer comparison:`. When the server asks for the short comparison,
its full note is not a permitted extra closing line. The comparison is already
covered by the exact-draft gate. If the check asks for a short comparison but
that last paragraph is missing or empty, the runner reports the absence in
one line below its footer, without using a fix round. This is a local presence
check, not a judgment that the comparison is right. A receipt without recognizable
short-ending guidance retains the older exact-note behavior.
A closing line reworded or translated into the answer's language is not compared by
meaning: the runner sends the AI back for the lines as written. A retry must pass the expected `carried_state` for this thread. While
research is pending, a retry in this turn can use the expected state or the
provisional token returned by a matching call. An unfinished check can supply
the next retry token. Only a matching, completed passing check can replace
the saved state. If a retry omits or changes the expected state, keep the last
verified state.

Readiness, draft and carried-state fixes share the `--rounds` budget. The single
research-classification question is separate. A passing receipt can cover a
later fix round that simply repeats its checked draft. A newer failed finalizer
supersedes an earlier passing one. Process failure, an incomplete event stream
or invalid JSON cannot produce a checked answer.

Checked answers end with this footer, with the returned status filled in:

> — Checked by AskRigor's final check (ready). The answer above is the checked draft, word for word (strict runner).

When the answer gives the check's closing lines, the footer says so: "The answer above is the checked draft, word for
word, then the check's own closing lines (strict runner)."

When checks fail, the runner prints `Not checked: <reason>.` and the open steps.
The unchecked final answer is hidden unless `--show-unchecked` is set.

## Second reading

After the gate passes, a new Codex session reads the checked answer and the
passing finalizer's `safety_claims`, `key_terms` and `scale_results` declarations.
It looks for harm or safety statements, specialized terms and scale or
questionnaire results that those declarations leave out. It runs on the owner's
Codex subscription, with low reasoning effort, and is instructed to use only the
supplied text. Any tool call, web search or command makes the reading unusable.

Only quotes present in the answer count, after whitespace normalization, and
quotes covered by a declaration are discarded. Open findings prompt one revision
round on the main thread, within the existing `--rounds` budget, followed by the
usual final gate. The reader does not run again in that owner turn. Findings are
advisory after that revision: any still open appear after the footer, while the
AI may keep its answer if it judges that a finding does not belong to that kind.
If the budget is already exhausted, the findings appear without a revision.

Use `--no-second-reading` to disable it. An unusable reading adds
`Second reading: could not run (<reason>).` without changing the main gate's
result. No findings are saved in `state.json`; with `--keep-log`, the reading's
events join the same private event log as the main thread's events.

## Limits and privacy

The AI still declares the research it performed and the check's inputs. The
runner only makes sure the check ran, passed, and covers the exact text shown,
subject to the whitespace rules above. It does not independently validate
research quality, source truth, completeness, or the model's non-research
classification. It observes tool use; it cannot undo an action a tool already
performed.

The runner's state and optional logs stay on the laptop. Its state directory and
`work` directory have mode 0700; runner-created files have mode 0600.
`state.json` holds only `thread_id`, the latest `carry_forward` token from a
passing check with matching state, and `updated_at`. Tokens are opaque
continuation state.
It stores no question, answer or tool result in that file. Without `--keep-log`,
the runner does not save events. With it, `events-<random-id>.jsonl` contains raw
events, potentially including questions, drafts and private tool results. Keep
these files private and delete them when no longer needed. Local MCP
configuration, which can contain credentials, is never printed or logged.

Codex maintains its own session history outside the runner's state directory so
threads can be resumed; `--keep-log` controls only the runner's additional log.
Codex and AskRigor's research providers still receive the requests needed to
answer the question. This wrapper adds no remote storage or new service, and
does not change those services' normal data handling.
