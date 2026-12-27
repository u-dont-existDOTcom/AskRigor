import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { issueRegistryPaperReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";

const SECRET = "invented-registry-receipt-secret-for-testing";
const DOI = "10.1000/example";
const TITLE = "Invented published paper";
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function resolve(type: string, userFile: boolean) {
  vi.stubEnv("CROSSREF_MAILTO", "research@example.test");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    status: "ok", "message-type": "work", message: {
      DOI, type, title: [TITLE], resource: { primary: { URL: "https://example.test/paper" } }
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
    return verifyResearchReceipt(result.structuredContent!.research_receipt as string, { secret: SECRET });
  } finally { await server.close(); }
}

describe("a registered title for a chat file's public DOI", () => {
  it("signs the public journal title only on the explicit opt-in", async () => {
    expect(await resolve("journal-article", true)).toMatchObject({ ok: true, kind: "doi_resolution",
      claims: { doi: DOI, published_title: TITLE } });
    expect(await resolve("journal-article", false)).not.toMatchObject({ claims: { published_title: TITLE } });
  });
  it.each(["posted-content", "book-chapter", "report", "proceedings-article", "dataset"])("accepts the title of any matching registered work: %s", async type => {
    expect(await resolve(type, true)).toMatchObject({ ok: true, kind: "doi_resolution",
      claims: { doi: DOI, published_title: TITLE } });
  });
  it("preserves the old registry receipt if the title cannot fit", () => {
    const opts = { secret: SECRET, now: () => new Date(0) };
    const claims = { doi: DOI };
    const old = issueRegistryPaperReceipt("doi_resolution", claims, undefined, opts);
    expect(issueRegistryPaperReceipt("doi_resolution", claims, undefined,
      { ...opts, publishedTitle: "a".repeat(4096) })).toBe(old);
    expect(verifyResearchReceipt(old, opts)).toMatchObject({ ok: true, claims });
  });
});
