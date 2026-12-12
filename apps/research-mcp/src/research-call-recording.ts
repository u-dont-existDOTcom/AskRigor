import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ResearchCallRecordEntry, ResearchCallRecordStore, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { authorizedSubject, manageResearchAccessInputSchema } from "./research-contributor-access-tool.js";
import type { ResearchOperationExtra } from "./research-operation.js";
import { z } from "zod";
import { withinDeadline } from "./deadline.js";
import { INSPECT_REMINDER_WAIT_MS, type CallRecordingOptions } from "./tool-result.js";

/** Uses the access tool's exact sign-in check and runtime action enum, without introducing a result-module cycle. */
export function researchCallRecordingOptions(
  store: ResearchCallRecordStore,
  service: ResearchContributorAccessService,
  route: ResearchCallRecordEntry["route"],
  awaitInspectWrite = false,
): CallRecordingOptions {
  return {
    store, route, awaitInspectWrite,
    accountKeyForCall(extra) {
      const auth = authorizedSubject(extra as ResearchOperationExtra | undefined, undefined);
      return "error" in auth ? undefined : service.accountKeyForSubject(auth.subject);
    },
    actionForCall(tool, input) {
      if (tool !== "manage_research_access") return null;
      const raw = input as Record<string, unknown>;
      const parsed = manageResearchAccessInputSchema.shape.action.safeParse(raw?.action);
      return parsed.success ? parsed.data : "other";
    },
  };
}

/** Owner answer 472a. Only MCP surfaces that offer the access tool can use the reminder. */
export function inspectReminderEnabled(route: ResearchCallRecordEntry["route"] | undefined): boolean {
  return route !== "/mcp/gemini" && process.env.ASKRIGOR_INSPECT_REMINDER === "enabled";
}

export const INSPECT_REMINDER = "A research run on this account starts with manage_research_access, action inspect.";

export const INSPECT_REMINDER_OUTPUT_SHAPE = { inspect_reminder: z.literal(INSPECT_REMINDER).optional() };

export async function withInspectReminder(result: CallToolResult, store: ResearchCallRecordStore,
  accountKey: string): Promise<CallToolResult> {
  // Leave content-only errors in their original format, including the input-error JSON.
  if (result.structuredContent === undefined) return result;
  try {
    const recent = await withinDeadline(store.hasRecentInspect(accountKey, new Date()),
      INSPECT_REMINDER_WAIT_MS, undefined);
    if (recent !== false) return result;
  } catch {
    // A failed lookup does not establish that inspect was skipped.
    return result;
  }
  return {
    ...result,
    content: [{ type: "text", text: INSPECT_REMINDER }, ...result.content],
    structuredContent: { ...result.structuredContent, inspect_reminder: INSPECT_REMINDER },
  };
}

export const RESEARCH_CALL_RECORD_SWEEP_INTERVAL_MS = 60 * 60 * 1_000;

/** A process-local hourly sweep, stopped by the HTTP server at close and never keeping the process alive. */
export function startResearchCallRecordSweep(store: Pick<ResearchCallRecordStore, "sweep">,
  { runOnStart = false, name = "call_record" }: {
    runOnStart?: boolean; name?: "call_record" | "error_log" | "full_call_log" | "research_record_notices";
  } = {}): NodeJS.Timeout {
  const run = () => {
    void Promise.resolve().then(() => store.sweep(new Date())).catch(() => {
      console.warn(JSON.stringify({ event: "askrigor_research_sweep_failed", sweep: name }));
    });
  };
  const timer = setInterval(run, RESEARCH_CALL_RECORD_SWEEP_INTERVAL_MS);
  if (runOnStart) run();
  timer.unref();
  return timer;
}
