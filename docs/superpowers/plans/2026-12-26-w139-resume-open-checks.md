# W139 part 1 — resume an open final check

Authority: #841 accepted head `b9233fa3f8ad6e9655287d23ea1581f3ee3b60db`; only #754's own `2b32812ccc5b290767e64080564af08a19e129d6..d2b2fafbc712a348d1f1070165f264ab2f4288fa` delta (29 files). Old #587 is already in #841. Trial three-way tree with that explicit merge base: `085f70a95cdca6c65d545fc6762dd13597b3ca90`, 14 conflicts; do not create a merge commit or import #587's ancestry. #754's three reviews: 7966003112, 7978001283, 7980069113. No model/provider call, rule text, package, settings, release or merge. Old drafts unchanged. Part 2 will have a separate document-only draft.

## Attack before build

- **Circle:** a repair returns only another check without stating the correction; a note asks for a lookup despite a verified read; a stopped or unchanged-passed check invites retry. Require actions only at the exact remaining blocking-step positions after round pruning. A stopped result has no plan; a pass has no plan or changed text, no new receipt or round semantics. Notes can inform the correction but are not blockers; preserve deferred and full-research boundaries. Recovery after failed save requires the exact matching card, valid check and permission, never endless save/check retries.
- **Unavailable tool:** Gemini's compact enabled/disabled route and ChatGPT's lean tool list must not need a tool missing from their list or new field in a published schema. Use the already available final check, original receipt/step and its exact existing declaration (later_inputs when necessary); do not introduce tool names in generic action guidance. Validate actual wire on compact Gemini and ordinary/lean clients; all five frozen tool-list surfaces byte-identical. Do not bypass any availability/auth/consent switch.
- **Leftover fields:** a conflicting legacy source_reading alias must not be misreported as missing words in the draft. Carry the reviewed explicit conflict reason (which fields, not private values); identical aliases and unrelated discarded entries must not block good answers. Existing malformed funding replacement safeguards remain. Keep #841's longer-source bound, key link and reading counters. This is the reviewed #754 hold, not a new eighth rule.
- **Stopped/repeated/reissued:** prune positions against the exact displayed next_steps (zero-based), not input indexes, not prior rounds. Reject missing labels at compile time/exact position assertions; pin open-only behavior on stale/repeated/stopped checks, malformed-call token is last valid in same turn if any, not a fresh token. An unchanged passing draft is never rechecked to satisfy an advisory note. A new card is a new check input; an expired receipt is older than 24h, so current authorized request may check same draft/card once now. Off/permission/invalid-request/no verification remain hard boundaries.
- **Wire/privacy:** labels come from typed producer decisions, never pattern match caller text; do not duplicate step prose in generic guidance or echo receipts, source/quote/target values in the plan or save refusal. Guidance shared by text and structured runtime result. Keep labels out of the stopped-report vocabulary. Existing private download only identifies later non-interrupted/non-truncated matching steps up to 16, excludes account management, no raw receipt/step leakage in readable part.
- **New #841 elements:** seventh binding check funding gets `declare_study_funding` (complete later_inputs.key_sources list with id/status/read_depth/funding, actual evidence); source linkage/read depth/numbers/harm/retraction/plain comparison retain reviewed categories. Record citations are card-inspection problems (not answer blockers); coverage, claim coverage, funding panel limits and rule reporting remain advisory, and research-request problems explicitly say checked answer stands. Add typed labels only to real open productions; any advisory labels must be at the same note position and must not invite a new check on a pass. No risk of widening blocking scope.

## Implementation and proof

1. Reconcile the 14 conflicted paths (below). Start from the explicit three-way delta only; retain every new #841 branch/diagnostic. No protocol or published tool declaration changes.
2. Port repair plan, download recovery and per-cause save messages; add exhaustive mapping of all seven blocking rules (including funding) and a required action on every admitted blocking step; carry the typed labeled step through round selection, no non-null assertion for label. Reject incomplete coverage or duplicate/out-of-range positions. Malformed input has its own explicit label, receipt-unavailable/stopped/passed never solicits an impossible check. Compact guidance shared by text/structured payload, refer to existing next_steps rather than repeat them. Preserve no-echo/private data boundaries and report masking.
3. Tests: all eight original independently broken safeguards (16-step bound, exclude manage_research_access, both truncated guards, both interrupted guards, already-read advisory suppression, malformed-reading hint) keep their dedicated tests. Add positive/negative controls for the new funding label, newer card record/coverage/rule/request fields, actual step-to-label pairing and structured/text parity; disabled and enabled Gemini/lean ChatGPT dispatch support, advisory vs blocking, each save cause (including public_value_missing and unavailable), actual stop/retry and unchanged passed draft. Use existing base replay harness and frozen tool-list checks. For the exact #841 PR base, compare complete serialized fixture responses, stripping only the explicitly new open plan and its exact summary line for open calls. For passing calls compare every byte, including token and receipt. No model/provider call.
4. Measure one/three/eight **actual** blocking-step open replies through the registered tool, identical synthetic inputs/clock/round states on both builds. Use existing hosted exact-PR-base archive replay; log JSON.stringify(full result).length, including all content blocks and structuredContent (not merely plan size), plus delta. Pin counts/status/step ordering; no production request. Report numbers and skips at exact head. Use standard hosted CI; no new package, no local test.
5. Final exact-head scope review; post short DONE with commits, measured chars, safeguards and hosted checks. Remove clean own HDD checkout after pushed head verified. The old #754/#640 remain open and untouched.

## Conflict register (accepted #841 wording wins)

The literal trial hunks below are the two sides, not proposed sentences. For shared prose use the #841 side unchanged; the resolution line describes the additive part needed for #754. Non-prose conflicts are included so nothing is hidden.

### apps/research-mcp/src/findings/connector-tool.ts

Resolution: Keep #841's cause-specific field/next-call wording where already reviewed; extend missing expired/changed/public_value cases from #754, retain exact account/verification/invalid-request conditions; structured refusal guidance without changing published schema.

```text
HUNK 1
--- Accepted #841 ---
    case "card_not_checked": {
      const recovery = NOT_CHECKED_RECOVERY[result.reason_code ?? "invalid_request"];
      if (recovery !== undefined) return receipt("Not saved: " + recovery, result, true);
--- Incoming #754 ---
    case "card_not_checked":
      if (result.reason_code === "receipt_invalid" || result.reason_code === "receipt_expired" ||
          result.reason_code === "card_not_in_receipt" || result.reason_code === "card_changed") {
        return receipt(`Not saved: ${NOT_CHECKED[result.reason_code]}. ${RECOVER_RECEIPT[result.reason_code]}${SAVE_RECOVERY_CAUTION}`, result, true);
      }
--- End trial hunk ---
```

### apps/research-mcp/src/own-account-readings.ts

Resolution: Keep missingExact increment and overlong-link guard; add explicit conflict cause to existing ordinary missing step.

```text
HUNK 1
--- Accepted #841 ---
    missingExact++;
    if (kind === "link" && source.length > SOURCE_READING_LIMITS.linkCharacters) {
      missing.push(rule`${source.slice(0, 160)}… (address exceeds ${SOURCE_READING_LIMITS.linkCharacters} characters; use a shorter exact source link in answer_draft)`);
      continue;
    }
    missing.push(given.length === 0 ? rule`${source}` : rule`${source} (its entry's quote is not in the answer)`);
--- Incoming #754 ---
    const fields = input.readingConflict?.(source);
    missing.push(fields !== undefined
      ? rule`${source} (source_reading: ${[...fields].sort().join("; ")} disagree; all its entries were set aside)`
      : given.length === 0 ? rule`${source}` : rule`${source} (its entry's quote is not in the answer)`);
--- End trial hunk ---
```

### apps/research-mcp/src/register-tools.ts

Resolution: Keep exact #841 funding/limit wording, key-source/no-source branch and continuity. Append compact guidance pointer only for open repair plan; do not modify passing or stopped result text.

```text
HUNK 1
--- Accepted #841 ---
          `${result.limits.length - fundingLimits.length} limit(s) to state; ` +
          (fundingLimits.length === 0 ? "" : `${fundingLimits.length} study funding limit(s) for the panel; `) +
          `${result.receipts_verified} receipt(s) verified.` +
          // Keep the compact and disabled Gemini routes byte-identical; this is ordinary caller presentation only.
          (options.mcpSurface !== GEMINI_RUN_ROUTE && result.full_research_next === undefined &&
            result.status === "not_ready" && result.next_steps.length > 0
            ? "\nRequired next steps (fix these before checking again):\n" + result.next_steps.map((step) => `- ${step}`).join("\n") : "") +
          `\n${noKeySourceResult ? FINAL_CHECK_NO_KEY_SOURCE_DESCRIPTION : FINAL_CHECK_RUNTIME_DESCRIPTION}` +
          (result.study_funding_count === undefined ? "" : `\n${result.study_funding_count} (For the panel; no further check.)`) +
          (fundingLimits.length === 0 ? "" :
            `\nStudy funding limits for the panel. These need no further check: ${fundingLimits.join(" ")}`) +
--- Incoming #754 ---
          `${result.limits.length} limit(s) to state; ${result.receipts_verified} receipt(s) verified.` +
          (result.repair_plan === undefined ? "" : "\n" + repairGuidance(result.repair_plan)) +
          `\n${FINAL_CHECK_RUNTIME_DESCRIPTION}` +
--- End trial hunk ---
HUNK 2
--- Accepted #841 ---
            : result.limits.filter((limit) => !isFundingLimit(limit)).map((limit) => `\nLimit to include in your own words: ${limit}`).join("")) +
--- Incoming #754 ---
            : referenceLimits.map((limit) => `\nLimit to include in your own words: ${limit}`).join("")) +
--- End trial hunk ---
HUNK 3
--- Accepted #841 ---
          (result.carry_forward_note !== undefined
            ? `\n${result.carry_forward_note}`
            : result.carry_forward === undefined ? ""
              : "\nThis call passed no carried_state. " + carryForwardGuidance("omitted")) +
          (result.carry_forward === undefined ? "" : `\ncarry_forward: ${result.carry_forward}`) +
--- Incoming #754 ---
          (result.carry_forward_note === undefined ? "" : `\n${result.carry_forward_note}`) +
          (result.carry_forward === undefined
            ? ""
            // A retry can omit state too. Its new token cannot establish continuity with the previous check.
            : checkedInput !== undefined && checkedInput.carried_state === undefined
              ? "\nThis call passed no carried_state. If an earlier final check in this conversation returned " +
                "carry_forward, pass the latest verified value as carried_state on the next permitted " +
                "finalize_research call, in this turn or a later one. An AI in the same signed-in chat uses the " +
                "state returned in this chat, never from another. A client carrying state between requests must verify " +
                "the signed-in account and conversation match. If that provenance is uncertain, keep the last " +
                "verified state and report that continuity could not be verified. " +
                `If no earlier final check in this conversation returned carry_forward, use this value: ${result.carry_forward}`
              : "\nAn AI in the same signed-in chat uses this value from this chat, never from another. " +
                "A client carrying state between requests must verify the signed-in account and conversation match. " +
                "If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. " +
                `Pass this as carried_state in this conversation's next finalize_research call, in this turn or a later one: ${result.carry_forward}`) +
--- End trial hunk ---
```

### apps/research-mcp/src/research-finalization-gate.ts

Resolution: Union imports, retain full replacement key-sources safeguard, add reading conflict metadata and conditional explicit cause, retain exact #841 state-note builder.

```text
HUNK 1
--- Accepted #841 ---
  EVIDENCE_MATCH_LATER_INPUTS, FINDINGS_LEDGER_LATER_INPUTS, finalizeResearchLaterShape, findingsSaveMarker, findingsSaveOff, laterInputShape,
  balanceFormNotes, balanceSchema, mergeLaterInputs, sourceReadingShapeNote, splitBalance, TOP_LEVEL_FALLBACK_INPUTS
--- Incoming #754 ---
  FINDINGS_LEDGER_LATER_INPUTS, finalizeResearchLaterShape, findingsSaveMarker, findingsSaveOff, laterInputShape,
  balanceSchema, mergeLaterInputs, SOURCE_READING_SHAPE_NOTE, sourceReadingShapeNote, splitBalance, TOP_LEVEL_FALLBACK_INPUTS
--- End trial hunk ---
HUNK 2
--- Accepted #841 ---
  // The later list replaces the top-level list. Never let salvage turn a partial funding reply into a pass
  // by dropping a key source, including when the later list is the only list supplied.
  const rawLater = rawInput !== null && typeof rawInput === "object" && !Array.isArray(rawInput)
    ? (rawInput as Record<string, unknown>).later_inputs : undefined;
  if (parsed.success && rawLater !== null && typeof rawLater === "object" && Object.hasOwn(rawLater, "key_sources") &&
      (!Array.isArray(normalized.key_sources) || parsed.data.key_sources.length < normalized.key_sources.length)) {
    return { success: false, error: new z.ZodError([{ code: "custom", path: ["key_sources"],
      message: "Give the complete later_inputs.key_sources list, including id, status, read_depth and funding for each source." }]) as z.ZodError<FinalizeResearchInput>, notes, droppedFindingsCard: false };
  }
  return { ...parsed, notes: [...new Set(notes)], droppedFindingsCard, ...(droppedFindingsCard ? { droppedCard } : {}),
--- Incoming #754 ---
  return { ...parsed, notes: [...new Set(notes)], droppedFindingsCard,
    ...(conflicts.size === 0 ? {} : { readingConflicts: { normalized: conflicts, exact } }), ...(droppedFindingsCard ? { droppedCard } : {}),
--- End trial hunk ---
HUNK 3
--- Accepted #841 ---
  const hasReplacement = carry !== undefined && carry !== "too_large";
  if (stateInputNote !== undefined || carry === "too_large") {
    output.carry_forward_note = [
      stateInputNote,
      carry === "too_large" ? CARRIED_STATE_TOO_LARGE : undefined,
      carryForwardGuidance(hasReplacement ? (input.carried_state === undefined ? "omitted" : "supplied") : "no_replacement"),
      "An answer check and a continuation check each report their own result.",
    ].filter(Boolean).join(" ");
--- Incoming #754 ---
  if (stateInputNote !== undefined) {
    output.carry_forward_note = stateInputNote +
      " On a retry or follow-up, an AI in the same signed-in chat attaches the exact state returned by its latest " +
      "matching check in this chat, never one from a different conversation. A client carrying state between " +
      "requests must establish the signed-in account and conversation match. If that provenance is uncertain, " +
      "say that continuity could not be verified and keep the last verified state. An answer check and a " +
      "continuation check each report their own result.";
--- End trial hunk ---
```

### scripts/generate-check-report-vocabulary.mts

Resolution: Union runtime-only fields, account edit exclusions and source exclusions; exclude repair-only labels/guidance from report retention.

```text
HUNK 1
--- Accepted #841 ---
// W109: presentation preferences and the two account-edit actions are outside the final check too.
const RUNTIME_ONLY_FIELDS_OUTSIDE_REPORTS = new Set(["table_facts", "table_figures", "study_checks", "answerPreferences", "preferencesConfirmation", "research_request_offer", "research_request_problems", "researchRequest"]);
const ACCOUNT_EDIT_ACTIONS_OUTSIDE_REPORTS = new Set(["prepare_answer_preferences","confirm_answer_preferences"]);
const SOURCES_OUTSIDE_REPORTS = new Set(["publisher-table-facts.ts", "publisher-table-requests.ts", "publisher-table-index.ts",
  "publisher-table-numbers.ts", "publisher-table-statistics.ts", "table-facts-delivery.ts",
  "study-checks.ts", "study-check-literal.ts", "study-check-math.ts", "research-request-contract.ts"]);
--- Incoming #754 ---
// An open round's repair labels never enter a stopped report. Neither the output schema nor its
// source declarations should expand which caller words the report may retain.
const RUNTIME_ONLY_FIELDS_OUTSIDE_REPORTS = new Set(["table_facts", "table_figures", "study_checks", "repair_plan"]);
const SOURCES_OUTSIDE_REPORTS = new Set(["publisher-table-facts.ts", "publisher-table-requests.ts", "publisher-table-index.ts",
  "publisher-table-numbers.ts", "publisher-table-statistics.ts", "table-facts-delivery.ts",
  "study-checks.ts", "study-check-literal.ts", "study-check-math.ts", "finalization-repairs.ts"]);
--- End trial hunk ---
```

### tests/final-check-panel.test.ts

Resolution: Keep #841 funding normalization and exact carry-forward expected wording; add repair-plan projection stripping only on not_ready baseline comparison; passing output exact.

```text
HUNK 1
--- Accepted #841 ---
  expectedFundingDeclarationCount, expectedLeadSearchWording, leadSearchWordingChanges,
--- Incoming #754 ---
  expectedLeadSearchWording, leadSearchWordingChanges, missingComparisonPlan,
--- End trial hunk ---
HUNK 2
--- Accepted #841 ---
      "If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here.\ncarry_forward: ";
--- Incoming #754 ---
      "If no earlier final check in this conversation returned carry_forward, use this value: ";
--- End trial hunk ---
HUNK 3
--- Accepted #841 ---
        const beforeFunding = run === off && baseFundingGuidance === undefined && expectedCount !== undefined;
        const withoutOwnReading = withoutPanel(fromBase ? withDeferredMissingSentenceNotes(run.result) : run.result, "own_reading");
        const result = beforeFunding ? withoutPanel(withoutOwnReading, "study_funding_count") : withoutOwnReading;
--- Incoming #754 ---
        let result = withoutPanel(run.result, "own_reading");
        if (result.structuredContent?.status === "not_ready" && (!fromBase || result.structuredContent.repair_plan !== undefined)) {
          // The saved missing-comparison case is the only blocked wire replay. Compare the exact new action
          // and summary separately, then keep every existing byte and provider call in the baseline comparison.
          expect(result.structuredContent.repair_plan).toEqual(missingComparisonPlan);
          result = withoutPanel(result, "repair_plan");
          const retry = "Resolve the open next_steps before answering. repair_plan indexes start at zero. Notes are advisory. " +
            "Compare the draft with the registered plain answer. " +
            "Recover matching receipts first. Remove duplicates and prioritize needed evidence within 300 receipts. Repeat only necessary authorized lookups. " +
            "After a correction, call finalize_research again with the same target, corrected inputs, " +
            "retained and new applicable receipts, and this round_token.";
          expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining("\n" + retry + "\n") });
          const fallback = "Use the partial-answer instructions only if a real blocker prevents further work.";
          expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining("\n" + fallback + "\n") });
          guidance.push(retry, fallback);
        }
--- End trial hunk ---
```

### tests/finalize-carried-state.test.ts

Resolution: All three exact #841 assertions win; preserve tests for valid, invalid and omitted state.

```text
HUNK 1
--- Accepted #841 ---
      "The supplied state has a valid AskRigor signature. An AI in the same signed-in chat uses the state returned in this chat, never from another. A client carrying state between requests must verify the signed-in account and conversation match. If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. If the supplied state belongs to this conversation, pass the carry_forward value returned here as carried_state in this conversation's next permitted finalize_research call, in this turn or a later one. An answer check and a continuation check each report their own result.",
--- Incoming #754 ---
      "The supplied state has a valid AskRigor signature. On a retry or follow-up, an AI in the same signed-in chat attaches the exact state returned by its latest matching check in this chat, never one from a different conversation. A client carrying state between requests must establish the signed-in account and conversation match. If that provenance is uncertain, say that continuity could not be verified and keep the last verified state. An answer check and a continuation check each report their own result.",
--- End trial hunk ---
HUNK 2
--- Accepted #841 ---
      "The supplied state did not verify. An AI in the same signed-in chat uses the state returned in this chat, never from another. A client carrying state between requests must verify the signed-in account and conversation match. If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. No replacement state was returned. On the next permitted finalize_research call, pass the last verified state from this conversation if there is one; otherwise omit carried_state. An answer check and a continuation check each report their own result.",
--- Incoming #754 ---
      "The supplied state did not verify. On a retry or follow-up, an AI in the same signed-in chat attaches the exact state returned by its latest matching check in this chat, never one from a different conversation. A client carrying state between requests must establish the signed-in account and conversation match. If that provenance is uncertain, say that continuity could not be verified and keep the last verified state. An answer check and a continuation check each report their own result.",
--- End trial hunk ---
HUNK 3
--- Accepted #841 ---
      "This retry supplied no conversation state. If an earlier final check in this conversation returned carry_forward, pass the latest verified value as carried_state on the next permitted finalize_research call, in this turn or a later one. An AI in the same signed-in chat uses the state returned in this chat, never from another. A client carrying state between requests must verify the signed-in account and conversation match. If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here. An answer check and a continuation check each report their own result.",
--- Incoming #754 ---
      "This retry supplied no conversation state. On a retry or follow-up, an AI in the same signed-in chat attaches the exact state returned by its latest matching check in this chat, never one from a different conversation. A client carrying state between requests must establish the signed-in account and conversation match. If that provenance is uncertain, say that continuity could not be verified and keep the last verified state. An answer check and a continuation check each report their own result.",
--- End trial hunk ---
```

### tests/finalize-debug-report.test.ts

Resolution: Union negative vocabulary assertions; no vocabulary broadening.

```text
HUNK 1
--- Accepted #841 ---
    // A personal presentation edit is not a final-check code or a reason to retain more caller words.
    for (const token of ["automatic","bullets","concise","detailed","paragraphs","plain",
      "prepare_answer_preferences","confirm_answer_preferences"]) expect(allowed(token),token).toBe(false);
--- Incoming #754 ---
    for (const token of ["correct_source_reading", "recover_harm_search_receipt", "keep_verified_and_add_new_matching"]) {
      expect(allowed(token), token).toBe(false);
    }
--- End trial hunk ---
```

### tests/finalize-unchecked-answer.test.ts

Resolution: Keep all five #841 continuity assertions and wire measurements; retain old unique recovery assertions separately.

```text
HUNK 1
--- Accepted #841 ---
    expect(stateless.text).not.toContain("carried_state does not verify: pass exactly");
    const later = await call(base());
    expect(later.output.carry_forward).toMatch(/^cs2~/u);
    expect(later.text).toContain("If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here.");
    expect(later.text).toContain("carry_forward: " + later.output.carry_forward);
--- Incoming #754 ---
    const later = await call(base());
    expect(later.output.carry_forward).toMatch(/^cs2~/u);
    expect(later.text).toContain("If no earlier final check in this conversation returned carry_forward, use this value: " +
      later.output.carry_forward);
--- End trial hunk ---
HUNK 2
--- Accepted #841 ---
    expect(resumed.text).toContain("If the supplied state belongs to this conversation, pass the carry_forward value returned here");
    expect(resumed.text).toContain("carry_forward: " + resumed.output.carry_forward);
    for (const [name, result] of Object.entries({ stateless, later, resumed })) {
      console.log("W97_WHOLE_FINAL " + JSON.stringify({ name, ...result }));
    }
--- Incoming #754 ---
    expect(resumed.text).toContain("Pass this as carried_state in this conversation's next finalize_research call, " +
      "in this turn or a later one: " + resumed.output.carry_forward);
--- End trial hunk ---
HUNK 3
--- Accepted #841 ---
    expect(blocked.text).toContain("If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here.");
--- Incoming #754 ---
    expect(blocked.text).toContain("If no earlier final check in this conversation returned carry_forward, use this value: cs2~");
--- End trial hunk ---
HUNK 4
--- Accepted #841 ---
    expect(missing.text).toContain("If no earlier final check in this conversation returned carry_forward, use the carry_forward value returned here.");
--- Incoming #754 ---
    expect(missing.text).toContain("If no earlier final check in this conversation returned carry_forward, use this value: cs2~");
--- End trial hunk ---
HUNK 5
--- Accepted #841 ---
    expect(sameTurn.text).toContain("keep the last verified state and report that continuity could not be verified.");
    expect(sameTurn.text).toContain("An AI in the same signed-in chat uses the state returned in this chat, never from another.");
    expect(sameTurn.text).toContain("A client carrying state between requests must verify the signed-in account and conversation match.");
    expect(sameTurn.text).not.toContain("Only if the client verified");
    expect(sameTurn.text).toContain("If the supplied state belongs to this conversation, pass the carry_forward value returned here");
    expect(sameTurn.text).toContain("carry_forward: " + sameTurn.output.carry_forward);
--- Incoming #754 ---
    expect(sameTurn.text).toContain("say that continuity could not be verified and keep the last verified state.");
    expect(sameTurn.text).toContain("An AI in the same signed-in chat uses this value from this chat, never from another.");
    expect(sameTurn.text).toContain("A client carrying state between requests must verify the signed-in account and conversation match.");
    expect(sameTurn.text).not.toContain("Only if the client verified");
    expect(sameTurn.text).toContain("Pass this as carried_state in this conversation's next finalize_research call, " +
      "in this turn or a later one: cs2~");
--- End trial hunk ---
```

### tests/findings-save.test.ts

Resolution: Union #841 refused/corrected save lifecycle and #754 cause-specific wire/no-echo assertions, add controls for all #841 causes.

```text
HUNK 1
--- Accepted #841 ---
      await expect(save.save(saveInput(overrides), CONTEXT)).resolves.toEqual({
        status: "card_not_checked", retryable: false, reason_code: reason,
      });
      const retryQueue = new FakeGitHub();
      const sameCaller = service(retryQueue);
      const refused = await sameCaller.save(saveInput(overrides), CONTEXT);
      expect(refused).toMatchObject({ status: "card_not_checked", reason_code: reason });
      expect(retryQueue.writes).toEqual([]);
      const corrected = await sameCaller.save(saveInput(), CONTEXT);
      expect(corrected.status).toBe("saved");
      expect(corrected.reason_code).toBeUndefined();
--- Incoming #754 ---
      const declined = await save.save(saveInput(overrides), CONTEXT);
      expect(declined).toEqual({ status: "card_not_checked", retryable: false, reason_code: reason });
      const reply = findingsSaveToolResult(declined);
      expect(reply.isError).toBe(true);
      expect(reply.structuredContent).toEqual(declined);
      const message = JSON.stringify(reply.content);
      const next: Record<string, string> = {
        receipt_invalid: "Recover the valid finalization_receipt for the exact checked card from this run",
        receipt_expired: "This receipt is more than 24 hours old: check the same draft and card again with finalize_research now, " +
          "then save with the new receipt.",
        card_not_in_receipt: "Call finalize_research on the same draft once with the findings_card included",
        card_changed: "Restore the exact checked card and its matching valid finalization_receipt",
      };
      expect(message).toContain(next[reason]);
      expect(message).toContain("Do not repeat a save if it already succeeded or is unconfirmed");
      expect(message).toContain("Keep any findings_save off choice");
      expect(message).toContain("resubmit finalize_research");
      expect(message).toContain("only as authorized");
      if (reason === "receipt_expired") {
        expect(message).not.toContain("On a later authorized save request");
        expect(message).not.toContain("Do not repeat an unchanged pass in the same turn");
        expect(message).toContain("Save only after a pass, with permission for this card and saving enabled.");
      }
      if (reason === "card_not_in_receipt") {
        expect(message).toContain("Adding the card is a new input, not a repeat of the same check");
        expect(message).not.toContain("Never repeat a pass on an unchanged draft");
      }
      if (reason === "card_changed") expect(message).toContain("If the changed card is intended, check it first");
      expect(message).not.toContain("rr1~");
      expect(message).not.toContain(CARD.question);
--- End trial hunk ---
```

### tests/gemini-sign-in-server.test.ts

Resolution: Retain #841 disabled-route exact hash fixture; strip only the precise open repair addition for measured recovery routing, no passing changes. Verify actual compact result and actual compact call input; no unavailable tool names.

```text
HUNK 1
--- Accepted #841 ---
    // Preserve both parent wire results except for their independently specified guidance additions.
    expectLegacyFundingWire(wire, "59098e16d175940aa430bece0fe3a8fdcc4fbc896a8b81e7f4bf80ea17f7a2e5",
      "30f46c7ccf2016cb0248f7583f14fa931b8b975590bc7b4b44a944fe64659ec2");
--- Incoming #754 ---
    // The updated caller receives the exact input repair, including no promise of a fresh token.
    // Reverse only these additions and the retired continuation example, checking every other SSE
    // byte against the original off-mode hash, including the JSON copy sent to text clients.
    const message = JSON.parse(wire);
    expect(JSON.stringify(message)).toBe(wire);
    const reply = message.result;
    expect(reply.structuredContent.repair_plan).toEqual({
      required: [{ action: "correct_call_inputs", next_step_indexes: [0] }], advisory: [],
      after_repairs: "finalize_research", receipts: "keep_verified_and_add_new_matching",
      round_token: "last_valid_this_turn_if_any",
    });
    const original = JSON.stringify(reply.structuredContent);
    delete reply.structuredContent.repair_plan;
    const repair = "Resolve the open next_steps before answering. repair_plan indexes start at zero. Notes are advisory. " +
      "Correct the rejected call fields. Recover matching receipts first. Remove duplicates and prioritize needed " +
      "evidence within 300 receipts. Repeat only necessary authorized lookups. After a correction, call finalize_research " +
      "again with the same target, corrected inputs, retained and new applicable receipts, and this turn’s last valid round_token if any.";
    const fallback = "Use the partial-answer instructions only if a real blocker prevents further work.";
    const summary = reply.content[0].text as string;
    expect(summary).toContain("\n" + repair + "\n");
    expect(summary).toContain("\n" + fallback + "\n");
    expect(summary).toContain("to continue from the actual blocker");
    reply.content[0].text = summary.replace("\n" + repair, "").replace("\n" + fallback, "")
      .replace("to continue from the actual blocker", 'to continue, such as "Say “continue” and I\'ll read the two studies I couldn\'t open yet."');
    for (const block of reply.content.slice(1)) {
      if (block.text === original) block.text = JSON.stringify(reply.structuredContent);
    }
    expect(createHash("sha256").update(JSON.stringify(message)).digest("hex"))
      .toBe("59098e16d175940aa430bece0fe3a8fdcc4fbc896a8b81e7f4bf80ea17f7a2e5");
--- End trial hunk ---
```

### tests/mcp-tools.test.ts

Resolution: Retain exact #841 continuity sentence.

```text
HUNK 1
--- Accepted #841 ---
      const continuity = "The supplied state has a valid AskRigor signature. An AI in the same signed-in chat uses the state returned in this chat, never from another. A client carrying state between requests must verify the signed-in account and conversation match. If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. If the supplied state belongs to this conversation, pass the carry_forward value returned here as carried_state in this conversation's next permitted finalize_research call, in this turn or a later one. An answer check and a continuation check each report their own result.";
--- Incoming #754 ---
      const continuity = "The supplied state has a valid AskRigor signature. On a retry or follow-up, an AI in the same signed-in chat attaches the exact state returned by its latest matching check in this chat, never one from a different conversation. A client carrying state between requests must establish the signed-in account and conversation match. If that provenance is uncertain, say that continuity could not be verified and keep the last verified state. An answer check and a continuation check each report their own result.";
--- End trial hunk ---
```

### tests/open-work.test.ts

Resolution: Retain exact #841 continuity sentence.

```text
HUNK 1
--- Accepted #841 ---
        "The supplied state has a valid AskRigor signature. An AI in the same signed-in chat uses the state returned in this chat, never from another. A client carrying state between requests must verify the signed-in account and conversation match. If that provenance is uncertain, keep the last verified state and report that continuity could not be verified. If the supplied state belongs to this conversation, pass the carry_forward value returned here as carried_state in this conversation's next permitted finalize_research call, in this turn or a later one. An answer check and a continuation check each report their own result.",
--- Incoming #754 ---
        "The supplied state has a valid AskRigor signature. On a retry or follow-up, an AI in the same signed-in chat attaches the exact state returned by its latest matching check in this chat, never one from a different conversation. A client carrying state between requests must establish the signed-in account and conversation match. If that provenance is uncertain, say that continuity could not be verified and keep the last verified state. An answer check and a continuation check each report their own result.",
--- End trial hunk ---
```

### tests/table-facts-tool-chain.test.ts

Resolution: Retain #841 strict unexpected-fetch mock and explicit local Unpaywall mock; no real provider request.

```text
HUNK 1
--- Accepted #841 ---
  const unexpectedFetch = vi.fn(async () => { throw new Error("No real fetch is allowed in this fixture"); });
  vi.stubGlobal("fetch", unexpectedFetch);
  const resolveUnpaywall = vi.fn(async (doi: string) => okEnvelope({
    provider: "unpaywall", recordType: "unpaywall_open_access", primaryIdentifier: doi,
    pagination: { exhausted: true }, returned: 1, accessStatus: "metadata_only",
    data: { doi, is_oa: false, oa_status: "closed",
      full_text_lead_status: "no_open_location_found" as const, oa_locations: [] }
  }));
--- Incoming #754 ---
  // The candidate route first checks Unpaywall. Its invented DOI has no provider record;
  // keep that branch in the fixture rather than making an external request.
  vi.stubGlobal("fetch", vi.fn(async () => new Response("Synthetic fixture: no provider record", { status: 404 })));
--- End trial hunk ---
```

## Checkpoints

- [x] Exact source review, trial conflict ledger and written attacks.
- [ ] Carry only own delta; compile-complete labels and structured guidance.
- [ ] Hosted controls, exact passing/tool-list parity, eight negative safeguards and measurements.
- [ ] Scope readback, final head and cleanup.

## Hosted checkpoint (7812551f6)

The exact-base hosted replay measured the complete CallToolResult (JSON string length, Claude surface, synthetic missing-funding steps; same clock, inputs, receipts, provider mocks and job):

| Open steps | #841 | Candidate | Added | Passing #841 = candidate |
|---:|---:|---:|---:|---:|
| 1 | 16,245 | 17,851 | 1,606 | 17,532 |
| 3 | 18,655 | 20,269 | 1,614 | 19,211 |
| 8 | 24,644 | 26,278 | 1,634 | 22,416 |

The passing results compared byte for byte, not just length. The four assertion failures were old wording contracts in three suites, not failed label/position, passing-replay, tool-list, or measurement controls. Keep W74's explicit cause/field/action requirements: invalid names the exact prior card/receipt and checks an unfinished round only; expired names the 24-hour reason and the approved immediate recheck; absent card retains the accepted “Call finalize_research with findings_card” direction once on the same draft and identifies the new input; changed card names restoring the exact checked pair or checking the intended change; missing public value retains the accepted next call with that field. These are distinct cases, not permission to save. An old assertion requiring a less specific action phrase is replaced with a more specific assertion, not removed.

The compact Gemini check uses its own run and receipts, not full-gate round tokens or later_inputs; a compact blocked/fixed control and the lean registered-handler control pin the boundary. The eight independent original breaks are exercised in a temporary hosted archive only, with original assertions and each separately mutated source. No production source is mutated in the checkout, and the regular regressions remain enabled on all bases.

W142 join: exact-base hosted mutation acceptance at 0ee4b7450 detected all 8/8 independent breaks (deterministic run 51935689018); omit tests/w139-safeguard-breaks.test.ts here because its exact comparison base no longer applies. Ordinary regression tests remain.

Outcome, 29 Dec 2026: the joined delivery and resume repairs are in the running #861 build. The reviewed deterministic tests and accepted rehearsal establish reviewed boundaries, not every live result; the production record contains the live receipts. No tool-list change and no new switch activation.
