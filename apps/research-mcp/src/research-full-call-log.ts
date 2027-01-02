import { withoutDeliveryGuidance } from "./tool-result.js";
import {
  capProjectedFullCallPayload, isYoutubeResearchTool, sharedAnswerRecordEvent, storedResearchArguments, storedResearchResult, youtubeFullCallPayload, type ResearchInputFingerprint, type ResearchRecordGrouping,
  type ResearchContributorAccessService, type ResearchFullCallLogEntry, type ResearchFullCallLogStore,
} from "@askrigor/evidence-repository";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { devAccountKeysFromEnv } from "./config.js";
import { isDevAccount } from "./research-contributor-access-tool.js";
import { isOwnerReviewTool } from "./owner-review-recording.js";
import { researchContributionReviewInputSchema } from "./research-contribution-review-tool.js";

export function fullCallLogByDefault(accountKey: string, env: NodeJS.ProcessEnv = process.env): boolean {
  // switch: full-call-log-dev, research-record-dev
  return isDevAccount(accountKey, devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS ?? ""));
}

export async function fullCallLogPreference(service: Pick<ResearchContributorAccessService, "fullCallLogPreference">,
  accountKey: string, env: NodeJS.ProcessEnv = process.env): Promise<boolean | undefined> {
  const preference = await service.fullCallLogPreference(accountKey);
  return preference === null ? undefined : preference.enabled ?? fullCallLogByDefault(accountKey, env);
}

/** Both private records use the same scrubber, including secrets appearing in JSON keys. */
export function scrubResearchJson(input: unknown, scrub: readonly string[]): string {
  const omitAuth = (text: string) => scrub.reduce(
    (clean, secret) => secret.length === 0 ? clean : clean.replaceAll(secret, "[auth omitted]"), text);
  return JSON.stringify(input ?? null, (key, value: unknown) => {
    // Both argument locations reach these records before dossier validation, including
    // on interrupted calls. Remove even malformed declarations before any byte cap.
    if (key === "research_dossier" && value && typeof value === "object" && "findings" in value &&
        Array.isArray(value.findings)) {
      value = { ...value, findings: value.findings.map(finding => {
        if (!finding || typeof finding !== "object" || Array.isArray(finding)) return finding;
        const { youtube_use: _use, ...rest } = finding;
        return rest;
      }) };
    }
    if (typeof value === "string") return omitAuth(value);
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    const fields = Object.keys(value);
    return fields.some((field) => omitAuth(field) !== field)
      ? Object.fromEntries(Object.entries(value).map(([field, data]) => [omitAuth(field), data]))
      : value;
  });
}

/** Shape the finished tool result without the transport envelope, then cap it at a UTF-8 boundary. */
export function fullCallLogPayload(args: unknown, result: unknown, scrub: readonly string[],
  call: { tool: string; outcome?: string; errorCode?: string; grouping?: ResearchRecordGrouping; fingerprint?: ResearchInputFingerprint }): string {
  const share = sharedAnswerRecordEvent(call.tool, args, result, call.outcome);
  if (share !== undefined) return JSON.stringify(share);
  result = withoutDeliveryGuidance(result);
  if (isOwnerReviewTool(call.tool)) {
    // Do not serialize private review inputs or results, even for a refused or failed call.
    // The evidence-gap review has no action input; the contribution review uses its actual action enum.
    const action = args !== null && typeof args === "object" && !Array.isArray(args) && "action" in args
      ? args.action : undefined;
    const known = call.tool === "review_research_contribution"
      ? researchContributionReviewInputSchema.shape.action.safeParse(action) : undefined;
    return JSON.stringify({ arguments: known?.success ? { action: known.data } : {}, result: null });
  }
  if (isYoutubeResearchTool(call.tool)) {
    const stored = storedResearchArguments(call.tool, args, value => JSON.parse(scrubResearchJson(value, scrub)), call.fingerprint);
    return youtubeFullCallPayload(call.tool, { result, arguments: stored,
      grouping: call.grouping ?? {}, cut: false }, call.errorCode, call.fingerprint);
  }
  const response = result as Partial<CallToolResult> | null | undefined;
  const content = response?.content;
  const lastTextIndex = Array.isArray(content) ? content.findLastIndex((block) => block.type === "text") : -1;
  const last = content?.[lastTextIndex];
  if (content !== undefined && response?.structuredContent != null && last?.type === "text" &&
    last.text === JSON.stringify(response.structuredContent)) {
    result = { ...response, content: content.map((block, index) =>
      index === lastTextIndex ? { ...last, text: "[same as structuredContent]" } : block) };
  }
  const text = scrubResearchJson({ arguments: storedResearchArguments(call.tool, args, undefined, call.fingerprint) ?? null,
    result: storedResearchResult(call.tool, result, call.errorCode, call.fingerprint, args) ?? null }, scrub);
  return capProjectedFullCallPayload(text);
}

export async function recordFullResearchCall(service: ResearchContributorAccessService, store: ResearchFullCallLogStore,
  entry: Omit<ResearchFullCallLogEntry, "payload">, args: unknown, result: unknown, scrub: readonly string[],
  grouping?: () => ResearchRecordGrouping): Promise<void> {
  // Check consent before serializing or sending content to PostgreSQL. The insert function rechecks
  // on the locked consent row to cover a concurrent switch-off or revoke.
  const preference = await fullCallLogPreference(service, entry.account_key);
  if (preference !== true) return;
  const share = sharedAnswerRecordEvent(entry.tool, args, result, entry.outcome);
  if (share !== undefined) {
    const { error_code: _error, ...event } = entry;
    await store.record({ ...event, payload: JSON.stringify(share) }, fullCallLogByDefault(entry.account_key));
    return;
  }
  const payload = fullCallLogPayload(args, result, scrub, { tool: entry.tool, errorCode: entry.error_code,
    grouping: isYoutubeResearchTool(entry.tool) ? grouping?.() : undefined,
    fingerprint: service.storageFingerprint(entry.account_key) });
  await store.record({ ...entry, payload }, fullCallLogByDefault(entry.account_key));
}
