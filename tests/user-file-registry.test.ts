import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { issueRegistryPaperReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";

const SECRET = "invented-registry-receipt-secret-for-testing";
const DOI = "10.1000/example";
const TITLE = "Invented published paper";
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function resolveResult(type: string, userFile: boolean, title = TITLE) {
  vi.stubEnv("CROSSREF_MAILTO", "research@example.test");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    status: "ok", "message-type": "work", message: {
      DOI, type, title: [title], resource: { primary: { URL: "https://example.test/paper" } }
    }
  }), { status: 200 })));
  const server = createAskRigorServer();
  const client = new Client({ name: "user-file-registry-test", version: "1" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const result = await client.callTool({ name: "resolve_doi", arguments: {
      doi_or_citation: DOI, ...(userFile ? { later_inputs: { user_file: true } } : {})
    } });
    expect(result.isError).not.toBe(true);
    return result;
  } finally { await server.close(); }
}

async function resolve(type: string, userFile: boolean, title = TITLE) {
  const result = await resolveResult(type, userFile, title);
  return verifyResearchReceipt(result.structuredContent!.research_receipt as string, { secret: SECRET });
}

describe("a registered title for a chat file's public DOI", () => {
  it("makes the no-quotes exception explicit only for the file reading", async () => {
    const file = await resolveResult("journal-article", true);
    const publicCopy = await resolveResult("journal-article", false);
    const text = JSON.stringify(file.content);
    expect(text).toContain("For this paper this replaces every other direction to copy its sentences or conclusion or to quote who paid: leave it out of source_lines and give no funding_quote for it. A separate public copy you read here follows the ordinary rules.");
    expect(JSON.stringify(publicCopy.content)).not.toContain("leave it out of source_lines");
  });
  it("signs the public journal title only on the explicit opt-in", async () => {
    expect(await resolve("journal-article", true)).toMatchObject({ ok: true, kind: "doi_resolution",
      claims: { doi: DOI, published_title: TITLE } });
    expect(await resolve("journal-article", false)).not.toMatchObject({ claims: { published_title: TITLE } });
  });
  it.each(["posted-content", "book-chapter", "report", "proceedings-article", "dataset"])("accepts the title of any matching registered work: %s", async type => {
    expect(await resolve(type, true)).toMatchObject({ ok: true, kind: "doi_resolution",
      claims: { doi: DOI, published_title: TITLE } });
  });
  it("signs a shortened long registered title rather than losing it", async () => {
    // Unicode percent encoding exhausts the receipt before the title looks especially long.
    const longTitle = "Invented comparative report: " + "é".repeat(420);
    const result = await resolve("report", true, longTitle);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Expected a signed receipt");
    const signed = result.claims.published_title;
    expect(typeof signed).toBe("string");
    expect((signed as string).endsWith("…")).toBe(true);
    expect(longTitle.startsWith((signed as string).slice(0, -1))).toBe(true);
  });
  it("keeps a title out when no opt-in was given and does not alter the ordinary receipt", () => {
    const opts = { secret: SECRET, now: () => new Date(0) };
    const claims = { doi: DOI };
    const old = issueRegistryPaperReceipt("doi_resolution", claims, undefined, opts);
    expect(verifyResearchReceipt(old, opts)).toMatchObject({ ok: true, claims });
    expect(verifyResearchReceipt(old, opts)).not.toMatchObject({ claims: { published_title: expect.any(String) } });
  });
});
