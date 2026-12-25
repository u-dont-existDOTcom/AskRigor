/** Fixed, invented page inputs for the 24 Dec reader-layout refresh. No listener or provider transport. The same
 * file is runnable against exact release-build 4f76a6b2 (which ignores readerPages) and the draft. Hash raw response bytes. */
import { createHash } from "node:crypto";
import { Readable, Writable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  InMemoryAtlasPageSource, InMemoryAtlasPersonClaims, InMemoryAtlasParticipation, InMemoryAtlasPlacements, InMemoryAtlasReports,
  researchAccountKeyForSubject, type PublicDossierCopy, type PublicDossierPageSource,
  type ResearchRecordGroup, type ResearchRecordStep,
} from "@askrigor/evidence-repository";
import { AtlasChangeSignal } from "../../apps/research-mcp/src/atlas/change-signal.js";
import { loadAtlasFinding } from "../../apps/research-mcp/src/atlas/page-data.js";
import { personDigestOf, personEvidenceKey, personSentencesOf } from "../../apps/research-mcp/src/atlas/person-claims.js";
import { AtlasKeptReview } from "../../apps/research-mcp/src/atlas/kept-review.js";
import { PublicUserCounts } from "../../apps/research-mcp/src/atlas/user-counts.js";
import { HEALTH } from "../../apps/research-mcp/src/atlas/health-tree.js";
import { createAtlasPagesHandler, type AtlasPagesHandler, type CreateAtlasPagesHandlerOptions } from "../../apps/research-mcp/src/atlas/pages-http.js";
import { ATLAS_SESSION_COOKIE, newSession, participantKeyFor, sealSession } from "../../apps/research-mcp/src/atlas/participation.js";
import { type AtlasResearchRecord } from "../../apps/research-mcp/src/atlas/research-record-pages.js";
import { bytes, publications, SUBJECT, OWNER } from "./atlas-participation-fixture.js";
import { VELMOR_TOPIC } from "./atlas-scenario.js";

const at = "2026-11-19T09:00:00.000Z";
const now = () => Date.parse(at);
const group = "a".repeat(64);
const digest = (text: Buffer) => createHash("sha256").update(text).digest("hex");
const origin = "https://askrigor.example";

async function dispatch(handler: AtlasPagesHandler, path: string, cookie?: string) {
  const request = Object.assign(Readable.from([]), { method: "GET", url: path,
    headers: { host: "askrigor.example", ...(cookie ? { cookie } : {}) }, socket: { remoteAddress: "192.0.2.1" } });
  const chunks: Buffer[] = [];
  let status = 0;
  const response = Object.assign(new Writable({ write(chunk, _encoding, callback) {
    chunks.push(Buffer.from(chunk)); callback();
  } }), { headersSent: false, setHeader() {}, writeHead(code: number) { status = code; this.headersSent = true; } });
  if (!await handler.dispatch(request as unknown as IncomingMessage, response as unknown as ServerResponse,
    { pathname: new URL(path, origin).pathname, clientIp: "192.0.2.1" })) throw new Error(`not dispatched ${path}`);
  const body = Buffer.concat(chunks);
  return { status, bytes: body.length, sha256: digest(body), body: body.toString("utf8") };
}

function dossierSource(): PublicDossierPageSource {
  const payload = {
    schema: "askrigor.public-dossier.v1", question: "Does invented zentarine change Velmor syndrome?",
    topic: { key: VELMOR_TOPIC.key, name: VELMOR_TOPIC.label, other_names: [], related: [] }, forms: ["zentarine"],
    searches: [{ id: "q1", database: "PubMed", query: "invented zentarine", records_found: 2 }],
    studies: [{ id: "s1", identifiers: [{ scheme: "pmid", value: "12345678" }], kind: "human_trial",
      form: "zentarine", participants: 40, read: "abstract", decision: "used" }],
    results: [{ id: "r1", study: "s1", outcome: "Invented tremor score", direction: "helps", certainty: "low",
      figure: { kind: "counts", option_events: 10, option_total: 20, comparator_events: 5, comparator_total: 20 } }],
    findings: [{ id: "f1", claim: "In an invented study, ten people improved against five.", certainty: "low", kind: "helps",
      applies_to: "Invented participants", form: "zentarine", rests_on: ["r1"], what_would_change_it: "A larger invented trial.",
      importance: "important", hard_to_find: false }], coverage: {}, open_trails: [], value: { judged_by: "researching_ai" },
    checked: { on: at, askrigor_version: "0.1.0", receipts_checked: 1, checks: ["receipts"], not_checked: [], privacy_reading: true },
  };
  // A second page of dossiers plus a dossier-only topic; all numbers and contents invented.
  const copies: PublicDossierCopy[] = Array.from({ length: 22 }, (_, i) => {
    const separate = i === 21;
    const copy = separate ? { ...payload, topic: { ...payload.topic, key: "invented-dossier-only", name: "Invented dossier-only topic" } } : payload;
    return { publicNumber: `D-${1001 + i}`, versionNumber: 1, topicKey: copy.topic.key, relatedTopicKeys: [], payload: copy,
      payloadSha256: digest(Buffer.from(JSON.stringify(copy))), accepted: true, shownAt: at, conflictsWith: [], conflictFindings: [] };
  });
  return {
    async listShown(q) { return copies.filter(c => (!q.topicKeys || q.topicKeys.includes(c.topicKey)) &&
      (!q.publicNumbers || q.publicNumbers.includes(c.publicNumber)) && !q.conflictsWith).slice(q.offset ?? 0, (q.offset ?? 0) + q.limit); },
    async listTopics(q) { return [{ topicKey: "invented-dossier-only", name: "Invented dossier-only topic", findings: 1, dossiers: 1 },
      { topicKey: VELMOR_TOPIC.key, name: VELMOR_TOPIC.label, findings: 21, dossiers: 21 }].filter(t =>
        (!q.keys || q.keys.includes(t.topicKey)) && (!q.exclude || !q.exclude.includes(t.topicKey)) &&
        (!q.after || t.name.toLowerCase() > q.after.label.toLowerCase())).slice(0, q.limit); },
    async history(numbers) { return copies.filter(c => numbers.includes(c.publicNumber)).map(c => ({ publicNumber: c.publicNumber,
      versionNumber: 1, state: "shown", accepted: true, decidedAt: at, revised: false })); },
    async generation() { return "fixture-generation"; },
  };
}

export async function atlasReaderRefreshScenario(readerPages = false, newRoutes = false) {
  const published = await publications();
  const placements = new InMemoryAtlasPlacements();
  const reports = new InMemoryAtlasReports(placements);
  const store = new InMemoryAtlasParticipation(published);
  const settings = { publicOrigin: origin, sessionKey: bytes(7), participantSecret: bytes(9), identitySecret: bytes(11) };
  const account = researchAccountKeyForSubject(settings.identitySecret, SUBJECT);
  const participant = participantKeyFor(settings, SUBJECT);
  const ownerKey = participantKeyFor(settings, OWNER);
  const cookieOf = (subject: string) => `${ATLAS_SESSION_COOKIE}=${sealSession(settings, {
    ...newSession(participantKeyFor(settings, subject), new Date(at), researchAccountKeyForSubject(settings.identitySecret, subject)),
    sessionId: "a".repeat(22),
  })}`;
  const report = await reports.submitReport(participant, "form", { problem: "Invented irritation", tried: "Invented cream",
    whatHappened: "The invented irritation eased." }, at);
  await reports.decideReport({ publicId: report, verdict: "publish", aiWarning: null, reason: null, research: null,
    categoryKey: "health", subcategoryKey: "sleep", at });
  await placements.setPlacements([{ itemNumber: "P-1001", categoryKey: "health", subcategoryKey: "sleep" }], at);
  const records: ResearchRecordGroup[] = [{ id: group, day: at.slice(0, 10), question: "Invented research question?", app: "chatgpt",
    stepCount: 1, finalized: true, findingsSaved: true }, { id: "ungrouped", day: at.slice(0, 10), question: null,
    app: "chatgpt", stepCount: 1, finalized: false, findingsSaved: false }];
  const row = (id: string): ResearchRecordStep => ({ id, receivedAt: at, app: "chatgpt", route: "/mcp", outcome: "answered",
    tool: "search_pubmed", arguments: { query: "Invented question" }, result: { content: [{ type: "text", text: "Invented result" }] }, cut: false });
  const rows = [row("1"), row("2")];
  const researchRecord: AtlasResearchRecord = {
    geminiFinalCheckMode: "off", isDevAccount: () => false, enabled: async () => true, setPreference: async () => false,
    async list(key) { return { groups: key === account ? records : [], notices: [] }; },
    async steps(key, id) { return key === account ? (id === group ? [rows[0]!] : [rows[1]!]) : []; },
    async exportIds(key,id) { return key === account ? id === "all" ? ["1","2"] : id === group ? ["1"] : ["2"] : []; },
    async stepsById(key, ids) { return key === account ? rows.filter(r => ids.includes(r.id)) : []; },
    async ungroupedTimelineIds(key, options) { return key === account ? (options?.allSteps ? rows : [rows[1]!]).map(r => ({ id:r.id, registrationDivider:false })) : []; },
    deleteConfirmed: async () => false,
  };
  const source = new InMemoryAtlasPageSource({ publications: published, placements, reports, participation: store });
  const handler = createAtlasPagesHandler({ enabled: true, source, now, signal: new AtlasChangeSignal(), readerPages,
    publicOrigin: origin, researchRequests: true, dossiers: dossierSource(),
    userCounts: new PublicUserCounts({ mode: "on", ownerAccountKeys: [group], devAccountReferences: [], now,
      source: { counts: async () => ({ accounts: 42, usedLast7Days: 23 }) } }),
    rateLimiter: { size: 0, consume: () => true }, participation: { settings, store, reports, researchRecord,
      signIn: { issuerUrl: new URL("https://example.invalid/"), clientId: "synthetic", clientSecret: "synthetic",
        jwks: async () => { throw Error("NO_LIVE_SIGNIN"); }, fetch: async () => { throw Error("NO_LIVE_SIGNIN"); } },
      owner: { participantKeys: new Set([ownerKey]) },
    } } as CreateAtlasPagesHandlerOptions & { readerPages?: boolean });
  const paths = ["/atlas", "/atlas/atlas.css", "/atlas/changes", "/atlas/findings", "/atlas/findings?before=P-1003",
    "/atlas/challenges", "/atlas/topics", "/atlas/topics?after=invented-dossier-only&after_label=Invented+dossier-only+topic",
    "/atlas/health", ...HEALTH.subcategories.map(({ key }) => `/atlas/health/${key}`), "/atlas/map", "/atlas/comment-maps",
    "/atlas/research-requests", "/atlas/search", "/atlas/search?q=zentarine", "/atlas/search?q=not-found", "/atlas/sitemap.xml",
    "/atlas/users", "/atlas/users.svg", `/atlas/topics/${VELMOR_TOPIC.key}`, `/atlas/topics/${VELMOR_TOPIC.key}?page=2`,
    "/atlas/topics/invented-dossier-only", "/atlas/findings/P-1001", "/atlas/findings/P-1002", "/atlas/findings/P-1003",
    "/atlas/dossiers/D-1001", "/atlas/dossiers/D-1022", `/atlas/reports/${report}`, "/atlas/share",
    "/atlas/account", "/atlas/account/comments", "/atlas/account/reports", "/atlas/account/private",
    `/atlas/account/research-record/${group}`, "/atlas/auth/callback", "/atlas/findings/P-1001/person",
    "/atlas/findings/P-9999", "/atlas/dossiers/D-9999", "/atlas/does-not-exist"];
  if (newRoutes) paths.push("/atlas/society-and-history", ...["cancer", "vaccines", "lungs-breathing-and-allergies", "medicines",
    "herbs-and-plants", "food-and-diet", "practices-and-therapies", "tests-and-screening"].map(key => `/atlas/health/${key}`));
  const signedPaths = ["/atlas/account", "/atlas/account/comments", "/atlas/account/reports", "/atlas/share",
    "/atlas/findings/P-1001", `/atlas/reports/${report}`, `/atlas/account/research-record/${group}`,
    "/atlas/account/research-record/ungrouped", `/atlas/account/research-record/${group}/download`,
    "/atlas/account/research-record/all/download", "/atlas/account/research-record/ungrouped/download"];
  const result: Record<string, Awaited<ReturnType<typeof dispatch>>> = {};
  for (const path of paths) result[`public ${path}`] = await dispatch(handler, path);
  for (const path of signedPaths) result[`signed-in ${path}`] = await dispatch(handler, path, cookieOf(SUBJECT));
  result["owner /atlas/account/private"] = await dispatch(handler, "/atlas/account/private", cookieOf(OWNER));
  const personStore = new InMemoryAtlasPersonClaims();
  const markedPublications = await publications();
  await new AtlasKeptReview({ publications: markedPublications, now: () => new Date("2026-11-05T09:00:00.000Z") })
    .run({ action: "show_on_pages", items: ["P-1001"], shown_by: "owner" } as Parameters<AtlasKeptReview["run"]>[0]);
  const plain = await loadAtlasFinding(new InMemoryAtlasPageSource({ publications: markedPublications }), "P-1001");
  if (plain === undefined) throw new Error("Missing invented person-mark fixture");
  const finding = plain.finding;
  await personStore.saveReading({ publicationNumber: "P-1001", digest: personDigestOf(finding), model: "fixture", at,
    sentences: personSentencesOf(finding).map(({ key }) => ({ key, evidence: personEvidenceKey(finding), label: "none",
      kind: null, origin: null, backing: null, support: "none", everyClaimSupported: false, favourable: false,
      privateIndividual: false, repeats: null, foldedNames: [] })) });
  const marked = createAtlasPagesHandler({ enabled: true, now, readerPages, signal: new AtlasChangeSignal(),
    source: new InMemoryAtlasPageSource({ publications: markedPublications, personClaims: { since: at, store: personStore } }),
    personClaims: { store: personStore }, rateLimiter: { size: 0, consume: () => true },
  } as CreateAtlasPagesHandlerOptions & { readerPages?: boolean });
  for (const path of ["/atlas/findings/P-1001", "/atlas/findings/P-1001/person"])
    result[`person mark ${path}`] = await dispatch(marked, path);
  return result;
}

export function rawPageDigests(result: Awaited<ReturnType<typeof atlasReaderRefreshScenario>>) {
  return Object.fromEntries(Object.entries(result).map(([path, { status, bytes, sha256 }]) => [path, { status, bytes, sha256 }]));
}
