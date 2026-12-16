import { readFile, readdir } from "node:fs/promises";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, expect, it, vi } from "vitest";
import { SERVER_INSTRUCTIONS } from "../apps/research-mcp/src/config.js";
import { LEAN_KEEP_DESCRIPTIONS, leanPublication } from "../apps/research-mcp/src/lean-tool-catalog.js";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { createAskRigorHttpServer, createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { digestCanonicalJson } from "../apps/research-mcp/src/lessons/incident-contracts.js";
import { toolListVersionDescription, toolListVersionOf } from "../apps/research-mcp/src/tool-list-currency.js";
import { frozenSurfaceServer, frozenToolListPath, FROZEN_TOOL_LIST_SURFACES, servedToolList } from "../scripts/freeze-tool-lists.mts";

const digest = "252da8e02929df87";
const candidate = () => createAskRigorServer("standard", { leanCatalog: true, mcpSurface: "/mcp" });
afterEach(() => vi.unstubAllEnvs());

it.each(FROZEN_TOOL_LIST_SURFACES)("keeps %s byte-identical with the trial enabled", async (surface) => {
  vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
  const tools = await servedToolList(frozenSurfaceServer(surface));
  expect(JSON.stringify(tools, null, 2) + "\n").toBe(await readFile(frozenToolListPath(surface), "utf8"));
});

it("freezes the candidate and changes only descriptions, preserving every displaced string in its own result", async () => {
  const tools = await servedToolList(candidate());
  const main = await servedToolList(frozenSurfaceServer("mcp"));
  expect(tools).toHaveLength(35);
  const access = (list: typeof tools) => list.find(tool => tool.name === "manage_research_access")!;
  const agreement = (list: typeof tools) => access(list).inputSchema.properties?.agreement;
  expect(agreement(tools)).toEqual(agreement(main));
  const field = (list: typeof tools, name: string, path: string): unknown => {
    let node: any = list.find((tool) => tool.name === name)!.inputSchema;
    for (const segment of path.split(".")) node = node.properties?.[segment];
    return node?.description;
  };
  for (const [name, path] of LEAN_KEEP_DESCRIPTIONS) {
    expect(field(main, name, path), name + "." + path).toBeTypeOf("string");
    expect(field(tools, name, path), name + "." + path).toBe(field(main, name, path));
  }
  expect(field(tools, "review_research_contribution", "confirm")).toBe(
    field(main, "review_research_contribution", "confirm"));
  expect(agreement(tools)).toMatchObject({ properties: { noticeVersion: {
    description: "The notice version the user accepted, exactly as inspect returns it.",
  } } });
  expect(JSON.stringify(tools, null, 2) + "\n").toBe(await readFile(
    new URL("./fixtures/frozen-tool-lists/lean.json", import.meta.url), "utf8"));
  expect(await toolListVersionOf(candidate())).toBe(digest);
  const references = [SERVER_INSTRUCTIONS];
  for (const [index, operation] of RESEARCH_OPERATIONS.entries()) {
    const original = main[index];
    const lean = tools[index];
    const { withReference } = leanPublication(operation, async () => ({ content: [], isError: true }));
    const result = await withReference({}, {});
    expect(result.isError).toBe(true);
    const block = result.content.at(-1);
    const reference = block?.type === "text" ? block.text : "";
    references.push(reference, JSON.stringify(lean));
    expect(reference).toContain(original.description);
    const shape = (schema: unknown) => JSON.parse(JSON.stringify(schema, (key, value) => {
      if (key !== "description" || typeof value !== "string") return value;
      if (!JSON.stringify(lean.inputSchema).includes(JSON.stringify(value))) expect(reference).toContain(value);
    }));
    expect({ ...lean, description: undefined, inputSchema: shape(lean.inputSchema) })
      .toStrictEqual({ ...original, description: undefined, inputSchema: shape(original.inputSchema) });
  }
  // Local W39 check. Include instructions, result references, error recovery and continuation names.
  const names = new Set(tools.map(({ name }) => name));
  // Until W39 lands, include a conservative superset of its source references (even comments).
  const known = new Set<string>();
  for (const surface of FROZEN_TOOL_LIST_SURFACES) {
    for (const { name } of JSON.parse(await readFile(frozenToolListPath(surface), "utf8"))) known.add(name);
  }
  for (const dir of ["apps/research-mcp/src", ...(await readdir("packages")).map(pkg => "packages/" + pkg + "/src")]) {
    for (const file of await readdir(dir, { recursive: true })) {
      if (!/\.(?:ts|tsx|mts|js)$/u.test(file)) continue;
      const source = await readFile(dir + "/" + file, "utf8");
      for (const word of source.match(/[A-Za-z0-9_]+/gu) ?? []) {
        if (known.has(word)) expect(names.has(word), file + ": " + word).toBe(true);
      }
    }
  }
  for (const word of references.join(" ").match(/\b[a-z]+(?:_[a-z]+)+\b/gu) ?? []) {
    if (known.has(word)) expect(names.has(word), word).toBe(true);
  }
  for (const match of references.join(" ").matchAll(/\b(?:call|invoke|retry|calling) `?([a-z]+(?:_[a-z]+)+)\b/gu)) {
    expect(names.has(match[1]), match[1]).toBe(true);
  }
  for (const name of ["continue_open_full_text", "audit_youtube_video_community", "manage_research_access",
    "finalize_research", "submit_lesson_candidate"]) expect(names.has(name), name).toBe(true);
}, 30000);

it("serves the three frozen current catalogs over HTTP while the lean trial is enabled", async () => {
  vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
  vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "on");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const issuerUrl = new URL("https://issuer.example/");
  const primaryResource = new URL("https://mcp.example/mcp");
  const claudeResource = new URL("https://mcp.example/mcp/claude");
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 42),
  });
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("dev"));
  const jwks = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "catalogs" }] });
  const oauth = (resourceUrl: URL) => createJwtOAuthResourceServer({
    resourceUrl, issuerUrl, jwks, allowedClientIds: ["client"],
  });
  const server = createAskRigorHttpServer({
    publicServerEnabled: true, researchContributorAccessService: service,
    oauthResourceServer: oauth(primaryResource), claudeOAuthResourceServer: oauth(claudeResource),
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    for (const surface of FROZEN_TOOL_LIST_SURFACES) {
      const resourceUrl = surface === "claude" ? claudeResource : primaryResource;
      const token = await new SignJWT({
        iss: issuerUrl.href, aud: resourceUrl.href, client_id: "client", scope: "research:use", sub: "dev",
      }).setExpirationTime("5m").setProtectedHeader({ alg: "RS256", kid: "catalogs" }).sign(privateKey);
      const path = surface === "mcp" ? "/mcp" : "/mcp/" + surface;
      const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
        method: "POST",
        headers: { accept: "application/json, text/event-stream", "content-type": "application/json",
          authorization: "Bearer " + token },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      expect(response.status, path).toBe(200);
      const wire = await response.text();
      const json = JSON.parse(response.headers.get("content-type")?.includes("text/event-stream")
        ? wire.match(/^data: (.+)$/mu)![1]! : wire);
      const expected = JSON.parse(await readFile(frozenToolListPath(surface), "utf8"));
      // The HTTP server adds the catalog digest to the three version-field descriptions.
      // The frozen fixture omits the self-referential version. Gemini compacts this
      // field to its unchanged short wording. Compare every value and field. HTTP may reorder object keys.
      const version = digestCanonicalJson(expected).slice(0, 16);
      if (surface !== "gemini") {
        for (const tool of expected) {
          const field = tool.inputSchema.properties?.tool_list_version;
          if (field) field.description = toolListVersionDescription(version);
        }
      }
      expect(json.result.tools, path).toStrictEqual(expected);
    }
  } finally {
    server.close();
    await once(server, "close");
  }
}, 30000);

it.each([undefined, false])("returns a successful result unchanged with isError=%s", async (isError) => {
  const operation = RESEARCH_OPERATIONS.find(tool => tool.name === "get_protocol_manifest")!;
  const result = {
    content: [{ type: "text" as const, text: "Existing guidance" }],
    structuredContent: { ok: true, receipt: "synthetic-receipt" },
    _meta: { "synthetic/meta": { retained: true } },
    ...(isError === undefined ? {} : { isError }),
  };
  const original = structuredClone(result);
  const { withReference } = leanPublication(operation, async () => result);
  const returned = await withReference({}, {});
  expect(returned).toBe(result);
  expect(returned).toStrictEqual(original);
  expect(returned.content).toEqual([{ type: "text", text: "Existing guidance" }]);
});

it("checks the bearer and dev list on each request and retains main entitlements and stale-list warnings", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const resourceUrl = new URL("https://mcp.example/mcp");
  const issuerUrl = new URL("https://issuer.example/");
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 42),
  });
  const server = createAskRigorHttpServer({
    publicServerEnabled: true, researchContributorAccessService: service,
    oauthResourceServer: createJwtOAuthResourceServer({
      resourceUrl, issuerUrl, allowedClientIds: ["client"],
      jwks: createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "trial" }] }),
    }),
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const token = (sub: string, scope = "research:use") => new SignJWT({
      iss: issuerUrl.href, aud: resourceUrl.href, client_id: "client", scope, sub,
    }).setExpirationTime("5m").setProtectedHeader({ alg: "RS256", kid: "trial" }).sign(privateKey);
    const dev = await token("dev");
    const other = await token("other");
    const post = (bearer: string, params?: object, path = "/mcp/lean") =>
      fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
        method: "POST", headers: { accept: "application/json, text/event-stream", "content-type": "application/json",
          ...(bearer ? { authorization: "Bearer " + bearer } : {}) },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: params ? "tools/call" : "tools/list", params }),
      });
    const manifest = (version: string) => ({ name: "get_protocol_manifest",
      arguments: { protocol: "hrp", tool_list_version: version } });
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("dev"));
    for (const mode of [undefined, "off", "on"]) {
      vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", mode);
      expect((await post(dev)).status).toBe(404);
    }
    vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
    for (const bearer of ["", "invalid"]) expect((await post(bearer)).status).toBe(401);
    expect((await post(other)).status).toBe(403);
    expect((await post(other, manifest(digest))).status).toBe(403);
    const noScope = await post(await token("dev", "cases:review"));
    expect([401, 403]).toContain(noScope.status);
    const main = await toolListVersionOf(frozenSurfaceServer("mcp"));
    const [standard, lean] = await Promise.all([post(dev, undefined, "/mcp"), post(dev)]);
    expect(await standard.text()).toContain(main);
    expect(await lean.text()).toContain(digest);
    const current = await (await post(dev, manifest(digest))).text();
    expect(current).not.toContain("Reference for get_protocol_manifest");
    expect(current).not.toContain("older than");
    expect(await (await post(dev, manifest(main))).text()).toContain("older than");
    for (const [params, reason] of [
      [{ name: "load_protocol", arguments: { protocol: "hrp", section: "index" } }, "Choose free contributor mode or activate an existing paid private entitlement"],
      [{ name: "review_evidence_gap_submissions", arguments: { gap_slug: "prolactinoma-spontaneous-remission" } }, "lacks the cases:review permission"],
      [{ name: "review_research_contribution", arguments: { action: "inspect" } }, "not an allowed AskRigor owner reviewer"],
    ] as const) {
      for (const path of ["/mcp", "/mcp/lean"]) {
        const refusal = await (await post(dev, params, path)).text();
        expect(refusal).toContain('"isError":true');
        expect(refusal).toContain(reason);
        if (path === "/mcp/lean") expect(refusal).toContain("Reference for " + params.name);
        else expect(refusal).not.toContain("Reference for " + params.name);
      }
    }
    // Keep this authorized dev token and the digest cached by the earlier tools/list.
    vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", undefined);
    expect((await post(dev, manifest(digest))).status).toBe(404);
    expect((await post(dev, manifest(main), "/mcp")).status).toBe(200);
    vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
    expect((await post(dev, manifest(digest))).status).toBe(200);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
    expect((await post(dev, manifest(digest))).status).toBe(403);
  } finally {
    server.close();
    await once(server, "close");
  }
}, 30000);
