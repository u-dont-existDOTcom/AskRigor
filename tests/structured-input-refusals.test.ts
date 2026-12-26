import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GEMINI_RUN_ROUTE, issueGeminiRun } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { connectorLessonCandidateSchema } from "../apps/research-mcp/src/lessons/contracts.js";
import { RESEARCH_USE_SCOPE } from "../apps/research-mcp/src/oauth-resource-server.js";
import { textOnly } from "./helpers/text-payload.js";
import { lessonDiagnostics } from "./fixtures/lesson-diagnostics.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (original) => ({
  ...await original<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire,
}));
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");

const lesson = "submit_lesson_candidate";
const fullText = "acquire_open_full_text";
const doi = "10.1000/fixture-input-contract";
const marker = "synthetic-private-value";
const candidate = {
  ...lessonDiagnostics, consent_scope: "once", evidence_basis: "assistant_self_check",
  general_lesson: "When a fixture fails, give the application enough detail to correct the call.",
  expected_behavior: "Report the exact choices permitted by the runtime contract.",
  failure_reason: "The application omitted required choices.",
  synthetic_regression_example: "A synthetic category is absent from the list.",
};
const categories = connectorLessonCandidateSchema.shape.category.options;
const submit = vi.fn(async () => ({ status: "privacy_rejected" as const, retryable: false as const,
  reason_code: "unsafe_candidate" as const }));

afterEach(() => {
  vi.unstubAllEnvs();
  submit.mockClear();
  acquire.mockReset();
});

async function connected(surface: "/mcp" | "/mcp/claude" | "/mcp/gemini", use: (client: Client) => Promise<void>) {
  const server = createAskRigorServer(surface === GEMINI_RUN_ROUTE ? "gemini" : "standard",
    { mcpSurface: surface, geminiFinalCheckMode: "on", lessonSubmission: submit });
  const client = new Client({ name: "input-refusal-test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const send = a.send.bind(a);
  a.send = (message) => send(message, { authInfo: { token: "fixture", clientId: "fixture",
    scopes: [RESEARCH_USE_SCOPE], expiresAt: Date.now() / 1000 + 600, extra: { subject: "fixture" } } });
  try {
    await server.connect(b);
    await client.connect(a);
    // The SDK checks even an error's structured content against any output schema it has loaded.
    await client.listTools();
    await use(client);
  } finally {
    await client.close();
    await server.close();
  }
}

describe.each(["/mcp", "/mcp/claude", "/mcp/gemini"] as const)("structured input corrections on %s", (surface) => {
  // ChatGPT receives no automatic JSON mirror. Even a client that masks structured errors can read the first block.
  const meta = surface === "/mcp" ? { _meta: { "openai/locale": "en" } } : {};

  it("gives every accepted category for absent or wrong values without submitting or repeating the input", async () => {
    await connected(surface, async (client) => {
      for (const fields of [{}, { category: marker }, { category: { private: marker } }, { [marker]: marker }]) {
        const result = await client.callTool({ name: lesson, ...meta, arguments: { ...candidate, ...fields } });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toMatchObject({ ok: false, status: "invalid_input", retryable: false,
          error: { code: "invalid_input", field: "category", allowed_values: categories } });
        expect(result.structuredContent).not.toHaveProperty("candidate_id");
        expect(JSON.stringify(result)).not.toContain(marker);
        expect(JSON.parse(textOnly(result)[0]!).error).toMatchObject({ field: "category", allowed_values: categories,
          message: expect.stringContaining("category:") });
      }
    });
    expect(submit).not.toHaveBeenCalled();
  });

  it("gives both query bounds and item lengths without attempting the search or signing a receipt", async () => {
    const secret = "synthetic-signing-key-for-input-refusals";
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", secret);
    const binding = { secret, account: "fixture", route: GEMINI_RUN_ROUTE };
    const run = surface === GEMINI_RUN_ROUTE ? { run: issueGeminiRun(binding, Date.now()) } : {};
    await connected(surface, async (client) => {
      for (const search of [{}, { [marker]: marker }, { queries: marker }, { queries: [marker] }, { queries: Array(13).fill(marker) },
        { queries: ["  a ", marker] }, { queries: [marker.repeat(20), marker] }, { queries: [marker, { private: marker }] }]) {
        const result = await client.callTool({ name: fullText, ...meta, arguments: { ...run, doi, public_copy_search: search } });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toMatchObject({ ok: false, status: "invalid_input", discovery_attempts: [],
          error: { code: "invalid_input", field: "public_copy_search.queries", min_items: 2, max_items: 12,
            item_min_length: 3, item_max_length: 400 } });
        expect(result.structuredContent).not.toHaveProperty("gemini_receipt");
        expect(result.structuredContent).not.toHaveProperty("research_receipt");
        expect(JSON.stringify(result)).not.toContain(marker);
        expect(JSON.parse(textOnly(result)[0]!).error).toMatchObject({ field: "public_copy_search.queries",
          min_items: 2, max_items: 12, item_min_length: 3, item_max_length: 400 });
      }
    });
    expect(acquire).not.toHaveBeenCalled();
  });
});

it("leaves unrelated validation errors and each valid category's service response alone", async () => {
  await connected("/mcp", async (client) => {
    for (const call of [
      { name: lesson, arguments: { ...candidate, category: "other", evidence_basis: marker } },
      { name: fullText, arguments: { doi: marker, public_copy_search: { queries: ["abc", "def"] } } },
      { name: fullText, arguments: { doi, "public_copy_search.queries": marker } },
    ]) {
      const result = await client.callTool(call);
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toBeUndefined();
    }
    expect(acquire).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    for (const category of categories) {
      const result = await client.callTool({ name: lesson, arguments: { ...candidate, category } });
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toEqual({ status: "privacy_rejected", retryable: false, reason_code: "unsafe_candidate" });
      expect(textOnly(result)).toContain("Not saved: the privacy check found personal or identifying details. Rewrite the lesson in general terms, show it to the user again and ask before resubmitting.");
    }
    expect(submit).toHaveBeenCalledTimes(categories.length);
  });
});

it("keeps provider timeouts distinct from invalid input at both valid bounds and with the search omitted", async () => {
  const attempt = { route: "europe_pmc", result: "error", failure_kind: "timeout", retryable: true };
  acquire.mockResolvedValue({ access_status: "error", data: { requested_doi: doi, discovery_attempts: [attempt],
    acquisition_state: "PROVIDER_UNAVAILABLE", access_boundary: "Synthetic provider timeout." } });
  await connected("/mcp", async (client) => {
    for (const fields of [{}, { public_copy_search: { queries: ["abc", "x".repeat(400)] } },
      { public_copy_search: { queries: Array(12).fill("abc") } }]) {
      const result = await client.callTool({ name: fullText, arguments: { doi, ...fields } });
      expect(result.structuredContent).toMatchObject({ status: "possibly_useful_lead", acquisition_state: "PROVIDER_UNAVAILABLE",
        discovery_attempts: [attempt] });
      expect(result.structuredContent).not.toHaveProperty("error");
    }
  });
  expect(acquire).toHaveBeenCalledTimes(3);
});
