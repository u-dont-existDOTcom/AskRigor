import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ResearchCallRecordEntry, ResearchCallRecordStore, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { authorizedSubject, manageResearchAccessInputSchema } from "./research-contributor-access-tool.js";
import type { ResearchOperationExtra } from "./research-operation.js";
import type { CallRecordingOptions } from "./tool-result.js";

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

const INSPECT_REMINDER = "A research run on this account starts with manage_research_access, action inspect.";

export async function withInspectReminder(result: CallToolResult, store: ResearchCallRecordStore,
  accountKey: string): Promise<CallToolResult> {
  try {
    if (await store.hasRecentInspect(accountKey, new Date())) return result;
  } catch {
    // A failed lookup does not establish that inspect was skipped.
    return result;
  }
  const [first, ...rest] = result.content;
  return { ...result, content: first?.type === "text"
    ? [{ ...first, text: `${INSPECT_REMINDER} ${first.text}` }, ...rest]
    : [{ type: "text", text: INSPECT_REMINDER }, ...result.content] };
}

export const RESEARCH_CALL_RECORD_SWEEP_INTERVAL_MS = 60 * 60 * 1_000;

/** A process-local hourly sweep, stopped by the HTTP server at close and never keeping the process alive. */
export function startResearchCallRecordSweep(store: Pick<ResearchCallRecordStore, "sweep">): NodeJS.Timeout {
  const timer = setInterval(() => {
    void Promise.resolve().then(() => store.sweep(new Date())).catch(() => undefined);
  }, RESEARCH_CALL_RECORD_SWEEP_INTERVAL_MS);
  timer.unref();
  return timer;
}
