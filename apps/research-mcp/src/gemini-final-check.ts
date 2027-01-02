import { attachPublicationNotices, type PublicationNotices } from "./publication-notices.js";
import { visualDepth } from "./actions/visual-audit.js";
import { createHash } from "node:crypto";

import { loadProtocolSectionSnapshot, protocolNamedElements } from "@askrigor/protocol";
import { chooseElement, deliverySnapshot, jointNames, selectionRequest } from "./protocol-delivery.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import MarkdownIt from "markdown-it";
import { z } from "zod";

import {
  GEMINI_RECEIPT_MAX_LENGTH, GEMINI_RUN_MAX_LENGTH, openGeminiRun, SOURCE_DEPTHS, verifyGeminiResult,
  type ByteRange, type RunBinding, type RunReceipt, type SourceEvidence,
} from "./gemini-run-receipts.js";
import { sourceIdentifier, sourceUrl, sourceUrlDigest, urlIdentifier } from "./gemini-source-identity.js";
import { successfulToolResult } from "./tool-result.js";

export const GEMINI_FINAL_CHECK_DESCRIPTION =
  "Before sending, check source links and reading depth. Send the exact draft, its run and receipts, key sources, and required sections. Relay the returned line.";
export const GEMINI_FINAL_CHECK_INPUT = z.strictObject({
  answer_draft: z.string().min(1).max(80_000),
  run: z.string().min(1).max(GEMINI_RUN_MAX_LENGTH),
  receipts: z.array(z.string().min(1).max(GEMINI_RECEIPT_MAX_LENGTH)).max(160),
  key_sources: z.array(z.strictObject({
    id: z.string().min(1).max(500), url: z.string().min(1).max(5_000), depth: z.enum(SOURCE_DEPTHS),
    quote: z.string().min(1).max(1_000).describe("Exact draft wording about how you read this source."),
  })).max(100),
  sections: z.array(z.string().min(1).max(160)).max(100).describe("Canonical protocol section names."),
});
export const GEMINI_FINAL_CHECK_TOOL = {
  description: GEMINI_FINAL_CHECK_DESCRIPTION, inputSchema: GEMINI_FINAL_CHECK_INPUT,
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};

type FinalCheckInput = z.infer<typeof GEMINI_FINAL_CHECK_INPUT>;
const markdown = new MarkdownIt({ linkify: true });

function readDraft(draft: string) {
  const links = new Map<string, URL>();
  const prose: string[] = [];
  const labels = new Map<string,string>();
  for (const block of markdown.parse(draft, {})) {
    const line: string[] = [];
    let link: URL | undefined;
    let label = "";
    for (const token of block.children ?? []) {
      if (token.type === "link_open") {
        const url = sourceUrl(token.attrGet("href"));
        if (url !== undefined) links.set(url.href, url);
        link = url;
        label = "";
      } else if (token.type === "link_close") {
        if (link && label.trim() && !labels.has(link.href)) labels.set(link.href,label.trim());
        link = undefined;
      } else if (token.type === "text" || token.type === "text_special") {
        line.push(token.content);
        if (link) label += token.content;
      } else if (token.type === "softbreak" || token.type === "hardbreak") {
        line.push(" ");
      } else if (token.type === "code_inline" || token.type === "image") {
        line.push("\0");
      }
    }
    prose.push(line.join(""));
  }
  return { links: [...links.values()], prose, labels };
}

function linkMatches(source: SourceEvidence, url: URL): boolean {
  const id = urlIdentifier(url);
  // When a supported canonical URL asserts an ID, match that ID. An unrelated signed URL cannot override it.
  return id === undefined ? source.urls.includes(sourceUrlDigest(url)) : source.ids.includes(id);
}

function identitiesAgree(left: URL, right: URL): boolean {
  const id = urlIdentifier(left);
  return left.href === right.href || (id !== undefined && id === urlIdentifier(right));
}

function covers(range: ByteRange, received: ByteRange[]): boolean {
  let end = range[0];
  for (const [start, stop] of received.toSorted((left, right) => left[0] - right[0])) {
    if (start > end) return false;
    end = Math.max(end, stop);
    if (end >= range[1]) return true;
  }
  return false;
}

function completedFullText(receipts: RunReceipt[], visualEvidence: boolean) {
  const evidence: Array<SourceEvidence & { restrictions:string[] }> = [];
  const documents = new Map<string, RunReceipt[]>();
  for (const receipt of receipts) {
    const fullText = receipt.fullText;
    if (fullText === undefined) continue;
    const related = documents.get(fullText.document) ?? [];
    related.push(receipt);
    documents.set(fullText.document, related);
  }
  for (const related of documents.values()) {
    const terminal = related.find(({ fullText }) => fullText?.exhausted === true);
    const end = terminal?.fullText?.range?.[1];
    const pages = related.flatMap(({ fullText }) => fullText?.range === undefined ? [] : [fullText.range]);
    if (terminal === undefined || end === undefined || !covers([0, end], pages)) continue;
    const audits = related.filter(({fullText,started}) => fullText?.audited && started >= terminal.issued);
    const studies = (visualEvidence ? audits : []).flatMap(({tool,fullText}) => tool === "validate_study_method_audit" && fullText?.visual
      ? [{kind:"study_audit",claims:fullText.visual}] : []);
    const depth = visualDepth(studies);
    const audited = visualEvidence ? audits.some(r=>r.tool === "validate_review_method_audit") || (studies.length > 0 && !depth.missing)
      : audits.length > 0;
    for (const source of terminal.sources ?? []) {
      evidence.push({ ...source, depth: audited ? "audited" : "full", restrictions:depth.restrictions });
    }
  }
  return evidence;
}

function completedCommentAudit(receipts: RunReceipt[]): boolean {
  if (receipts.some(({ tool, commentAudit }) => tool === "audit_youtube_community" &&
    commentAudit?.complete === true && commentAudit.state === "api_visible_complete")) return true;
  const steps = Map.groupBy(receipts.flatMap(({ tool, commentAudit }) =>
    tool !== "audit_youtube_video_community" || commentAudit === undefined ? [] : [commentAudit]),
    ({ from }) => from);
  const visited = new Set<string | undefined>();
  const pending: (string | undefined)[] = [undefined];
  for (const cursor of pending) {
    if (visited.has(cursor)) continue;
    visited.add(cursor);
    for (const { complete, next } of steps.get(cursor) ?? []) {
      if (complete) return true;
      if (next !== undefined) pending.push(next);
    }
  }
  return false;
}

const COMMUNITY_MODULES = new Set([
  "TreatmentLandscapeAndVideoSelectionGate", "CommunityCorpusCompletionGate",
  "CommunityEvidenceIndependenceAndActionabilityGate", "CrowdSourcedAndClinicalSignalAudit",
]);

function relevantStep(section: string, receipts: RunReceipt[]): RunReceipt[] | undefined {
  if (COMMUNITY_MODULES.has(section)) return receipts.filter(({ tool }) => tool.includes("youtube"));
  switch (section) {
    case "UniversalFullTextAcquisitionProtocol":
      return receipts.filter(({ tool }) => tool === "acquire_open_full_text" || tool === "continue_open_full_text");
    case "StudyMethodReliabilityGate":
      return receipts.filter(({ tool }) => tool === "validate_study_method_audit" || tool === "validate_review_method_audit");
    default:
      return undefined;
  }
}

async function protocolNotes(sections: string[], receipts: RunReceipt[], audited: boolean) {
  const research = receipts.filter(({ tool }) => tool !== "load_protocol");
  const snapshots = await Promise.all((["hrp", "universal"] as const).map(async (protocol) =>
    ({ protocol, ...await deliverySnapshot(protocol) })));
  // A client repeating just its HRP list during finalization must not erase
  // a Universal obligation from a plan returned in the same signed run.
  const planned = receipts.flatMap((item) => item.tool === "load_protocol" ? item.plannedSections ?? [] : []);
  const requestedNames = jointNames([...sections.flatMap((entry) => entry.split(",")), ...planned]);
  const unknown = new Set(requestedNames);
  const coverage = snapshots.flatMap(({ protocol, manifest, sections: canonical, text }) => {
    const needed = new Map<string, { core: boolean; byte_start: number; byte_end_exclusive: number; parent: string }>();
    const addSection = (name: string) => {
      const item = canonical.find((s) => s.name === name)!;
      needed.set(name, { ...item, parent: name });
    };
    if (protocol === "hrp") canonical.filter((s) => s.core).forEach((s) => addSection(s.name));
    for (const requested of requestedNames) {
      const names = selectionRequest(protocol, requested).split(",").map((name) => name.trim());
      for (const name of names) {
        if (name === "core") {
          canonical.filter((s) => s.core).forEach((s) => addSection(s.name));
          unknown.delete(requested);
          continue;
        }
        if (canonical.some((s) => s.name === name)) {
          addSection(name);
          unknown.delete(requested);
          continue;
        }
        // Section names belong to their own protocol. A matching tag elsewhere
        // does not create a second obligation for a client that named a section.
        if (snapshots.some((s) => s.sections.some((item) => item.name === name))) continue;
        const rule = chooseElement(protocolNamedElements(text, name));
        if (!rule) continue;
        needed.set(name, { ...rule, core: false, parent: rule.section });
        unknown.delete(requested);
      }
    }
    return [...needed].map(([name, { core, byte_start, byte_end_exclusive, parent }]) => {
      const steps = core ? research : relevantStep(parent, research);
      const before = Math.min(...(steps ?? []).map(({ started }) => started));
      const matching = receipts.filter((receipt) => receipt.protocol?.protocol === protocol &&
        receipt.protocol.version === manifest.version && receipt.protocol.sha256 === manifest.sha256);
      const range: ByteRange = [byte_start, byte_end_exclusive];
      const beforeStep = covers(range, matching.filter(({ issued }) => issued < before).flatMap(({ protocol }) => protocol!.ranges));
      const anyTime = beforeStep || covers(range, matching.flatMap(({ protocol }) => protocol!.ranges));
      const status = beforeStep ? "served" : anyTime ? "served_late" : "missing";
      return { protocol, section: name, status };
    });
  });
  const community = [...requestedNames].some((section) => COMMUNITY_MODULES.has(section));
  const communityStep = !community ? undefined : completedCommentAudit(research) ? "completed_comment_audit" :
    // A caller's checked list counts only when it found a video: its searches were never AskRigor's.
    research.some(({ tool, failed, callerList, sources }) => (tool === "search_youtube" || tool === "survey_youtube_community") &&
      failed !== true && (callerList !== true || (sources?.length ?? 0) > 0))
      ? "discovery_only" : "no_completed_comment_audit";
  const auditStates = [...new Set(research.flatMap(({ commentAudit }) => commentAudit?.state === undefined ? [] : [commentAudit.state]))];
  const moduleSteps = [
    ...(communityStep === undefined ? [] : [{ step: "youtube_community", status: communityStep,
      ...(auditStates.length === 0 ? {} : { audit_states: auditStates }) }]),
    ...(requestedNames.has("UniversalFullTextAcquisitionProtocol") ? [{ step: "full_text_acquisition",
      status: research.some(({ tool }) => tool === "acquire_open_full_text") ? "attempt_seen" : "missing" }] : []),
    ...(requestedNames.has("StudyMethodReliabilityGate") ? [{ step: "method_audit",
      status: audited ? "completed" : "missing" }] : []),
  ];
  return { coverage, unknown: [...unknown], moduleSteps, communityStep, gap: unknown.size > 0 || coverage.some(({ status }) => status !== "served") ||
    moduleSteps.some(({ status }) => status !== "completed_comment_audit" && status !== "completed" && status !== "attempt_seen") };
}

async function legacyProtocolNotes(sections: string[], receipts: RunReceipt[], audited: boolean) {
  const research = receipts.filter(({ tool }) => tool !== "load_protocol");
  const snapshots = await Promise.all((["hrp", "universal"] as const).map(async (protocol) =>
    ({ protocol, ...await loadProtocolSectionSnapshot(protocol) })));
  const unknown = new Set(sections);
  const coverage = snapshots.flatMap(({ protocol, manifest, sections: canonical }) => canonical.flatMap((section) => {
    const { name, core, byte_start, byte_end_exclusive } = section;
    const required = unknown.delete(name) || (protocol === "hrp" && core);
    if (!required) return [];
    const steps = core ? research : relevantStep(name, research);
    const before = Math.min(...(steps ?? []).map(({ started }) => started));
    const matching = receipts.filter((receipt) => receipt.protocol?.protocol === protocol &&
      receipt.protocol.version === manifest.version && receipt.protocol.sha256 === manifest.sha256);
    const range: ByteRange = [byte_start, byte_end_exclusive];
    const beforeStep = covers(range, matching.filter(({ issued }) => issued < before).flatMap(({ protocol }) => protocol!.ranges));
    const anyTime = beforeStep || covers(range, matching.flatMap(({ protocol }) => protocol!.ranges));
    const status = beforeStep ? "served" : anyTime ? "served_late" : "missing";
    return [{ protocol, section: name, status }];
  }));
  const community = sections.some((section) => COMMUNITY_MODULES.has(section));
  const communityStep = !community ? undefined : completedCommentAudit(research) ? "completed_comment_audit" :
    // A caller's checked list counts only when it found a video: its searches were never AskRigor's.
    research.some(({ tool, failed, callerList, sources }) => (tool === "search_youtube" || tool === "survey_youtube_community") &&
      failed !== true && (callerList !== true || (sources?.length ?? 0) > 0))
      ? "discovery_only" : "no_completed_comment_audit";
  const auditStates = [...new Set(research.flatMap(({ commentAudit }) => commentAudit?.state === undefined ? [] : [commentAudit.state]))];
  const moduleSteps = [
    ...(communityStep === undefined ? [] : [{ step: "youtube_community", status: communityStep,
      ...(auditStates.length === 0 ? {} : { audit_states: auditStates }) }]),
    ...(sections.includes("UniversalFullTextAcquisitionProtocol") ? [{ step: "full_text_acquisition",
      status: research.some(({ tool }) => tool === "acquire_open_full_text") ? "attempt_seen" : "missing" }] : []),
    ...(sections.includes("StudyMethodReliabilityGate") ? [{ step: "method_audit",
      status: audited ? "completed" : "missing" }] : []),
  ];
  return { coverage, unknown: [...unknown], moduleSteps, communityStep, gap: unknown.size > 0 || coverage.some(({ status }) => status !== "served") ||
    moduleSteps.some(({ status }) => status !== "completed_comment_audit" && status !== "completed" && status !== "attempt_seen") };
}

export function geminiCheckUnavailable(code: string, line: string): CallToolResult {
  return { ...successfulToolResult(line, { status: "unavailable", code, relay: line }), isError: true };
}

export async function finalizeGeminiResearch(input: FinalCheckInput, binding: RunBinding, now = Date.now(), relevantInstructions = false, visualEvidence = false, publicationNotices?: PublicationNotices): Promise<CallToolResult> {
  const run = openGeminiRun(binding, input.run, now);
  if (run === undefined) return geminiCheckUnavailable("invalid_run", "AskRigor could not check this answer. Start a new run with the signed-in HRP index.");
  const receipts: RunReceipt[] = [];
  const refused: number[] = [];
  const seen = new Set<string>();
  for (const [index, token] of input.receipts.entries()) {
    const receipt = seen.has(token) ? undefined : verifyGeminiResult(binding, run, token, now);
    if (receipt === undefined) refused.push(index + 1);
    else receipts.push(receipt);
    seen.add(token);
  }
  const fullText = completedFullText(receipts, visualEvidence);
  const sources = [...receipts.flatMap(({ sources }) => sources ?? []), ...fullText];
  const byIdentity = new Map<string, SourceEvidence[]>();
  for (const source of sources) {
    for (const id of [...source.ids, ...source.urls]) {
      const matching = byIdentity.get(id) ?? [];
      matching.push(source);
      byIdentity.set(id, matching);
    }
  }
  const linkKey = (url: URL) => urlIdentifier(url) ?? sourceUrlDigest(url);
  const draft = readDraft(input.answer_draft);
  const visualLimits = fullText.flatMap(source => {
    const key = input.key_sources.find(key => {
      const url = sourceUrl(key.url);
      return url !== undefined && linkMatches(source,url);
    });
    const link = draft.links.find(url=>key ? identitiesAgree(url,sourceUrl(key.url)!) : linkMatches(source,url));
    const id = key?.id ?? source.ids[0] ?? link?.href ?? "unidentified study";
    const label = link ? draft.labels.get(link.href)?.slice(0,80) : undefined;
    const name = label && label.toLowerCase() !== id.toLowerCase() && !/^https?:\/\//iu.test(label) ? `"${label}" (${id})` : id;
    return source.restrictions.map(limit=>({sources:source.ids,limit:`Study ${name}: ${limit}`}));
  });
  const problems: { check: number; source?: number; code: string }[] = [];
  const matched = new Set<string>();
  const noticeDois = new Set<string>();
  const noticePubmedKeys = new Set<string>();
  const addNoticeSource = (source: SourceEvidence) => {
    const pmid = source.ids.find(identity => identity.startsWith("pmid:"));
    for (const identity of source.ids) if (identity.startsWith("doi:")) {
      noticeDois.add(identity.slice(4));
      if (pmid === undefined) noticePubmedKeys.add(identity.slice(4));
    }
    if (pmid !== undefined) noticePubmedKeys.add(pmid);
  };
  for (const [index, key] of input.key_sources.entries()) {
    const id = sourceIdentifier(key.id);
    const url = sourceUrl(key.url);
    const idUrl = sourceUrl(key.id);
    const identity = id ?? (idUrl === undefined ? undefined : linkKey(idUrl));
    const candidates = identity === undefined ? [] : byIdentity.get(identity) ?? [];
    const number = index + 1;
    const inDraft = url !== undefined && draft.links.some((link) => identitiesAgree(url, link));
    if (url === undefined || !candidates.some((candidate) => linkMatches(candidate, url))) {
      problems.push({ check: 1, source: number, code: "source_receipt_missing" });
    } else if (inDraft) {
      matched.add(linkKey(url));
      for (const candidate of candidates.filter(candidate => linkMatches(candidate, url))) addNoticeSource(candidate);
    }
    if (!inDraft) problems.push({ check: 1, source: number, code: "draft_link_missing" });
    if (!candidates.some(({ depth }) => SOURCE_DEPTHS.indexOf(depth) >= SOURCE_DEPTHS.indexOf(key.depth))) {
      problems.push({ check: 2, source: number, code: "reading_depth_unsupported" });
    }
    if (key.quote.trim() === "" || !draft.prose.some((line) => line.includes(key.quote))) {
      problems.push({ check: 2, source: number, code: "reading_disclosure_missing" });
    }
  }
  // Signed study identities linked in the actual draft also deserve a notice
  // lookup, even if omitted from key_sources. This does not credit a declared
  // source link, change any depth check, or look up an unsigned link.
  for (const url of draft.links) {
    const key = linkKey(url);
    if (matched.has(key)) continue;
    for (const candidate of byIdentity.get(key) ?? []) {
      if (linkMatches(candidate, url)) addNoticeSource(candidate);
    }
  }
  if (refused.length > 0) problems.push({ check: 1, code: "receipts_refused" });
  const unmatched = draft.links.filter((url) => !byIdentity.has(linkKey(url))).map(({ href }) => href);
  const noticeRows = publicationNotices?.final([...noticeDois], false).catch(() => []);
  const sections = await (relevantInstructions ? protocolNotes : legacyProtocolNotes)(input.sections, receipts, fullText.some(({ depth }) => depth === "audited"))
    .catch(() => undefined);
  if (sections === undefined) return geminiCheckUnavailable("protocol_unavailable", "AskRigor could not check this draft because the canonical protocol was unavailable.");
  const passed = problems.length === 0;
  const count = `${matched.size} declared source link${matched.size === 1 ? "" : "s"}`;
  const relay = !passed ? "AskRigor could not verify this draft’s source links or reading-depth declarations."
    : `AskRigor matched ${count} and checked the declared reading depth.` +
      (unmatched.length > 0 ? " Other links lacked AskRigor receipts." : "") +
      (sections.communityStep === "discovery_only" || sections.communityStep === "no_completed_comment_audit"
        ? " It could not verify a completed YouTube comment audit."
        : sections.gap ? " Some protocol or research-step evidence was missing or late." : "");
  const failed = [...new Set(receipts.filter(({ failed }) => failed === true).map(({ tool }) => tool))];
  const ordinary = successfulToolResult(relay, {
    status: passed ? "passed" : "blocked", relay, matched_source_links: matched.size,
    draft_sha256: createHash("sha256").update(input.answer_draft).digest("hex"), problems,
    refused_receipts: refused, unmatched_links: unmatched,
    notes: { ...(visualLimits.length ? {visual_limits:visualLimits} : {}), sections: sections.coverage, unknown_sections: sections.unknown, module_steps: sections.moduleSteps,
      failed_routes: failed, externally_supplied_full_text: receipts.some(({ fullText }) => fullText?.external === true) },
    instruction: passed ? (visualLimits.length
      ? "Relay the check line and disclose material limits beside each affected conclusion. Apply notes.visual_limits and withhold contradicted claims. Send the checked draft if it already does this; otherwise revise it and say that the changed text was not checked. These visual limits alone require no new check."
      : "Send the checked draft and relay the check line. Disclose material limits in the answer.")
      : "Fix each problem and check the revised draft. If it still cannot pass, relay the failure line.",
  });
  const [crossrefRows, outcomes] = await Promise.all([noticeRows, publicationNotices?.checkPubmed([...noticePubmedKeys])]);
  const rows = publicationNotices?.rows([...noticeDois,...noticePubmedKeys], [...noticePubmedKeys]) ?? crossrefRows ?? [];
  const notChecked = publicationNotices?.pubmedEnabled === true
    ? [...outcomes?.values() ?? []].filter(value => value.state === "not_checked").length : 0;
  return attachPublicationNotices(ordinary, rows, {final:true, notChecked}).result;
}
