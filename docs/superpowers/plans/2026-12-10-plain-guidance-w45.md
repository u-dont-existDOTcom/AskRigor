# Results that read as reference, not orders (W45, part 1), 10 December 2026

Built, switched off, not released. Cut from `main` at 578cc6fd. Part 2 (the tool descriptions) is a separate change on
#648's branch and waits for the next tool-list change.

## Why

The owner, Inbox, 4 December 2026: "we need to fix askrigor so it doesn't look suspicious to gpt if possible". ChatGPT
had shown "Suspicious Instruction" on `manage_research_access`; #648 rewrites that tool's description. An audit of the
other texts a model reads found the same kind of text in results: bare orders in the tool's own voice, urgency and
precedence words, and text in the user's voice (Universal served by `load_protocol`). Anthropic's documentation says
instructions placed in tool results may be ignored or flagged as a potential injection, and AskRigor's own test of 30
November 2026 found the full-protocol line in a result had no effect.

The rule for every changed text: say what a tool does, takes, returns, refuses and records, and whose rule or setting
applies (the person's setting, the protocol by name and version, or the check that will refuse); no bare orders in the
tool's own voice; no urgency or precedence words except "urgent action first", said as HRP's safety rule; never the
user's voice; exact words only where the text says why.

## What was built

- **The switch.** `ASKRIGOR_PLAIN_GUIDANCE` (`config.ts`, `plainGuidanceModeFromEnv`, `plainGuidanceHolds`): off (the
  default, and any other value, trial included), dev (the dev accounts) or on (every account), read at each call. It has
  no test window: a window's switches are part of the tool list.
- **(a) `load_protocol`** (`register-tools.ts`, both page texts): "AskRigor's published protocol <name> <version>, <label>,
  page <n> of <m>, exact canonical bytes: the rules AskRigor's checks hold this account's research to.", then, for
  Universal only, who "I" and "me" are; the next page is "load_protocol with ... page <n> returns the next page." No
  byte, hash or structured field changes.
- **(b) HRP's core** (`hrp-core.ts`): `READ_AND_FOLLOW_PLAIN` in the task's words; `HRP_CORE_NEXT_STEP_PLAIN` and
  `HRP_CORE_LOAD_FIRST_PLAIN` say the same in short.
- **(c) The asks** (`research-steering.ts`): `framingGuidance` and `framingNextStep` (the framing's questions, and guided's
  one line), `GO_AHEAD_BEFORE_ASK_PLAIN`, the ask line of `planResearchText` (in place of `askReason` + `ASK_NOW`) and the
  ask of `planNextStep`, each in the pattern "This account's research style is <style>, the person's own setting. Under
  it, AskRigor's protocol puts <the questions> to the person before any research call, and plan_research takes their
  answers: <questions>. The person has not answered yet." Urgent action first (`URGENT_FIRST_PLAIN`), the one line, the
  doubts and what is registered after the answer are kept; `ASK_HOLDS_RESEARCH` says why the reply holds no research
  call, as HRP StructuredUserSteeringAndApproval says it. `FINALIZE_REMINDER_PLAIN` (`research-finalization-gate.ts`)
  replaces the reminder after a research result (`withPlainFinalizeReminder`), no longer than the old one.
- **(d) The notice** (`noticeNextStep`): the notice, the agreement and the failed-searches question word for word, with
  the reason the task gives for each.
- **(e) The full-protocol line** (`full-protocol.ts`): `FULL_PROTOCOL_INSPECT_PLAIN` and
  `FULL_PROTOCOL_INSPECT_WITH_CORE_PLAIN`, opening with the person's choice of protocol and saying the rest as what the
  protocol and the checks require. `FULL_PROTOCOL_CHATGPT` and the old texts are unchanged.
- **(f) The tool-list notice** (`tool-list-currency.ts`): "... so the person can refresh it: "<sentence>"", in results and
  in the final check's step.
- **(g)** `finalize_research`'s text and `other_providers` (runtime only, like `evidence_explorer`) give the owner's rule
  of 21 October 2026 on other providers every round; a paid private account's `inspect` says the person has not agreed
  to share the research with any other service.

## Tests

`tests/plain-guidance.test.ts`: with the switch off (unset, off, empty, trial, any other value, and dev for a call with
no account) every changed text equals main's (`tests/fixtures/plain-guidance/main-texts.json`, computed on main by
`tests/fixtures/plain-guidance/cases.ts`); results gain none of the new texts off or for an account dev does not hold
for; and with it on, each point's words, as the task gives them.

## Not done

- Any tool description, server instruction or the Gemini full-protocol text.
- A check that research calls were made before the person answered: none exists (`person_answered` is declared, and no
  receipt records when an ask was made or answered). A proposal waits for the owner.
- Texts the task does not list, such as the screen's own steps and other results' next steps.
- The acceptance runs: after the owner's release yes, one research in his ChatGPT and one in his Claude with the switch
  on, against the same questions' last runs with it off.
