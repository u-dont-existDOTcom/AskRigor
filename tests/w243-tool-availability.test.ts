import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION } from "@askrigor/evidence-repository";
import { describe, expect, it, vi } from "vitest";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { createAskRigorServer, type AskRigorMcpServerOptions } from "../apps/research-mcp/src/server.js";
import { toolListVersionOf } from "../apps/research-mcp/src/tool-list-currency.js";
import { appToolAvailability } from "../apps/research-mcp/src/app-tool-availability.js";

const SURFACES = ["mcp", "claude", "lean", "gemini-on", "gemini-off"] as const;
type Surface = typeof SURFACES[number];
const SUBJECT = "auth0|w243-synthetic";
const RUNNING = { hrp: "20.6.30", universal: "20.5.55", build: "900f5f1677e2f8d4f3d34a29f40b933132ce0ed3" };
const KNOWN = new Set(RESEARCH_OPERATIONS.map(({ name }) => name));
// Captured on the unchanged 900f5f167 product in hosted run 52123388896.
const ORDINARY_WIRE = {
  mcp: "2cee356ba46beb37ab37ea0d568e52fe96fc5719a34a1d8485603903001a9b00",
  claude: "8023927e479cf0de62032e4a65028348a04efd940bc19fa5ce1ed7610536adcf",
  lean: "fec19c39f9ed21555137b418caf297c610af480ca8836005dd3a140e0ee355b6",
} as const;
const NOTICE_START = "Missing AskRigor tools in this app: ";
const noticeOf = (names: string[]) => NOTICE_START + names.join(", ") +
  ". Steps using them cannot be done here; say in the answer what was not checked.";
const GEMINI_CONTRACT = "This app's final check takes the inputs its tool description names and returns passed or blocked.";
const GEMINI_NOTICE = "This connector can't show AskRigor's research notice. Tell the person to remove AskRigor " +
  "in Gemini's settings and add it again (AskRigor shows the notice when they sign in), or to open AskRigor " +
  "once in Claude or ChatGPT (https://askrigor.com/add), read the notice there and choose; then retry here.";

function profileOf(surface: Surface) {
  return surface.startsWith("gemini") ? "gemini" : "standard";
}
function optionsOf(surface: Surface): AskRigorMcpServerOptions {
  return { mcpSurface: surface === "claude" ? "/mcp/claude" : surface.startsWith("gemini") ? "/mcp/gemini" : "/mcp",
    leanCatalog: surface === "lean", ...(surface.startsWith("gemini") ? { geminiFinalCheckMode: surface === "gemini-on" ? "on" : "off" } : {}),
    runningVersions: RUNNING, relevantInstructions: false };
}

async function withClient(surface: Surface, action: (client: Client, names: Set<string>, version: string,
  call: (name: string, args: Record<string, unknown>) => Promise<CallToolResult>) => Promise<void>, active = true, developer = false) {
  const options = optionsOf(surface);
  const version = await toolListVersionOf(createAskRigorServer(profileOf(surface), options));
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("w243-synthetic-not-a-secret-0123456789"),
    now: () => "2026-12-27T00:00:00.000Z",
  });
  if (active) await service.acceptFreeContributor(SUBJECT, {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  });
  if (developer) vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(SUBJECT));
  const server = createAskRigorServer(profileOf(surface), { ...options, toolListVersion: version,
    researchContributorAccessService: service, researchAccessRequired: !active, signIn: { state: "accepted" } });
  const client = new Client({ name: "w243-wire-fixture", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const send = clientTransport.send.bind(clientTransport);
  clientTransport.send = (message, extra) => send(message, { ...extra, authInfo: {
    token: "synthetic", clientId: "synthetic", scopes: ["research:use"], expiresAt: Date.now() / 1000 + 3600,
    extra: { subject: SUBJECT },
  } });
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    const names = new Set(tools.map(({ name }) => name));
    const call = async (name: string, args: Record<string, unknown>) => await client.callTool({
      name, arguments: args, ...(surface === "mcp" || surface === "lean" ? { _meta: { "openai/locale": "en" } } : {}),
    }) as CallToolResult;
    await action(client, names, version, call);
  } finally {
    await client.close();
    await server.close();
  }
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}
function views(result: CallToolResult) {
  return { text: result.content.filter(block => block.type === "text").map(block => block.text).join("\n"),
    structured: strings(result.structuredContent).join("\n") };
}
// Independently check the whole actual reply against the *client's* names, not the implementation's name set.
function missing(text: string, served: Set<string>): string[] {
  return [...new Set((text.match(/[A-Za-z0-9_]+/gu) ?? []).filter(name => KNOWN.has(name) && !served.has(name)))].sort();
}
function problem(text: string, structured: string, names: Set<string>): string | undefined {
  const absent = missing(text + "\n" + structured, names);
  if (absent.length === 0) return text.includes(NOTICE_START) || structured.includes(NOTICE_START) ? "spurious notice" : undefined;
  const notice = noticeOf(absent);
  if (text.split(notice).length !== 2 || text.split(NOTICE_START).length !== 2) return notice;
  return undefined;
}

describe("W243 real catalog/response contract", () => {
  it.each(SURFACES)("%s — opening, manifest, all section pages, and refused load use actual list", async surface => {
    await withClient(surface, async (client, names, version, call) => {
      const errors: string[] = [];
      const wire = createHash("sha256");
      const inspect = (label: string, result: CallToolResult) => {
        const { text, structured } = views(result);
        const issue = problem(text, structured, names);
        if (issue !== undefined) errors.push(label + ": " + issue);
        const absent = missing(text + "\n" + structured, names);
        if (absent.length > 0 && result.structuredContent !== undefined && result.isError !== true &&
            structured.split(noticeOf(absent)).length !== 2) errors.push(label + ": missing or repeated structured direction");
        wire.update(JSON.stringify(result));
      };
      const opening = client.getInstructions() ?? "";
      const openingIssue = problem(opening, "", names);
      if (openingIssue !== undefined) errors.push("opening: " + openingIssue);
      wire.update(opening);
      for (const protocol of ["hrp", "universal"] as const) {
        const manifest = await call("get_protocol_manifest", { protocol, tool_list_version: version });
        expect(manifest.structuredContent?.ok).toBe(true);
        inspect(protocol + " manifest", manifest);
        const index = await call("load_protocol", { protocol, section: "index" });
        expect(index.structuredContent?.ok).toBe(true);
        inspect(protocol + " index", index);
        const sections = index.structuredContent?.index as { name: string; pages: number }[];
        expect(sections.length).toBeGreaterThan(0);
        for (const section of sections) {
          for (let page = 1; page <= section.pages; page++) {
            const result = await call("load_protocol", { protocol, section: section.name, page });
            expect(result.structuredContent?.ok, protocol + " " + section.name + " " + page).toBe(true);
            inspect(protocol + " " + section.name + " " + page, result);
          }
        }
        const refused = await call("load_protocol", { protocol, section: "index", page: 0 });
        expect(refused.isError).toBe(true);
        inspect(protocol + " invalid page", refused);
      }
      const digest = wire.digest("hex");
      console.info("W243_WIRE " + surface + " " + digest);
      if (surface === "mcp" || surface === "claude" || surface === "lean") expect(digest).toBe(ORDINARY_WIRE[surface]);
      expect(errors).toEqual([]);
    });
  }, 60_000);

  it.each(["gemini-on", "gemini-off"] as const)("%s — advertised version is the actual unversioned catalog digest", async surface => {
    await withClient(surface, async (client, _names, version) => {
      const { tools } = await client.listTools();
      const field = tools.find(({ name }) => name === "get_protocol_manifest")?.inputSchema.properties?.tool_list_version as { description?: string };
      expect(field.description).toContain(version);
      expect(field.description?.startsWith(version)).toBe(true);
      const bytes = Buffer.byteLength(JSON.stringify({ tools }), "utf8");
      console.info("W243_CATALOG " + surface + " " + version + " " + bytes + " bytes");
      expect(bytes).toBeLessThan(surface === "gemini-on" ? 24_700 : 24_500);
    });
  });

  it.each(SURFACES)("%s — inactive manifest and refused load give a usable route to consent", async surface => {
    await withClient(surface, async (_client, names, version, call) => {
      const manifest = await call("get_protocol_manifest", { protocol: "hrp", tool_list_version: version });
      expect(manifest.structuredContent?.connection).toMatchObject({ research_access: "mode_not_chosen" });
      const m = views(manifest);
      // Assert the manifest first, independently of the refused-load fixture.
      if (surface.startsWith("gemini")) {
        expect(m.text).toContain(GEMINI_NOTICE);
        expect(m.structured).toContain(GEMINI_NOTICE);
      } else expect(m.text).toContain("Call manage_research_access with action inspect");
      const refused = await call("load_protocol", { protocol: "hrp", section: "index" });
      expect(refused.isError).toBe(true);
      const r = views(refused);
      if (surface.startsWith("gemini")) expect(r.text).toContain(GEMINI_NOTICE);
      else expect(r.text).toContain("Call manage_research_access with action inspect");
      expect(problem(m.text, m.structured, names)).toBeUndefined();
      expect(problem(r.text, r.structured, names)).toBeUndefined();
    }, false);
  });

  it.each(["canonical_protocol_execution_gate", "askrigor_keyword"])("Gemini on: the actual check contract beside %s", async section => {
    await withClient("gemini-on", async (_client, _names, _version, call) => {
      const result = await call("load_protocol", { protocol: "universal", section });
      expect(result.structuredContent?.ok).toBe(true);
      expect(result.structuredContent?.text).toContain("finalize_research");
      expect(views(result).text).toContain(GEMINI_CONTRACT);
    });
  });

  it.each(["canonical_protocol_execution_gate", "askrigor_keyword"])("Gemini finalizer: correct availability and contract beside %s", async section => {
    for (const surface of ["gemini-off", "gemini-on"] as const) {
      await withClient(surface, async (_client, names, _version, call) => {
        const result = await call("load_protocol", { protocol: "universal", section });
        expect(result.structuredContent?.ok).toBe(true);
        const { text, structured } = views(result);
        expect(result.structuredContent?.text).toContain("finalize_research");
        expect(problem(text, structured, names), surface).toBeUndefined();
        if (surface === "gemini-on") {
          expect(text.split(GEMINI_CONTRACT)).toHaveLength(2);
          expect(structured.split(GEMINI_CONTRACT)).toHaveLength(2);
        } else {
          expect(text).not.toContain(GEMINI_CONTRACT);
        }
      });
    }
  });
});

it("one exact availability note in each model view, with the original canonical block intact", () => {
  const all = [{ name: "tool_a" }, { name: "tool_b" }, { name: "tool_c" }];
  const available = appToolAvailability(all, [all[0]!]);
  const untouched: CallToolResult = { content: [{ type: "text", text: "tool_a tool_b_suffix not_tool_c" }],
    structuredContent: { text: "No missing tool named." } };
  expect(available.result(untouched)).toBe(untouched);
  const original: CallToolResult = { content: [{ type: "text", text: "Summary." },
    { type: "text", text: "Exact canonical page: tool_c and tool_b." }],
    structuredContent: { text: "Exact canonical page: tool_c and tool_b.", next_steps: ["Use tool_b"], ai_guidance: ["Keep this."] } };
  const result = available.result(original);
  const expected = noticeOf(["tool_b", "tool_c"]);
  expect(result.content[0]).toEqual({ type: "text", text: "Summary.\n" + expected });
  expect(result.content[1]).toBe(original.content[1]);
  expect(result.structuredContent?.text).toBe(original.structuredContent?.text);
  expect(result.structuredContent?.next_steps).toBe(original.structuredContent?.next_steps);
  expect(result.structuredContent?.ai_guidance).toEqual(["Keep this.", expected]);
  expect(available.result(result)).toBe(result);
  expect(available.opening("tool_b, tool_b.")).toBe("tool_b, tool_b.\n" + noticeOf(["tool_b"]));
  expect(appToolAvailability(all, all).result(original)).toBe(original);
});


describe("W245 leaves all published lists and Gemini's actual replies unchanged", () => {
  it.each(SURFACES)("%s — dev switch does not change the catalog or protocol replies", async surface => {
    const snapshot = async (mode: string) => {
      vi.stubEnv("ASKRIGOR_PRACTICAL_FIRST", mode);
      let result: unknown;
      await withClient(surface, async (client, _names, version, call) => {
        result = { opening: client.getInstructions(), version, tools: await client.listTools(),
          manifest: await call("get_protocol_manifest", { protocol: "hrp", tool_list_version: version }),
          protocol: await call("load_protocol", { protocol: "hrp", section: "index" }) };
      }, true, true);
      return JSON.stringify(result);
    };
    try { expect(await snapshot("dev")).toBe(await snapshot("off")); }
    finally { vi.unstubAllEnvs(); }
  });
});
