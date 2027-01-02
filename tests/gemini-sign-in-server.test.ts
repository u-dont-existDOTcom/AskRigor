import { checkDelivery } from "./helpers/w140-delivery.js";
import { withoutGuidanceField, withoutDeliveryGuidance } from "../apps/research-mcp/src/tool-result.js";
import { createHash } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { okEnvelope } from "@askrigor/contracts";
import { loadProtocolSectionSnapshot, protocolTextPage } from "@askrigor/protocol";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  InMemoryResearchContributorAccessStore,
  DEFAULT_ANSWER_PREFERENCES,
  InMemoryTermsPageAnswerStore,
  ResearchContributorAccessService,
  type ResearchCallRecordStore,
  type ResearchErrorLogStore,
  type ResearchRecordStore,
  type ResearchRecordEntry,
} from "@askrigor/evidence-repository";
import { fetchPubmedRecord, searchOpenAlex, searchPubmed } from "@askrigor/sources";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWK } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CHECK_FIT_GUIDANCE } from "../apps/research-mcp/src/final-check-messages.js";
import { FULL_PROTOCOL_GEMINI } from "../apps/research-mcp/src/full-protocol.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import type { GeminiSignIn } from "../apps/research-mcp/src/gemini-sign-in/index.js";
import { digestCanonicalJson } from "../apps/research-mcp/src/lessons/incident-contracts.js";
import * as lessonRuntime from "../apps/research-mcp/src/lessons/runtime.js";
import {
  countGeminiLinks,
  disconnectGeminiLinks,
} from "../apps/research-mcp/src/gemini-sign-in/resource.js";
import { submitConnectorLessonCandidate } from "../apps/research-mcp/src/lessons/runtime.js";
import {
  RESEARCH_USE_SCOPE,
  createJwtOAuthResourceServer,
} from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { GEMINI_RUN_ROUTE, openGeminiRun, verifyGeminiResult } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { waitForPendingCallRecords } from "../apps/research-mcp/src/tool-result.js";
import { auditYoutubeCommunity } from "../apps/research-mcp/src/youtube-community-audit.js";
import { auditYoutubeVideoCommunity } from "../apps/research-mcp/src/youtube-video-community-audit.js";
import { matchTargetedComments, VIDEO_PEOPLE_GUIDANCE, TARGETED_GUIDANCE } from "../apps/research-mcp/src/youtube-targeted-comments.js";
import { lessonDiagnostics } from "./fixtures/lesson-diagnostics.js";
import { clientViewBytes } from "./helpers/text-payload.js";
import {
  Browser,
  GOOGLE_REDIRECT,
  PERSON,
  clientAssertion,
  linkToCode,
  startGeminiFixture,
  tokenRequest,
  type GeminiFixture,
} from "./helpers/gemini-sign-in-fixture.js";

vi.mock("../apps/research-mcp/src/lessons/runtime.js", { spy: true });
vi.mock("@askrigor/sources", { spy: true });
vi.mock("../apps/research-mcp/src/youtube-community-audit.js", { spy: true });
vi.mock("../apps/research-mcp/src/youtube-video-community-audit.js", { spy: true });

// /mcp/gemini with AskRigor's own authorization server (owner answer 386b): Gemini's tokens work there and only there,
// a refused token gets a transport 401 naming the Gemini resource metadata, /mcp and /mcp/claude are unchanged.
const primaryResource = new URL("https://mcp.askrigor.com/mcp");
const claudeResource = new URL("https://mcp.askrigor.com/mcp/claude");
const issuerUrl = new URL("https://identity.askrigor.example/");
const GEMINI_METADATA = "https://mcp.askrigor.com/.well-known/oauth-protected-resource/mcp/gemini";
const clients: Client[] = [];
const servers: HttpServer[] = [];
const fixtures: GeminiFixture[] = [];
/** The token checks /mcp/gemini reported to the step log, in order (state, then MCP method). */
const resourceChecks: string[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close().catch(() => undefined)));
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.close()));
  resourceChecks.length = 0;
  vi.unstubAllEnvs();
  vi.mocked(searchPubmed).mockReset();
  vi.mocked(fetchPubmedRecord).mockReset();
  vi.mocked(searchOpenAlex).mockReset();
  vi.mocked(auditYoutubeCommunity).mockReset();
  vi.mocked(auditYoutubeVideoCommunity).mockReset();
  vi.mocked(submitConnectorLessonCandidate).mockReset();
});

async function start(options: { gemini: boolean; notice?: boolean; callRecord?: ResearchCallRecordStore; errorLog?: ResearchErrorLogStore; researchRecord?: ResearchRecordStore }) {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "gemini-server-test" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const signAuth0 = (claims: Record<string, unknown>) => new SignJWT({
    iss: issuerUrl.href, aud: primaryResource.href, exp: Math.floor(Date.now() / 1_000) + 300,
    client_id: "chatgpt-client", scope: RESEARCH_USE_SCOPE, sub: PERSON, ...claims,
  }).setProtectedHeader({ alg: "RS256", kid: jwk.kid }).sign(privateKey);
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: Buffer.alloc(32, 7),
  });
  // The free-use notice before Allow (owner answer 419a), on the server's own research accounts.
  const fixture = await startGeminiFixture(options.notice === true
    ? { notice: { access: service, answers: new InMemoryTermsPageAnswerStore() } }
    : {});
  fixtures.push(fixture);
  const geminiSignIn: GeminiSignIn = {
    server: fixture.server,
    routes: fixture.routes,
    links: {
      count: (subject) => countGeminiLinks(fixture.server, subject),
      disconnect: (subject) => disconnectGeminiLinks(fixture.server, subject),
    },
    noteResourceCheck: (signIn, body) => {
      resourceChecks.push(`${signIn?.state ?? "none"} ${(body as { method?: string } | undefined)?.method ?? "none"}`);
    },
    stop: () => undefined,
  };
  const server = createAskRigorHttpServer({
    publicServerEnabled: true,
    oauthResourceServer: createJwtOAuthResourceServer({
      resourceUrl: primaryResource, issuerUrl, jwks, allowedClientIds: ["chatgpt-client"], reviewerSubjects: ["owner"],
    }),
    claudeOAuthResourceServer: createJwtOAuthResourceServer({
      resourceUrl: claudeResource, issuerUrl, jwks, allowedClientIds: ["claude-client"], reviewerSubjects: ["owner"],
    }),
    geminiSignIn: options.gemini ? geminiSignIn : null,
    researchContributorAccessService: service,
    ...(options.researchRecord && { researchRecord: options.researchRecord }),
    ...(options.callRecord === undefined ? {} : { researchCallRecord: options.callRecord }),
    ...(options.errorLog === undefined ? {} : { researchErrorLog: options.errorLog }),
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  return { base, fixture, signAuth0, service };
}

async function geminiToken(fixture: GeminiFixture, notice?: "accept" | "decline"): Promise<string> {
  const { code, verifier } = await linkToCode(fixture, new Browser(fixture.baseUrl), notice === undefined ? {} : { notice });
  const response = await tokenRequest(fixture, {
    grant_type: "authorization_code", code, redirect_uri: GOOGLE_REDIRECT, code_verifier: verifier,
    client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: await clientAssertion(fixture),
  });
  return (await response.json() as { access_token: string }).access_token;
}

async function connect(base: URL, path: string, bearer?: string) {
  const client = new Client({ name: "gemini-sign-in-test", version: "1.0.0" });
  clients.push(client);
  await client.connect(new StreamableHTTPClientTransport(
    new URL(path, base),
    bearer === undefined ? undefined : { requestInit: { headers: { authorization: `Bearer ${bearer}` } } },
  ));
  return client;
}

const initialize = (bearer?: string) => ({
  method: "POST",
  headers: {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    ...(bearer === undefined ? {} : { authorization: `Bearer ${bearer}` }),
  },
  body: JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } },
  }),
});

const text = (result: unknown) => JSON.stringify((result as { content: unknown }).content);

async function geminiWireResult(base: URL, method: "tools/list" | "tools/call", bearer?: string, params?: object) {
  const response = await fetch(new URL("/mcp/gemini", base), {
    ...initialize(bearer), body: JSON.stringify({ jsonrpc: "2.0", id: 2, method, params }),
  });
  expect(response.status).toBe(200);
  const wire = (await response.text()).split("\n").find((line) => line.startsWith("data: "))?.slice(6);
  expect(wire).toBeDefined();
  return wire!;
}

// The legacy HTTP fixtures below have no key sources and never pass the check. Only the exact, reviewed
// additions to their guidance differ between current main (17cde875), the funding PR (2df9c07f94b4), and
// this integration. Assert the two independent parent wire digests without discarding any structured data,
// provider result, error, or other text. The funding clause is a frozen literal from the funding PR, not an
// imported mutable runtime constant: an unintended edit to that clause must fail this check.
const FUNDING_GUIDANCE_631 =
  "On the first finalize_research call give the key_sources list in " +
  "later_inputs.key_sources, with each source's read_depth and funding: interested_party, lesser_tie, " +
  "no_stake_found, funder_stake_unclear, paper_doesnt_say, not_checked. Use paper_doesnt_say or no_stake_found " +
  "only with a full read, and include funding_quote with the paper's exact words when available. " +
  "Declare a known interested party or lesser tie even if another funder's stake is unclear. " +
  "Use funder_stake_unclear only when a named funder's link to the question is unresolved and no other tie determines " +
  "the study's classification. State the unresolved link beside the source in either case.";

const W263_FUNDING_GUIDANCE = FUNDING_GUIDANCE_631.replace("with each source's read_depth and funding:",
  "with read_depth and each key study's funding:") +
  " A forum thread already read here needs no funding declaration." +
  " A re-analysis or pooled review does not change who had a stake in the underlying studies. For each recommendation " +
  "or main conclusion that rests on a key study give later_inputs.funding_recommendations with {recommendation: short label in the answer's " +
  "language, sources: supporting key_sources ids, against_interest: ids from sources whose results go against their " +
  "backers' stake, independent_search: found, none_found or not_searched, registry_count: not_counted or " +
  "{registry: ctgov, search_query: exact query, party, found, with_results, ended_without_results, set_aside}}. " +
  "Count ended_without_results only for trials ended over two years ago with neither posted results nor a paper. " +
  "Pass the registry search receipt in receipts. Give an empty list if none does. " +
  "Funding quote notes and evidence limits need no further call.";

function replaceOneWireText(wire: string, before: string, after: string): string {
  // Operate on the exact raw SSE JSON bytes, including JSON escaping; do not reserialize the envelope.
  const encoded = (text: string) => JSON.stringify(text).slice(1, -1);
  const fragment = encoded(before);
  expect(wire.split(fragment), before).toHaveLength(2);
  return wire.replace(fragment, () => encoded(after));
}

// Keep the raw parent digest comparison; the only removed JSON fragment is W140's
// delivery-only array. Independently require complete directions and valid result field references.
function canonicalWire(wire: string): string {
  const result = JSON.parse(wire).result;
  const added = result.structuredContent?.ai_guidance as string[] | undefined;
  checkDelivery(result);
  if (!added) return wire;
  const fragment = ',"ai_guidance":' + JSON.stringify(added);
  expect(wire.split(fragment)).toHaveLength(2);
  return wire.replace(fragment, "");
}
// W243 adds exactly one missing-tool direction to this legacy reply when its actual
// advertised catalog lacks one of the named tools. Reverse that one fragment
// before the original historical digests, not any other bytes or declarations.
function rewindW243Notice(wire: string, served: ReadonlySet<string>): string {
  const known = new Set(RESEARCH_OPERATIONS.map(({ name }) => name));
  const result = JSON.parse(wire).result;
  const strings = (value: unknown): string[] => typeof value === "string" ? [value]
    : value !== null && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
  const missing = [...new Set(strings(result).flatMap(value => value.match(/[A-Za-z0-9_]+/gu) ?? [])
    .filter(name => known.has(name) && !served.has(name)))].sort();
  if (!missing.length) return wire;
  const notice = "Missing AskRigor tools in this app: " + missing.join(", ") +
    ". Steps using them cannot be done here; say in the answer what was not checked.";
  return replaceOneWireText(wire, "\n" + notice, "");
}

function expectLegacyFundingWire(wire: string, mainDigest: string, fundingDigest: string,
  served: ReadonlySet<string>, mode?: string): void {
  wire = rewindW243Notice(canonicalWire(wire), served);
  // W239 is a wording-only change to the runtime description; both parents
  // retain their original exact digests after reversing this one fragment.
  wire = replaceOneWireText(wire,
    "In apps that show AskRigor's panel, it shows every limit beneath a passing",
    "The panel shows every limit beneath a passing");
  wire = replaceOneWireText(wire, W263_FUNDING_GUIDANCE, FUNDING_GUIDANCE_631);
  // W263 explicitly scopes the optional source-line instruction; compare the remaining bytes to both parents.
  wire = replaceOneWireText(wire, "A key claim that rests on a key study can carry a source line:", "A key claim can carry a source line:");
  let mainWire = replaceOneWireText(wire, "Only seven checks can return", "Only six checks can return");
  mainWire = replaceOneWireText(mainWire, "the seven blocking checks", "the six blocking checks");
  mainWire = replaceOneWireText(mainWire,
    "The seven checks that can stop an answer still apply.", "The six checks that can stop an answer still apply.");
  mainWire = replaceOneWireText(mainWire,
    `); and key-study funding. ${FUNDING_GUIDANCE_631} All other diagnostics`, "). All other diagnostics");
  expect(createHash("sha256").update(mainWire).digest("hex"), mode).toBe(mainDigest);

  // The funding parent did not yet have W55's unseen-source clause or W36's check-fit line. No other
  // wording is removed: the funding guidance stays byte-for-byte as approved in that parent.
  let fundingWire = replaceOneWireText(wire,
    'given in later_inputs.source_reading, and, marked "unseen by AskRigor", the same for each link or source marker AskRigor has no record of;',
    "given in later_inputs.source_reading;");
  fundingWire = replaceOneWireText(fundingWire, `\n${CHECK_FIT_GUIDANCE}`, "");
  fundingWire = replaceOneWireText(fundingWire, "); and key-study funding.", "); and each key source declares who paid.");
  expect(createHash("sha256").update(fundingWire).digest("hex"), mode).toBe(fundingDigest);
}

describe("Gemini's sign-in on the HTTP server", () => {
  it("keeps a voluntarily supplied note on a signed-in Gemini call", async () => {
    const entries: ResearchRecordEntry[] = [];
    const researchRecord: ResearchRecordStore = {
      async preference() { return true; },
      async append(entry) { entries.push(entry); return true; },
      setPreference: vi.fn(), noteFailure: vi.fn(), list: vi.fn(), steps: vi.fn(),
      ungroupedTimelineIds: vi.fn(), exportIds: vi.fn(), stepsById: vi.fn(),
      deleteConfirmed: vi.fn(), deleteGroup: vi.fn(), deleteAll: vi.fn(),
    };
    const { base, fixture } = await start({ gemini: true, notice: true, researchRecord });
    const token = await geminiToken(fixture, "accept");
    const note = "The synthetic source covers the first question.";
    const wire = await geminiWireResult(base, "tools/call", token, {
      name: "get_protocol_manifest", arguments: { protocol: "hrp", later_inputs: { research_note: note } },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ route: "/mcp/gemini", outcome: "answered",
      arguments: { later_inputs: { research_note: note } } });
    expect(wire).toContain("This step was kept in your research record with the AI's note.");
  });

  it("serves nothing new when it is off", async () => {
    const { base } = await start({ gemini: false });
    for (const path of ["/.well-known/oauth-protected-resource/mcp/gemini", "/oauth/gemini/auth",
      "/.well-known/oauth-authorization-server/oauth/gemini", "/oauth/gemini/.well-known/openid-configuration"]) {
      expect((await fetch(new URL(path, base))).status, path).toBe(404);
    }
  });

  it("publishes /mcp/gemini's resource metadata and the authorization server's metadata", async () => {
    const { base } = await start({ gemini: true });
    const resource = await fetch(new URL("/.well-known/oauth-protected-resource/mcp/gemini", base));
    expect(resource.status).toBe(200);
    expect((await resource.json() as { authorization_servers: string[] }).authorization_servers)
      .toEqual(["https://mcp.askrigor.com/oauth/gemini"]);
    const metadata = await fetch(new URL("/.well-known/oauth-authorization-server/oauth/gemini", base));
    expect((await metadata.json() as { issuer: string }).issuer).toBe("https://mcp.askrigor.com/oauth/gemini");
    // /mcp keeps Auth0.
    const primary = await fetch(new URL("/.well-known/oauth-protected-resource/mcp", base));
    expect((await primary.json() as { authorization_servers: string[] }).authorization_servers).toEqual([issuerUrl.href]);
  });

  it("keeps /mcp/gemini open without a token, and answers a refused token with a 401 naming Gemini's metadata", async () => {
    const { base } = await start({ gemini: true });
    expect((await fetch(new URL("/mcp/gemini", base), initialize())).status).toBe(200);
    for (const bearer of ["not-a-real-token-but-long-enough-0123456789abcdef", "a.b.c"]) {
      const response = await fetch(new URL("/mcp/gemini", base), initialize(bearer));
      expect(response.status, bearer).toBe(401);
      const challenge = response.headers.get("www-authenticate") ?? "";
      expect(challenge).toContain(`resource_metadata="${GEMINI_METADATA}"`);
      expect(challenge).toContain('scope="research:use"');
    }
    // Each call's token check reaches the step log (which writes only the calls that carried a token).
    expect(resourceChecks).toEqual(["absent initialize", "refused initialize", "refused initialize"]);
  });

  it("gives a Gemini token's person to the research tools on /mcp/gemini, with Gemini's own notice guidance", async () => {
    const { base, fixture } = await start({ gemini: true });
    const client = await connect(base, "/mcp/gemini", await geminiToken(fixture));
    const result = await client.callTool({ name: "search_pubmed", arguments: { query: "creatine" } });
    const shown = text(result);
    // The sign-in was accepted (no sign-in refusal) and reached the account check of this person's account.
    expect(shown).toContain("Choose free contributor mode");
    expect(shown).not.toContain("refused this call's sign-in");
    expect(shown).toContain("This connector can't show AskRigor's research notice");
    expect(shown).toContain("https://askrigor.com/add");
    expect(shown).not.toContain("Call manage_research_access");
  });

  // Owner answer 419a for Gemini (the owner, 27 Nov 2026: "gemini is still not working"): the notice on AskRigor's own
  // page during the link, since Gemini can't show it in its chat.
  it("lets a Gemini-only account accept the free-use notice during the link, after which research is ready on /mcp/gemini", async () => {
    const { base, fixture, service } = await start({ gemini: true, notice: true });
    const client = await connect(base, "/mcp/gemini", await geminiToken(fixture, "accept"));
    const manifest = await client.callTool({ name: "get_protocol_manifest", arguments: { protocol: "hrp" } });
    expect(manifest.structuredContent).toMatchObject({ connection: { sign_in: "accepted", research_access: "ready" } });
    const research = await client.callTool({ name: "load_protocol", arguments: { protocol: "hrp", section: "index" } });
    expect(research.isError).not.toBe(true);
    expect(await service.inspect(PERSON)).toMatchObject({ acceptance: { acceptedBy: "PERSON_SIGN_IN_PAGE", current: "accepted" } });
  });

  it("completes the link after Decline, and research stays refused with Gemini's guidance to connect again", async () => {
    const { base, fixture, service } = await start({ gemini: true, notice: true });
    const client = await connect(base, "/mcp/gemini", await geminiToken(fixture, "decline"));
    const refused = await client.callTool({ name: "load_protocol", arguments: { protocol: "hrp", section: "index" } });
    expect(refused.isError).toBe(true);
    const shown = text(refused);
    expect(shown).toContain("Choose free contributor mode");
    expect(shown).toContain("This connector can't show AskRigor's research notice. Tell the person to remove AskRigor " +
      "in Gemini's settings and add it again (AskRigor shows the notice when they sign in), or to open AskRigor once in " +
      "Claude or ChatGPT (https://askrigor.com/add), read the notice there and choose; then retry here.");
    expect(await service.inspect(PERSON)).toMatchObject({ status: "UNENROLLED" });
  });

  it("uses the shared lesson submission only after Gemini sign-in and research access", async () => {
    const receipt = { status: "submitted", retryable: false, candidate_id: "ARL-0042", occurrence_count: 1 } as const;
    const submit = vi.spyOn(lessonRuntime, "submitConnectorLessonCandidate").mockResolvedValue(receipt);
    const { base, fixture } = await start({ gemini: true, notice: true });
    const candidate = {
      category: "missing_sources",
      general_lesson: "When a search fails, AskRigor should explain which sources were unavailable.",
      expected_behavior: "Report the source access failure before drawing a conclusion from the search.",
      failure_reason: "The reply described a failed source search as an empty result.",
      synthetic_regression_example: "Invent an unavailable source and verify that the reply reports the access failure.",
      evidence_basis: "tool_receipt_conflict",
      consent_scope: "once",
      existing_rules: { none: "The example supplies no covering rule." },
      observed_behavior: "The source search returned an access error, which the tool reported as no results.",
      part_to_change: { kind: "tool", name: "search_pubmed" },
    };
    const report = (client: Client) => client.callTool({ name: "submit_lesson_candidate", arguments: candidate });

    try {
      const anonymous = await report(await connect(base, "/mcp/gemini"));
      expect(anonymous.isError).toBe(true);
      expect(JSON.stringify(anonymous)).toContain(GEMINI_METADATA);

      const declined = await report(await connect(base, "/mcp/gemini", await geminiToken(fixture, "decline")));
      expect(declined.isError).toBe(true);
      expect(text(declined)).toContain("Choose free contributor mode");
      expect(submit).not.toHaveBeenCalled();

      const accepted = await report(await connect(base, "/mcp/gemini", await geminiToken(fixture, "accept")));
      expect(accepted.isError).not.toBe(true);
      expect(withoutGuidanceField(accepted.structuredContent as Record<string, unknown>)).toEqual(receipt);
      expect(text(accepted)).toContain("Lesson saved for review");
      expect(submit).toHaveBeenCalledExactlyOnceWith(candidate, { detailedReports: false });
    } finally {
      submit.mockRestore();
    }
  });

  it("refuses a Gemini token on /mcp and /mcp/claude", async () => {
    const { base, fixture } = await start({ gemini: true });
    const token = await geminiToken(fixture);
    expect((await fetch(new URL("/mcp/claude", base), initialize(token))).status).toBe(401);
    const client = await connect(base, "/mcp", token);
    const shown = text(await client.callTool({ name: "search_pubmed", arguments: { query: "creatine" } }));
    expect(shown).toContain("refused this call's sign-in");
  });

  it("still accepts /mcp's Auth0 tokens on /mcp/gemini, as before", async () => {
    const { base, signAuth0 } = await start({ gemini: true });
    const client = await connect(base, "/mcp/gemini", await signAuth0({}));
    const shown = text(await client.callTool({ name: "search_pubmed", arguments: { query: "creatine" } }));
    expect(shown).toContain("Choose free contributor mode");
    expect(shown).not.toContain("refused this call's sign-in");
  });

  it("lets the person see and end their Gemini links from any connected app (disconnect_gemini)", async () => {
    const { base, fixture, signAuth0 } = await start({ gemini: true });
    const token = await geminiToken(fixture);
    const client = await connect(base, "/mcp", await signAuth0({}));
    const inspected = await client.callTool({ name: "manage_research_access", arguments: { action: "inspect" } });
    expect(text(inspected)).toContain("connected to Google Gemini (one link)");
    expect((inspected.structuredContent as { geminiLinks?: number }).geminiLinks).toBe(1);
    const ended = await client.callTool({ name: "manage_research_access", arguments: { action: "disconnect_gemini" } });
    expect((ended.structuredContent as { geminiLinksEnded?: number }).geminiLinksEnded).toBe(1);
    expect((await fetch(new URL("/mcp/gemini", base), initialize(token))).status).toBe(401);
    const again = await client.callTool({ name: "manage_research_access", arguments: { action: "disconnect_gemini" } });
    expect(text(again)).toContain("no Gemini link to end");
  });
});

describe("the full-protocol line on /mcp/gemini", () => {
  it("appends one block to successful results and preserves the original result bytes", async () => {
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", undefined);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", undefined);
    vi.stubEnv("ASKRIGOR_HRP_CORE", "off");
    vi.mocked(submitConnectorLessonCandidate).mockResolvedValue({
      status: "submitted", candidate_id: "ARL-0042", occurrence_count: 1, retryable: false,
    });
    const query = "synthetic search query";
    vi.mocked(searchPubmed).mockResolvedValue({
      provider: "pubmed", record_type: "pubmed_search_result", retrieved_at: "2026-11-28T00:00:00.000Z",
      query: { query }, source_identity: {}, pagination: { exhausted: true, returned: 0 }, access_status: "complete",
      limitations: [], raw_metadata: { total_count: 0 }, data: [],
    });
    const { base, fixture, signAuth0, service } = await start({ gemini: true, notice: true });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(PERSON));
    const gemini = await connect(base, "/mcp/gemini", await geminiToken(fixture, "accept"));
    const manifest = { name: "get_protocol_manifest", arguments: { protocol: "hrp" } };
    const search = { name: "search_pubmed", arguments: { query } };
    // Call the registered handler directly, independent of the separate Gemini catalog change.
    const lesson = { name: "submit_lesson_candidate", arguments: {
      ...lessonDiagnostics, category: "missing_sources",
      general_lesson: "When material factual claims are made, AskRigor should attach traceable sources.",
      expected_behavior: "Cite each material claim near the sentence it supports and expose any source-access boundary.",
      failure_reason: "The answer asserted a conclusion without giving the user a way to inspect its evidence.",
      synthetic_regression_example: "A response ranks two interventions and provides no citations for either ranking.",
      evidence_basis: "assistant_self_check", consent_scope: "once",
    } };
    const successful = [manifest, search, lesson];
    const baseline = [];
    for (const request of successful) {
      const result = await gemini.callTool(request);
      expect(result.isError, text(result)).not.toBe(true);
      baseline.push(result);
    }
    expect(searchPubmed).toHaveBeenCalledWith(expect.objectContaining({ query }), expect.any(Object));
    expect(baseline[1]?.structuredContent).toMatchObject({ access_status: "complete" });
    expect(baseline[2]?.structuredContent).toMatchObject({ status: "submitted" });

    for (const mode of ["off", "bogus", "trial"]) {
      vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", mode);
      for (const [index, request] of successful.entries()) {
        expect(JSON.stringify(await gemini.callTool(request)), `${mode} ${request.name}`).toBe(JSON.stringify(baseline[index]));
      }
    }

    const anonymous = await connect(base, "/mcp/gemini");
    const waiting = await connect(base, "/mcp/gemini", await signAuth0({ sub: "auth0|waiting" }));
    const primary = await connect(base, "/mcp", await signAuth0({}));
    const claude = await connect(base, "/mcp/claude", await signAuth0({ aud: claudeResource.href, client_id: "claude-client" }));
    const untouched = [
      [gemini, { name: "load_protocol", arguments: { protocol: "hrp", section: "index" } }],
      [waiting, search], [anonymous, manifest], [primary, manifest], [claude, manifest],
    ] as const;
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "off");
    const before = [];
    for (const [client, request] of untouched) before.push(await client.callTool(request));
    expect(before[0]?.isError).not.toBe(true);
    expect(before[1]?.isError).toBe(true);
    expect(before[2]?.isError).not.toBe(true);

    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "on");
    for (const [index, request] of successful.entries()) {
      const result = await gemini.callTool(request);
      expect(result.content, request.name).toBeInstanceOf(Array);
      const blocks = result.content as { type: string; text?: string }[];
      expect(blocks.filter(block => block.type === "text" && block.text === FULL_PROTOCOL_GEMINI)).toHaveLength(1);
      expect((result.structuredContent as { ai_guidance?: string[] }).ai_guidance?.join(" ")).toContain(FULL_PROTOCOL_GEMINI);
      expect(withoutDeliveryGuidance({ ...result, content: blocks.filter(block => block.text !== FULL_PROTOCOL_GEMINI) }))
        .toEqual(withoutDeliveryGuidance(baseline[index]));
    }
    for (const [index, [client, request]] of untouched.entries()) {
      expect(JSON.stringify(await client.callTool(request)), request.name).toBe(JSON.stringify(before[index]));
    }

    const geminiLine = { type: "text", text: FULL_PROTOCOL_GEMINI };
    const manifestLast = async () => ((await gemini.callTool(manifest)).content as { type: string; text?: string }[]).find(block => block.text === FULL_PROTOCOL_GEMINI);
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "dev");
    expect(await manifestLast()).toEqual(geminiLine);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
    expect(await manifestLast()).not.toEqual(geminiLine);
    vi.stubEnv("ASKRIGOR_FULL_PROTOCOL", "trial");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(PERSON));
    const setWindow = (minutes: number) => primary.callTool({ name: "manage_research_access", arguments: {
      action: "set_research_trial", later_inputs: { researchTrial: {
        claimAccounting: false, hrpCore: false, indirectEvidence: false, fullProtocol: true, minutes,
      } },
    } });
    expect((await setWindow(1)).structuredContent).toMatchObject({ researchTrial: { fullProtocol: true } });
    expect(await manifestLast()).toEqual(geminiLine);
    expect((await setWindow(0)).structuredContent).toMatchObject({ researchTrial: { fullProtocol: false } });
    expect(await manifestLast()).not.toEqual(geminiLine);
  // Five connections and serial localhost MCP calls run in this one parity check. Hosted
  // runs measured 3.96–10.05 s, with no fixed wait; leave room for slower shared runners.
  }, 30_000);
});

describe("the read-only final check over Gemini's HTTP route", () => {
  const secret = "hermetic-gemini-final-check-signing-secret";
  const baselineCatalogSha = "ef15a5e5f9f1a4bbfe11b89f4a6fa327cf0af46095ff63c8f66f8c77c9414506";

  it("serves the exact main catalog and research bytes to ordinary accounts in dev mode", async () => {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "off");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", undefined);
    vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", undefined);
    const { base, fixture, service } = await start({ gemini: true, notice: true });
    const ordinaryToken = await geminiToken(fixture, "accept");
    const devSubject = "auth0|gemini-catalog-test-dev";
    fixture.auth0.subject = devSubject;
    const devToken = await geminiToken(fixture, "accept");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(devSubject));

    const list = (bearer?: string) => geminiWireResult(base, "tools/list", bearer);
    const baseline = await list(ordinaryToken);
    const baselineList = JSON.parse(baseline).result;
    expect(baselineList.tools).toHaveLength(23);
    // W243 publishes exactly the previously missing version value. Restore
    // only the old description for the historical catalog digest/size proof.
    const unversioned = (catalog: typeof baselineList) => {
      const old = structuredClone(catalog);
      const field = old.tools.find(({ name }: { name: string }) => name === "get_protocol_manifest").inputSchema.properties.tool_list_version;
      const version = field.description.match(/^([0-9a-f]{16}) \(send this tool-list version\)\.$/u)?.[1];
      expect(version).toBeDefined();
      field.description = "The version of AskRigor's tool list this app. Length: ≤100.";
      expect(version).toBe(digestCanonicalJson(old.tools).slice(0, 16));
      return old;
    };
    expect(createHash("sha256").update(JSON.stringify(unversioned(baselineList))).digest("hex")).toBe(baselineCatalogSha);
    const query = "Synthetic Gemini catalog parity";
    vi.mocked(searchOpenAlex).mockResolvedValue(okEnvelope({
      provider: "openalex", recordType: "openalex_search_result", query: { query },
      retrievedAt: "2026-11-26T00:00:00.000Z", accessStatus: "complete", pagination: { exhausted: true },
      rawMetadata: { hit_count: 1 }, data: [{ source: "OPENALEX", id: "W987654321012", title: "Fixture result" }],
    }));
    const research = (run?: string) => geminiWireResult(base, "tools/call", ordinaryToken, {
      name: "search_europe_pmc", arguments: { query, later_inputs: { index: "all_journals" }, ...(run === undefined ? {} : { run }) },
    });
    const baselineResearch = await research();
    expect(JSON.parse(baselineResearch).result.structuredContent).toMatchObject({ provider: "openalex", access_status: "complete" });
    const baselineWithRun = await research("cached-run");
    // Exact SSE data from origin/main for the retained envelope call, with and without a cached run argument. W55
    // point 3 (owner answer 493) adds one sentence to the search's text, Gemini's form ending at the answer's words: "If
    // the answer cites a study from this search alone, say "found in a search, not read" beside it in the answer, in
    // the answer's language.", followed by the bracket's form (W55 point 4, source-reading.ts BRACKET_FORM). Nothing else
    // in these bytes changed (it was 3f520e14…464777d).
    expect(createHash("sha256").update(canonicalWire(baselineResearch)).digest("hex"))
      .toBe("6fd8eceb016b86cd0ed78434d54e27eef1ed4d874474ac5c7efeec6ff731de92");
    expect(createHash("sha256").update(canonicalWire(baselineWithRun)).digest("hex"))
      .toBe("7a3c397b0a03f13ac36bf2ac10982530f89a9415cc8159e515afc03f6dfb1faf");

    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "dev");
    expect(await list()).toBe(baseline);
    const enabled = await list(devToken);
    const enabledList = JSON.parse(enabled).result;
    expect(enabledList.tools).toHaveLength(24);
    // Owner answer 499a and W146: 24,695 bytes with the new video audit input; off catalog is unchanged.
    expect(Buffer.byteLength(JSON.stringify(unversioned(enabledList)))).toBe(24_695);
    expect(Buffer.byteLength(JSON.stringify(enabledList))).toBeLessThan(24_700);
    expect(await list(ordinaryToken)).toBe(baseline);
    expect(await research()).toBe(baselineResearch);
    expect(await research("cached-run")).toBe(baselineWithRun);
    expect(searchOpenAlex).toHaveBeenCalledWith(expect.objectContaining({ query }));

    // The first unauthenticated catalog must not pin the version for the signed-in developer.
    const versionOf = (catalog: typeof baselineList) => digestCanonicalJson(unversioned(catalog).tools).slice(0, 16);
    const manifest = (token: string, version: string) => geminiWireResult(base, "tools/call", token, {
      name: "get_protocol_manifest", arguments: { protocol: "hrp", tool_list_version: version },
    });
    const ownVersion = await manifest(devToken, versionOf(enabledList));
    expect(JSON.parse(ownVersion).result.structuredContent.ok).toBe(true);
    expect(ownVersion).not.toContain("copy of AskRigor's tools is older");
    expect(await manifest(devToken, versionOf(baselineList))).toContain("copy of AskRigor's tools is older");
    expect(await manifest(ordinaryToken, versionOf(baselineList))).not.toContain("copy of AskRigor's tools is older");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const index = await geminiWireResult(base, "tools/call", devToken, {
      name: "load_protocol", arguments: { protocol: "hrp", section: "index" },
    });
    expect(JSON.parse(index).result.structuredContent.run).toMatch(/^ar-gr1\./u);

    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "on");
    expect(await list(ordinaryToken)).toBe(enabled);
    expect(await list()).toBe(enabled);
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "off");
    expect(await list(devToken)).toBe(baseline);
    expect(await list()).toBe(baseline);
  });

  it("serves the enabled catalog and signs runs only during the developer's opted-in trial window", async () => {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "trial");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const { base, fixture, service, signAuth0 } = await start({ gemini: true, notice: true });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(PERSON));
    const devToken = await geminiToken(fixture, "accept");
    fixture.auth0.subject = "auth0|gemini-catalog-test-ordinary";
    const ordinaryToken = await geminiToken(fixture, "accept");
    const primary = await connect(base, "/mcp", await signAuth0({}));
    const list = (bearer: string) => geminiWireResult(base, "tools/list", bearer);
    const load = () => geminiWireResult(base, "tools/call", devToken, {
      name: "load_protocol", arguments: { protocol: "hrp", section: "index" },
    });
    const setWindow = (minutes: number) => primary.callTool({ name: "manage_research_access", arguments: {
      action: "set_research_trial", later_inputs: { researchTrial: {
        claimAccounting: false, hrpCore: false, indirectEvidence: false, geminiFinalCheck: true, minutes,
      } },
    } });
    const baseline = await list(devToken);
    const baselineLoad = await load();
    expect(JSON.parse(baseline).result.tools).toHaveLength(23);
    expect(JSON.parse(baselineLoad).result.structuredContent.run).toBeUndefined();
    try {
      expect((await setWindow(1)).structuredContent).toMatchObject({ researchTrial: { geminiFinalCheck: true } });
      expect(JSON.parse(await list(devToken)).result.tools).toHaveLength(24);
      expect(JSON.parse(await load()).result.structuredContent.run).toMatch(/^ar-gr1\./u);
      expect(await list(ordinaryToken)).toBe(baseline);
    } finally {
      expect((await setWindow(0)).structuredContent).toMatchObject({ researchTrial: { geminiFinalCheck: false } });
    }
    expect(await list(devToken)).toBe(baseline);
    expect(await load()).toBe(baselineLoad);
  });

  it("keeps the signed-in index byte-identical with the switch off", async () => {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", undefined);
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const { base, fixture } = await start({ gemini: true, notice: true });
    const gemini = await connect(base, "/mcp/gemini", await geminiToken(fixture, "accept"));
    const load = () => gemini.callTool({ name: "load_protocol", arguments: { protocol: "hrp", section: "index" } });
    const baseline = await load();
    expect(baseline.structuredContent).toMatchObject({ ok: true });
    expect(baseline.structuredContent).not.toHaveProperty("run");
    expect(baseline.structuredContent).not.toHaveProperty("gemini_receipt");
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "off");
    expect(await load()).toEqual(baseline);
    expect((await gemini.listTools()).tools.map(({ name }) => name)).not.toContain("finalize_research");
  });

  it("does not offer plain-answer registration to a signed-in dev account in caller-owned mode on either Gemini catalog", async () => {
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "dev");
    vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER", "off");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const { base, fixture, service } = await start({ gemini: true, notice: true });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(PERSON));
    const token = await geminiToken(fixture, "accept");
    const registration = { name: "manage_research_access", arguments: { action: "register_plain_answer",
      plainAnswer: { researchTarget: "How many sides does a square have?",
        text: "A square has four sides.", claims: ["A square has four sides."] } } };
    for (const mode of ["off", "dev"]) {
      vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", mode);
      const { result: { tools } } = JSON.parse(await geminiWireResult(base, "tools/list", token));
      expect(tools.map(({ name }: {name: string}) => name)).not.toContain("manage_research_access");
      if (mode === "dev") {
        const compact = tools.find(({ name }: {name: string}) => name === "finalize_research");
        expect(compact.inputSchema.properties).not.toHaveProperty("later_inputs");
        expect(compact.inputSchema.properties).not.toHaveProperty("ai_readings");
      } else {
        expect(tools.map(({ name }: {name: string}) => name)).not.toContain("finalize_research");
      }
      // A cached or direct call can reach the hidden handler, but the Gemini surface supplies no plain-answer signer.
      const { result } = JSON.parse(await geminiWireResult(base, "tools/call", token, registration));
      expect(result).toMatchObject({ isError: true, structuredContent: {
        error: { code: "plain_answer_not_requested",
          message: "This surface does not offer plain-answer registration or its note." } } });
      expect(result.structuredContent).not.toHaveProperty("own_ai_planner");
      expect(result.structuredContent).not.toHaveProperty("plain_answer_receipt");
    }
  });

  it("returns the exact response to a direct legacy finalize_research call when the account is excluded", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", undefined);
    const { base, fixture, service } = await start({ gemini: true, notice: true });
    const token = await geminiToken(fixture, "accept");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("auth0|gemini-finalizer-test-dev"));
    const call = { name: "finalize_research", arguments: {
      answer_draft: "A square has four sides.", research_target: "How many sides does a square have?",
      community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
      not_relevant_reason: "This is a definition.", question_about: "other", treatment_choice: "not_compared",
      receipts: [], key_sources: [], safety_question: false, later_inputs: { ai_readings: "caller" },
    } };
    for (const mode of ["dev", "trial", "off"]) {
      vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", mode);
      const wire = await geminiWireResult(base, "tools/call", token, call);
      expect(JSON.parse(wire).result.structuredContent, mode).toMatchObject({
        status: "receipts_unavailable", ai_readings: { by: "caller" },
      });
      // W38 clarifies that the calling app's AI readings do not imply a card was saved.
      // Check the new words and reproduce the original SSE bytes with just that wording restored.
      const previous = "A findings card from this call is saved as any call's is, and each of its findings' Atlas pages says";
      const current = "The usual rules for saving a findings card still apply. If a finding appears in the Atlas, its page says";
      expect(wire, mode).toContain(current);
      expect(wire, mode).not.toContain(previous);
      // Preserve both parent wire results except for their independently specified guidance additions.
      const served = new Set<string>(JSON.parse(await geminiWireResult(base, "tools/list", token)).result.tools.map(({ name }: { name: string }) => name));
      expectLegacyFundingWire(canonicalWire(wire).replaceAll(current, previous), "c4ce24459579f83c9eba029b15a97744c8116f06128ce9c86fee8c57ea515e71",
        "d44e5461857f79654167822f79f1e8eff79df63bbd5a9cfed470b1b3645e8dfb", served, mode);
    }
  });

  it("handles a cached final check with the legacy registration in off mode without logging draft metadata", async () => {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "off");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", undefined);
    const errorLog = { record: vi.fn<ResearchErrorLogStore["record"]>(async () => {}), sweep: vi.fn(async () => 0) };
    const { base, fixture } = await start({ gemini: true, notice: true, errorLog });
    const args = { answer_draft: "Synthetic private draft for the rollback test.", run: "cached-run",
      receipts: [], key_sources: [], sections: [] };
    const call = { name: "finalize_research", arguments: args };
    const refused = await fetch(new URL("/mcp/gemini", base), {
      ...initialize("invalid-bearer"), body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: call }),
    });
    expect(refused.status).toBe(401);
    await refused.text();
    const token = await geminiToken(fixture, "accept");
    const wire = await geminiWireResult(base, "tools/call", token, call);
    // Off mode passes this slim input to legacy validation.
    expect(JSON.parse(wire).result.structuredContent).toMatchObject({ status: "not_ready" });
    // Inspect and reverse the new open-only plan before applying the two exact historical hashes.
    const message = JSON.parse(wire);
    expect(JSON.stringify(message)).toBe(wire);
    const reply = message.result;
    const plan = reply.structuredContent.repair_plan;
    expect(plan).toMatchObject({
      required: [{ action: "correct_call_inputs", next_step_indexes: [0] }], advisory: [],
      after_repairs: "finalize_research", receipts: "keep_verified_and_add_new_matching",
      round_token: "last_valid_this_turn_if_any",
    });
    const original = JSON.stringify(withoutGuidanceField(reply.structuredContent));
    delete reply.structuredContent.repair_plan;
    expect(reply.content[0].text).toContain("\n" + plan.guidance);
    reply.content[0].text = reply.content[0].text.replace("\n" + plan.guidance, "")
      .replace("to continue from the actual blocker", 'to continue, such as "Say “continue” and I\'ll read the two studies I couldn\'t open yet."');
    for (const block of reply.content.slice(1)) {
      if (block.text === original) block.text = JSON.stringify(withoutGuidanceField(reply.structuredContent));
    }
    // Preserve both parent wire results except for their independently specified guidance additions.
    const served = new Set<string>(JSON.parse(await geminiWireResult(base, "tools/list", token)).result.tools.map(({ name }: { name: string }) => name));
    expectLegacyFundingWire(JSON.stringify(message), "59098e16d175940aa430bece0fe3a8fdcc4fbc896a8b81e7f4bf80ea17f7a2e5",
      "30f46c7ccf2016cb0248f7583f14fa931b8b975590bc7b4b44a944fe64659ec2", served);
    expect(errorLog.record.mock.calls.map(([entry]) => entry.tool)).not.toContain("finalize_research");
    const gate = errorLog.record.mock.calls.map(([entry]) => entry).find((entry) => entry.tool === "auth_gate");
    expect(gate).toMatchObject({ route: "/mcp/gemini", kind: "auth_refused", sign_in: { challenge: "invalid_token" },
      shape: { fields: [], word_counts: {}, options: {} } });
    expect(JSON.stringify(gate)).not.toMatch(/answer_draft|cached-run|invalid-bearer/u);
  });

  it("fits Gemini receipts alongside audit and search rows and signs only the rows returned", async () => {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "on");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const { base, fixture } = await start({ gemini: true, notice: true });
    const gemini = await connect(base, "/mcp/gemini", await geminiToken(fixture, "accept"));
    const index = await gemini.callTool({ name: "load_protocol", arguments: { protocol: "hrp", section: "index" } });
    const run = index.structuredContent?.run as string;
    const binding = { secret, account: PERSON, route: GEMINI_RUN_ROUTE };
    const scope = openGeminiRun(binding, run, Date.now())!;
    const checkFit = (result: Awaited<ReturnType<Client["callTool"]>>) => {
      expect(result.isError, text(result)).not.toBe(true);
      const bytes = clientViewBytes(result);
      expect(bytes.textOnly).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      expect(bytes.structured).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      const canonicalBytes = Buffer.byteLength(JSON.stringify(withoutGuidanceField(result.structuredContent!)), "utf8");
      const budgetedBytes = bytes.textOnly + bytes.structured - canonicalBytes;
      expect(budgetedBytes).toBeGreaterThan(37_000);
      expect(budgetedBytes).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
      const token = (result.structuredContent as Record<string, string>).gemini_receipt!;
      expect(token).toMatch(/^ar-ge1\./u);
      return verifyGeminiResult(binding, scope, token, Date.now())!;
    };

    const videoId = "A1B2C3D4E5F";
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const retrieved = 100;
    const retrievedAt = "2026-11-29T12:00:00.000Z";
    const comments = Array.from({ length: retrieved }, (_, index) => {
      const commentId = `fixture-comment-${index}-${"x".repeat(30)}`;
      return { comment_id: commentId, top_level_comment_id: commentId, video_id: videoId, parent_id: null, is_reply: false,
        text: "Synthetic café comment. ".repeat(10), like_count: 0, published_at: retrievedAt, updated_at: retrievedAt };
    });
    const words = ["brighter lantern", "worse lantern", "unchanged lantern"];
    // Last by the actual content-blind rank, so the supplemental hit is outside the delivered blind prefix.
    const rank = (id: string) => createHash("sha256").update(id).digest("hex");
    const rare = [...comments].sort((a, b) => rank(b.comment_id).localeCompare(rank(a.comment_id)))[0]!;
    rare.text += " brighter lantern";
    const sample = { mode: "all" as const, corpus_count: retrieved, sampled_count: retrieved, comments };
    const common = { provider: "youtube" as const, retrieved_at: retrievedAt, access_status: "api_visible_complete" as const, limitations: [] };
    const auditReceipt = { completion_state: "api_visible_complete" as const, synthesis_lock: "pass" as const,
      query_bounded_comments_used_as_corpus: false as const, blockers: [] };
    vi.mocked(auditYoutubeVideoCommunity).mockResolvedValueOnce({
      ...common, record_type: "youtube_video_community_audit", video_id: videoId, canonical_url: videoUrl, analysis_limit: retrieved,
      segment_index: 0, metadata_access_status: "api_visible_complete", extraction_coverage: "api_visible_complete",
      top_level_comments_retrieved_this_call: retrieved, replies_retrieved_this_call: 0, records_retrieved_this_call: retrieved,
      comment_thread_pages_this_call: 1, reply_pages_this_call: 0, top_level_comments_retrieved_cumulative: retrieved,
      replies_retrieved_cumulative: 0, records_retrieved_cumulative: retrieved, comment_thread_pages_cumulative: 1,
      reply_pages_cumulative: 0, records_returned_for_analysis: retrieved, top_level_records_returned_for_analysis: retrieved,
      reply_records_returned_for_analysis: 0, reply_count_mismatches: [], corpus_rolling_sha256: "a".repeat(64),
      insufficient_depth: false, continuation_recommended: false, sample,
      targeted_comments: matchTargetedComments(comments, words), comment_reading_guidance: VIDEO_PEOPLE_GUIDANCE,
      receipt: { ...auditReceipt, chain_started_at_first_page: true, top_level_pagination_exhausted: true, replies_reconciled: true },
    });
    const searches = [{ direction: "general" as const, query: "Fixture community" }];
    vi.mocked(auditYoutubeCommunity).mockResolvedValueOnce({
      ...common, record_type: "youtube_community_audit", research_question: "Fixture question",
      selection: { basis: "bounded_provider_ranked_round_robin", max_videos: 1, candidates_considered: 1 },
      searches: searches.map(({ direction, query }) => ({ directions: [direction], query, access_status: "complete",
        pagination: { returned: 1, exhausted: true }, limitations: [], candidate_video_ids: [videoId] })),
      videos: [{ video_id: videoId, directions: ["general"], search_queries: [searches[0]!.query],
        metadata_access_status: "api_visible_complete", metadata: { video_id: videoId }, comments_access_status: "api_visible_complete",
        sample, limitations: [] }],
      receipt: { ...auditReceipt, searches_requested: 1, searches_completed: 1, selected_video_ids: [videoId],
        unfiltered_retrieval_attempted_for_all: true, replies_requested_for_all: true,
        pagination_exhausted_for_complete_videos: true, replies_reconciled_for_complete_videos: true },
    });
    const video = await gemini.callTool({ name: "audit_youtube_video_community", arguments: { video_id_or_url: videoId, comment_search_words: words, run } });
    expect(video.structuredContent?.targeted_comments).toMatchObject({
      matched: 1, shown: 1, words, matches: [{ id: rare.comment_id }], guidance: TARGETED_GUIDANCE,
    });
    expect(video.structuredContent?.comment_reading_guidance).toBe(VIDEO_PEOPLE_GUIDANCE);
    expect(text(video)).toContain(TARGETED_GUIDANCE);
    expect((video.structuredContent?.sample as { comments: { id: string }[] }).comments.map(({ id }) => id)).not.toContain(rare.comment_id);
    const community = await gemini.callTool({ name: "audit_youtube_community", arguments: {
      research_question: "Fixture question", searches, max_videos: 1, sample_comments_per_video: retrieved, run,
    } });
    for (const [result, view] of [[video, video.structuredContent], [community,
      (community.structuredContent?.videos as Array<Record<string, unknown>> | undefined)?.[0]]] as const) {
      const proof = checkFit(result);
      const returned = view?.sample as { comments: { id: string }[]; corpus_count: number };
      expect(returned.corpus_count).toBe(retrieved);
      expect(returned.comments.length).toBeLessThan(retrieved);
      expect(proof.sources?.flatMap(({ ids }) => ids.filter((id) => id.startsWith("youtube-comment:")))).toEqual(
        returned.comments.map(({ id }) => `youtube-comment:${id}`),
      );
    }

    const records = Array.from({ length: 40 }, (_, index) => ({ source: "OPENALEX" as const, id: `W${987654320001 + index}`,
      doi: `10.88888/fixture-gemini-fit-${index}`, abstractText: "Synthetic café abstract. ".repeat(43) }));
    vi.mocked(searchOpenAlex).mockResolvedValueOnce(okEnvelope({ provider: "openalex", recordType: "openalex_search_result",
      query: { query: "Fixture search" }, accessStatus: "complete", pagination: { exhausted: true },
      rawMetadata: { hit_count: records.length }, data: records }));
    const search = await gemini.callTool({ name: "search_europe_pmc", arguments: {
      query: "Fixture search", later_inputs: { index: "all_journals" }, run,
    } });
    const proof = checkFit(search);
    const returned = search.structuredContent?.data as typeof records;
    expect(returned.length).toBeLessThan(records.length);
    expect(search.structuredContent?.pagination).toMatchObject({ returned: returned.length, exhausted: false,
      next_cursor: `askrigor-whole-search-from:${returned.length}` });
    expect(proof.sources?.map(({ ids }) => ids[0])).toEqual(returned.map(({ doi }) => `doi:${doi}`));
  });

  it("isolates relevant delivery on the verified development account across the real MCP wire", async () => {
    vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", undefined);
    const { base, signAuth0, service, fixture } = await start({ gemini: true, notice: true });
    await geminiToken(fixture, "accept"); // establish the account's research access, not use the Gemini token on /mcp
    const ordinarySubject = "auth0|native-wire-ordinary";
    fixture.auth0.subject = ordinarySubject;
    await geminiToken(fixture, "accept");
    const ownerToken = await signAuth0({});
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(PERSON));
    const dev = await connect(base, "/mcp", ownerToken);
    const ordinary = await connect(base, "/mcp", await signAuth0({ sub: ordinarySubject }));
    const anonymous = await connect(base, "/mcp");
    const index = (client: Client) => client.callTool({ name: "load_protocol", arguments: { protocol: "hrp", section: "index" } });
    const load = (client: Client, section: string) => client.callTool({ name: "load_protocol", arguments: { protocol: "hrp", section } });
    const baseline = await index(dev), before = await load(dev, "core");
    const catalog = await dev.listTools();
    expect(baseline.structuredContent?.selection_guide).toBeUndefined();
    expect((await load(dev, "select,@clinical")).isError).toBe(true);
    vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", "on");
    expect((await index(dev)).structuredContent).toEqual(baseline.structuredContent);
    vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", "dev");
    const pilot = await index(dev);
    expect(pilot.structuredContent?.selection_guide).toContain("select,@need");
    expect(pilot.structuredContent?.selection_guide).not.toContain("Do not turn a research-only question");
    const selected = await load(dev, "core");
    expect(selected.structuredContent?.manifest).toEqual(before.structuredContent?.manifest);
    expect(selected.structuredContent?.scope_sha256).not.toBe(before.structuredContent?.scope_sha256);
    expect(selected.structuredContent?.scope_bytes).toBeLessThan(before.structuredContent?.scope_bytes as number);
    expect(await dev.listTools()).toEqual(catalog);
    for (const client of [ordinary]) {
      expect((await index(client)).structuredContent).toEqual(baseline.structuredContent);
      expect((await load(client, "core")).structuredContent?.scope_sha256).toBe(before.structuredContent?.scope_sha256);
      expect((await load(client, "select,@clinical")).isError).toBe(true);
    }
    expect((await index(anonymous)).structuredContent?.selection_guide).toBeUndefined();
    expect((await load(anonymous, "select,@clinical")).isError).toBe(true);
    const plan = await load(dev, "select,@clinical,@precaution");
    expect(plan.structuredContent?.loads).toEqual(expect.arrayContaining([
      expect.objectContaining({ protocol: "hrp", section: expect.stringContaining("ClinicalManagementPreservationGate") }),
      expect.objectContaining({ protocol: "universal", section: expect.stringContaining("health_labs_supplements_environmental_health") }),
    ]));
    expect(plan.structuredContent?.text).toBeUndefined();
    vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", undefined);
    expect((await index(dev)).structuredContent).toEqual(baseline.structuredContent);
    expect((await load(dev, "core")).structuredContent?.scope_sha256).toBe(before.structuredContent?.scope_sha256);
  }, 30000);

  it("mints a signed-in run, signs each combined protocol page, and checks research without the call record", async () => {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "on");
    vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER", "dev");
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const callRecord = { record: vi.fn<ResearchCallRecordStore["record"]>(async () => {}),
      list: vi.fn(async () => []), sweep: vi.fn(async () => 0) };
    const errorLog = { record: vi.fn<ResearchErrorLogStore["record"]>(async () => {}), sweep: vi.fn(async () => 0) };
    const { base, fixture, signAuth0, service } = await start({ gemini: true, notice: true, callRecord, errorLog });
    vi.stubEnv("ASKRIGOR_RELEVANT_INSTRUCTIONS", "dev");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(PERSON));
    const anonymous = await connect(base, "/mcp/gemini");
    const indexArgs = { protocol: "hrp", section: "index" };
    const anon = await anonymous.callTool({ name: "load_protocol", arguments: indexArgs });
    expect(anon.structuredContent?.run).toBeUndefined();
    const gemini = await connect(base, "/mcp/gemini", await geminiToken(fixture, "accept"));
    const index = await gemini.callTool({ name: "load_protocol", arguments: indexArgs });
    const run = index.structuredContent?.run as string;
    const other = await gemini.callTool({ name: "load_protocol", arguments: indexArgs });
    expect(run).toMatch(/^ar-gr1\./u);
    expect(other.structuredContent?.run).not.toBe(run);
    expect(text(index)).toContain("Collect their gemini_receipt values");
    const binding = { secret, account: PERSON, route: GEMINI_RUN_ROUTE };
    const scope = openGeminiRun(binding, run, Date.now())!;
    const getReceipt = (result: { structuredContent?: Record<string, unknown> }) => result.structuredContent?.gemini_receipt as string;
    const indexReceipt = getReceipt(index);
    expect(verifyGeminiResult(binding, scope, indexReceipt, Date.now())?.protocol?.ranges).toEqual([]);

    const plan = await gemini.callTool({ name: "load_protocol", arguments: {
      run, protocol: "hrp", section: "select,@ai,@validation",
    } });
    const planReceipt = getReceipt(plan);
    const requirements = verifyGeminiResult(binding, scope, planReceipt, Date.now())!;
    expect(requirements.plannedSections).toEqual(["AIPerformanceClaims", "epistemic_phase_router"]);
    expect(requirements.protocol).toBeUndefined();
    const oneSide = await gemini.callTool({ name: "load_protocol", arguments: {
      run, protocol: "hrp", section: "AIPerformanceClaims",
    } });
    const partial = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: [planReceipt, getReceipt(oneSide)], sections: [], key_sources: [], answer_draft: "A synthetic answer.",
    } });
    expect(partial.structuredContent).toMatchObject({ notes: { sections: expect.arrayContaining([
      { protocol: "hrp", section: "AIPerformanceClaims", status: "served" },
      { protocol: "universal", section: "epistemic_phase_router", status: "missing" },
    ]) } });
    const otherSide = await gemini.callTool({ name: "load_protocol", arguments: {
      run, protocol: "universal", section: "epistemic_phase_router",
    } });
    const complete = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: [planReceipt, getReceipt(oneSide), getReceipt(otherSide)], sections: [],
      key_sources: [], answer_draft: "A synthetic answer.",
    } });
    expect(complete.structuredContent).toMatchObject({ notes: { sections: expect.arrayContaining([
      { protocol: "universal", section: "epistemic_phase_router", status: "served" },
    ]) } });

    // The practical/clinical declaration is a joint obligation, not evidence of delivery.
    const clinicalPlan = await gemini.callTool({ name: "load_protocol", arguments: {
      run, protocol: "hrp", section: "select,@clinical,@precaution",
    } });
    const clinicalReceipt = getReceipt(clinicalPlan);
    const clinicalNames = verifyGeminiResult(binding, scope, clinicalReceipt, Date.now())!.plannedSections!;
    expect(clinicalNames).toEqual(expect.arrayContaining(["PrimaryTaskFirst", "ModuleBudget",
      "ClinicalManagementPreservationGate", "PatientSpecificInterventionSafetyReconciliationGate",
      "SafetyAndScopeGate", "PrecautionaryAdviceTradeoff", "health_labs_supplements_environmental_health"]));
    const clinicalMissing = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: [clinicalReceipt], sections: [], key_sources: [], answer_draft: "A synthetic answer.",
    } });
    expect(clinicalMissing.structuredContent).toMatchObject({ notes: { sections: expect.arrayContaining([
      { protocol: "hrp", section: "ClinicalManagementPreservationGate", status: "missing" },
      { protocol: "hrp", section: "PrecautionaryAdviceTradeoff", status: "missing" },
      { protocol: "universal", section: "health_labs_supplements_environmental_health", status: "missing" },
    ]) } });
    const clinicalReceipts = [clinicalReceipt];
    for (const args of clinicalPlan.structuredContent!.loads as { protocol: string; section: string }[]) {
      for (let page = 1; ; page++) {
        const result = await gemini.callTool({ name: "load_protocol", arguments: { ...args, page, run } });
        expect(result.isError).not.toBe(true);
        clinicalReceipts.push(getReceipt(result));
        if (result.structuredContent!.complete) break;
        expect(page).toBeLessThan(20);
      }
    }
    const clinicalComplete = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: clinicalReceipts, sections: [], key_sources: [], answer_draft: "A synthetic answer.",
    } });
    expect(clinicalComplete.structuredContent).toMatchObject({ notes: { sections: expect.arrayContaining([
      { protocol: "hrp", section: "ClinicalManagementPreservationGate", status: "served" },
      { protocol: "hrp", section: "PrecautionaryAdviceTradeoff", status: "served" },
      { protocol: "universal", section: "health_labs_supplements_environmental_health", status: "served" },
    ]) } });

    const names = ["CoreHierarchy", "StressTestExpectations", "Purpose"];
    const snapshot = await loadProtocolSectionSnapshot("hrp");
    const canonical = Buffer.from(snapshot.text, "utf8");
    const selected = names.map((name) => snapshot.sections.find((section) => section.name === name)!);
    const joined = Buffer.from(selected.map(({ byte_start, byte_end_exclusive }) =>
      canonical.subarray(byte_start, byte_end_exclusive).toString("utf8")).join("\n\n"), "utf8");
    const numPages = protocolTextPage(joined, 1).page_count;
    expect(numPages).toBeGreaterThan(1);
    const receipts = [indexReceipt];
    const delivered: [number, number][] = [];
    for (let page = 1; page <= numPages; page += 1) {
      const result = await gemini.callTool({ name: "load_protocol", arguments: {
        protocol: "hrp", section: names.join(","), page, run, later_inputs: {},
      } });
      expect(result.structuredContent?.text).toBe(protocolTextPage(joined, page).text);
      const receipt = getReceipt(result);
      const proof = verifyGeminiResult(binding, scope, receipt, Date.now())!.protocol!;
      expect(proof).toMatchObject({ protocol: "hrp", version: snapshot.manifest.version, sha256: snapshot.manifest.sha256 });
      for (const [start, end] of proof.ranges) {
        expect(selected.some(({ byte_start, byte_end_exclusive }) => byte_start <= start && end <= byte_end_exclusive)).toBe(true);
        delivered.push([start, end]);
      }
      receipts.push(receipt);
    }
    for (const { byte_start, byte_end_exclusive } of selected) {
      const ranges = delivered.filter(([start, end]) => byte_start <= start && end <= byte_end_exclusive);
      expect(ranges[0]?.[0]).toBe(byte_start);
      expect(ranges.at(-1)?.[1]).toBe(byte_end_exclusive);
      expect(ranges.reduce((sum, [start, end]) => sum + end - start, 0)).toBe(byte_end_exclusive - byte_start);
    }

    const pmid = "987654321987";
    const url = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
    vi.mocked(fetchPubmedRecord).mockResolvedValueOnce({ provider: "pubmed", record_type: "pubmed_record", primary_identifier: pmid,
      retrieved_at: "2026-11-26T00:00:00.000Z", source_identity: { canonical_url: url }, access_status: "complete",
      pagination: { returned: 1, exhausted: true }, limitations: [], data: { pmid, abstract: "Synthetic test abstract." },
    });
    const paper = await gemini.callTool({ name: "fetch_pubmed_record", arguments: { pmid, run } });
    expect(paper.isError, text(paper)).not.toBe(true);
    const paperReceipt = getReceipt(paper);
    expect(paperReceipt).toMatch(/^ar-ge1\./u);
    expect(verifyGeminiResult(binding, scope, paperReceipt, Date.now())?.sources).toEqual([
      { ids: [`pmid:${pmid}`], urls: [], depth: "abstract" },
    ]);
    const replay = await gemini.callTool({ name: "fetch_pubmed_record", arguments: { pmid, run: run.replace("ar-gr1", "forged") } });
    expect(replay.structuredContent).toMatchObject({ status: "unavailable", code: "invalid_run" });
    expect(vi.mocked(fetchPubmedRecord)).toHaveBeenCalledTimes(1);
    const quote = "I read the abstract.";
    const checked = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: [...receipts, paperReceipt], sections: names, key_sources: [{ id: pmid, url, depth: "abstract", quote }],
      answer_draft: `${quote} [The record](${url})`,
    } });
    expect(checked.structuredContent).toMatchObject({ status: "passed", matched_source_links: 1, notes: {
      sections: expect.arrayContaining(names.map((section) => ({ protocol: "hrp", section, status: "served" }))),
    } });
    expect(text(checked)).toContain("AskRigor matched 1 declared source link");
    for (const field of ["ai_readings", "meaning_judge", "second_reading", "finalization_receipt"]) {
      expect(checked.structuredContent).not.toHaveProperty(field);
    }
    // Compact Gemini's separate two-check contract has run/receipts and no full-check round_token
    // or later_inputs. The full finalizer's recovery plan must never bleed into it.
    const compactBlocked = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: [...receipts, paperReceipt], sections: names,
      key_sources: [{ id: pmid, url, depth: "audited", quote }],
      answer_draft: quote + " [The record](" + url + ")",
    } });
    expect(compactBlocked.structuredContent).toMatchObject({ status: "blocked", problems: expect.arrayContaining([
      { check: 2, source: 1, code: "reading_depth_unsupported" },
    ]), instruction: "Fix each problem and check the revised draft. If it still cannot pass, relay the failure line." });
    expect(compactBlocked.structuredContent).not.toHaveProperty("repair_plan");
    expect(JSON.stringify(compactBlocked)).not.toMatch(/round_token|later_inputs\.source_reading|manage_research_access/);
    const compactFixed = await gemini.callTool({ name: "finalize_research", arguments: {
      run, receipts: [...receipts, paperReceipt], sections: names,
      key_sources: [{ id: pmid, url, depth: "abstract", quote }],
      answer_draft: quote + " [The record](" + url + ")",
    } });
    expect(compactFixed.structuredContent).toEqual(checked.structuredContent);
    const refused = await gemini.callTool({ name: "finalize_research", arguments: {
      run: "forged", receipts: [], sections: [], key_sources: [], answer_draft: "Private draft fixture.",
    } });
    expect(refused.structuredContent).toMatchObject({ status: "unavailable", code: "invalid_run" });
    const standard = await connect(base, "/mcp", await signAuth0({}));
    const ordinaryIndex = await standard.callTool({ name: "load_protocol", arguments: indexArgs });
    expect(ordinaryIndex.structuredContent).not.toHaveProperty("run");
    await waitForPendingCallRecords(callRecord);
    expect(callRecord.list).not.toHaveBeenCalled();
    expect(callRecord.record.mock.calls.map(([entry]) => entry.tool)).not.toContain("finalize_research");
    expect(errorLog.record.mock.calls.map(([entry]) => entry.tool)).not.toContain("finalize_research");
  });
});


describe("W109 Gemini opening preferences", () => {
  // Each part opens a new server, account store and clients. The file's afterEach closes
  // them and restores the environment; no test receives a preceding test's choices or receipts.
  async function openPreferencesFixture() {
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK","off");
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","off");
    const {base,fixture,service,signAuth0} = await start({gemini:true,notice:true});
    const key = service.accountKeyForSubject(PERSON);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",key);
    const token = await geminiToken(fixture,"accept");
    const gemini = await connect(base,"/mcp/gemini",token);
    async function connectCatalogs() {
      const standard=await connect(base,"/mcp",await signAuth0({}));
      const claude=await connect(base,"/mcp/claude",await signAuth0({aud:claudeResource.href,client_id:"claude-client"}));
      // Compare the same running server's three tool lists, not stored digests.
      const lists=async()=>Promise.all([standard,claude,gemini].map(c=>c.listTools()));
      return {standard,lists};
    }
    return {service,key,gemini,connectCatalogs};
  }

  it("returns preferences in the successful active account index only, without changing its payload", async () => {
    const {service,key,gemini}=await openPreferencesFixture();
    const index = () => gemini.callTool({name:"load_protocol",arguments:{protocol:"hrp",section:"index"}});
    const baseline = await index();
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
    expect(await index()).toEqual(baseline);
    const saved = await service.saveAnswerPreferences(key,null,{...DEFAULT_ANSWER_PREFERENCES,
      subjects:{statistics:["median","confidence-interval"]}});
    expect(saved).not.toBeNull();
    const result = await index();
    expect(withoutGuidanceField(result.structuredContent as Record<string, unknown>)).toEqual(withoutGuidanceField(baseline.structuredContent as Record<string, unknown>));
    const blocks = (result.content as {type:string;text?:string}[]);
    const pref = blocks.filter(b=>b.text?.startsWith("This person's saved AskRigor answer preferences."));
    expect(pref).toHaveLength(1);
    expect((result.structuredContent as Record<string, unknown>).ai_guidance).toContain(pref[0]!.text);
    expect(pref[0]!.text).toContain("doesn't know odds ratio, hazard ratio, I-squared");
    expect(blocks.filter(b=>!pref.includes(b))).toEqual(baseline.content);
    const nonIndex = await gemini.callTool({name:"load_protocol",arguments:{protocol:"hrp",section:"core"}});
    expect(JSON.stringify(nonIndex)).not.toContain("This person's saved AskRigor answer preferences.");
    await service.clearAnswerPreferences(key,saved!.revision);
    expect(await index()).toEqual(baseline);
  });

  it("keeps all three client catalogs identical when preferences are enabled and saved", async () => {
    const {service,key,connectCatalogs}=await openPreferencesFixture();
    const {lists}=await connectCatalogs();
    const listBefore=await lists();
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
    const saved=await service.saveAnswerPreferences(key,null,{...DEFAULT_ANSWER_PREFERENCES,
      subjects:{statistics:["median","confidence-interval"]}});
    expect(saved).not.toBeNull();
    expect(await lists()).toEqual(listBefore);
  });

  it.each([
    {name:"two statistics terms",choices:{...DEFAULT_ANSWER_PREFERENCES,subjects:{statistics:["median","confidence-interval"]}}},
    {name:"all statistics terms",choices:{...DEFAULT_ANSWER_PREFERENCES,subjects:{statistics:["median","confidence-interval","odds-ratio","hazard-ratio","i-squared"]}}},
    {name:"concise",choices:{...DEFAULT_ANSWER_PREFERENCES,length:"concise" as const}},
  ])("keeps the blocked finalizer and all three catalogs unchanged for $name", async ({choices}) => {
    const {service,key,connectCatalogs}=await openPreferencesFixture();
    const {standard,lists}=await connectCatalogs();
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
    // Repeat the unchanged baseline on this fresh server before applying this profile.
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET","synthetic-W109-final-check-signing-key");
    const check=async()=> (await standard.callTool({name:"finalize_research",arguments:{
      receipts:["rr1~study_audit~doi=10.1000%2Fforged~1790000000~AAAAAAAAAAAAAAAAAAAAAA"],
      community_evidence:"researched",treatment_choice:"not_compared",research_target:"Synthetic comparison",
      answer_draft:"Synthetic answer awaiting receipt verification.",
      intervention_identity:{status:"not_applicable",reason:"The fixture is not a coded or multi-ingredient product."},
      key_sources:[{read_depth:"partial_text",answer_marker:"Study",id:"10.1000/forged",status:"validated"}],
    }})).structuredContent!;
    const finalLists=await lists();
    const before=await check(), again=await check();
    expect(before.status).toBe("not_ready");
    expect(Array.isArray(before.next_steps) && before.next_steps.length>0).toBe(true);
    const varying=Object.keys(before).filter(k=>JSON.stringify(before[k])!==JSON.stringify(again[k]));
    expect(varying.filter(k=>!["round","round_token","carried","carry_forward","finalization_receipt"].includes(k))).toEqual([]);
    const stable=(r:Record<string,unknown>)=>Object.fromEntries(Object.entries(r).filter(([k])=>!varying.includes(k)));
    const profile=await service.saveAnswerPreferences(key,null,choices);
    expect(profile).not.toBeNull();
    expect(stable(await check())).toEqual(stable(before));
    expect(await lists()).toEqual(finalLists);
  });
});
