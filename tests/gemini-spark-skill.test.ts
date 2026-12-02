import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS,
  geminiYoutubeCandidateValidationReceiptSchema,
  geminiYoutubeInterventionFamilySchema,
  parseGeminiYoutubeCandidateHandoff
} from "../packages/sources/src/index.js";
import { researchPacket, researchReceipt } from "./helpers/research-session-fixtures.js";

const skillUrl = new URL(
  "../integrations/gemini-spark/scout-youtube-for-askrigor-staged/SKILL.md",
  import.meta.url
);
const setupUrl = new URL("../docs/gemini-spark-setup.md", import.meta.url);

describe("automated Gemini AskRigor candidate scout", () => {
  it("pins the bounded production scout instructions", async () => {
    const skill = await readFile(skillUrl, "utf8");
    const longestLine = Math.max(...skill.split(/\r?\n/u).map((line) => line.length));
    const sha256 = createHash("sha256").update(skill).digest("hex");

    // 9,000 bytes since 2026-09-27: the patient-phrasing probes found collagen in
    // three of three hip bench runs where the shorter skill found it in none.
    // 13,000 since 2026-12-02: the treatment kinds' rule, definitions and
    // tie-breaks the owner approved word for word (owner answer 459 1a).
    expect(Buffer.byteLength(skill, "utf8")).toBeLessThanOrEqual(13_000);
    expect(longestLine).toBeLessThanOrEqual(500);
    expect(sha256).toBe("95d06858a44aba9598a4c8cd7d572a1047e594a9b9ce44c5b15c03cc62d87545");
    expect(skill).toContain("Probe the way patients talk");
  });

  it("keeps Gemini in a candidate-only role", async () => {
    const skill = await readFile(skillUrl, "utf8");

    expect(skill).toContain("name: scout-youtube-candidates-for-askrigor");
    expect(skill).toContain("The goal is the right videos, not a generic quota");
    expect(skill).toContain("Do not call AskRigor tools");
    expect(skill).toContain("Do not call AskRigor tools, load protocols");
    expect(skill).toMatch(/Do not report views, likes, comment\s+counts/u);
    expect(skill).toContain("Attribute creator claims");
    expect(skill).toMatch(/Never invent a title/u);
    expect(skill).not.toContain("get_youtube_video");
    expect(skill).not.toContain("youtube_rediscovery_packet");
    expect(skill).not.toContain("rabbit-hole map");
    expect(skill).not.toContain("remedy_extraction_scan");
    expect(skill).not.toContain("targeted_rediscovery");
  });

  it("requires implementation-specific iterative discovery without a pseudo-audit ledger", async () => {
    const skill = await readFile(skillUrl, "utf8");

    for (const value of [
      "firsthand_outcome",
      "radical_outcome",
      "overlooked_intervention",
      "conventional_benefit",
      "conventional_negative"
    ]) {
      expect(skill).toContain(value);
    }
    expect(skill).toContain("Run 8 to 18 materially different searches");
    expect(skill).toContain("Normally return 6 to 16 unique");
    expect(skill).toContain("Suggest 1 to 8 IDs");
    expect(skill).toContain("Split each material umbrella class into specific implementations");
    expect(skill).toContain("Do not emit probe counts");
    expect(skill).toContain("Do not pad roles");
    expect(skill).toContain("diagnosis_not_specified");
    expect(skill).toContain("population/stage");
    expect(skill).toContain("outcome/horizon");
    expect(skill).toMatch(/AskRigor has not\s+transcript-verified/u);
    expect(skill).not.toContain("anchor_coverage");
    expect(skill).not.toContain("matched_candidate_row_ids");
    expect(skill).not.toContain("question_term_evidence");
  });

  it("emits the exact strict handoff shape and fixed disclosures", async () => {
    const skill = await readFile(skillUrl, "utf8");

    expect(skill).toContain("Return one raw JSON object");
    expect(skill).toMatch(/Emit no heading, diagnostic,\s+Markdown fence/u);
    expect(skill).not.toContain("Scout contract:");
    expect(skill).not.toContain("Mode: candidate_discovery");
    expect(skill).not.toContain("```json");
    expect(skill).toContain("one strict JSON object");
    expect(skill).toContain("Set `packet_name` to `gemini_youtube_candidate_handoff`");
    expect(skill).toContain("`packet_version` to\n`2.0`");
    expect(skill).toContain("https://www.youtube.com/watch?v=VIDEO_ID");
    expect(skill).toContain("`provider_metadata_not_validated_by_gemini`");
    expect(skill).toContain("`creator_claims_not_validated`");
    expect(skill).toContain("`provisional_specific_program`");
    expect(skill).toContain("`provisional_population_or_stage`");
    expect(skill).toContain("`provisional_outcome_and_horizon`");
    expect(skill).toContain("gemini_public_search_or_video_context_not_transcript_verified_by_askrigor");
    expect(skill).toContain("Add no\nother keys");
    expect(skill).toContain("all five\npurposes occur");
    expect(skill).toMatch(/every suggested\s+ID exists among the candidates/u);
  });

  it("documents the no-transfer server Action and deterministic AskRigor validation path", async () => {
    const setup = await readFile(setupUrl, "utf8");

    expect(setup).toContain("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(setup).toContain("`gemini-3.6-flash`");
    expect(setup).toContain("`store:false`");
    expect(setup).toContain("`ASKRIGOR_GEMINI_API_KEY`");
    expect(setup).toContain("`scout_gemini_youtube_candidates`");
    expect(setup).toContain("must not ask the owner to run Gemini or transfer a packet");
    expect(setup).toContain("backward-compatible technical validation of historical packets");
    expect(setup).toContain("installing that file in consumer Spark is not part");
    expect(setup).toContain("read-only Action operation");
    expect(setup).toContain("MCP remains unchanged");
    expect(setup).toContain("$1.00");
    expect(setup).toContain("$50.00");
  });

  it("offers the owner's 13 treatment kinds, each defined, and never the retired one (owner answer 459 1a)", async () => {
    const skill = await readFile(skillUrl, "utf8");
    const contract = /Every `provisional_intervention_family` is one of([^.]*)\./u.exec(skill)?.[1] ?? "";
    const offered = [...contract.matchAll(/`([a-z_]+)`/gu)].map((match) => match[1]);

    expect(offered).toEqual([...GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS]);
    expect(offered).toHaveLength(13);
    for (const kind of GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS) {
      expect(skill).toContain(`- \`${kind}\`: `);
    }
    expect(skill).not.toContain("behavioral_environmental");
    expect(skill).toContain("whatever it reports of it: benefit, no change, harm or stopping");
    expect(skill).toContain("Where two kinds fit:");
    expect(skill).not.toContain("combined_program");
  });

  it("still reads the retired kind in older packets and saved receipts, and names only the offered kinds when one is wrong", () => {
    for (const kind of GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS) {
      expect(geminiYoutubeInterventionFamilySchema.parse(kind)).toBe(kind);
    }
    const legacyPacket = researchPacket();
    legacyPacket.candidates[0]!.provisional_intervention_family = "behavioral_environmental";
    expect(parseGeminiYoutubeCandidateHandoff(JSON.stringify(legacyPacket)).candidates[0]!
      .provisional_intervention_family).toBe("behavioral_environmental");

    const legacyReceipt = researchReceipt();
    const validated = legacyReceipt.validated_candidates[0]!;
    validated.gemini_provisional_annotations.intervention_family = "behavioral_environmental";
    expect(geminiYoutubeCandidateValidationReceiptSchema.parse(legacyReceipt).validated_candidates[0]!
      .gemini_provisional_annotations.intervention_family).toBe("behavioral_environmental");

    const wrong = geminiYoutubeInterventionFamilySchema.safeParse("combined_program");
    expect(wrong.success).toBe(false);
    const message = wrong.error?.issues[0]?.message ?? "";
    expect(message).toContain(GEMINI_YOUTUBE_OFFERED_TREATMENT_KINDS.join(", "));
    expect(message).not.toContain("behavioral_environmental");
  });
});
