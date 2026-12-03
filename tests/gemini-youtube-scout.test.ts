import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  advanceGeminiYoutubeScoutBackground,
  deleteGeminiYoutubeScoutInteraction,
  geminiYoutubeScoutBackgroundCheckpointSchema,
  scoutGeminiYoutubeCandidates,
  type GeminiYoutubeCandidatePacket
} from "../packages/sources/src/index.js";
import { decodeScoutContinuation, encodeScoutContinuation } from "../apps/research-mcp/src/scout-continuation.js";

const CONFIG = {
  apiKey: "fixture-gemini-key",
  model: "fixture-gemini-model"
};
const INPUT = {
  researchTarget: "compare materially different programs for a painful hip",
  diagnosisStatus: "diagnosis_not_specified" as const,
  scoutInstructions: "Scout public YouTube candidates across distinct treatment programs."
};
const VIDEO_IDS = ["XpZHKGGCK-o", "0sZEvvPWq88", "qfPjRBqADKk"] as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

function packet(): GeminiYoutubeCandidatePacket {
  return {
    packet_name: "gemini_youtube_candidate_handoff",
    packet_version: "2.0",
    research_target: INPUT.researchTarget,
    diagnosis_status: INPUT.diagnosisStatus,
    discovery_queries: [
      { purpose: "firsthand_outcome", query: '"hip pain" "what worked for me"' },
      { purpose: "radical_outcome", query: '"growing my hip back"' },
      { purpose: "overlooked_intervention", query: '"hip pain" progressive loading' },
      { purpose: "overlooked_intervention", query: '"hip pain" aquatic program' },
      { purpose: "conventional_benefit", query: '"hip injection" relief experience' },
      { purpose: "conventional_negative", query: '"hip injection" failed flare' },
      { purpose: "overlooked_intervention", query: '"hip pain" diet program results' },
      { purpose: "firsthand_outcome", query: '"advanced hip arthritis" program experience' }
    ],
    candidates: VIDEO_IDS.map((videoId, index) => ({
      video_id: videoId,
      canonical_url: `https://www.youtube.com/watch?v=${videoId}`,
      title: `Candidate ${index + 1}`,
      channel: `Independent channel ${index + 1}`,
      target_distance: index === 0 ? "exact" : "adjacent",
      provisional_intervention_family: index === 0
        ? "nutrition_or_elimination"
        : index === 1
          ? "regenerative_or_biologic"
          : "local_mechanical",
      creator_claim_summary: `Provisional public-video-context summary ${index + 1}.`,
      provisional_specific_program: `Materially distinct program ${index + 1}.`,
      provisional_population_or_stage: "Population or stage provisionally described.",
      provisional_outcome_and_horizon: "Reported outcome and horizon provisionally described.",
      summary_basis: "gemini_public_search_or_video_context_not_transcript_verified_by_askrigor",
      why_surfaced: "May add nonredundant vocabulary for formal and community investigation."
    })),
    suggested_seed_video_ids: [VIDEO_IDS[0], VIDEO_IDS[1]],
    search_gaps: ["One queried program lacked an independent firsthand candidate."],
    disclosures: [
      "comments_not_retrieved",
      "provider_metadata_not_validated_by_gemini",
      "creator_claims_not_validated",
      "not_medical_advice"
    ]
  };
}

function compactPacketValue(value = packet()) {
  if (value.packet_version !== "2.0") throw new Error("fixture requires packet v2");
  return {
    packet_name: value.packet_name,
    packet_version: value.packet_version,
    research_target: value.research_target,
    diagnosis_status: value.diagnosis_status,
    discovery_query_rows: value.discovery_queries.map(({ purpose, query }) => [
      purpose,
      query
    ]),
    candidate_rows: value.candidates.map((candidate) => [
      candidate.video_id,
      candidate.canonical_url,
      candidate.title,
      candidate.channel,
      candidate.target_distance,
      candidate.provisional_intervention_family,
      candidate.creator_claim_summary,
      candidate.provisional_specific_program,
      candidate.provisional_population_or_stage,
      candidate.provisional_outcome_and_horizon,
      candidate.summary_basis,
      candidate.why_surfaced
    ]),
    suggested_seed_video_ids: value.suggested_seed_video_ids,
    search_gaps: value.search_gaps,
    disclosures: value.disclosures
  };
}

function compactPacket(value = packet()): string {
  return JSON.stringify(compactPacketValue(value));
}

function interactionResponse(
  output = compactPacket(),
  steps: Record<string, unknown>[] = [
    {
      type: "google_search_call",
      arguments: { queries: packet().discovery_queries.map(({ query }) => query) }
    },
    { type: "google_search_result", results: [] },
    { type: "model_output", content: [{ type: "text", text: output }] }
  ],
  includeId = true
): Response {
  return new Response(JSON.stringify({
    ...(includeId ? { id: "interaction-fixture-1" } : {}),
    status: "completed",
    model: CONFIG.model,
    steps,
    usage: {
      total_input_tokens: 1_000,
      total_output_tokens: 2_000,
      total_thought_tokens: 500,
      grounding_tool_count: [{ type: "google_search", count: 8 }]
    }
  }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}

function repairInteractionResponse(output = compactPacket()): Response {
  return new Response(JSON.stringify({
    status: "completed",
    model: CONFIG.model,
    steps: [
      { type: "model_output", content: [{ type: "text", text: output }] }
    ],
    usage: {
      total_input_tokens: 100,
      total_output_tokens: 200,
      total_thought_tokens: 50,
      grounding_tool_count: []
    }
  }), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}

describe("Gemini YouTube scout adapter", () => {
  it("requests Google-grounded structured output without putting the key in the URL or body", async () => {
    const fetchMock = vi.fn(async () => interactionResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("complete");
    expect(result.data).toMatchObject({
      response_id: "interaction-fixture-1",
      google_search_grounded: true,
      provider_storage_disabled: true,
      correction_attempted: false,
      provider_interaction_count: 1,
      usage: {
        total_input_tokens: 1_000,
        total_output_tokens: 2_000,
        total_thought_tokens: 500,
        google_search_queries: 8
      },
      packet: { packet_version: "2.0" }
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(String(url)).not.toContain(CONFIG.apiKey);
    const request = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(JSON.stringify(request)).not.toContain(CONFIG.apiKey);
    expect(request).toMatchObject({
      model: CONFIG.model,
      store: false,
      tools: [{ type: "google_search" }],
      generation_config: {
        max_output_tokens: 12_000,
        thinking_level: "medium"
      },
      response_format: {
        type: "text",
        mime_type: "application/json"
      }
    });
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(CONFIG.apiKey);
    const providerSchema = (
      request.response_format as Record<string, unknown>
    ).schema as Record<string, unknown>;
    const schemaText = JSON.stringify(providerSchema);
    expect(schemaText).not.toContain('"const"');
    expect(schemaText).not.toContain('"$schema"');
    expect(schemaText).not.toContain('"minLength"');
    expect(schemaText).not.toContain('"maxLength"');
    expect(schemaText).not.toContain('"pattern"');
    expect(schemaText).not.toContain('"format"');
    expect(schemaText).toContain('"packet_version"');
    expect(providerSchema).toMatchObject({
      properties: {
        discovery_query_rows: {
          type: "array",
          items: { type: "array", items: { type: "string" } }
        },
        candidate_rows: {
          type: "array",
          items: { type: "array", items: { type: "string" } }
        }
      },
      additionalProperties: false
    });
    expect(String(request.input)).toContain("AUTOMATED COMPACT TRANSPORT");
    expect(String(request.input)).toContain("exactly 12 strings");
    expect(String(request.input)).toContain(
      "broad treatment-choice or avoid-procedure target, return 8–16"
    );
  });

  it("carries finds without a visible video ID as title-only candidates instead of guessed IDs", async () => {
    const title = "GROWING MY HIP BACK - How I Restored Full Function Without Surgery";
    const withTitles = {
      ...compactPacketValue(),
      title_only_rows: [[title, "SHAPEFIXER", "First-person account of avoiding surgery"]]
    };
    const fetchMock = vi.fn(async () => interactionResponse(JSON.stringify(withTitles)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("complete");
    expect(result.data?.packet).toMatchObject({
      title_only_candidates: [{
        title,
        channel: "SHAPEFIXER",
        why_surfaced: "First-person account of avoiding surgery"
      }]
    });
    const request = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body)) as {
      input: string;
      response_format: { schema: { properties: Record<string, unknown>; required: string[] } };
    };
    expect(request.input).toContain("never guess or reconstruct one: add [title, channel, why_surfaced] to title_only_rows");
    expect(request.response_format.schema.required).toContain("title_only_rows");

    // An empty list adds nothing to the canonical packet.
    vi.stubGlobal("fetch", vi.fn(async () => interactionResponse(JSON.stringify({
      ...compactPacketValue(),
      title_only_rows: []
    }))));
    const empty = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);
    expect(empty.data?.packet).not.toHaveProperty("title_only_candidates");
  });

  it("turns comment-named leads into a targeted rediscovery section of the prompt", async () => {
    const fetchMock = vi.fn(async () => interactionResponse());
    vi.stubGlobal("fetch", fetchMock);

    await scoutGeminiYoutubeCandidates({ ...INPUT, rediscoveryLeads: ["gelatin", "dead hangs"] }, CONFIG);
    await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    const [withLeads, without] = fetchMock.mock.calls.map(([, init]) =>
      String((JSON.parse(String(init?.body)) as { input: string }).input)
    );
    expect(withLeads).toContain("TARGETED REDISCOVERY");
    expect(withLeads).toContain("- gelatin\n- dead hangs");
    expect(without).not.toContain("TARGETED REDISCOVERY");
  });

  it("asks Gemini for videos in the person's language, named in English, with the target left in English", async () => {
    const fetchMock = vi.fn(async () => interactionResponse());
    vi.stubGlobal("fetch", fetchMock);

    await scoutGeminiYoutubeCandidates({ ...INPUT, language: "fr" }, CONFIG);
    await scoutGeminiYoutubeCandidates({ ...INPUT, language: "pt-BR" }, CONFIG);
    // A well-formed tag with no known English name is sent as the tag.
    await scoutGeminiYoutubeCandidates({ ...INPUT, language: "qaa" }, CONFIG);
    await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    const [french, portuguese, unnamed, without] = fetchMock.mock.calls.map(([, init]) =>
      String((JSON.parse(String(init?.body)) as { input: string }).input)
    );
    expect(french).toContain(`AskRigor research target:\n${INPUT.researchTarget}\n`);
    expect(french).toContain("VIDEO LANGUAGE: French (fr).");
    expect(french).toContain("write every search in French, including the first-person probes");
    expect(portuguese).toContain("VIDEO LANGUAGE: Brazilian Portuguese (pt-BR).");
    expect(unnamed).toContain("VIDEO LANGUAGE: qaa.");
    expect(without).not.toContain("VIDEO LANGUAGE");

    // The background route that the MCP tool uses builds the same request.
    const backgroundFetch = vi.fn(async () => new Response(JSON.stringify({
      id: "interaction-language-1",
      status: "in_progress"
    }), { status: 200 }));
    vi.stubGlobal("fetch", backgroundFetch);
    await advanceGeminiYoutubeScoutBackground({ ...INPUT, language: "fr" }, CONFIG);
    expect(String((JSON.parse(String(backgroundFetch.mock.calls[0]![1]?.body)) as { input: string }).input))
      .toContain("VIDEO LANGUAGE: French (fr).");
  });

  it("sends no request for a language that is not a BCP 47 tag", async () => {
    const fetchMock = vi.fn(async () => interactionResponse());
    vi.stubGlobal("fetch", fetchMock);

    for (const language of ["French", "fr_FR", "fr-FR-x-jane", "speaks french"]) {
      await expect(scoutGeminiYoutubeCandidates({ ...INPUT, language }, CONFIG))
        .rejects.toThrow("Invalid Gemini YouTube scout input");
      await expect(advanceGeminiYoutubeScoutBackground({ ...INPUT, language }, CONFIG))
        .rejects.toThrow("Invalid Gemini YouTube scout input");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts the stateless live response shape without an interaction id", async () => {
    const fetchMock = vi.fn(async () => interactionResponse(
      compactPacket(),
      undefined,
      false
    ));
    vi.stubGlobal("fetch", fetchMock);

    const first = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);
    const second = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(first.access_status).toBe("complete");
    expect(first.primary_identifier).toMatch(/^sha256:[a-f0-9]{64}$/u);
    expect(first.data).toMatchObject({
      response_id: first.primary_identifier,
      provider_storage_disabled: true,
      correction_attempted: false,
      provider_interaction_count: 1
    });
    expect(second.primary_identifier).toBe(first.primary_identifier);
    expect(first.primary_identifier).not.toContain("Candidate");
  });

  it("rejects missing configuration before any provider request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(scoutGeminiYoutubeCandidates(INPUT, {
      ...CONFIG,
      apiKey: ""
    })).rejects.toThrow("Invalid Gemini YouTube scout configuration");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an ungrounded provider response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => interactionResponse(
      compactPacket(),
      [{ type: "model_output", text: compactPacket() }]
    )));

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error?.code).toBe("gemini_youtube_scout_ungrounded");
    expect(result.data).toEqual({});
  });

  it("rejects a packet whose declared searches do not match executed Google queries", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(
        compactPacket(),
        [
          {
            type: "google_search_call",
            arguments: {
              queries: Array.from({ length: 8 }, (_, index) => `different query ${index}`)
            }
          },
          { type: "google_search_result", result: [] },
          { type: "model_output", content: [{ type: "text", text: compactPacket() }] }
        ]
      ))
      .mockResolvedValueOnce(repairInteractionResponse(compactPacket()));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error?.code).toBe("gemini_youtube_scout_query_receipt_mismatch");
    expect(result.data).toEqual({});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("performs one no-search correction and combines provider usage", async () => {
    const invalid = compactPacketValue();
    invalid.candidate_rows[0]![11] = "";
    // The correction writes no text of its own: the empty why_surfaced becomes "not described" (P196).
    const corrected = compactPacketValue();
    corrected.candidate_rows[0]![11] = "not described";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(JSON.stringify(invalid)))
      .mockResolvedValueOnce(repairInteractionResponse(JSON.stringify(corrected)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("complete");
    expect(result.primary_identifier).toMatch(/^sha256:[a-f0-9]{64}$/u);
    expect(result.data).toMatchObject({
      usage: {
        total_input_tokens: 1_100,
        total_output_tokens: 2_200,
        total_thought_tokens: 550,
        google_search_queries: 8
      },
      correction_attempted: true,
      provider_interaction_count: 2,
      packet: { packet_version: "2.0" }
    });
    expect(result.raw_metadata).toMatchObject({ correction_attempted: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const repairRequest = JSON.parse(
      String(fetchMock.mock.calls[1]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(repairRequest.tools).toBeUndefined();
    expect(JSON.stringify(repairRequest)).not.toContain(CONFIG.apiKey);
    expect(String(repairRequest.input)).toContain("Safe validation issues");
    expect(String(repairRequest.input)).toContain("Executed Google Search queries");
    expect(String(repairRequest.input)).toContain("Write no new text");
    expect(String(repairRequest.input)).toContain("which becomes exactly not described");
    expect(String(repairRequest.input)).toContain("copy the research target and diagnosis status given below");
  });

  it("sends the retired kind in Spark's new output to the repair, naming only the 13 (owner answer 459 1a)", async () => {
    const legacy = packet();
    legacy.candidates[2]!.provisional_intervention_family = "behavioral_environmental";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(compactPacket(legacy)))
      .mockResolvedValueOnce(repairInteractionResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("complete");
    expect(result.data).toMatchObject({ correction_attempted: true });
    const repairInput = String(
      (JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as Record<string, unknown>).input
    );
    expect(repairInput).toContain("candidates.2.provisional_intervention_family");
    expect(repairInput).toContain("must be one of medication, regenerative_or_biologic");
    expect(repairInput).not.toContain("## Treatment kind");
  });

  it("fails a repair that keeps the retired kind, as one that keeps any wrong kind", async () => {
    const legacy = packet();
    legacy.candidates[2]!.provisional_intervention_family = "behavioral_environmental";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(compactPacket(legacy)))
      .mockResolvedValueOnce(repairInteractionResponse(compactPacket(legacy)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
  });

  it("reports the retired kind together with another row's error, so the one repair can fix both", async () => {
    const value = compactPacketValue();
    value.candidate_rows[1]![5] = "behavioral_environmental";
    value.candidate_rows[2]![4] = "unsupported_distance";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(JSON.stringify(value)))
      .mockResolvedValueOnce(repairInteractionResponse());
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("complete");
    const repairInput = String(
      (JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as Record<string, unknown>).input
    );
    expect(repairInput).toContain("candidates.2.target_distance");
    expect(repairInput).toContain("candidates.1.provisional_intervention_family");
  });

  it("puts the retired kind first in the repair's issues and reads it only from whole rows", async () => {
    const value = compactPacketValue();
    // A row of the wrong shape can't come back from a correction, and none is asked for when fewer than three finds
    // could stay (owner promise P196): a fourth video keeps three.
    const fourth = [...value.candidate_rows[2]!];
    fourth[0] = "extraVid003";
    fourth[1] = "https://www.youtube.com/watch?v=extraVid003";
    fourth[2] = "Candidate 4";
    value.candidate_rows.push(fourth);
    value.candidate_rows[1]![5] = "behavioral_environmental";
    value.candidate_rows[0]!.splice(4, 1);
    value.candidate_rows[0]![5] = "behavioral_environmental";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(JSON.stringify(value)))
      .mockResolvedValueOnce(repairInteractionResponse());
    vi.stubGlobal("fetch", fetchMock);

    await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    const repairInput = String(
      (JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as Record<string, unknown>).input
    );
    const issues = repairInput.slice(repairInput.indexOf("Safe validation issues"));
    expect(issues.indexOf("candidates.1.provisional_intervention_family")).toBeGreaterThan(-1);
    expect(issues.indexOf("candidates.1.provisional_intervention_family"))
      .toBeLessThan(issues.indexOf("candidate_rows.0"));
    expect(issues).not.toContain("candidates.0.provisional_intervention_family");
  });

  it("accepts each of the four new kinds in Spark's output without a repair", async () => {
    const value = packet();
    value.candidates[0]!.provisional_intervention_family = "exercise_or_training";
    value.candidates[1]!.provisional_intervention_family = "medication";
    value.candidates[2]!.provisional_intervention_family = "exposure_control";
    vi.stubGlobal("fetch", vi.fn(async () => interactionResponse(compactPacket(value))));

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("complete");
    expect(result.data).toMatchObject({ correction_attempted: false });
  });

  it("requires the current generic summary basis on new automated packets", async () => {
    const stalePacket = packet();
    for (const candidate of stalePacket.candidates) {
      if ("summary_basis" in candidate) {
        candidate.summary_basis =
          "spark_public_video_context_not_transcript_verified_by_askrigor";
      }
    }
    const staleOutput = compactPacket(stalePacket);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(staleOutput))
      .mockResolvedValueOnce(repairInteractionResponse(staleOutput));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect(result.data).toEqual({});
  });

  it("rejects invalid candidate packets without exposing raw output", async () => {
    const raw = '{"private_provider_detail":"do-not-return"}';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(raw))
      .mockResolvedValueOnce(repairInteractionResponse(raw));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect(JSON.stringify(result)).not.toContain("private_provider_detail");
  });

  it("keeps the strict packet parser authoritative over the compact provider schema", async () => {
    const incompletePacket = compactPacketValue();
    incompletePacket.candidate_rows[0]![5] = "unsupported_family";
    const invalidOutput = JSON.stringify(incompletePacket);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(invalidOutput))
      .mockResolvedValueOnce(repairInteractionResponse(invalidOutput));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect(result.data).toEqual({});
  });

  it("maps rate limits without returning provider body details", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      error: {
        reason: "private-quota-detail",
        message: "private provider message"
      }
    }), { status: 429 })));

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("rate_limited");
    expect(result.error).toMatchObject({
      code: "gemini_youtube_scout_rate_limited",
      http_status: 429,
      retryable: true
    });
    expect(JSON.stringify(result)).not.toContain("private-quota-detail");
    expect(JSON.stringify(result)).not.toContain("private provider message");
  });

  // 2026-10-06: Google refused every scout with this 402 once the key's prepaid credits ran out, and the
  // scout reported only a generic request failure.
  it("names used-up prepaid credits, without the provider's message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{
      error: { code: 402, message: "Your prepayment credits are depleted.", status: "RESOURCE_EXHAUSTED" }
    }]), { status: 402 })));

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("inaccessible");
    expect(result.error).toMatchObject({
      code: "gemini_youtube_scout_credits_depleted",
      http_status: 402,
      retryable: false
    });
    expect(JSON.stringify(result)).not.toContain("prepayment credits are depleted");
  });

  it("keeps a transport timeout retryable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    }));

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.access_status).toBe("error");
    expect(result.error).toMatchObject({
      code: "gemini_youtube_scout_request_failed",
      retryable: true
    });
  });

  // The regression logs of 1-2 Nov 2026: Google answered 50 scouts' start requests with a 4xx, and the scout kept
  // neither the status nor Google's message.
  it("marks a background start Google refuses with a 400 as never started, with its status and Google's reason", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      error: { code: 400, message: "User location is not supported for the API use.", status: "FAILED_PRECONDITION" }
    }), { status: 400 })));

    expect(await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG)).toMatchObject({
      kind: "boundary",
      frontier: {
        access_status: "error",
        error: { code: "gemini_youtube_scout_request_failed", http_status: 400, retryable: false }
      },
      never_started: { http_status: 400, google_reason: "User location is not supported for the API use." }
    });

    // Gemini may wrap its error in an array. Its message is kept on one line, without the key, at most 300 characters.
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([{
      error: { code: 400, message: `Invalid argument\nfor key ${CONFIG.apiKey}:\t${"x".repeat(400)}` }
    }]), { status: 400 })));
    const wrapped = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG);
    const kept = "Invalid argument for key [redacted]: ";
    expect(wrapped).toMatchObject({
      kind: "boundary",
      never_started: { http_status: 400, google_reason: kept + "x".repeat(300 - kept.length) }
    });
    expect(JSON.stringify(wrapped)).not.toContain(CONFIG.apiKey);
  });

  it("keeps the codes of a rate-limited or forbidden background start, which is not marked never started", async () => {
    for (const [status, code] of [
      [429, "gemini_youtube_scout_rate_limited"],
      [403, "gemini_youtube_scout_inaccessible"]
    ] as const) {
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
        error: { code: status, message: "private provider message" }
      }), { status })));

      const result = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG);

      expect(result).toMatchObject({ kind: "boundary", frontier: { error: { code, http_status: status } } });
      expect(result).not.toHaveProperty("never_started");
      expect(JSON.stringify(result)).not.toContain("private provider message");
    }
  });

  it("starts a temporarily stored background interaction and returns only an opaque checkpoint", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      id: "interaction-background-1",
      status: "in_progress"
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG);

    expect(result).toMatchObject({
      kind: "progress",
      checkpoint: {
        interaction_id: "interaction-background-1",
        phase: "INITIAL",
        provider_interaction_count: 1,
        poll_attempts: 0,
        executed_search_queries: []
      }
    });
    expect(JSON.stringify(result)).not.toContain("fixture-gemini-key");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions"
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({
      background: true,
      store: true,
      tools: [{ type: "google_search" }]
    });
    expect((init?.headers as Record<string, string>)["Api-Revision"]).toBe(
      "2026-05-20"
    );
  });

  it("polls, deletes, and returns a completed grounded background frontier", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse())
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, {
      interaction_id: "interaction-background-1",
      phase: "INITIAL",
      provider_interaction_count: 1,
      poll_attempts: 0,
      executed_search_queries: []
    });

    expect(result.kind).toBe("complete");
    if (result.kind !== "complete") throw new Error("expected completion");
    expect(result.frontier).toMatchObject({
      access_status: "complete",
      data: {
        provider_storage_disabled: false,
        provider_interaction_delete_requested: true,
        packet: { packet_version: "2.0" }
      }
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "/interactions/interaction-background-1"
    );
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("DELETE");
  });

  it("counts a stored interaction that is already gone as deleted", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 404 }))
      .mockResolvedValueOnce(new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await deleteGeminiYoutubeScoutInteraction(CONFIG, "interaction-already-deleted")).toBe(true);
    expect(await deleteGeminiYoutubeScoutInteraction(CONFIG, "interaction-provider-unavailable")).toBe(false);
    expect(fetchMock.mock.calls.map(([url, init]) => [String(url).split("/").pop(), init?.method])).toEqual([
      ["interaction-already-deleted", "DELETE"],
      ["interaction-provider-unavailable", "DELETE"]
    ]);
  });

  it("deletes an invalid initial interaction before starting a bound background repair", async () => {
    const invalid = compactPacketValue();
    invalid.candidate_rows[0]![11] = "";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(JSON.stringify(invalid)))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: "interaction-background-repair-1",
        status: "in_progress",
        steps: []
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, {
      interaction_id: "interaction-background-1",
      phase: "INITIAL",
      provider_interaction_count: 1,
      poll_attempts: 0,
      executed_search_queries: []
    });

    expect(result).toMatchObject({
      kind: "progress",
      checkpoint: {
        interaction_id: "interaction-background-repair-1",
        phase: "REPAIR",
        provider_interaction_count: 2,
        poll_attempts: 0,
        executed_search_queries: packet().discovery_queries.map(({ query }) => query)
      }
    });
    expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual([
      "GET",
      "DELETE",
      "POST"
    ]);
    const repairRequest = JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body));
    expect(repairRequest).toMatchObject({ background: true, store: true });
    expect(repairRequest.tools).toBeUndefined();
    expect(String(repairRequest.input)).toContain("Executed Google Search queries");
  });

  it("charges a repaired background scout for every search its first interaction ran", async () => {
    // 72 distinct searches and no provider search count: the ledger keeps the
    // first 30, and cost still counts all 72.
    const queries = Array.from({ length: 72 }, (_, index) => `"hip pain" program ${index + 1}`);
    const ledger = queries.slice(0, 30);
    const repaired: GeminiYoutubeCandidatePacket = {
      ...packet(),
      // Every purpose still appears, as the contract requires.
      discovery_queries: ledger.map((query, index) => ({
        purpose: packet().discovery_queries[index % 8]!.purpose,
        query
      }))
    };
    const invalid = compactPacketValue(repaired);
    invalid.candidate_rows[0]![11] = "";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: "interaction-background-1",
        status: "completed",
        model: CONFIG.model,
        steps: [
          { type: "google_search_call", arguments: { queries } },
          { type: "google_search_result", results: [] },
          { type: "model_output", content: [{ type: "text", text: JSON.stringify(invalid) }] }
        ],
        usage: { total_input_tokens: 1_000, total_output_tokens: 2_000, total_thought_tokens: 500 }
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: "interaction-background-repair-1",
        status: "in_progress",
        steps: []
      }), { status: 200 }))
      .mockResolvedValueOnce(repairInteractionResponse(JSON.stringify({
        ...compactPacketValue(repaired),
        candidate_rows: compactPacketValue(repaired).candidate_rows.map((row, index) =>
          index === 0 ? [...row.slice(0, 11), "not described"] : row)
      })))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const started = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, {
      interaction_id: "interaction-background-1",
      phase: "INITIAL",
      provider_interaction_count: 1,
      poll_attempts: 0,
      executed_search_queries: []
    });
    expect(started).toMatchObject({
      kind: "progress",
      checkpoint: { phase: "REPAIR", executed_search_queries: ledger, executed_search_count: 72 }
    });
    if (started.kind !== "progress") throw new Error("expected a repair checkpoint");

    const finished = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, started.checkpoint);
    expect(finished).toMatchObject({
      kind: "complete",
      frontier: { data: { correction_attempted: true, usage: { google_search_queries: 72 } } }
    });
  });
});

// Owner promise P196 (2 Dec 2026): the one correction may change only what the first answer's validation named.
// Codex reproduced the hole while reviewing AskRigor#614: a correction that fixed row 1's missing cell also turned
// row 2's "no change" into "full relief", and the scout returned it as complete.
describe("Gemini scout correction keeps the rows validation did not name", () => {
  const CLAIM = 6;
  const FAMILY = 5;
  const NO_CHANGE = "No change in hip pain after six months of the program.";
  const FULL_RELIEF = "Full relief of hip pain within six months of the program.";

  type CompactPacket = ReturnType<typeof compactPacketValue> & { title_only_rows?: string[][] };

  /** A valid compact first answer with `count` candidate videos; row 2's creator reported no change. */
  function compactWith(count = 3): CompactPacket {
    const base = packet();
    if (base.packet_version !== "2.0") throw new Error("fixture requires packet v2");
    const template = base.candidates[2]!;
    const candidates = Array.from({ length: count }, (_, index) => {
      const existing = base.candidates[index];
      if (existing !== undefined) return existing;
      const videoId = `extraVid${String(index).padStart(3, "0")}`;
      return {
        ...template,
        video_id: videoId,
        canonical_url: `https://www.youtube.com/watch?v=${videoId}`,
        title: `Candidate ${index + 1}`,
        creator_claim_summary: `Provisional public-video-context summary ${index + 1}.`
      };
    });
    const value = compactPacketValue({ ...base, candidates });
    value.candidate_rows[1]![CLAIM] = NO_CHANGE;
    return value;
  }

  function copy(value: CompactPacket): CompactPacket {
    return structuredClone(value);
  }

  /** The first answer with row 1's why_surfaced empty: a fault a correction fixes with "not described". */
  function blankWhy(value = compactWith()): CompactPacket {
    const broken = copy(value);
    broken.candidate_rows[0]![11] = "";
    return broken;
  }

  /** The faithful correction of blankWhy: the why_surfaced becomes "not described", nothing else changes. */
  function filled(value = compactWith()): CompactPacket {
    const corrected = copy(value);
    corrected.candidate_rows[0]![11] = "not described";
    return corrected;
  }

  /** The first answer with row 1 one cell short, the shape Codex's reproduction fixed. */
  function missingCell(value = compactWith()): CompactPacket {
    const broken = copy(value);
    broken.candidate_rows[0]!.pop();
    return broken;
  }

  async function scoutCorrecting(first: CompactPacket | string, corrected: CompactPacket) {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(interactionResponse(typeof first === "string" ? first : JSON.stringify(first)))
      .mockResolvedValueOnce(repairInteractionResponse(JSON.stringify(corrected)));
    vi.stubGlobal("fetch", fetchMock);
    return { result: await scoutGeminiYoutubeCandidates(INPUT, CONFIG), fetchMock };
  }

  it("refuses a correction that fixes the named row and rewrites another, and keeps a faithful one", async () => {
    const rewritten = filled();
    rewritten.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    rewritten.candidate_rows[1]![FAMILY] = "nutrition_or_elimination";

    const refused = await scoutCorrecting(blankWhy(), rewritten);
    expect(refused.result.access_status).toBe("error");
    expect(refused.result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect(refused.result.data).toEqual({});
    expect(JSON.stringify(refused.result)).not.toContain("Full relief");
    expect(refused.fetchMock).toHaveBeenCalledTimes(2);

    // Filling the empty cell with text of the correction's own is refused too: it may only write "not described".
    expect((await scoutCorrecting(blankWhy(), compactWith())).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");

    const kept = await scoutCorrecting(blankWhy(), filled());
    expect(kept.result.access_status).toBe("complete");
    expect(kept.result.data).toMatchObject({ correction_attempted: true });
    if (!("packet" in kept.result.data)) throw new Error("expected a packet");
    expect(kept.result.data.packet.candidates[1]).toMatchObject({
      creator_claim_summary: NO_CHANGE,
      provisional_intervention_family: "regenerative_or_biologic"
    });
  });

  // Release 460a merged this check with #614, which retired a kind from Spark's offer (owner answer 459 1a). In
  // Spark's new output the retired kind is a wrong kind: the correction chooses one of the 13 for it, and the row's
  // text and every other row stay as they were.
  it("lets a correction choose a kind for the retired one, and nothing else", async () => {
    const first = compactWith();
    first.candidate_rows[2]![FAMILY] = "behavioral_environmental";
    const chosen = copy(first);
    chosen.candidate_rows[2]![FAMILY] = "exposure_control";

    const kept = await scoutCorrecting(first, chosen);
    expect(kept.result.access_status).toBe("complete");
    expect(kept.fetchMock).toHaveBeenCalledTimes(2);
    if (!("packet" in kept.result.data)) throw new Error("expected a packet");
    expect(kept.result.data.packet.candidates[2]).toMatchObject({ provisional_intervention_family: "exposure_control" });
    expect(kept.result.data.packet.candidates[1]).toMatchObject({ creator_claim_summary: NO_CHANGE });

    const sameRow = copy(chosen);
    sameRow.candidate_rows[2]![CLAIM] = FULL_RELIEF;
    const otherRow = copy(chosen);
    otherRow.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    for (const rewritten of [sameRow, otherRow, copy(first)]) {
      const refused = await scoutCorrecting(first, rewritten);
      expect(refused.result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
      expect(JSON.stringify(refused.result)).not.toContain("Full relief");
    }
  });

  it("refuses a correction that adds a video, swaps a video ID, or leaves out a row validation did not name", async () => {
    const added = compactWith();
    const newRow = [...added.candidate_rows[2]!];
    newRow[0] = "newVideo123";
    newRow[1] = "https://www.youtube.com/watch?v=newVideo123";
    added.candidate_rows.push(newRow);

    const swapped = compactWith();
    swapped.candidate_rows[0]![0] = "newVideo123";
    swapped.candidate_rows[0]![1] = "https://www.youtube.com/watch?v=newVideo123";
    swapped.suggested_seed_video_ids = ["newVideo123", VIDEO_IDS[1]];

    const fourRows = compactWith(4);
    const leftOut = copy(fourRows);
    leftOut.candidate_rows.splice(3, 1);

    for (const [first, corrected] of [
      [missingCell(), added],
      [missingCell(), swapped],
      [missingCell(fourRows), leftOut]
    ] as const) {
      const { result } = await scoutCorrecting(first, corrected);
      expect(result.access_status).toBe("error");
      expect(result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    }

    // Each corrected packet passes the contract alone, so the refusal is the correction check's.
    for (const valid of [added, swapped, leftOut]) {
      vi.stubGlobal("fetch", vi.fn(async () => interactionResponse(JSON.stringify(valid))));
      expect((await scoutGeminiYoutubeCandidates(INPUT, CONFIG)).access_status).toBe("complete");
    }
  });

  it("lets a correction choose a valid kind for an invalid one, rows in place, and nothing else", async () => {
    const first = compactWith();
    first.candidate_rows[1]![FAMILY] = "unsupported_family";

    expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");
    // The order stays: the title lookup searches the first titles (Codex's third review of #617).
    const reversed = compactWith();
    reversed.candidate_rows.reverse();
    expect((await scoutCorrecting(first, reversed)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");

    const fixedAndRewritten = compactWith();
    fixedAndRewritten.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    const refused = await scoutCorrecting(first, fixedAndRewritten);
    expect(refused.result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
  });

  it("lets a row with a malformed video ID move to the title-only finds as it was, and adds no other", async () => {
    const first = compactWith();
    first.candidate_rows[0]![0] = "not-a-video-id";
    first.candidate_rows[0]![1] = "https://www.youtube.com/watch?v=not-a-video-id";
    const [, , title, channel, , , , , , , , whySurfaced] = first.candidate_rows[0]!;

    const moved = compactWith();
    moved.candidate_rows.splice(0, 1);
    moved.suggested_seed_video_ids = [VIDEO_IDS[1]];
    moved.title_only_rows = [[title!, channel!, whySurfaced!]];
    const accepted = await scoutCorrecting(first, moved);
    expect(accepted.result.access_status).toBe("complete");
    expect(accepted.result.data).toMatchObject({
      packet: { title_only_candidates: [{ title, channel, why_surfaced: whySurfaced }] }
    });

    const invented = copy(moved);
    invented.title_only_rows = [[title!, channel!, whySurfaced!], ["A video nobody searched for", "Someone", "Invented"]];
    const refused = await scoutCorrecting(first, invented);
    expect(refused.result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
  });

  it("lets a correction leave out rows of a first answer with too many, but change none it keeps", async () => {
    const first = compactWith(17);
    const sixteen = copy(first);
    sixteen.candidate_rows.splice(16, 1);
    expect((await scoutCorrecting(first, sixteen)).result.access_status).toBe("complete");

    const rewritten = copy(sixteen);
    rewritten.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(first, rewritten)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("lets a correction drop a repeated video ID's later row, but not keep it in place of the first", async () => {
    const first = compactWith(4);
    first.candidate_rows[3] = [...first.candidate_rows[0]!];
    first.candidate_rows[3]![CLAIM] = FULL_RELIEF;

    const dropped = compactWith(4);
    dropped.candidate_rows.splice(3, 1);
    expect((await scoutCorrecting(first, dropped)).result.access_status).toBe("complete");

    const swappedIn = copy(dropped);
    swappedIn.candidate_rows[0]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(first, swappedIn)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("fails a first answer it can't read without asking Gemini for a correction", async () => {
    const truncated = JSON.stringify(compactWith()).slice(0, 900);
    const { result, fetchMock } = await scoutCorrecting(truncated, compactWith());

    expect(result.access_status).toBe("error");
    expect(result.error).toMatchObject({
      code: "gemini_youtube_scout_invalid_packet",
      message: "Gemini scout output could not be read well enough to correct it safely"
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  // Codex's review of #617 found four ways the first build still let a correction rewrite a find.
  it("checks each cell on its own, so a wrong packet version opens no row", async () => {
    const first = compactWith();
    (first as { packet_version: string }).packet_version = "1.0";
    const rewritten = compactWith();
    for (const row of rewritten.candidate_rows) row[CLAIM] = FULL_RELIEF;

    expect((await scoutCorrecting(first, rewritten)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");
  });

  it("keeps a repeated video's first valid row, wherever it stands", async () => {
    // The first row for the video is invalid and a later one valid: the later one is kept.
    const invalidFirst = compactWith(4);
    invalidFirst.candidate_rows[3] = [...invalidFirst.candidate_rows[1]!];
    invalidFirst.candidate_rows[1]![FAMILY] = "unsupported_family";
    const rewritten = compactWith();
    rewritten.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(invalidFirst, rewritten)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(invalidFirst, compactWith())).result.access_status).toBe("complete");

    // With too many rows, a later repeat of a valid row still can't take its place.
    const tooMany = compactWith(17);
    tooMany.candidate_rows[16] = [...tooMany.candidate_rows[1]!];
    tooMany.candidate_rows[16]![CLAIM] = FULL_RELIEF;
    const laterKept = copy(tooMany);
    laterKept.candidate_rows.splice(16, 1);
    laterKept.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(tooMany, laterKept)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("brings back no row whose cells it can't read in place, as any video", async () => {
    const otherVideo = "otherVideoB";
    const first = compactWith(4);
    first.candidate_rows[0] = [VIDEO_IDS[0], `https://www.youtube.com/watch?v=${otherVideo}`, "Candidate 1"];

    const both = compactWith(4);
    const second = [...both.candidate_rows[0]!];
    second[0] = otherVideo;
    second[1] = `https://www.youtube.com/watch?v=${otherVideo}`;
    both.candidate_rows.push(second);
    expect((await scoutCorrecting(first, both)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(first, compactWith(4))).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    const leftOut = compactWith(4);
    leftOut.candidate_rows.splice(0, 1);
    leftOut.suggested_seed_video_ids = [VIDEO_IDS[1]];
    expect((await scoutCorrecting(first, leftOut)).result.access_status).toBe("complete");
  });

  it("puts back a row's canonical URL and ID from a YouTube link it already gives", async () => {
    const first = compactWith();
    first.candidate_rows[0]![0] = "";
    first.candidate_rows[0]![1] = `https://youtu.be/${VIDEO_IDS[0]}`;

    expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");
  });

  it("keeps a title-only find's title and channel, and returns each find once", async () => {
    const first = compactWith();
    first.title_only_rows = [["Exercise diary", "Channel A", ""]];

    const placeheld = compactWith();
    placeheld.title_only_rows = [["Exercise diary", "Channel A", "not described"]];
    expect((await scoutCorrecting(first, placeheld)).result.access_status).toBe("complete");
    const explained = compactWith();
    explained.title_only_rows = [["Exercise diary", "Channel A", "A firsthand log of a home program."]];
    expect((await scoutCorrecting(first, explained)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");

    const otherChannel = compactWith();
    otherChannel.title_only_rows = [["Exercise diary", "Channel B", "not described"]];
    expect((await scoutCorrecting(first, otherChannel)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");

    // Three copies of one find would meet the three-video floor.
    const onlyTitle = compactWith();
    onlyTitle.candidate_rows = [];
    onlyTitle.suggested_seed_video_ids = [];
    onlyTitle.title_only_rows = [["Exercise diary", "Channel A", ""]];
    const tripled = copy(onlyTitle);
    tripled.title_only_rows = Array.from({ length: 3 }, () => ["Exercise diary", "Channel A", "not described"]);
    vi.stubGlobal("fetch", vi.fn(async () => interactionResponse(JSON.stringify(tripled))));
    expect((await scoutGeminiYoutubeCandidates(INPUT, CONFIG)).access_status).toBe("complete");
    expect((await scoutCorrecting(onlyTitle, tripled)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("checks a row's URL apart from its other cells", async () => {
    const first = compactWith();
    first.candidate_rows[1]![FAMILY] = "unsupported_family";
    first.candidate_rows[1]![1] = `https://youtu.be/${VIDEO_IDS[1]}`;

    expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");
  });

  it("asks for no correction when fewer searches ran than any packet must list", async () => {
    const fetchMock = vi.fn(async () => interactionResponse(JSON.stringify(missingCell()), sevenSearches()));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scoutGeminiYoutubeCandidates(INPUT, CONFIG);

    expect(result.error?.code).toBe("gemini_youtube_scout_query_receipt_mismatch");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  // Codex's reviews of #617: every way of reading a row of the wrong shape back into place was defeated (a cell
  // missing, one added, one moved), so such a row can only be left out.
  it("leaves out a candidate row of the wrong shape", async () => {
    const rewritten = compactWith();
    rewritten.candidate_rows[0]![CLAIM] = FULL_RELIEF;
    const missing = missingCell(compactWith(4));
    const extra = compactWith(4);
    extra.candidate_rows[0]!.push("An extra cell.");
    const withoutFirst = compactWith(4);
    withoutFirst.candidate_rows.splice(0, 1);
    withoutFirst.suggested_seed_video_ids = [VIDEO_IDS[1]];
    for (const first of [missing, extra]) {
      expect((await scoutCorrecting(first, filled(compactWith(4)))).result.error?.code)
        .toBe("gemini_youtube_scout_invalid_packet");
      expect((await scoutCorrecting(first, compactWith(4))).result.error?.code)
        .toBe("gemini_youtube_scout_invalid_packet");
      expect((await scoutCorrecting(first, withoutFirst)).result.access_status).toBe("complete");
    }

    // A cell missing in the middle moved the cells after it, so which cell is which can't be known: moving them back
    // is refused, and leaving the row out passes.
    const shifted = compactWith(4);
    shifted.candidate_rows[0]!.splice(8, 1);
    expect((await scoutCorrecting(shifted, compactWith(4))).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    const leftOut = compactWith(4);
    leftOut.candidate_rows.splice(0, 1);
    leftOut.suggested_seed_video_ids = [VIDEO_IDS[1]];
    expect((await scoutCorrecting(shifted, leftOut)).result.access_status).toBe("complete");
  });

  /** The packet with one of its four fixed disclosures missing: a fault in no row. */
  function withoutDisclosure(value: CompactPacket): CompactPacket {
    const broken = copy(value);
    (broken as { disclosures: string[] }).disclosures = broken.disclosures.slice(0, 3);
    return broken;
  }

  it("keeps every valid title-only find, in its first-answer order", async () => {
    const withFind = compactWith();
    withFind.title_only_rows = [["Exercise diary", "Channel A", "A firsthand log."]];
    const dropped = copy(withFind);
    dropped.title_only_rows = [];
    expect((await scoutCorrecting(withoutDisclosure(withFind), dropped)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(withoutDisclosure(withFind), withFind)).result.access_status).toBe("complete");

    // Two finds with one title and channel: the title lookup keeps only the first, so the correction does too.
    const twice = compactWith();
    twice.title_only_rows = [["Exercise diary", "Channel A", NO_CHANGE], ["Exercise diary", "Channel A", FULL_RELIEF]];
    const reversed = copy(twice);
    reversed.title_only_rows!.reverse();
    const firstOnly = copy(twice);
    firstOnly.title_only_rows!.splice(1);
    const secondOnly = copy(twice);
    secondOnly.title_only_rows!.splice(0, 1);
    for (const refused of [reversed, twice, secondOnly]) {
      expect((await scoutCorrecting(withoutDisclosure(twice), refused)).result.error?.code)
        .toBe("gemini_youtube_scout_invalid_packet");
    }
    expect((await scoutCorrecting(withoutDisclosure(twice), firstOnly)).result.access_status).toBe("complete");
  });

  it("leaves out a title-only find of the wrong shape", async () => {
    const completed = compactWith();
    completed.title_only_rows = [["Exercise diary", "Channel A", "not described"]];
    const trimmed = compactWith();
    trimmed.title_only_rows = [["Exercise diary", "Channel A", "A firsthand log."]];
    const short = compactWith();
    short.title_only_rows = [["Exercise diary", "Channel A"]];
    const long = compactWith();
    long.title_only_rows = [["Exercise diary", "Channel A", "A firsthand log.", "An extra cell."]];
    const otherChannel = compactWith();
    otherChannel.title_only_rows = [["Exercise diary", "Channel B", "not described"]];

    expect((await scoutCorrecting(short, completed)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(long, trimmed)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(short, compactWith())).result.access_status).toBe("complete");
    expect((await scoutCorrecting(long, compactWith())).result.access_status).toBe("complete");
    expect((await scoutCorrecting(short, otherChannel)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  // Codex's third review of #617: no text of the correction's own, no reordering, coverage up to the limits.
  it("refuses a row whose cells moved, even when each cell would pass where it landed", async () => {
    const first = compactWith(4);
    first.candidate_rows[1]!.splice(CLAIM, 0, FULL_RELIEF);
    const shiftedBack = compactWith(4);
    shiftedBack.candidate_rows[1] = [...first.candidate_rows[1]!.slice(0, 10), shiftedBack.candidate_rows[1]![10]!,
      first.candidate_rows[1]![11]!];
    expect((await scoutCorrecting(first, shiftedBack)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    const leftOut = compactWith(4);
    leftOut.candidate_rows.splice(1, 1);
    leftOut.suggested_seed_video_ids = [VIDEO_IDS[0]];
    expect((await scoutCorrecting(first, leftOut)).result.access_status).toBe("complete");
  });

  it("keeps the right row of a video over a malformed one that came first", async () => {
    const first = compactWith();
    first.candidate_rows.unshift([...first.candidate_rows[1]!, "An extra cell."]);
    first.candidate_rows[0]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");

    const malformedKept = compactWith();
    malformedKept.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(first, malformedKept)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("trims a claim's spaces but never rewrites it", async () => {
    const padded = compactWith();
    padded.candidate_rows[1]![CLAIM] = NO_CHANGE.padEnd(601);
    expect((await scoutCorrecting(padded, compactWith())).result.access_status).toBe("complete");
    const rewritten = compactWith();
    rewritten.candidate_rows[1]![CLAIM] = FULL_RELIEF;
    expect((await scoutCorrecting(padded, rewritten)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");

    // A claim too long to keep: the row can only be left out.
    const tooLong = compactWith(4);
    tooLong.candidate_rows[1]![CLAIM] = "x".repeat(601);
    const shortened = compactWith(4);
    shortened.candidate_rows[1]![CLAIM] = "x".repeat(600);
    expect((await scoutCorrecting(tooLong, shortened)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("lets no incomplete title-only find stand before a right one with its title and channel", async () => {
    const first = compactWith();
    first.title_only_rows = [["Exercise diary", "Channel A"], ["Exercise diary", "Channel A", NO_CHANGE]];
    for (const why of [FULL_RELIEF, "not described"]) {
      const both = compactWith();
      both.title_only_rows = [["Exercise diary", "Channel A", why], ["Exercise diary", "Channel A", NO_CHANGE]];
      expect((await scoutCorrecting(first, both)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    }
    const rightOne = compactWith();
    rightOne.title_only_rows = [["Exercise diary", "Channel A", NO_CHANGE]];
    expect((await scoutCorrecting(first, rightOne)).result.access_status).toBe("complete");
  });

  it("keeps the first answer's order and its right finds, losing only what a list over its limit must", async () => {
    const reordered = compactWith(5);
    reordered.candidate_rows.unshift(reordered.candidate_rows.pop()!);
    expect((await scoutCorrecting(withoutDisclosure(compactWith(5)), reordered)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");

    const seventeen = compactWith(17);
    const firstThree = copy(seventeen);
    firstThree.candidate_rows.splice(3);
    expect((await scoutCorrecting(seventeen, firstThree)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");

    const sevenFinds = compactWith();
    sevenFinds.title_only_rows = Array.from({ length: 7 }, (_, index) =>
      [`Exercise diary ${index + 1}`, "Channel A", "A firsthand log."]);
    const none = copy(sevenFinds);
    none.title_only_rows = [];
    expect((await scoutCorrecting(sevenFinds, none)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    const six = copy(sevenFinds);
    six.title_only_rows!.splice(6);
    expect((await scoutCorrecting(sevenFinds, six)).result.access_status).toBe("complete");
  });

  // Codex's fourth review of #617.
  it("lets a row valid as written take precedence over a fixable one for the same video", async () => {
    for (const breakIt of [
      (row: string[]) => { row[1] = `https://www.youtube.com/watch?v=${VIDEO_IDS[1]}`; },
      (row: string[]) => { row[10] = "spark_public_video_context_not_transcript_verified_by_askrigor"; },
      (row: string[]) => { row[CLAIM] = FULL_RELIEF.padEnd(601); }
    ]) {
      const first = compactWith();
      const fixable = [...first.candidate_rows[0]!];
      fixable[CLAIM] = FULL_RELIEF;
      breakIt(fixable);
      first.candidate_rows.unshift(fixable);
      const fixableKept = compactWith();
      fixableKept.candidate_rows[0]![CLAIM] = FULL_RELIEF;
      expect((await scoutCorrecting(first, fixableKept)).result.error?.code)
        .toBe("gemini_youtube_scout_invalid_packet");
      expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");
    }
  });

  it("counts a row of another shape only with its summary basis in place", async () => {
    const first = compactWith(4);
    first.candidate_rows[1]![7] = "Full relief program";
    first.candidate_rows[1]!.splice(10, 1);
    first.candidate_rows[1]!.splice(CLAIM, 1);
    const appended = compactWith(4);
    appended.candidate_rows[1] = [...first.candidate_rows[1]!, appended.candidate_rows[1]![10]!, "not described"];
    expect((await scoutCorrecting(first, appended)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    const leftOut = compactWith(4);
    leftOut.candidate_rows.splice(1, 1);
    leftOut.suggested_seed_video_ids = [VIDEO_IDS[0]];
    expect((await scoutCorrecting(first, leftOut)).result.access_status).toBe("complete");
  });

  it("reads repeated title-only finds under the title lookup's own key", async () => {
    const first = compactWith();
    first.title_only_rows = [["Exercise-diary", "CHANNEL A"], ["Exercise diary", "Channel A", NO_CHANGE]];
    const both = compactWith();
    both.title_only_rows = [["Exercise-diary", "CHANNEL A", "not described"], ["Exercise diary", "Channel A", NO_CHANGE]];
    expect((await scoutCorrecting(first, both)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    const rightOne = compactWith();
    rightOne.title_only_rows = [["Exercise diary", "Channel A", NO_CHANGE]];
    expect((await scoutCorrecting(first, rightOne)).result.access_status).toBe("complete");
  });

  it("returns every find it can fix, not only the ones the first answer had right", async () => {
    const first = compactWith(4);
    first.candidate_rows[3]![11] = "";
    const three = compactWith(4);
    three.candidate_rows.splice(3, 1);
    expect((await scoutCorrecting(first, three)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    const fixed = compactWith(4);
    fixed.candidate_rows[3]![11] = "not described";
    expect((await scoutCorrecting(first, fixed)).result.access_status).toBe("complete");

    const blankFind = compactWith();
    blankFind.title_only_rows = [["Exercise diary", "Channel A", " "]];
    expect((await scoutCorrecting(blankFind, compactWith())).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
    const placeheld = compactWith();
    placeheld.title_only_rows = [["Exercise diary", "Channel A", "not described"]];
    expect((await scoutCorrecting(blankFind, placeheld)).result.access_status).toBe("complete");
  });

  it("lets a correction trim outer spaces, and reads a video from a link, not a bare ID in the URL cell", async () => {
    const padded = compactWith();
    padded.candidate_rows[1]![CLAIM] = `  ${NO_CHANGE} `;
    padded.title_only_rows = [["  Exercise diary ", "Channel A", "A firsthand log."]];
    const trimmedBack = compactWith();
    trimmedBack.title_only_rows = [["Exercise diary", "Channel A", "A firsthand log."]];
    expect((await scoutCorrecting(withoutDisclosure(padded), trimmedBack)).result.access_status).toBe("complete");

    const spacedLink = compactWith();
    spacedLink.candidate_rows[0]![0] = "";
    spacedLink.candidate_rows[0]![1] = ` https://youtu.be/${VIDEO_IDS[0]} `;
    expect((await scoutCorrecting(spacedLink, compactWith())).result.access_status).toBe("complete");

    const otherVideo = "fixtureVidD";
    const linkFirst = compactWith();
    linkFirst.candidate_rows[0]![0] = `https://youtu.be/${VIDEO_IDS[0]}`;
    linkFirst.candidate_rows[0]![1] = otherVideo;
    expect((await scoutCorrecting(linkFirst, compactWith())).result.access_status).toBe("complete");
    const asOther = compactWith();
    asOther.candidate_rows[0]![0] = otherVideo;
    asOther.candidate_rows[0]![1] = `https://www.youtube.com/watch?v=${otherVideo}`;
    asOther.suggested_seed_video_ids = [otherVideo, VIDEO_IDS[1]];
    expect((await scoutCorrecting(linkFirst, asOther)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  it("keeps the search gaps, research target and diagnosis status", async () => {
    const first = withoutDisclosure(compactWith());
    const gaps = compactWith();
    gaps.search_gaps = ["Every source reported full relief."];
    const target = compactWith();
    target.research_target = "Which programs gave full relief for a painful hip?";
    const diagnosis = compactWith();
    (diagnosis as { diagnosis_status: string }).diagnosis_status = "user_supplied_diagnosis";
    for (const rewritten of [gaps, target, diagnosis]) {
      expect((await scoutCorrecting(first, rewritten)).result.error?.code)
        .toBe("gemini_youtube_scout_invalid_packet");
    }
    expect((await scoutCorrecting(first, compactWith())).result.access_status).toBe("complete");

    // One target throughout: the request's, which the prompt asks for and the size check counts.
    const ownTarget = withoutDisclosure(compactWith());
    ownTarget.research_target = "Exercise diaries.";
    const keptOwn = compactWith();
    keptOwn.research_target = "Exercise diaries.";
    expect((await scoutCorrecting(ownTarget, keptOwn)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(ownTarget, compactWith())).result.access_status).toBe("complete");
  });

  // Codex's fifth review of #617.
  it("trims a padded kind and keeps it, rather than letting the correction choose another", async () => {
    const padded = compactWith();
    padded.candidate_rows[2]![FAMILY] = " local_mechanical ";
    const otherKind = compactWith();
    otherKind.candidate_rows[2]![FAMILY] = "conventional_surgery";
    expect((await scoutCorrecting(padded, otherKind)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(padded, compactWith())).result.access_status).toBe("complete");
  });

  it("moves every row that names no video to the title-only finds, once per title and channel", async () => {
    const idLess = (value: CompactPacket) => {
      const row = [...value.candidate_rows[0]!];
      row[0] = "no-video-id-here";
      row[1] = "not a link";
      row[2] = "Unique ID-less diary";
      return row;
    };
    const first = compactWith();
    first.candidate_rows.push(idLess(first));
    const dropped = compactWith();
    expect((await scoutCorrecting(first, dropped)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    const moved = compactWith();
    moved.title_only_rows = [["Unique ID-less diary", "Independent channel 1", first.candidate_rows[3]![11]!]];
    expect((await scoutCorrecting(first, moved)).result.access_status).toBe("complete");

    // Three copies of one find count once, as the title lookup counts them.
    const copies = compactWith();
    copies.candidate_rows = [idLess(copies), idLess(copies), idLess(copies)];
    copies.suggested_seed_video_ids = [];
    const tripled = compactWith();
    tripled.candidate_rows = [];
    tripled.suggested_seed_video_ids = [];
    tripled.title_only_rows = Array.from({ length: 3 }, () => [...moved.title_only_rows![0]!]);
    expect((await scoutCorrecting(copies, tripled)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
  });

  it("takes the corrected search ledger word for word from the executed searches", async () => {
    const extra = withoutDisclosure(compactWith());
    // A full-width letter: the usual reconciliation reads it as the executed search, the packet as another row.
    const nearCopy = compactWith();
    nearCopy.discovery_query_rows.push(["firsthand_outcome", '"hip pain" "\uFF57hat worked for me"']);
    expect((await scoutCorrecting(extra, nearCopy)).result.error?.code).toBe("gemini_youtube_scout_invalid_packet");
    expect((await scoutCorrecting(extra, compactWith())).result.access_status).toBe("complete");
  });

  it("asks for no correction of a first answer too large to return whole, and says why", async () => {
    const large = compactWith(12);
    for (const row of large.candidate_rows) {
      row[2] = "t".repeat(500);
      row[3] = "c".repeat(500);
      row[CLAIM] = "a".repeat(600);
      row[7] = "p".repeat(900);
      row[8] = "q".repeat(500);
      row[9] = "r".repeat(500);
      row[11] = "w".repeat(300);
    }
    const { result, fetchMock } = await scoutCorrecting(withoutDisclosure(large), large);
    expect(result.error).toMatchObject({
      code: "gemini_youtube_scout_invalid_packet",
      message: "Gemini scout output was too large to correct without leaving out finds"
    });
    expect(fetchMock).toHaveBeenCalledOnce();

    const crowded = compactWith();
    crowded.title_only_rows = Array.from({ length: 13 }, (_, index) => [`Diary ${index + 1}`, "Channel A", "A log."]);
    const tooMany = await scoutCorrecting(crowded, compactWith());
    expect(tooMany.result.error?.message).toBe("Gemini scout output had more rows than a correction can be checked against");
    expect(tooMany.fetchMock).toHaveBeenCalledOnce();
  });

  // Codex's sixth review of #617.
  it("asks for no correction when a key repeats, the answer is cut, or fewer than three finds could stay", async () => {
    const four = withoutDisclosure(compactWith(4));
    const three = withoutDisclosure(compactWith());
    const repeated = JSON.stringify(four).replace(/\}$/u, `,"candidate_rows":${JSON.stringify(three.candidate_rows)}}`);
    const hidden = await scoutCorrecting(repeated, compactWith());
    expect(hidden.result.error?.message).toBe("Gemini scout output could not be read well enough to correct it safely");
    expect(hidden.fetchMock).toHaveBeenCalledOnce();

    const padded = compactWith();
    padded.candidate_rows[0]![4] = `${" ".repeat(66_000)}exact`;
    const cut = await scoutCorrecting(padded, compactWith());
    expect(cut.result.error?.message).toBe("Gemini scout output was too large to correct without leaving out finds");
    expect(cut.fetchMock).toHaveBeenCalledOnce();

    // Three candidates, one of the wrong shape: leaving it out leaves two, rebuilding it is refused.
    const twoLeft = compactWith();
    twoLeft.candidate_rows[2]!.pop();
    const fewer = await scoutCorrecting(twoLeft, compactWith());
    expect(fewer.result.error?.message).toBe("Gemini scout output had fewer than three finds a correction could keep");
    expect(fewer.fetchMock).toHaveBeenCalledOnce();
  });

  it("keeps the readable search gaps, leaving out a blank one, and the ledger word for word", async () => {
    const first = withoutDisclosure(compactWith());
    first.search_gaps = [" \t ", "No searches named a follow-up."];
    const kept = compactWith();
    kept.search_gaps = ["No searches named a follow-up."];
    expect((await scoutCorrecting(first, kept)).result.access_status).toBe("complete");

    const paddedQuery = compactWith();
    paddedQuery.discovery_query_rows[0]![1] = ` ${paddedQuery.discovery_query_rows[0]![1]} \t`;
    expect((await scoutCorrecting(withoutDisclosure(compactWith()), paddedQuery)).result.error?.code)
      .toBe("gemini_youtube_scout_invalid_packet");
  });

  // Codex's seventh review of #617: what was checked is what goes on.
  it("returns the checked text without the spaces a correction added", async () => {
    const padded = filled();
    padded.candidate_rows[0]![11] = " not described ";
    padded.candidate_rows[1]![CLAIM] = `\n${NO_CHANGE}\n`;
    const { result } = await scoutCorrecting(blankWhy(), padded);

    expect(result.access_status).toBe("complete");
    if (!("packet" in result.data)) throw new Error("expected a packet");
    expect(result.data.packet.candidates[0]).toMatchObject({ why_surfaced: "not described" });
    expect(result.data.packet.candidates[1]).toMatchObject({ creator_claim_summary: NO_CHANGE });
  });

  function sevenSearches(): Record<string, unknown>[] {
    return [
      {
        type: "google_search_call",
        arguments: { queries: packet().discovery_queries.slice(0, 7).map(({ query }) => query) }
      },
      { type: "google_search_result", results: [] },
      { type: "model_output", content: [{ type: "text", text: JSON.stringify(missingCell()) }] }
    ];
  }

  describe("on the background path", () => {
    const INITIAL = {
      interaction_id: "interaction-background-1",
      phase: "INITIAL" as const,
      provider_interaction_count: 1 as const,
      poll_attempts: 0,
      executed_search_queries: []
    };

    async function correctionCheckpoint(first: CompactPacket) {
      vi.stubGlobal("fetch", vi.fn()
        .mockResolvedValueOnce(interactionResponse(JSON.stringify(first)))
        .mockResolvedValueOnce(new Response("{}", { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({
          id: "interaction-background-repair-1",
          status: "in_progress",
          steps: []
        }), { status: 200 })));
      const started = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, INITIAL);
      if (started.kind !== "progress") throw new Error("expected a correction checkpoint");
      return started.checkpoint;
    }

    async function finishCorrection(
      checkpoint: Parameters<typeof advanceGeminiYoutubeScoutBackground>[2],
      corrected: CompactPacket
    ) {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(repairInteractionResponse(JSON.stringify(corrected)))
        .mockResolvedValueOnce(new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);
      return { advance: await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, checkpoint), fetchMock };
    }

    it("carries only digests of the first answer into the checkpoint and refuses a rewritten row", async () => {
      const checkpoint = await correctionCheckpoint(blankWhy());

      expect(checkpoint).toMatchObject({ phase: "REPAIR" });
      expect(checkpoint.repair_basis?.candidates).toHaveLength(3);
      const stored = JSON.stringify(checkpoint);
      for (const text of [NO_CHANGE, "Candidate 2", "Independent channel", ...VIDEO_IDS]) {
        expect(stored).not.toContain(text);
      }
      // The progress checkpoint the polls hand back keeps the basis too.
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
        id: "interaction-background-repair-1",
        status: "in_progress"
      }), { status: 200 })));
      const polled = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, checkpoint);
      expect(polled).toMatchObject({
        kind: "progress",
        checkpoint: { poll_attempts: 1, repair_basis: checkpoint.repair_basis }
      });
      if (polled.kind !== "progress") throw new Error("expected progress");
      // The correction finishes from the polled checkpoint, as the MCP tool's signed token carries it (Codex's reviews
      // of #617).
      const secret = "scout-correction-test-secret-0123456789";
      const token = encodeScoutContinuation({
        research_target: INPUT.researchTarget,
        diagnosis_status: INPUT.diagnosisStatus,
        checkpoint: polled.checkpoint,
        accounted_nano_usd: 1_000,
        expires_at_ms: 2_000
      }, secret);
      const resumed = decodeScoutContinuation(token, secret, 1_000).checkpoint;

      const rewritten = filled();
      rewritten.candidate_rows[1]![CLAIM] = FULL_RELIEF;
      const refused = await finishCorrection(resumed, rewritten);
      expect(refused.advance).toMatchObject({
        kind: "boundary",
        frontier: { access_status: "error", error: { code: "gemini_youtube_scout_invalid_packet" } }
      });
      expect(JSON.stringify(refused.advance)).not.toContain("Full relief");
      expect(refused.fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "DELETE"]);

      const kept = await finishCorrection(resumed, filled());
      expect(kept.advance).toMatchObject({
        kind: "complete",
        frontier: { data: { correction_attempted: true } }
      });
    });

    it("parses a correction checkpoint saved before bases existed, and refuses its correction", async () => {
      const legacy = {
        interaction_id: "interaction-background-repair-1",
        phase: "REPAIR" as const,
        provider_interaction_count: 2 as const,
        poll_attempts: 3,
        executed_search_queries: packet().discovery_queries.map(({ query }) => query),
        executed_search_count: 8
      };
      expect(geminiYoutubeScoutBackgroundCheckpointSchema.parse(legacy)).toEqual(legacy);

      const { advance, fetchMock } = await finishCorrection(legacy, compactWith());
      expect(advance).toMatchObject({
        kind: "boundary",
        frontier: {
          error: {
            code: "gemini_youtube_scout_invalid_packet",
            message: "Gemini scout output did not satisfy the candidate contract after one bounded correction"
          }
        }
      });
      expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "DELETE"]);

      // A first-answer checkpoint can't carry a basis.
      const basis = (await correctionCheckpoint(blankWhy())).repair_basis;
      expect(geminiYoutubeScoutBackgroundCheckpointSchema.safeParse({ ...INITIAL, repair_basis: basis }).success)
        .toBe(false);
    });

    it("deletes a first answer it can't read and asks for no correction", async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(interactionResponse(JSON.stringify(compactWith()).slice(0, 900)))
        .mockResolvedValueOnce(new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);

      const advance = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, INITIAL);

      expect(advance).toMatchObject({
        kind: "boundary",
        frontier: {
          error: {
            code: "gemini_youtube_scout_invalid_packet",
            message: "Gemini scout output could not be read well enough to correct it safely"
          }
        }
      });
      expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "DELETE"]);
    });

    it("starts no correction it could not checkpoint when fewer than eight searches ran", async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(interactionResponse(JSON.stringify(missingCell()), sevenSearches()))
        .mockResolvedValueOnce(new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);

      expect(await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, INITIAL)).toMatchObject({
        kind: "boundary",
        frontier: { error: { code: "gemini_youtube_scout_query_receipt_mismatch" } }
      });
      expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "DELETE"]);
    });

    it("keeps only the usage counters, never other provider fields, in the correction checkpoint", async () => {
      const response = interactionResponse(JSON.stringify(blankWhy()));
      const body = await response.json() as Record<string, unknown>;
      body.usage = {
        total_input_tokens: 10,
        model_output: "fixture provider text",
        grounding_tool_count: [
          { type: "google_search", count: 2, note: "private provider note" },
          { type: "FIXTURE TEXT IN COUNTER TYPE", count: 1 },
          ...Array.from({ length: 33 }, () => ({ type: "google_search", count: 1 }))
        ]
      };
      vi.stubGlobal("fetch", vi.fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }))
        .mockResolvedValueOnce(new Response("{}", { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({
          id: "interaction-background-repair-1",
          status: "in_progress",
          steps: []
        }), { status: 200 })));

      const started = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, INITIAL);

      if (started.kind !== "progress") throw new Error("expected a correction checkpoint");
      expect(started.checkpoint.initial_usage).toEqual({
        total_input_tokens: 10,
        grounding_tool_count: [{ type: "google_search", count: 35 }]
      });
      expect(JSON.stringify(started.checkpoint)).not.toMatch(/fixture provider text|private provider note|FIXTURE TEXT/u);
    });

    it("trims an older checkpoint's usage to numbers whenever it is parsed, as a held scout's is", () => {
      const parsed = geminiYoutubeScoutBackgroundCheckpointSchema.parse({
        interaction_id: "interaction-background-repair-1",
        phase: "REPAIR",
        provider_interaction_count: 2,
        poll_attempts: 0,
        executed_search_queries: packet().discovery_queries.map(({ query }) => query),
        initial_usage: { grounding_tool_count: [{ type: "FIXTURE TEXT IN COUNTER TYPE", count: 1 }] }
      });
      expect(parsed.initial_usage).toEqual({ grounding_tool_count: [{ type: "google_search", count: 0 }] });
    });

    it("trims an older correction checkpoint's usage to numbers when it is read", async () => {
      const legacy = {
        interaction_id: "interaction-background-repair-1",
        phase: "REPAIR" as const,
        provider_interaction_count: 2 as const,
        poll_attempts: 0,
        executed_search_queries: packet().discovery_queries.map(({ query }) => query),
        initial_usage: {
          total_input_tokens: 10,
          grounding_tool_count: [{ type: "FIXTURE TEXT IN COUNTER TYPE", count: 1 }, { type: "google_search", count: 8 }]
        }
      };
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
        id: "interaction-background-repair-1",
        status: "in_progress"
      }), { status: 200 })));

      const polled = await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, legacy);

      if (polled.kind !== "progress") throw new Error("expected progress");
      expect(polled.checkpoint.initial_usage).toEqual({
        total_input_tokens: 10,
        grounding_tool_count: [{ type: "google_search", count: 8 }]
      });
    });

    it("starts no correction whose checkpoint couldn't be written", async () => {
      const queries = [...packet().discovery_queries.slice(0, 7).map(({ query }) => query), "q".repeat(501)];
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(interactionResponse(JSON.stringify(missingCell()), [
          { type: "google_search_call", arguments: { queries } },
          { type: "google_search_result", results: [] },
          { type: "model_output", content: [{ type: "text", text: JSON.stringify(missingCell()) }] }
        ]))
        .mockResolvedValueOnce(new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);

      expect(await advanceGeminiYoutubeScoutBackground(INPUT, CONFIG, INITIAL)).toMatchObject({
        kind: "boundary",
        frontier: { error: { code: "gemini_youtube_scout_invalid_packet" } }
      });
      expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "DELETE"]);
    });
  });
});
