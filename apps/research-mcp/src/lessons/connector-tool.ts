import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import {
  connectorLessonCandidateSchema,
  connectorLessonSubmissionResultSchema,
  lessonCandidateSchema,
  PUBLIC_ASKRIGOR_REPOSITORY,
  type ConnectorLessonSubmissionResult,
} from "./contracts.js";

/**
 * submit_lesson_candidate's description (W45, part 2): what the tool files, takes, refuses and returns, and whose
 * agreement it records, said as reference rather than orders. It keeps what the earlier description said: a detailed
 * report goes only from an account that turned detailed lesson reports on (owner question 154); every lesson starts
 * with existing_rules, whose names and form the server checks, and covering rules come before a new one.
 */
export const SUBMIT_LESSON_CANDIDATE_DESCRIPTION = "Files one AskRigor lesson, a generalized report of something " +
  "AskRigor did wrong, in the owner's private review queue, with the user's agreement to the lesson as shown to them " +
  "(consent_scope records it). It accepts the generalized lesson only: no identity, personal health story, " +
  "quotation, chat text or unnecessary link. existing_rules lists the current HRP or Universal rules that cover the " +
  "failure and what happened to each, or none with the missing rule; the server checks the names and the form, not " +
  "the diagnosis, and the owner's review prefers enforcing or fixing a covering rule to a new one. " +
  "observed_behavior, expected_behavior and part_to_change are required; detailed_report is accepted only when the " +
  "account's detailed lesson reports are on (inspect shows it). For a stopped final check, check_report_token " +
  "attaches its masked report verbatim; for a user's correction, preventing_rule and any missing_rule name the rule " +
  "shown with the report. Returns a receipt, never the stored lesson.";

/**
 * The lesson Action's candidate without its incident provenance: the
 * connector has no incident vault, and raw incident text never reaches a
 * connector tool. Only the connector may name a related public AskRigor issue
 * or carry a detailed report. ChatGPT's app does not show the model a field's
 * bounds, so the report's description gives them.
 */
export const connectorLessonInputSchema = connectorLessonCandidateSchema
  .extend({
    existing_rules: connectorLessonCandidateSchema.shape.existing_rules.describe(
      "Required: {rules: [{name: exact current HRP/Universal element tag or selectable name/id, status: " +
        "not_loaded|loaded_not_applied|applied_but_insufficient|not_triggered|unknown, reason: one line ≤300}]} " +
        "(1-12 rules), or {none: one line ≤300 explaining the missing rule}. Names are exact current element names " +
        "from the loaded protocols; the server rejects a name it does not find.",
    ),
    observed_behavior: connectorLessonCandidateSchema.shape.observed_behavior.describe(
      "What AskRigor actually did, including the first observed failing step; 20-1,200 characters, " +
        "generalized with no real person's details. Required even with detailed reports off.",
    ),
    expected_behavior: lessonCandidateSchema.shape.expected_behavior.describe(
      "What should have happened at that step; 40-1,200 characters. Keep the concrete expected result.",
    ),
    part_to_change: connectorLessonCandidateSchema.shape.part_to_change.describe(
      "The part to inspect or change: kind tool, protocol_rule or final_check (the same kinds as detailed_report); " +
        "name the specific tool, rule or check in ≤120 characters. Required even with detailed reports off.",
    ),
    general_lesson: lessonCandidateSchema.shape.general_lesson.describe(
      '"When [general situation], AskRigor should [correct behavior] because [reason]."',
    ),
    synthetic_regression_example: lessonCandidateSchema.shape.synthetic_regression_example.describe(
      "A made-up reproduction and the expected test result, with no real person's details; 20-1,200 characters.",
    ),
    consent_scope: lessonCandidateSchema.shape.consent_scope.describe(
      '"conversation": the user agreed for the whole chat.',
    ),
    related_issue: connectorLessonCandidateSchema.shape.related_issue.describe(
      `The number of an issue in ${PUBLIC_ASKRIGOR_REPOSITORY} that reports this failure in detail, when the user filed one.`,
    ),
    detailed_report: connectorLessonCandidateSchema.shape.detailed_report.describe(
      "Only when manage_research_access shows this account's detailed lesson reports on, and shown to the user with " +
        "the lesson before asking: the failure in detail, with no real person's details, ≤10,000 characters in all. " +
        "steps: 1-12, ≤300 each; observed, expected: what happened and what should have, ≤1,000 each; causes: 1-5 " +
        "{cause ≤300, confidence: low|medium|high}; parts_to_change: 1-8 parts of AskRigor (a tool, a protocol rule, " +
        "the final check), ≤120 each; proposed_change ≤1,500; test_cases: 0-5 invented {case ≤1,200, " +
        "negative_control: boolean}; uncertain: what stays uncertain, ≤1,000.",
    ),
    check_report_token: connectorLessonCandidateSchema.shape.check_report_token.describe(
      "For a stopped final check's bug report: the exact check_report_token returned by finalize_research, after the user agrees to send the shown report. The server verifies it and attaches its masked report verbatim; no detailed-reports setting is needed.",
    ),
    preventing_rule: connectorLessonCandidateSchema.shape.preventing_rule.describe(
      "For a user's correction: the exact HRP or Universal XML element name declared in corrections[].preventing_rule, or no_rule with missing_rule, shown with the report before asking.",
    ),
    missing_rule: connectorLessonCandidateSchema.shape.missing_rule.describe(
      "With preventing_rule no_rule: the same one-line missing-rule declaration shown to the user; no personal details.",
    ),
  });

/**
 * One report per incident (AskRigor#431, the owner's requirement there): a run that found its own failure proposed both
 * a bug report and a lesson for it. A defect that can be debugged gets one detailed bug report; a preference, feature
 * request or style feedback gets one lesson; never both for one incident.
 */
export const ONE_REPORT_PER_INCIDENT = "One report per incident: a defect that can be debugged (a failed or wrong " +
  "step, a tool or check that misbehaved) gets one detailed bug report, and a preference, feature request or style " +
  "feedback gets one lesson, never both, so send nothing more about this incident.";

export const CORRECTION_REPORT_RECEIPT_GUIDANCE = "Tell the person what the submission returned: saved for review, " +
  "already in review, or not saved and why. Include the candidate ID when the receipt gives one.";

/** The lesson Action's public receipt: no issue number, URL, lesson text or fingerprint. */
export const connectorLessonOutputSchema = z.object({
  status: z.enum([
    "submitted",
    "existing_candidate",
    "privacy_rejected",
    "rate_limited",
    "anonymizer_unavailable",
    "github_unavailable",
    "detailed_report_refused",
    "check_report_refused",
    "correction_rule_refused",
    "existing_rules_refused",
  ]),
  retryable: z.boolean(),
  candidate_id: z.string().optional(),
  occurrence_count: z.number().int().optional(),
  retry_after_seconds: z.number().int().optional(),
  reason_code: z.string().optional(),
});

const UNAVAILABLE: ConnectorLessonSubmissionResult = {
  status: "github_unavailable",
  retryable: false,
  reason_code: "github_service_unavailable",
};

/** What the model and the user see after a connector lesson submission. */
export function connectorLessonToolResult(raw: ConnectorLessonSubmissionResult): CallToolResult {
  const parsed = connectorLessonSubmissionResultSchema.safeParse(raw);
  const result = parsed.success ? parsed.data : UNAVAILABLE;
  switch (result.status) {
    case "submitted":
      return receipt(`Lesson saved for review as ${result.candidate_id}. ${ONE_REPORT_PER_INCIDENT}`, result, false);
    case "existing_candidate":
      return receipt(
        `This lesson matches ${result.candidate_id}, already in review; it has now been reported ` +
          `${result.occurrence_count} time(s). ${ONE_REPORT_PER_INCIDENT}`,
        result,
        false,
      );
    case "privacy_rejected":
      return receipt(
        "Not saved: the privacy check found personal or identifying details. Rewrite the lesson in " +
          "general terms, show it to the user again and ask before resubmitting.",
        result,
        true,
      );
    case "rate_limited":
      return receipt(
        `Not saved: the lesson queue's limit is reached; try again in about ${result.retry_after_seconds} seconds.`,
        result,
        true,
      );
    case "check_report_refused":
      return receipt("Not saved: the final check report token did not verify. Pass the exact check_report_token AskRigor returned.", result, true);
    case "correction_rule_refused":
      return receipt("Not saved: the correction needs an exact current HRP or Universal element name, or no_rule with a one-line missing_rule.", result, true);
    case "existing_rules_refused":
      return receipt(result.reason_code === "unknown_protocol_element"
        ? "Not saved: an existing_rules name is not an exact current HRP or Universal element. Load the current protocols and use their exact element names."
        : "Not saved: existing_rules must list covering rules with a status and one-line reason, or none with a one-line explanation of the missing rule.", result, true);
    case "detailed_report_refused":
      return receipt(
        "Not saved: detailed lesson reports are off for this account, so nothing was stored. Send the same lesson " +
          "again without detailed_report.",
        result,
        true,
      );
    default:
      if (result.reason_code === "report_readback_unverified") {
        return receipt("AskRigor could not verify that GitHub stored the approved report exactly. Filing is unconfirmed.",
          result, true);
      }
      if (result.reason_code === "github_auth_unavailable") {
        return receipt("The submission was not saved because AskRigor's GitHub connection could not authorize it.",
          result, true);
      }
      return receipt("Not saved: the lesson queue is unavailable right now.", result, true);
  }
}

function receipt(text: string, result: ConnectorLessonSubmissionResult, isError: boolean): CallToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent: { ...result },
    ...(isError ? { isError: true } : {}),
  };
}
