import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { expect, it, vi } from "vitest";
import { createResearchPlanner, refusalCategoryOf } from "../apps/research-mcp/src/research-planner.js";
import { createResearchReviewer } from "../apps/research-mcp/src/research-reviewer.js";
import { createMeaningJudge } from "../apps/research-mcp/src/meaning-judge.js";
import { createPersonReader } from "../apps/research-mcp/src/atlas/person-reading.js";
import { createSecondReader } from "../apps/research-mcp/src/second-reader.js";
import type Anthropic from "@anthropic-ai/sdk";

const KEY = "sk-ant-api03-synthetic-w153-key-never-real-0123456789";
const KEY_FILE = "/synthetic/w153-key";
const source = { asked: "Does the synthetic fixture work?", researchTarget: "Synthetic fixture research",
  quickAnswer: "The fixture has no result.", claims: ["The fixture has no result."] };

it("records byte-exact bodies from four SDK paths and the separate second reader through a loopback server", async () => {
  const requests: { path: string; body: string; workspace: string | undefined; beta: string | undefined }[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    requests.push({ path: req.url!, body: Buffer.concat(chunks).toString("utf8"),
      workspace: req.headers["anthropic-workspace-id"] as string | undefined,
      beta: req.headers["anthropic-beta"] as string | undefined });
    res.writeHead(200, { "Content-Type": "application/json", "request-id": "req_synthetic_w153" });
    res.end(JSON.stringify(req.url === "/chat/completions"
      ? { choices: [{ message: { content: '{"findings":[]}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }
      : { id: "msg_synthetic", type: "message", role: "assistant", model: "claude-opus-5-5",
        stop_reason: "refusal", stop_sequence: null, stop_details: { type: "refusal", category: "general_harms", explanation: null },
        content: [], usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("expected loopback TCP");
  const base = "http://127.0.0.1:" + address.port;
  // The real production SDK factories are used. Only their final fetch transport is redirected;
  // the repository network fence also refuses all non-loopback sockets.
  const original = globalThis.fetch;
  const reroute: typeof fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    expect(["https://api.anthropic.com", "https://fixture.invalid"].includes(url.origin)).toBe(true);
    expect(req.method).toBe("POST");
    return original(base + url.pathname + url.search, { method: req.method, headers: req.headers,
      body: await req.text(), signal: req.signal, redirect: "error" });
  };
  vi.stubGlobal("fetch", reroute);
  const common = { readFile: (name: string) => {
    if (name === KEY_FILE) return KEY;
    throw Object.assign(new Error("synthetic missing state"), { code: "ENOENT" });
  }, writeFile: () => undefined, now: () => Date.parse("2026-12-01T12:00:00Z"), log: () => undefined };
  try {
    const planner = createResearchPlanner({ ...common, env: { ASKRIGOR_RESEARCH_PLANNER: "on",
      ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: KEY_FILE, ASKRIGOR_RESEARCH_PLANNER_WORKSPACE_ID: "wrkspc_01ABCDEFGH" } });
    const reviewer = createResearchReviewer({ ...common, env: { ASKRIGOR_RESEARCH_REVIEWER: "on",
      ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: KEY_FILE, ASKRIGOR_RESEARCH_REVIEWER_WORKSPACE_ID: "wrkspc_01ABCDEFGH" } });
    const judge = createMeaningJudge({ ...common, env: { ASKRIGOR_MEANING_JUDGE: "on",
      ASKRIGOR_MEANING_JUDGE_KEY_FILE: KEY_FILE, ASKRIGOR_MEANING_JUDGE_WORKSPACE_ID: "wrkspc_01ABCDEFGH" } });
    const person = createPersonReader({ ...common, env: { ASKRIGOR_ATLAS_PERSON_READING_KEY_FILE: KEY_FILE,
      ASKRIGOR_ATLAS_PERSON_READING_WORKSPACE_ID: "wrkspc_01ABCDEFGH" } })!;
    const second = createSecondReader({ env: { ASKRIGOR_SECOND_READER: "on", ASKRIGOR_SECOND_READER_BASE_URL: "https://fixture.invalid",
      ASKRIGOR_SECOND_READER_MODEL: "fixture", ASKRIGOR_SECOND_READER_KEY: "fixture-not-real-key", ASKRIGOR_SECOND_READER_PRICE_IN: "1",
      ASKRIGOR_SECOND_READER_PRICE_OUT: "1" }, fetch: reroute, log: () => undefined });
    expect(planner.enabled && reviewer.enabled && judge.enabled && second.enabled).toBe(true);
    const plan = await planner.plan(source, "synthetic-account");
    const review = await reviewer.review({ asked: source.asked, researchTarget: source.researchTarget, answer: source.quickAnswer }, "synthetic-account");
    const judgment = await judge.judge({ answer: source.quickAnswer, comments_read: false, card: null, comparison: [],
      key_sources: [], limits: [], source_lines: [], significance_mentions: [] });
    const reading = await person.read({ publicationNumber: 123 } as Parameters<typeof person.read>[0],
      { sentences: [{ n: 1, text: source.quickAnswer }], sources: [], cited: [], forum: null, videos: [], taken_off: [], check_again: null });
    const secondReading = await second.readAnswer(source.quickAnswer, { safety_claims: [], key_terms: [], scale_results: [] });
    expect(plan.planning).toMatchObject({ status: "skipped", reason: "refusal" });
    expect(review.reviewing).toMatchObject({ status: "skipped", reason: "refusal" });
    expect(judgment.judgment).toMatchObject({ status: "skipped", reason: "refusal" });
    expect(reading).toMatchObject({ failure: "refusal", refusalCategory: "general_harms" });
    expect(secondReading).toEqual({ status: "ran", findings: [] });
    expect(requests).toHaveLength(5);
    expect(requests.slice(0, 4).map(r => r.path)).toEqual(Array(4).fill("/v1/messages"));
    expect(requests.slice(0, 4).map(r => r.workspace)).toEqual(Array(4).fill("wrkspc_01ABCDEFGH"));
    expect(requests[4]!.path).toBe("/chat/completions");
    // Byte-for-byte baseline from SDK 1.18.0, hosted run 51974507750 (synthetic bodies only).
    expect(requests.map(r => createHash("sha256").update(r.body).digest("hex"))).toEqual([
      "f2d41d913be293645baa813bb81145e8e11ba5c2c4bb1d792938bab6d0d8ab82",
      "075fa5855bcd8c0b76b7ddde19bc1ad854b392738b268d22e1f772aaad632a3b",
      "0244a26a8a8ab311f8b84c631ddeb37553c03f798621fc76b8f0ffc5cddc9bf9",
      "09f5962015593491955391fde5d7d55c6e9cfbad8e1d6d6bc6e958cb7e948910",
      "1f92938d1ef193305f31e80ddc115c2f9dc062c243cf8039b078fb8566f13171",
    ]);
    for (const [i, name] of ["planner", "reviewer", "meaning", "person", "second"].entries()) {
      const { body, path, workspace, beta } = requests[i]!;
      expect(body).not.toContain(KEY);
      console.info("W153_WIRE " + JSON.stringify({ name, path, workspace, beta, bytes: Buffer.byteLength(body),
        sha256: createHash("sha256").update(body).digest("hex") }));
    }
  } finally {
    vi.unstubAllGlobals();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

it("refusal category is optional and does not take explanations or non-refusal shapes", () => {
  const extract = (stop_details: unknown) => refusalCategoryOf({ stop_details } as Anthropic.Beta.BetaMessage);
  expect(extract({ type: "refusal", category: "bio", explanation: "not logged" })).toBe("bio");
  expect(extract({ type: "schema_enforcement_failed" })).toBeUndefined();
  expect(extract(null)).toBeUndefined();
});
