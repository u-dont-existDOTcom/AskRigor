import type {
  CallToolResult,
  ToolAnnotations
} from "@modelcontextprotocol/sdk/types.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { z } from "zod";
import type { ProtocolEvidence } from "./gemini-run-receipts.js";

export interface ResearchOperationExtra {
  authInfo?: AuthInfo;
  signal?: AbortSignal;
  /** Request-local receiver for the canonical bytes served by a Gemini protocol page. */
  geminiProtocolPage?: (page: ProtocolEvidence) => void;
  /** Size of a candidate client result including its run receipt. */
  geminiResultBytes?: (result: CallToolResult) => number;
  /** Request-local run to repeat on a prepared Gemini continuation, never saved by this tool. */
  geminiRunForNextCall?: string;
  /** Request-local wire form of the audit's words, before later_inputs is merged. */
  youtubeAuditWordsInLaterInputs?: boolean;
  /**
   * Set by the Custom GPT Action adapter. Views shaped for MCP clients (such
   * as the compact audit sample) are skipped for it.
   */
  surface?: "action";
  /** Trusted address from the Action router, used in memory for raw-comment page scope. */
  actionClientIp?: string;
}

export type ResearchOperationHandler = (
  input: Record<string, unknown>,
  extra?: ResearchOperationExtra,
) => Promise<CallToolResult>;

export interface ResearchOperation {
  readonly name: string;
  readonly actionPath: `/actions/research/${string}`;
  readonly description: string;
  readonly inputSchema: unknown;
  readonly outputSchema: unknown;
  readonly annotations: ToolAnnotations;
  readonly actionEnabled?: boolean;
  readonly execute: ResearchOperationHandler;
  readonly mcpConfig: unknown;
}

/** Registered MCP operations retain their publication and runtime contracts separately. */
export interface RegisteredResearchOperation extends ResearchOperation {
  readonly publishedInputSchema: z.ZodObject;
  readonly runtimeInputSchema: z.ZodObject;
  readonly runtimeOutputSchema: z.ZodObject;
}
