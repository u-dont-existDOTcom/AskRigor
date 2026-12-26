import { RESEARCH_NOTE_GUIDANCE, researchRecordMessage, researchRecordNote, type ResearchRecordReply } from "./research-record-note.js";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, open, opendir, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isYoutubeResearchTool, storedResearchArguments, storedResearchResult, storedResearchQuestion, type ResearchInputFingerprint, type ResearchRecordEntry, type ResearchRecordStore } from "@askrigor/evidence-repository";
import { withinDeadline } from "./deadline.js";
import { GEMINI_NOTE_TOOLS } from "./gemini-published-inputs.js";
import { fullCallLogByDefault, scrubResearchJson } from "./research-full-call-log.js";
import { isOwnerReviewTool } from "./owner-review-recording.js";
import { FINALIZE_RESEARCH_CONTRACT, parseFinalizeResearchInput } from "./research-finalization-gate.js";
import { plainAnswerAccountBinding, RESEARCH_RECEIPT_MAX_CHARACTERS, researchReceiptSecretFromEnv, verifyResearchReceipt } from "./research-receipts.js";
import { readResearchMenu } from "./research-steering.js";

type FinishedCall = Pick<ResearchRecordEntry, "tool" | "app" | "accountKey" | "receivedAt" | "arguments" | "result">;
export type ResearchRecordGrouping = NonNullable<ResearchRecordEntry["grouping"]>;
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value)
  ? value as Record<string, unknown> : {};
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const token = (value: unknown, prefix: string): value is string => typeof value === "string" && value.startsWith(prefix);

/** A portable record link has no time limit. It cannot authorize a tool call or read an account. */
function researchRecordId(signing: string, accountKey: string, registration: string): string {
  const mac = createHmac("sha256", signing).update(JSON.stringify(["research-record/id/v1", accountKey, registration]))
    .digest("base64url");
  return "ar-r1." + registration + "." + mac;
}

function registrationFromId(id: unknown, signing: string | undefined, accountKey: string): string | undefined {
  if (!signing || typeof id !== "string" || id.length !== 114) return;
  const registration = /^ar-r1\.([a-f0-9]{64})\.[A-Za-z0-9_-]{43}$/u.exec(id)?.[1];
  if (registration && timingSafeEqual(Buffer.from(id), Buffer.from(researchRecordId(signing, accountKey, registration)))) {
    return registration;
  }
}

function chatHint(app: string, meta: unknown): string | undefined {
  const hint = object(meta)["openai/session"];
  return app === "chatgpt" && typeof hint === "string" && hint.length > 0 ? hint : undefined;
}

/** Receipt fields are server outputs. Never index receipt-like words in user prose, questions or search results. */
export function researchRecordGrouping(call: FinishedCall, meta?: unknown,
  env: NodeJS.ProcessEnv = process.env): ResearchRecordGrouping {
  const group: ResearchRecordGrouping = {};
  const args = object(call.arguments);
  const reply = object(call.result);
  const body = object(reply.structuredContent);
  const hint = chatHint(call.app, meta);
  const identitySecret = env.ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL;
  if (identitySecret && hint !== undefined) {
    group.conversationDigest = createHmac("sha256", identitySecret)
      .update(JSON.stringify(["research-record/chatgpt/v1", call.accountKey, hint])).digest("hex");
  }

  // Gemini returns a receipt only after verifying the signed run for this account. The final check reports rejected
  // places starting at one, including copies of an already presented receipt.
  if (call.app === "gemini") {
    const checked = call.tool === "finalize_research" && (body.status === "passed" || body.status === "blocked") &&
      Array.isArray(body.refused_receipts);
    if (token(body.gemini_receipt, "ar-ge1.")) group.receipts = [digest(body.gemini_receipt)];
    if (call.tool === "load_protocol" && args.protocol === "hrp" && args.section === "index" && args.run === undefined &&
        body.ok === true && Array.isArray(body.index) && group.receipts && token(body.run, "ar-gr1.")) group.runStart = true;
    if (group.receipts !== undefined || checked) {
      const run = body.run ?? args.run;
      if (token(run, "ar-gr1.")) group.registration = digest(run);
    }
    if (checked) {
      group.finalized = true;
      if (Array.isArray(args.receipts) && Array.isArray(body.refused_receipts)) {
        const refused = new Set(body.refused_receipts);
        group.verifiedReceipts = args.receipts.flatMap((item, index) =>
          !refused.has(index + 1) && token(item, "ar-ge1.") ? [digest(item)] : []);
      }
    }
    return group;
  }

  const signing = researchReceiptSecretFromEnv(env);
  // A new registration starts its own research even if the app carried an older ID into the call.
  const registering = call.tool === "manage_research_access" && args.action === "register_plain_answer";
  if (!registering) {
    const registration = registrationFromId(object(args.later_inputs).research_id, signing, call.accountKey);
    if (registration) group.registration = registration;
  }
  const received = new Date(call.receivedAt);
  function readSigned(receipt: unknown, issuedByThisCall = false) {
    if (!signing || !token(receipt, "rr1~") || !Number.isFinite(received.getTime())) return;
    // Imported calls are checked at their original time. A long call can finish well after it started.
    // For its own output only, allow its authenticated issue time to fall after receipt of the request.
    const issued = Number(receipt.split("~", 4)[3]) * 1000;
    const at = issuedByThisCall && Number.isFinite(issued) && issued > received.getTime() ? new Date(issued) : received;
    const read = verifyResearchReceipt(receipt, { secret: signing, now: () => at });
    if (!read.ok || (read.kind === "plain_answer" && read.claims.acct !== plainAnswerAccountBinding(signing, call.accountKey))) return;
    return read;
  }
  const candidates = new Set<unknown>([body.research_receipt, body.finalization_receipt]);
  // HRP core and signed error results can carry their issued token only in a dedicated text block.
  if (Array.isArray(reply.content)) for (const block of reply.content) {
    const item = object(block);
    if (item.type !== "text" || typeof item.text !== "string" || !item.text.startsWith("research_receipt: rr1~")) continue;
    const receipt = /^research_receipt: (rr1~[^\s]+)(?:\s|$)/u.exec(item.text)?.[1];
    if (receipt) candidates.add(receipt);
  }
  const issued = new Set<string>();
  const targets = new Set<string>();
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || candidate.length > RESEARCH_RECEIPT_MAX_CHARACTERS ||
        !/^rr1~[a-z_]+~[^~\s]*~[0-9]{1,12}~[A-Za-z0-9_-]{22}$/u.test(candidate)) continue;
    // This fingerprint compares exact bytes with a final check's actual verdict, even if the historical
    // signing key has since rotated. It grants no target or registration membership on its own.
    issued.add(digest(candidate));
    const read = readSigned(candidate, true);
    if (!read) continue;
    if (typeof read.claims.target === "string" && /^[a-f0-9]{12}$/u.test(read.claims.target)) targets.add(read.claims.target);
    if (call.tool === "manage_research_access" && body.ok === true && args.action === "register_plain_answer" &&
        candidate === body.research_receipt && read.kind === "plain_answer") {
      group.registration = digest(candidate);
      const question = object(args.plainAnswer).researchTarget;
      if (typeof question === "string") group.question = question;
    }
  }
  if (issued.size) group.receipts = [...issued];
  if (targets.size === 1) group.targetDigest = [...targets][0];
  if (!group.registration && call.tool === "manage_research_access" && body.ok === true && args.action === "plan_research" &&
      object(body.researchMenu).target_matches_plain_answer === true) {
    const menu = readResearchMenu(object(args.later_inputs));
    const plain = object(menu.menu).plain_answer_receipt;
    if (typeof plain === "string" && readSigned(plain)?.kind === "plain_answer") group.registration = digest(plain);
  }
  if (call.tool === "save_research_findings" && (body.status === "saved" || body.status === "existing_card") &&
    token(args.finalization_receipt, "rr1~finalization~")) {
    group.findingsSaved = true;
    group.verifiedReceipts = [digest(args.finalization_receipt)];
  }
  if (call.tool !== "finalize_research" || body.contract !== FINALIZE_RESEARCH_CONTRACT) return group;
  group.finalized = true;
  const saved = object(object(body.findings_card).saved).status;
  group.findingsSaved = saved === "saved" || saved === "already_saved";
  const input = parseFinalizeResearchInput(args);
  if (!input.success) return group;
  group.question = input.data.research_target;
  if (!Array.isArray(body.receipts_rejected) || typeof body.receipts_verified !== "number" || !body.receipts_verified) return group;
  const rejected = new Set(body.receipts_rejected.map((r) => object(r).index));
  const seen = new Set<string>();
  const verified = input.data.receipts.filter((receipt, index) => {
    if (seen.has(receipt)) return false;
    seen.add(receipt);
    return !rejected.has(index);
  });
  // The gate counts a valid but off-target discovery receipt as verified and also explicitly rejects it.
  const offTarget = body.receipts_rejected.filter((r) =>
    ["other_research_target", "no_research_target"].includes(String(object(r).reason))).length;
  if (verified.length + offTarget !== body.receipts_verified) return group;
  const plain = verified.filter((receipt) => token(receipt, "rr1~plain_answer~"));
  const plainStatus = object(body.plain_answer).status;
  // With multiple candidates, the public verdict doesn't identify the chosen registration. Leave that link open.
  const validPlain = plain.length === 1 && (plainStatus === "registered" || plainStatus === "note_off") ? plain[0] : undefined;
  group.verifiedReceipts = verified.filter((r) => !token(r, "rr1~plain_answer~") || r === validPlain).map(digest);
  if (!group.registration && validPlain !== undefined) group.registration = digest(validPlain);
  return group;
}

export const RESEARCH_RECORD_WRITE_WARNING =
  "AskRigor could not confirm that this step was saved in your research record. Keep a copy of this result.";

const LATE = Symbol("research record deadline");

/** The underlying write may still commit. Both outcomes use the same event ID and reconcile in PostgreSQL. */
async function bounded<T>(work: Promise<T>, milliseconds: number): Promise<T> {
  const result = await withinDeadline<T | typeof LATE>(work, milliseconds, LATE);
  if (result === LATE) throw new Error("Research record operation timed out");
  return result;
}

/** Empty notice files identify just a pseudonymous account, time and event. Even an outage at the first preference
 * read need not lose the day count. PostgreSQL checks eligibility at the original time before counting any notice. */
export class ResearchRecordCapture {
  private sweep?: Promise<void>;

  constructor(private readonly store: Pick<ResearchRecordStore, "preference" | "append" | "noteFailure">,
    private readonly options: { failureDirectory?: string; env?: NodeJS.ProcessEnv; deadlineMs?: number; fingerprint?: (key: string) => ResearchInputFingerprint | undefined } = {}) {}

  private wait<T>(work: Promise<T>): Promise<T> {
    return bounded(work, this.options.deadlineMs ?? 2_000);
  }

  async flushFailures(accountKey?: string): Promise<void> {
    if (accountKey !== undefined) return this.replay(accountKey);
    this.sweep ??= this.replay().finally(() => { this.sweep = undefined; });
    return this.sweep;
  }

  private async replay(only?: string): Promise<void> {
    const directory = this.options.failureDirectory;
    if (!directory) return;
    const files = await opendir(directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
    if (!files) return;
    for await (const file of files) {
      const parts = /^([a-f0-9]{64})-(\d{13})-([a-f0-9-]{36})(\.declined|\.result)?$/u.exec(file.name);
      if (!file.isFile() || !parts || (only !== undefined && parts[1] !== only)) continue;
      const key = parts[1]!;
      const dev = fullCallLogByDefault(key, this.options.env);
      await this.wait(this.store.noteFailure(key, dev, new Date(Number(parts[2])).toISOString(), parts[3]!,
        parts[4] === ".declined", parts[4] === ".result"));
      await unlink(join(directory, file.name)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }

  private async journal(accountKey: string, receivedAt: string, callId: string, declined: boolean, resultOnly: boolean): Promise<void> {
    const directory = this.options.failureDirectory;
    if (!directory || !/^[0-9a-f]{64}$/u.test(accountKey)) throw new Error("Research record notice directory unavailable");
    await mkdir(directory, { mode: 0o700, recursive: true });
    const suffix = declined ? ".declined" : resultOnly ? ".result" : "";
    const file = await open(join(directory, [accountKey, Date.parse(receivedAt), callId].join("-") + suffix), "a", 0o600);
    try { await file.sync(); } finally { await file.close(); }
    for (const folder of [directory, dirname(directory)]) {
      const handle = await open(folder, "r");
      try { await handle.sync(); } finally { await handle.close(); }
    }
  }

  private async noteMissing(accountKey: string, dev: boolean, receivedAt: string, callId: string, declined: boolean, resultOnly = false) {
    try { await this.wait(this.store.noteFailure(accountKey, dev, receivedAt, callId, declined, resultOnly)); } catch {
      try { await this.wait(this.journal(accountKey, receivedAt, callId, declined, resultOnly)); } catch { /* Always warn the caller. */ }
    }
  }

  /** Resolve before the reply is sent. The store repeats eligibility under the account lock at insert. */
  async finished(call: Omit<ResearchRecordEntry, "callId" | "grouping">, meta: unknown,
    secrets: readonly string[], attempt?: { callId: string; errorCode?: string; replyState?: ResearchRecordGrouping["replyState"] }): Promise<ResearchRecordReply | undefined> {
    // Review calls are deliberately not research steps, including interrupted replies.
    // Exit before consent, writing, grouping or recording a missing-step notice.
    if (isOwnerReviewTool(call.tool)) return undefined;
    const { accountKey, receivedAt } = call;
    const dev = fullCallLogByDefault(accountKey, this.options.env);
    const callId = attempt?.callId ?? randomUUID();
    const gemini = call.route === "/mcp/gemini";
    const registering = (call.tool === "manage_research_access" && object(call.arguments).action === "register_plain_answer") ||
      (gemini && call.tool === "load_protocol" && token(object(object(call.result).structuredContent).run, "ar-gr1."));
    const off = "Your research record is off. This step was not kept.";
    let recordingOn = false;
    try {
      recordingOn = await this.wait(this.store.preference(accountKey, dev));
      if (!recordingOn) return registering ? off : undefined;
      const hint = chatHint(call.app, meta);
      const scrub = hint === undefined ? secrets : [...secrets, hint];
      const note = researchRecordNote(call.arguments);
      const repair = note.invalid ? "The submitted value is in the complete arguments. Use plain text for a research note. "
        : note.previewEnd !== undefined ? "The complete note was kept. The readable download shows its first 8,000 characters. " : "";
      const kept = registering ? "Your research record is on and this step was kept" : "This step was kept in your research record";
      const clean = { ...call, arguments: JSON.parse(scrubResearchJson(call.arguments, scrub)) as unknown,
        result: JSON.parse(scrubResearchJson(call.result, scrub)) as unknown };
      if (attempt?.replyState === "disconnected") {
        clean.result = null;
        clean.outcome = "interrupted";
      }
      const grouping = researchRecordGrouping(clean, meta, this.options.env);
      if (attempt?.replyState) grouping.replyState = attempt.replyState;
      let notice: ResearchRecordReply;
      const omitResult = isYoutubeResearchTool(call.tool);
      if (omitResult) {
        if (gemini) {
          const noteStatus = note.invalid ? "The submitted note value is in the arguments."
            : note.previewEnd !== undefined ? "Full AI note kept. Download preview shows 8,000 characters."
            : note.note !== undefined ? "AI note kept." : "This tool does not request an AI note.";
          notice = "Step kept without YouTube results. " + noteStatus;
        } else {
          notice = "This step was kept in your research record without YouTube results.\n" +
            repair + "Use later_inputs.research_note for your own conclusions and next steps.";
        }
      } else if (gemini) {
        if (note.invalid) notice = kept + " with the submitted non-text note value in the complete arguments.";
        else if (note.previewEnd !== undefined) notice = kept + " with the complete AI note, shown up to 8,000 characters in the readable download.";
        else if (note.note !== undefined) notice = kept + " with the AI's note.";
        // Owner answer 499a: Gemini's six literature tools publish research_note; its other tools do not.
        else if ((GEMINI_NOTE_TOOLS as readonly string[]).includes(call.tool)) notice = kept + " without an AI note.";
        else notice = kept + " without an AI note, which this tool does not yet request.";
      } else {
        notice = kept + ".\n" + repair + RESEARCH_NOTE_GUIDANCE;
      }
      if (registering && !gemini && grouping.registration) {
        const signing = researchReceiptSecretFromEnv(this.options.env);
        if (signing) {
          // Equal answers registered in the same signed second may have the same public receipt.
          // Keep that receipt for the final check and index a separate fingerprint for this registration event.
          const instance = digest(JSON.stringify(["research-record/registration/v1", callId, grouping.registration]));
          grouping.receipts = [...(grouping.receipts ?? []), instance];
          const researchId = researchRecordId(signing, accountKey, instance);
          notice = { researchId, message: notice + "\nOn every later call for this research, including in a new chat, send " +
            researchId + " in later_inputs.research_id (optional and never blocks a call)." };
        }
      }
      const fingerprint = this.options.fingerprint?.(accountKey);
      if (grouping.question !== undefined) grouping.question = storedResearchQuestion(grouping.question, fingerprint);
      clean.arguments = storedResearchArguments(call.tool, call.arguments, args =>
        args === call.arguments ? clean.arguments : JSON.parse(scrubResearchJson(args, scrub)), fingerprint);
      clean.result = JSON.parse(scrubResearchJson(storedResearchResult(call.tool,
        attempt?.replyState === "disconnected" ? null : call.result, attempt?.errorCode, fingerprint, call.arguments), scrub));
      if (!omitResult && !attempt?.replyState && clean.result && typeof clean.result === "object" && !Array.isArray(clean.result)) {
        clean.result = researchRecordMessage(clean.result as Record<string, unknown>, notice);
      }
      const saved = await this.wait(this.store.append({ ...clean, callId, grouping }, dev));
      if (attempt?.replyState === "completed_after_disconnect") {
        // An erased pending row must stay erased. A genuine write error goes through the catch below.
        return;
      }
      if (saved) return attempt?.replyState ? undefined : notice;
      // Reconcile the same event if the store declined a write after the first consent read.
      await this.noteMissing(accountKey, dev, receivedAt, callId, true);
      if (!registering) return "This step was not kept in your research record.";
      return await this.wait(this.store.preference(accountKey, dev))
        ? "Your research record is on, but this step was not kept." : off;
    } catch {
      await this.noteMissing(accountKey, dev, receivedAt, callId, false, attempt?.replyState === "completed_after_disconnect");
      const status = registering ? (recordingOn ? "Your research record is on. " : "Your research record status is unavailable. ") : "";
      if (isYoutubeResearchTool(call.tool)) return "AskRigor could not confirm that this step was saved in your research record.";
      return status + RESEARCH_RECORD_WRITE_WARNING;
    }
  }
}
