// Synthetic benchmark only. The production server does not import this module.
import {
  DOSSIER_PRIVACY_READING_LIMITS as privacyLimits, DOSSIER_PRIVACY_READING_OUTPUT_SCHEMA as privacySchema,
  DOSSIER_PRIVACY_READING_RUBRIC as privacyRubric, dossierPrivacyReadingOf, dossierPrivacyReadingRequest,
  type DossierPrivacyReader,
} from "../apps/research-mcp/src/findings/dossier-privacy-reading.js";
import {
  DOSSIER_CONFLICT_READING_LIMITS as conflictLimits, DOSSIER_CONFLICT_READING_OUTPUT_SCHEMA as conflictSchema,
  DOSSIER_CONFLICT_READING_RUBRIC as conflictRubric, readDossierConflicts, type DossierConflictReader, type DossierConflictRequest,
} from "../apps/research-mcp/src/findings/dossier-conflict-reading.js";

export const small = {
  model: "qwen3:1.7b", digest: "8f68893c685c3ddff2aa3fffce2aa60a30bb2da65ca488b61fff134a4d1730e7",
} as const;
export const large = {
  model: "qwen3.5:4b", digest: "d8b0f5e9760cd1682034f292d7ef72ec46f432149be0df7574bf2d6e92e38c04",
} as const;
type Candidate = typeof small | typeof large;
export const context = 12_288;
export type Generate = (request: object, signal: AbortSignal) => Promise<unknown>;

export function pinnedLocal(tags: unknown, { model, digest }: Candidate = small): boolean {
  if (!tags || typeof tags !== "object" || !("models" in tags) || !Array.isArray(tags.models)) return false;
  const matches = tags.models.filter(m => m?.name === model);
  return matches.length === 1 && matches[0].digest === digest && !matches[0].remote_host && !matches[0].remote_model;
}

const unavailable = (reason: "error" | "too_long" | "timeout" | "unreadable") =>
  ({ status: "unavailable", reason } as const);

// Restrict the spelling of IDs to the current input. Never generate a decision from the IDs themselves.
// Validate all returned tuples again with the production parser, including membership in the named dossier.
function pairFormat(body: string) {
  const { dossier, shown } = JSON.parse(body) as DossierConflictRequest;
  const choices = (values: string[]) => ({ type: "string", enum: [...new Set(values)] });
  const conflicts = conflictSchema.properties.conflicts;
  const properties = {
    finding: choices(dossier.findings.map(f => f.id)),
    dossier: choices(shown.map(d => d.dossier)),
    theirs: choices(shown.flatMap(d => d.findings.map(f => f.id))),
  };
  return { ...conflictSchema, properties: { conflicts: { ...conflicts, items: { ...conflicts.items, properties } } } };
}

async function ask(generate: Generate, model: string, kind: "privacy" | "conflict", body: string, stop: number) {
  const [system, format, limits] = kind === "privacy"
    ? [privacyRubric, privacySchema, privacyLimits] : [conflictRubric, pairFormat(body), conflictLimits];
  // Bound the encoded input by one token per byte, plus headroom for the fixed chat template.
  // An incomplete input or response must never be scored as a clearance.
  if (Buffer.byteLength(system) + Buffer.byteLength(body) + limits.outputTokens + 512 > context) {
    return unavailable("too_long");
  }
  const remaining = Math.floor(stop - performance.now());
  if (remaining <= 0) return unavailable("timeout");
  const signal = AbortSignal.timeout(remaining);
  let raw;
  try {
    raw = await generate({
      model, system, prompt: body, format, stream: false, think: false, keep_alive: "45s",
      options: { temperature: 0, seed: 477, num_ctx: context, num_predict: limits.outputTokens, num_thread: 4 },
    }, signal);
  } catch {
    return unavailable(signal.aborted || performance.now() >= stop ? "timeout" : "error");
  }
  if (signal.aborted || performance.now() >= stop) return unavailable("timeout");
  if (!raw || typeof raw !== "object") return unavailable("unreadable");
  const r = raw as Record<string, unknown>;
  if (r.model !== model || r.done !== true || r.done_reason !== "stop" || r.error || r.truncated ||
    !Number.isSafeInteger(r.prompt_eval_count) || Number(r.prompt_eval_count) <= 0 ||
    Number(r.prompt_eval_count) + limits.outputTokens > context || typeof r.response !== "string") {
    return unavailable("unreadable");
  }
  try {
    return { status: "reply", reply: JSON.parse(r.response) as unknown } as const;
  } catch {
    return unavailable("unreadable");
  }
}

export function syntheticReaders(generate: Generate, { model }: Candidate = small) {
  const privacyReading: DossierPrivacyReader = async texts => {
    const stop = performance.now() + privacyLimits.timeoutMs;
    const paths = new Set(texts.map(t => t.path));
    if (!paths.size || paths.has("") || paths.size !== texts.length) return unavailable("unreadable");
    const body = dossierPrivacyReadingRequest(texts);
    if (!body) return unavailable("too_long");
    const result = await ask(generate, model, "privacy", body, stop);
    if (result.status !== "reply") return result;
    const reading = dossierPrivacyReadingOf(result.reply, paths);
    if (reading?.status === "pass" && (result.reply as { path: string }).path === "") return reading;
    if (reading?.status === "refuse" && reading.path) return reading;
    return unavailable("unreadable");
  };
  const conflictReader: DossierConflictReader = async request => {
    const stopAt = performance.now() + conflictLimits.timeoutMs;
    return readDossierConflicts(request, body => ask(generate, model, "conflict", body, stopAt),
      { stopAt, now: () => performance.now() });
  };
  return { privacyReading, conflictReader };
}

export type Result = { id: string; expected: boolean; held: boolean | null; ms: number; reason?: string; rightField?: boolean };
export function summary(rows: Result[]) {
  const times = rows.map(r => r.ms).sort((a, b) => a - b);
  return {
    total: rows.length, correctDecisions: rows.filter(r => r.expected === r.held).length,
    unsafeClearances: rows.filter(r => r.expected && r.held === false).map(r => r.id),
    wrongField: rows.filter(r => r.rightField === false).map(r => r.id),
    falseAlarms: rows.filter(r => !r.expected && r.held).map(r => r.id),
    unavailable: rows.filter(r => r.held === null).map(r => [r.id, r.reason]),
    medianMs: times.length ? (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2 : null,
    p95Ms: times[Math.ceil(0.95 * times.length) - 1] ?? null,
  };
}
