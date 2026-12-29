import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { researchAccountKeyForSubject, type PostgresResearchRecordStore, type ResearchRecordGrouping } from "@askrigor/evidence-repository";
import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";
import { availableOpenFullTextActionOutputSchema } from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { plainAnswerClaimDigest } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { closeAtlasServers, fixture, SUBJECT } from "../tests/helpers/atlas-participation-fixture.js";
import { reconstructResearchRecord } from "./reconstruct-research-record.mts";

const question = "Which survey methods give complete counts in this synthetic comparison?";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const signing = "w34-synthetic-reconstruction-secret";
const noteFor = (lane: string, i: number) => `${lane} step ${i}: compare the previous count against the next source.` +
  (i === 39 ? `\nDraft: ${draftFor(lane)}` : "");
const draftFor = (lane: string) => `In ${lane}, the recorded survey answers are preliminary; the final source still needs comparison.`;

// Search, note and paper text make missing or reordered post-registration calls visible independently of their IDs.
function syntheticStep(lane: string, i: number, time: number, accountKey: string, researchId?: string) {
  const receivedAt = new Date(time).toISOString();
  const paper = Math.floor((i - 1) / 3) + 1;
  const identifier = `PMC${lane === "West" ? 9800000 : 9700000}${paper}`;
  const session = `synthetic-chat-hint-${lane}`;
  const note = noteFor(lane, i);
  const query = `${lane} survey method ${paper}`;
  const paragraphs = [`${lane}, survey ${paper}: methods describe a census of the sample.`,
    `${lane}, survey ${paper}: results include ${120 + paper} responses and describe the missing returns.`];
  const source = { provider: "europe_pmc", primary_identifier: identifier, pmcid: identifier,
    canonical_url: `https://example.org/synthetic/${identifier}`, format: "jats_xml", content_sha256: sha(paragraphs.join("\n")),
    document_completeness: "full_text_with_body", identity_verification: "pmcid_exact" };
  const handle = "aft1_" + sha(lane + paper).slice(0, 32);
  let tool: string;
  let args: Record<string, unknown>;
  let data: Record<string, unknown>;
  if (i === 0) {
    tool = "manage_research_access";
    const text = `The ${lane} sample may need methods from more than one survey.`;
    args = { action: "register_plain_answer", plainAnswer: { researchTarget: question, text, claims: [text] } };
    const receipt = issueResearchReceipt("plain_answer", { acct: plainAnswerAccountBinding(signing, accountKey), target: researchTargetDigest(question), text: sha(text),
      claims: [plainAnswerClaimDigest(text)] },
      { secret: signing, now: () => new Date(receivedAt) });
    data = { ok: true, research_receipt: receipt };
  } else if (i % 3 === 1) {
    tool = "search_pubmed";
    args = { query, page_size: 2 };
    data = { provider: "pubmed", record_type: "pubmed_search_result", retrieved_at: receivedAt, query: { query },
      source_identity: {}, access_status: "complete", limitations: [], raw_metadata: { total_count: 160 + paper }, pagination: { returned: 2 },
      data: [{ pmid: String(10000 + paper), title: query }, { pmid: String(20000 + paper), title: query + " follow-up" }] };
  } else {
    const first = i % 3 === 2;
    tool = first ? "acquire_open_full_text" : "continue_open_full_text";
    const blockText = paragraphs[first ? 0 : 1]!;
    args = first ? { pmcid: identifier } : { document_handle: handle };
    data = availableOpenFullTextActionOutputSchema.parse({ status: "full_text_available", requested_pmcid: identifier,
      discovery_attempts: [{ route: "europe_pmc", result: "indexed", identifier }], source, blocks: [{
        block_id: `jats_${first ? "000001" : "000002"}_${sha(blockText).slice(0, 12)}`, text: blockText,
        segment_number: 1, segment_count: 1, kind: "paragraph", section_path: [first ? "Methods" : "Results"],
        source_block_text_sha256: sha(blockText),
      }], coverage_receipt: { document_handle: handle, source_content_sha256: source.content_sha256, source_block_count: 2,
        source_segment_count: 2, source_segments_retrieved_cumulative: first ? 1 : 2, exhausted: !first,
        method_audit_required: true, synthesis_lock: first ? "fail" : "pass" } });
  }
  const argsWithNote = { ...args, later_inputs: { research_note: note, ...(researchId ? { research_id: researchId } : {}) } };
  const result = { content: [{ type: "text", text: `${lane} step ${i}, ${tool}.` },
    { type: "text", text: JSON.stringify(data) }], structuredContent: data };
  return { receivedAt, tool, args: argsWithNote, result, data, session, note, query, paper, source };
}

// Independent of the server's result decorator: every ordinary input, original text and structured block must survive;
// the plain-answer receipt is deliberately omitted in this fixture, which has no fingerprint key.
type CompletedStep = ReturnType<typeof syntheticStep> & { notice: string; issuedId?: string };
function expectedResult(before: CompletedStep) {
  const storedData = before.tool === "manage_research_access" ? { ...before.data,
    research_receipt: { omitted: "youtube_input", kind: "youtube_receipt", reason: "fingerprint_key_unavailable" } } : before.data;
  const structuredContent = { ...storedData, research_record_guidance: before.notice,
    ...(before.issuedId ? { research_record_id: before.issuedId } : {}) };
  return { content: [before.result.content[0], { type: "text", text: before.notice },
    { type: "text", text: JSON.stringify(structuredContent) }], structuredContent };
}

async function checkCutoff(lanes: string[], atlas: Awaited<ReturnType<typeof fixture>>, cookie: string,
  capture: ResearchRecordCapture, accountKey: string, app: "chatgpt" | "claude" = "chatgpt") {
  const expected = new Map<string, CompletedStep[]>();
  const ids = new Map<string, string>();
  const route = app === "claude" ? "/mcp/claude" : "/mcp";
  for (const lane of lanes) expected.set(lane, []);
  // Start ten minutes before a UTC midnight that is still ahead of the preference change, even at 23:59.
  const day = 86_400_000;
  const start = Math.ceil((Date.now() + 11 * 60_000) / day) * day - 10 * 60_000;
  for (let i = 0; i < 40; i++) {
    if (app === "claude" && i === 20) {
      // Two new chats get only their own downloaded files. Neither Claude conversation provides a transport hint.
      ids.clear();
      const account = await atlas.get("/atlas/account", cookie);
      const links = [...account.body.matchAll(/href="(\/atlas\/account\/research-record\/[a-f0-9]{64})"/gu)].map(m => m[1]!);
      assert.equal(links.length, lanes.length);
      for (const link of links) {
        const file = await atlas.get(`${link}/download`, cookie);
        assert.equal(file.response.status, 200);
        const restored = reconstructResearchRecord(file.body);
        assert.equal(restored.steps.length, 20);
        const lane = lanes.find(name => restored.notes[1]?.text === noteFor(name, 1));
        assert.ok(lane && restored.researchId);
        ids.set(lane, restored.researchId);
      }
      assert.equal(new Set(ids.values()).size, lanes.length);
    }
    await Promise.all(lanes.map(async (lane, j) => {
      // The simultaneous Claude registrations have identical arguments, results and issue times, with no app hint.
      const s = i === 0 && app === "claude" ? syntheticStep("Identical registration", 0, start, accountKey) :
        syntheticStep(lane, i, start + (i * lanes.length + j) * 30_000, accountKey, app === "claude" ? ids.get(lane) : undefined);
      const notice = await capture.finished({ accountKey, app, route, outcome: "answered",
        receivedAt: s.receivedAt, tool: s.tool, arguments: s.args, result: s.result },
        app === "chatgpt" ? { "openai/session": s.session } : undefined, []);
      const message = typeof notice === "string" ? notice : notice?.message;
      assert.ok(message && message.includes("step was kept"), `could not save ${lane} call ${i}`);
      const issuedId = typeof notice === "object" ? notice.researchId : undefined;
      if (i === 0) {
        assert.ok(issuedId, "each recorded registration returns its continuation ID");
        ids.set(lane, issuedId);
      }
      expected.get(lane)!.push({ ...s, notice: message, ...(issuedId ? { issuedId } : {}) });
    }));
    if (i === 0 && app === "claude") {
      const [first, second] = [...expected.values()].map(calls => calls[0]!);
      assert.ok(first && second);
      assert.equal(first.receivedAt, second.receivedAt);
      assert.deepEqual(first.args, second.args, "identical questions, plain answers, claims and notes");
      assert.deepEqual(first.result, second.result, "including the byte-identical signed public receipt");
      assert.notEqual(first.issuedId, second.issuedId, "two registration calls at the same instant get separate continuation IDs");
    }
  }
  const registrations = [...expected.values()].map(calls => calls[0]!.data.research_receipt);
  assert.equal(new Set(registrations).size, app === "claude" ? 1 : lanes.length);
  const account = await atlas.get("/atlas/account", cookie);
  assert.equal(account.response.status, 200);
  const paths = [...account.body.matchAll(/href="(\/atlas\/account\/research-record\/[a-f0-9]{64})"/gu)].map(m => m[1]!);
  assert.equal(paths.length, lanes.length, "exactly one research per interrupted chat");
  assert.equal(account.body.includes("No exact research link"), false);
  const seen = new Set<string>();
  for (const path of paths) {
    const page = await atlas.get(path, cookie);
    assert.equal(page.response.status, 200);
    assert.ok(page.body.includes(`href="${path}/download"`), "signed-in person can find the download");
    const file = await atlas.get(`${path}/download`, cookie);
    assert.equal(file.response.status, 200);
    assert.match(file.response.headers.get("content-type") ?? "", /^text\/plain; charset=utf-8$/u);
    assert.match(file.body, /^AskRigor research record\n/u);
    assert.match(file.response.headers.get("content-disposition") ?? "", /attachment/u);
    // This is the only input to reconstruction. The independent fixture below is only the test oracle.
    const rebuilt = reconstructResearchRecord(file.body);
    const lane = lanes.find(name => rebuilt.notes[1]?.text === noteFor(name, 1));
    assert.ok(lane && !seen.has(lane), "the download identifies exactly one expected chat");
    seen.add(lane);
    const calls = expected.get(lane)!;
    assert.equal(rebuilt.question, question);
    assert.equal(rebuilt.steps.length, 40);
    assert.equal(rebuilt.researchId, calls[0]!.issuedId);
    assert.equal(new Set(rebuilt.steps.map(step => step.id)).size, 40);
    assert.deepEqual(rebuilt.cutStepIds, []);
    assert.deepEqual(rebuilt.notes.map(note => note.text), calls.map(call => call.note));
    assert.deepEqual(rebuilt.notes.map(note => note.stepId), rebuilt.steps.map(step => step.id));
    assert.equal(rebuilt.lastDraft?.text, draftFor(lane));
    assert.equal(rebuilt.lastDraft?.stepId, rebuilt.steps[39]!.id);
    for (const [i, step] of rebuilt.steps.entries()) {
      const before = calls[i]!;
      assert.equal(step.tool, before.tool);
      assert.equal(Date.parse(step.receivedAt), Date.parse(before.receivedAt));
      assert.equal(step.cut, false);
      assert.deepEqual(step.arguments, before.args);
      assert.deepEqual(step.result, expectedResult(before));
    }
    const searches = calls.filter(s => s.tool === "search_pubmed");
    assert.deepEqual(rebuilt.searches.map(s => [s.query, s.found, s.returned]),
      searches.map(s => [s.query, 160 + s.paper, 2]));
    assert.deepEqual(rebuilt.searches.map(s => Date.parse(s.date)), searches.map(s => Date.parse(s.receivedAt)));
    assert.equal(new Set(searches.map(s => s.receivedAt.slice(0, 10))).size, 2, "both UTC days are represented");
    const reads = calls.filter(s => s.tool.endsWith("open_full_text"));
    assert.deepEqual(rebuilt.sources.map(s => s.source), reads.map(s => s.source));
    assert.deepEqual(rebuilt.sources.map(s => s.read), reads.map(expectedResult));
    assert.equal(rebuilt.steps.some(s => s.tool === "finalize_research"), false);
    process.stdout.write(JSON.stringify({ interrupted_research_reconstructed: { simultaneous_chats: lanes.length, lane,
      app, conversation_hints: app === "chatgpt" ? 40 : 0, resumed_from_attachment: app === "claude",
      identical_public_registration_receipts: app === "claude",
      calls: rebuilt.steps.length, searches_with_dates_and_counts: searches.length, source_reads: reads.length,
      notes: rebuilt.notes.length, last_draft: "recovered", cut_steps: rebuilt.cutStepIds.length, final_checks: 0 } }) + "\n");
  }
  assert.equal(seen.size, lanes.length);
}

/** SQL membership plus the signed-in export: a later final adds a home for the source, without taking the first away. */
async function verifyReusedSource(atlas: Awaited<ReturnType<typeof fixture>>, cookie: string,
  store: PostgresResearchRecordStore, key: string) {
  const conversationDigest = sha("one synthetic chat");
  const first = sha("first registration"), second = sha("second registration"), paper = sha("source receipt");
  const time = Date.now() + 1000;
  const append = async (number: number, tool: string, args: object, result: object, grouping: ResearchRecordGrouping) =>
    assert.equal(await store.append({ accountKey: key, callId: `shared-source-${number}`, app: "chatgpt",
      route: "/mcp", tool, arguments: args, result, outcome: "answered", receivedAt: new Date(time + number).toISOString(),
      grouping: { ...grouping, conversationDigest } }, false), true);
  const register = (n: number, receipt: string, title: string) => append(n, "manage_research_access",
    { action: "register_plain_answer", plainAnswer: { researchTarget: title } }, { ok: true },
    { receipts: [receipt], registration: receipt, question: title });

  await register(0, first, "First synthetic question");
  await append(1, "acquire_open_full_text", { pmcid: "PMC9811" },
    { content: [{ type: "text", text: "Synthetic source passage" }] }, { receipts: [paper] });
  const [r0] = (await store.list(key)).groups;
  assert.ok(r0 && r0.question === "First synthetic question");
  const original = await store.steps(key, r0.id);
  assert.deepEqual(original.map(row => row.tool), ["manage_research_access", "acquire_open_full_text"]);
  const download = async (group: string) => {
    const file = await atlas.get(`/atlas/account/research-record/${group}/download`, cookie);
    assert.equal(file.response.status, 200);
    return reconstructResearchRecord(file.body).steps;
  };
  await register(2, second, "Second synthetic question");
  await append(3, "finalize_research", { receipts: [second, paper] }, { status: "passed" },
    { registration: second, finalized: true, verifiedReceipts: [second, paper] });
  const r1 = (await store.list(key)).groups.find(row => row.question === "Second synthetic question");
  assert.ok(r1 && r1.finalized);
  assert.deepEqual(await store.steps(key, r0.id), original);
  assert.deepEqual(await download(r0.id), original, "final verification leaves the first download complete");
  const secondFile = await download(r1.id);
  assert.deepEqual(secondFile.find(row => row.tool === "acquire_open_full_text"), original[1]);
  assert.equal(await store.deleteConfirmed(key, r1.id, [{ id: r1.id, stepCount: r1.stepCount }]), true);
  assert.deepEqual(await store.steps(key, r0.id), original);
  assert.deepEqual(await download(r0.id), original, "deleting the later research leaves the first download complete");
}

/** The fake identity tenant stays on loopback. Production capture, the restricted PostgreSQL login, Atlas session,
 * grouping, streamed HTTP response and offline reader are exercised together. All content is invented here. */
export async function verifyReconstruction(admin: Pool, schema: string, store: PostgresResearchRecordStore) {
  const atlas = await fixture({ researchRecord: {
    isDevAccount: () => false, enabled: key => store.preference(key, false), setPreference: store.setPreference.bind(store),
    list: store.list.bind(store), ungroupedTimelineIds: store.ungroupedTimelineIds.bind(store), steps: store.steps.bind(store), stepsById: store.stepsById.bind(store),
    exportIds: store.exportIds.bind(store), deleteConfirmed: store.deleteConfirmed.bind(store),
  } });
  const key = researchAccountKeyForSubject(atlas.settings.identitySecret, SUBJECT);
  try {
    await admin.query(`INSERT INTO ${schema}.research_use_accounts
      (account_key,status,mode,activated_at,created_at,updated_at) VALUES ($1,'ACTIVE','PAID_PRIVATE',now(),now(),now())`, [key]);
    assert.equal(await store.setPreference(key, true), true);
    const cookie = await atlas.signIn();
    const capture = new ResearchRecordCapture(store, { env: { ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: "synthetic-hint-hmac-only", ASKRIGOR_FINALIZATION_SIGNING_SECRET: signing } });
    await checkCutoff(["East"], atlas, cookie, capture, key);
    await store.deleteAll(key);
    await checkCutoff(["East", "West"], atlas, cookie, capture, key);
    await store.deleteAll(key);
    await verifyReusedSource(atlas, cookie, store, key);
    await store.deleteAll(key);
    await checkCutoff(["East", "West"], atlas, cookie, capture, key, "claude");
  } finally {
    await closeAtlasServers();
    await admin.query(`DELETE FROM ${schema}.research_use_accounts WHERE account_key=$1`, [key]);
  }
}
