import { createHash, scryptSync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { checkSense, senseCheckText, stripSenseCheck, type SenseCheckReader } from "../apps/research-mcp/src/sense-check.js";
import { createClaudeProvider } from "../apps/research-mcp/src/claude-provider.js";
import { senseCheckVeniceReader } from "../apps/research-mcp/src/sense-check-venice.js";

const wholeRead = { coverage: "complete", coverageReason: "" };
const question = "Explain the building's weekend access to a new tenant.";
const planted = [
  ["does_not_follow", ["The south door worked at noon.", "Both doors therefore work all weekend."], null],
  ["contradiction", ["La vitrina estará abierta el sábado al mediodía.", "La vitrina estará cerrada el sábado al mediodía."], null],
  ["circular_reasoning", ["The log is accurate because its entries are verified.", "The entries are verified because the log is accurate."], null],
  ["unexplained_term", ["Access requires a delta wedge."], "delta wedge"],
] as const;

function flag(kind: string, quotes: readonly string[], term: string | null, id = "a") {
  return { id, kind, quotes: quotes.map((text) => ({ role: "passage", text })), term,
    reason: "The reader identified a material issue.", repair: "Clarify the explanation." };
}

function review(kind: string | null, decision = "confirm", id = "a") {
  return { id, decision, kind, reason: "Independently assessed the passage." };
}

function declared(findings: unknown[], verdicts?: unknown[], secondCompany = "openai") {
  return { mode: "caller", first: { company: "anthropic", ...wholeRead, findings },
    ...(verdicts === undefined ? {} : { second: { company: secondCompany, ...wholeRead, verdicts } }) };
}

describe("the person's AI as the sense-check reader", () => {
  it.each(planted)("reports a confirmed %s for this exact draft without a server read", async (kind, quotes, term) => {
    const answer = quotes.join("\n\n");
    const reader = vi.fn<SenseCheckReader>();
    const result = await checkSense(declared([flag(kind, quotes, term)], [review(kind)]), answer, question, reader);
    expect(reader).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "complete", draft_sha256: createHash("sha256").update(answer).digest("hex"),
      fix: [{ kind }], notes: [] });
    expect(result.fix[0]!.quotes.map(({ start, end }) => answer.slice(start, end))).toEqual(quotes);
  });

  it("leaves a clean control unflagged and needs no second read", async () => {
    const result = await checkSense(declared([]), "The gate closes at six. A notice lists the time.", question);
    expect(result).toMatchObject({ status: "complete", fix: [], notes: [] });
    expect(senseCheckText(result)).toContain("declared no flags");
  });

  it.each(["Several witnesses showed up.", "This is repeated. This is repeated."])(
    "keeps an absent or ambiguous quotation open even after a declared confirmation", async (answer) => {
      const forged = "This is repeated.";
      const result = await checkSense(declared([flag("does_not_follow", [forged], null)], [review("does_not_follow")]),
        answer, question);
      expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ status: "open", quotes: [] }] });
    },
  );

  it("keeps same-company confirmation, conflicting classifications and missing or duplicated verdicts open", async () => {
    const [kind, quotes, term] = planted[0];
    const finding = flag(kind, quotes, term);
    const answer = quotes.join(" ");
    for (const request of [
      declared([finding], [review(kind)], "anthropic"),
      declared([finding], [review("contradiction")]),
      declared([finding], [review(kind), review(kind)]),
      declared([finding]),
    ]) {
      expect(await checkSense(request, answer, question)).toMatchObject({
        status: "partial", fix: [], notes: [{ status: "open" }],
      });
    }
  });

  it("returns rejections as notes and does not copy an unusable declaration into the result", async () => {
    const [kind, quotes, term] = planted[0];
    const rejected = await checkSense(declared([flag(kind, quotes, term)], [review(null, "reject")]), quotes.join(" "), question);
    expect(rejected).toMatchObject({ status: "complete", fix: [], notes: [{ status: "rejected" }] });
    const invalid = await checkSense({ unpublished: "private fixture detail" }, "", null);
    expect(invalid.status).toBe("unavailable");
    expect(JSON.stringify(invalid)).not.toContain("private fixture detail");
  });

  it("strips just the sense declaration from old clients' JSON-string later inputs", () => {
    expect(stripSenseCheck({ later_inputs: '{"sense_check":false,"ai_readings":"caller"}' }))
      .toEqual({ later_inputs: '{"ai_readings":"caller"}' });
  });
});

const FIRST = "claude-opus-5-5";
const SECOND = "openai-gpt-62-sol";
const model = (id: string) => ({ id, model_spec: {
  capabilities: { supportsReasoningEffort: true }, pricing: { input: { diem: 5 }, output: { diem: 20 } },
} });
const laterToday = "2026-11-30T23:59:00Z";
const fakeKey = "never-use-this-synthetic-key";
const salt = Buffer.alloc(16, 1);
const options = {
  env: {
    ASKRIGOR_VENICE_API_KEY: fakeKey,
    ASKRIGOR_VENICE_DATA_FLOW_APPROVED: "on",
    ASKRIGOR_VENICE_KEY_VERIFICATION: JSON.stringify({
      apiKeyType: "INFERENCE", limitPeriod: "EPOCH", consumptionLimits: { usd: 0, diem: 5 },
      keySalt: salt.toString("hex"), keyFingerprint: scryptSync(fakeKey, salt, 32).toString("hex"),
    }),
  },
  now: () => Date.parse("2026-11-30T12:00:00Z"),
};

function veniceFake({ first, second, credit = () => 5, cash = 0 }: {
  first: unknown; second?: unknown; credit?: () => number; cash?: number;
}) {
  const bodies: Record<string, unknown>[] = [];
  const log = vi.fn();
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    switch (new URL(String(url)).pathname) {
      case "/api/v1/models":
        return Response.json({ data: [model(FIRST), model(SECOND)] });
      case "/api/v1/api_keys/rate_limits":
        return Response.json({ data: { nextEpochBegins: laterToday, accessPermitted: true, balances: { DIEM: credit(), USD: cash } } });
      case "/api/v1/chat/completions": {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        bodies.push(body);
        const response = body.model === FIRST ? first : second;
        if (response instanceof Response) return response;
        return Response.json({ model: body.model, choices: [{ finish_reason: "stop",
          message: { content: JSON.stringify(response) } }], cost: { usd: 0, diem: 0.025 } });
      }
      default: throw new Error("Unexpected outbound route");
    }
  });
  return { bodies, log, fetcher, reader: senseCheckVeniceReader(createClaudeProvider({ ...options, fetcher, log })) };
}

describe("the owner's Venice-only sense-check fallback", () => {
  it("uses the two specified companies, sends only grounded clues and records both credit costs", async () => {
    const [kind, quotes, term] = planted[1];
    const first = { ...wholeRead, findings: [flag(kind, quotes, term)] };
    const fake = veniceFake({ first, second: { ...wholeRead, verdicts: [review(kind)] } });
    expect(await checkSense({ mode: "server" }, quotes.join(" "), question, fake.reader))
      .toMatchObject({ route: "venice", status: "complete", fix: [{ kind }] });
    expect(fake.bodies.map(({ model }) => model)).toEqual([FIRST, SECOND]);
    const second = fake.bodies[1]!;
    const messages = second.messages as { role: string; content: string }[];
    expect(JSON.parse(messages[1]!.content)).toEqual({ answer: quotes.join(" "), question,
      candidates: [{ id: "a", quotes }] });
    for (const body of fake.bodies) {
      expect(body).toMatchObject({ store: false, response_format: { type: "json_object" },
        venice_parameters: { include_venice_system_prompt: false, enable_web_search: "off",
          enable_web_scraping: false, enable_x_search: false, strip_thinking_response: true } });
    }
    expect(fake.log.mock.calls.map(([entry]) => entry)).toEqual([
      expect.objectContaining({ operation: "sense_check_first", cost_diem: 0.025, cost_usd: 0 }),
      expect.objectContaining({ operation: "sense_check_second", cost_diem: 0.025, cost_usd: 0 }),
    ]);
    expect(JSON.stringify(fake.log.mock.calls)).not.toContain(quotes[0]);
    expect(JSON.stringify(fake.log.mock.calls)).not.toContain(fakeKey);
  });

  it.each([[], [flag("does_not_follow", ["This quotation is not in the draft."], null)]])(
    "does not call a second model when no flag has a usable quotation (%j)", async (...findings) => {
      const fake = veniceFake({ first: { ...wholeRead, findings } });
      expect((await checkSense({ mode: "server" }, "The gate closes at six.", question, fake.reader)).fix).toEqual([]);
      expect(fake.bodies).toHaveLength(1);
    },
  );

  it("keeps a flag open when credit runs out between the reads and makes no paid fallback", async () => {
    const [kind, quotes, term] = planted[0];
    let snapshots = 0;
    const fake = veniceFake({ first: { ...wholeRead, findings: [flag(kind, quotes, term)] },
      credit: () => snapshots++ === 0 ? 5 : 0 });
    const result = await checkSense({ mode: "server" }, quotes.join(" "), question, fake.reader);
    expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ status: "open" }] });
    expect(senseCheckText(result)).toContain("today's Venice credit");
    expect(fake.bodies).toHaveLength(1);
    expect(fake.log).toHaveBeenCalledTimes(1);
    expect(fake.fetcher.mock.calls.every(([url]) => new URL(String(url)).hostname === "api.venice.ai")).toBe(true);
  });

  it("sends no inference if the provider reports cash funding", async () => {
    const fake = veniceFake({ first: { ...wholeRead, findings: [] }, cash: 1 });
    expect((await checkSense({ mode: "server" }, "A finished draft.", question, fake.reader)).status).toBe("unavailable");
    expect(fake.bodies).toHaveLength(0);
  });

  it("records an attempted read with unknown cost and stops if the provider gives no cost receipt", async () => {
    const fake = veniceFake({ first: Response.json({ model: FIRST, choices: [{ finish_reason: "stop",
      message: { content: JSON.stringify({ ...wholeRead, findings: [] }) } }] }) });
    expect((await checkSense({ mode: "server" }, "A finished draft.", question, fake.reader)).status).toBe("unavailable");
    expect(fake.bodies).toHaveLength(1);
    expect(fake.log).toHaveBeenCalledWith(expect.objectContaining({ cost_diem: null, cost_usd: null, outcome: "unreadable" }));
  });
});
