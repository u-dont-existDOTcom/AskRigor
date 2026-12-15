import type Anthropic from "@anthropic-ai/sdk";

import {
  createResearchPlanner,
  type ResearchPlannerClient,
  type ResearchPlannerSource,
} from "../../apps/research-mcp/src/research-planner.js";

type Messages = Anthropic.Beta.MessageCreateParamsNonStreaming;

type SyntheticCharge = { charge: number; funding: "credit" | "other" };

export type PilotReply = SyntheticCharge & {
  model: string;
  text: string;
  finish: "stop" | "length" | "refusal";
  input: number;
  output: number;
  searches?: readonly string[];
};

type ChatRequest = {
  model: string;
  max_tokens: number;
  reasoning_effort: string;
  response_format: { type: "json_schema"; json_schema: { name: string; strict: true; schema: unknown } };
  messages: ReadonlyArray<{ role: string; content: unknown }>;
  venice_parameters: { include_venice_system_prompt: false; enable_web_search: "off" };
};

export type FakeEndpoint = {
  chat: (request: ChatRequest, signal: AbortSignal | undefined) => Promise<PilotReply | 400 | 402 | 429>;
  search: (request: { query: string }, signal: AbortSignal | undefined) => Promise<(SyntheticCharge & { results: readonly string[] }) | "error">;
};

const OWNER = "pilot-owner";
const HOLD = 80_000; // Invented worst-case reservation in millionths of a dollar.

function toMessages(reply: PilotReply, searches: number): Anthropic.Beta.BetaMessage {
  return {
    id: "msg_synthetic", type: "message", role: "assistant", model: reply.model,
    stop_reason: { stop: "end_turn", length: "max_tokens", refusal: "refusal" }[reply.finish],
    stop_sequence: null,
    content: [{ type: "text", text: reply.text, citations: null }],
    usage: { input_tokens: reply.input, output_tokens: reply.output,
      server_tool_use: { web_search_requests: searches } },
  } as Anthropic.Beta.BetaMessage;
}

function planner(client: ResearchPlannerClient, timeoutSeconds?: number) {
  return createResearchPlanner({
    env: {
      ASKRIGOR_RESEARCH_PLANNER: "on",
      ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "invented-key-file",
      ASKRIGOR_RESEARCH_PLANNER_TIMEOUT_SECONDS: timeoutSeconds?.toString(),
    },
    readFile: () => "sk-ant-synthetic-venice-planner-offline-only",
    client: () => client,
    log: () => {},
  });
}

export function plannerPilot({
  endpoint, direct, enabled = true, capable = true, forward = false, credit = HOLD * 3, timeoutSeconds,
}: {
  endpoint: FakeEndpoint;
  direct: ResearchPlannerClient;
  enabled?: boolean;
  capable?: boolean;
  forward?: boolean;
  credit?: number;
  timeoutSeconds?: number;
}) {
  let available = credit;
  let stopped = false;
  const events: string[] = [];
  const receipts: { model: string; charge: number; searches?: number }[] = [];
  const send = async (body: Messages, options?: { signal?: AbortSignal | null }) => {
    if (stopped || available < HOLD) {
      events.push("credit_unavailable");
      throw new Error("Synthetic credit unavailable");
    }
    const format = body.output_config?.format;
    const effort = body.output_config?.effort;
    const [searchTool] = body.tools ?? [];
    if (!capable || format?.type !== "json_schema" || effort === undefined || effort === null ||
        searchTool?.type !== "web_search_20260209" || searchTool.max_uses !== 2 || !Array.isArray(body.system) ||
        !body.system.every(({ cache_control }) => cache_control?.type === "ephemeral") || body.fallbacks !== "default") {
      events.push("capability_unavailable");
      throw new Error("Synthetic capability unavailable");
    }

    available -= HOLD;
    events.push("reserved");
    const signal = options?.signal ?? undefined;
    const request: ChatRequest = {
      model: body.model,
      max_tokens: body.max_tokens,
      reasoning_effort: effort,
      response_format: { type: "json_schema", json_schema: { name: "research_plan", strict: true, schema: format.schema } },
      messages: [
        ...(body.system ?? []).map((content) => ({ role: "system", content })),
        ...body.messages,
      ],
      venice_parameters: { include_venice_system_prompt: false, enable_web_search: "off" },
    };
    const reply = await endpoint.chat(request, signal);
    signal?.throwIfAborted();

    if (typeof reply === "number") {
      // A fake 400, 402 or 429 is declared unbilled by the fixture.
      available += HOLD;
      events.push("settled", `http_${reply}`);
      if (forward && (reply === 402 || reply === 429)) return direct.beta.messages.create(body, options);
      throw new Error("Synthetic provider rejection");
    }
    let knownCharge = 0;
    const recordCharge = ({ charge, funding }: SyntheticCharge) => {
      if (funding !== "credit" || !Number.isSafeInteger(charge) || charge < 0 || knownCharge + charge > HOLD) {
        stopped = true;
        events.push("unexpected_billing");
        throw new Error("Synthetic billing anomaly");
      }
      knownCharge += charge;
    };
    let searches = 0;
    let outcome: string | undefined;
    try {
      recordCharge(reply);
      if (reply.finish !== "stop") {
        outcome = reply.finish;
        return toMessages(reply, 0);
      }
      if (reply.searches === undefined || reply.searches.length > searchTool.max_uses) {
        outcome = "usage_unknown";
        throw new Error("Synthetic search usage unavailable");
      }

      const searchContext: { query: string; results: readonly string[] }[] = [];
      for (const query of reply.searches) {
        const response = await endpoint.search({ query }, signal);
        signal?.throwIfAborted();
        if (response === "error") {
          outcome = "search_error";
          throw new Error("Synthetic search failed");
        }
        recordCharge(response);
        searches += 1;
        searchContext.push({ query, results: response.results });
        events.push(response.results.length === 0 ? "searched_no_matches" : "searched_with_matches");
      }
      if (searches === 0) {
        outcome = "no_search";
        return toMessages(reply, 0);
      }

      // The second fake model response receives exactly the search results observed by the app.
      const grounded = await endpoint.chat({ ...request, messages: [
        ...request.messages, { role: "user", content: JSON.stringify({ synthetic_search_results: searchContext }) },
      ] }, signal);
      signal?.throwIfAborted();
      if (typeof grounded === "number") {
        outcome = `http_${grounded}`;
        throw new Error("Synthetic search follow-up rejected");
      }
      recordCharge(grounded);
      outcome = grounded.finish;
      return toMessages({ ...grounded, input: reply.input + grounded.input, output: reply.output + grounded.output },
        searches);
    } finally {
      if (outcome !== undefined && !signal?.aborted && !stopped) {
        available += HOLD - knownCharge;
        receipts.push({ model: reply.model, charge: knownCharge,
          ...(outcome === "usage_unknown" || outcome === "search_error" ? {} : { searches }) });
        events.push("settled", outcome);
      }
    }
  };

  const candidate = planner({ beta: { messages: { create: send } } }, timeoutSeconds);
  const reference = planner(direct, timeoutSeconds);
  return {
    plan: (source: ResearchPlannerSource, account = OWNER) =>
      (enabled && account === OWNER ? candidate : reference).plan(source, account),
    readDossierPrivacy: reference.readDossierPrivacy,
    events, receipts, balance: () => available, reservation: HOLD,
  };
}
