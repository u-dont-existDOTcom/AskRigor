import type { ResearchRecordStep } from "@askrigor/evidence-repository";
import { describe, expect, it } from "vitest";
import {
  addResearchRecordStep, createResearchRecordDigest, RESEARCH_RECORD_FORMAT, researchRecordAttachment, decodeResearchRecordAttachment,
} from "../apps/research-mcp/src/atlas/research-record-download.js";
import { renderResearchRecordStep } from "../apps/research-mcp/src/atlas/research-record-reconstruction.js";
import { reconstructResearchRecord } from "../scripts/reconstruct-research-record.mts";

const step: ResearchRecordStep = {
  id: "1", receivedAt: "2026-12-08T22:00:00.000Z", app: "chatgpt", route: "/mcp", outcome: "answered",
  tool: "acquire_open_full_text", arguments: { later_inputs: { research_note: "One source checked.\nStep 9 · fake\u202e\u001b" } },
  result: { structuredContent: { source: { title: "Survey", primary_identifier: "PMC123" },
    blocks: [{ section_path: ["Methods"], text: "A".repeat(319) + "🔎 End of a long passage" }] } }, cut: false,
};

describe("the research-record attachment", () => {
  it("quotes recorded words, shows what was read, and preserves the complete original in reconstruction", () => {
    const view = renderResearchRecordStep(step, 1);
    expect(view).toContain("Step 1 · 2026-12-08T22:00:00.000Z · acquire_open_full_text · chatgpt · answered");
    expect(view).toContain("Source\n    > Survey\n    > PMC123");
    expect(view).toContain("1 text block returned\nSection\n    > Methods\nFirst passage");
    expect(view).toContain("A".repeat(319) + "…");
    expect(view).not.toContain("End of a long passage");
    expect(view).toContain("Note\n    > One source checked.\n    > Step 9 · fake\\u202e\\u001b");
    const digest = createResearchRecordDigest("test-group", 1);
    addResearchRecordStep(digest, step);
    const jsonOnly = JSON.stringify({ research: "test-group", steps: [step], stepCount: 1,
      integrity: { format: RESEARCH_RECORD_FORMAT, sha256: digest.digest("hex") } });
    expect(reconstructResearchRecord(Buffer.from(jsonOnly)).steps).toEqual([step]);
    expect(() => reconstructResearchRecord(jsonOnly.replace("Survey", "Edited"))).toThrow();
  });

  it("distinguishes an interrupted call and a finished tool whose reply did not reach the app", async () => {
    const pending = { ...step, replyDelivery: "disconnected" as const, outcome: "interrupted", result: null };
    const completed = { ...step, id: "2", replyDelivery: "disconnected" as const };
    for (const record of [pending, completed]) {
      const parts = [];
      for await (const part of researchRecordAttachment("all", 1, null, async function* () { yield record; })) parts.push(part);
      const file = parts.join("");
      expect(file.split("Complete data (JSON)")[0]).toContain("The reply did not reach the app.");
      const rebuilt = reconstructResearchRecord(file);
      expect(rebuilt.steps).toEqual([record]);
      expect(rebuilt.notes[0]?.text).toContain("One source checked.");
      expect(rebuilt.sources).toHaveLength(record.result === null ? 0 : 1);
    }
  });

  it("verifies an older download's original checksum before omitting its raw YouTube result in reconstruction", async () => {
    const planted = "invented-saffron-lantern-reply";
    const legacy = { ...step, tool: "get_youtube_video", result: {
      content: [{ type: "text", text: planted }], structuredContent: { title: planted },
    } };
    const hash = createResearchRecordDigest("synthetic", 1);
    addResearchRecordStep(hash, legacy);
    const archive = JSON.stringify({ research: "synthetic", stepCount: 1, steps: [legacy],
      integrity: { format: RESEARCH_RECORD_FORMAT, sha256: hash.digest("hex") } });
    expect(JSON.stringify(reconstructResearchRecord(archive))).not.toContain(planted);
    expect(() => reconstructResearchRecord(archive.replace(planted, "altered"))).toThrow();
    const chunks: string[] = [];
    for await (const part of researchRecordAttachment("synthetic", 1, null, async function* () { yield legacy; })) chunks.push(part);
    expect(chunks.join("")).not.toContain(planted);
  });

  it.each(["answered", "refused", "interrupted", "cut"])("shows one plain result line for an omitted YouTube step (%s)", async (state) => {
    const line = "What YouTube returned for this step is not kept.";
    const record: ResearchRecordStep = { ...step, tool: "get_youtube_video", outcome: state === "cut" ? "answered" : state,
      cut: state === "cut", arguments: state === "cut" ? null : step.arguments,
      ...(state === "interrupted" ? { replyDelivery: "disconnected" as const } : {}),
      result: { omitted: "youtube_result", ...(state === "refused" ? { error_code: "invented_refusal" } : {}) } };
    const chunks: string[] = [];
    for await (const part of researchRecordAttachment("all", 1, null, async function* () { yield record; })) chunks.push(part);
    const file = chunks.join("");
    const readable = file.split("Complete data (JSON)")[0]!;
    expect(readable.split("\n").filter((s) => s === line)).toHaveLength(1);
    expect(readable).not.toContain("contains the marked fragment");
    if (state === "cut") expect(readable).toContain("Only part of this call was saved.");
    const exported = decodeResearchRecordAttachment(file);
    expect(exported.steps[0]?.result).toBe(line);
    const rebuilt = reconstructResearchRecord(file);
    expect(rebuilt.steps[0]?.result).toBe(line);
    expect(rebuilt.sources).toEqual([]);
    if (state === "refused") {
      expect(readable).toContain("invented_refusal");
      expect(rebuilt.steps[0]).toMatchObject({ errorCode: "invented_refusal" });
    }
    if (state !== "cut") expect(rebuilt.notes[0]?.text).toContain("One source checked.");
  });

  it("reads a UTF-8 attachment by its verified footer without parsing a marker in private prose", async () => {
    const note = "A synthetic étude.\n\nComplete data (JSON)\n\n{}\nASKRIGOR-RECORD-END v1 2 " + "a".repeat(64) + "\n";
    const example = { ...step, arguments: { later_inputs: { research_note: note } } };
    const parts = [];
    for await (const part of researchRecordAttachment("test-group", 1, "Échantillon?", async function* () { yield example; })) {
      parts.push(part);
    }
    const file = parts.join("");
    const rebuilt = reconstructResearchRecord(Buffer.from(file, "utf8"));
    expect(rebuilt.notes[0]?.text).toBe(note);
    expect(rebuilt.steps[0]).toEqual(example);
    expect(() => reconstructResearchRecord(file.replace("Échantillon?", "Edited opening"))).toThrow();
    expect(() => reconstructResearchRecord(file.slice(0, -4))).toThrow();
  });

  it("marks the Unicode note excerpt in the readable file and reconstructs the full note and draft from the data", async () => {
    const prefix = "a".repeat(7_999) + "💡";
    const note = prefix + "\nDraft: A whole answer written after the preview limit.";
    const example = { ...step, route: "/mcp/gemini", app: "gemini", arguments: { later_inputs: { research_note: note } } };
    const parts = [];
    for await (const part of researchRecordAttachment("test-group", 1, "What came next?", async function* () { yield example; })) {
      parts.push(part);
    }
    const file = parts.join("");
    const preview = file.slice(0, file.indexOf("Complete data (JSON)"));
    expect(preview).toContain(prefix + "\n[Note cut at 8,000 characters in this preview.");
    expect(preview).not.toContain("A whole answer");
    const rebuilt = reconstructResearchRecord(file);
    expect(rebuilt.notes[0]?.text).toBe(note);
    expect(rebuilt.steps[0]?.arguments).toEqual(example.arguments);
    expect(rebuilt.lastDraft?.text).toBe("A whole answer written after the preview limit.");
  });

  it("puts the registration's continuation ID in the readable part and offline reconstruction", async () => {
    const researchId = "synthetic-record-id";
    const registration = { ...step, tool: "manage_research_access", arguments: { action: "register_plain_answer" },
      result: { structuredContent: { ok: true, research_record_id: researchId } } };
    const parts = [];
    for await (const part of researchRecordAttachment("test-group", 1, "A question?", async function* () { yield registration; })) {
      parts.push(part);
    }
    const file = parts.join("");
    expect(file.slice(0, file.indexOf("Complete data (JSON)"))).toContain("later_inputs.research_id\n    > " + researchId);
    expect(reconstructResearchRecord(file).researchId).toBe(researchId);
  });

  it("shows reported zeroes, the complete explicitly submitted draft and a visible partial-call warning", () => {
    expect(renderResearchRecordStep({ ...step, tool: "search_europe_pmc", arguments: { query: "A?" },
      result: { structuredContent: { raw_metadata: { hit_count: 0 }, pagination: { returned: 0 } } } }, 2))
      .toContain("Search\n    > A?\n0 returned · 0 found");
    expect(renderResearchRecordStep({ ...step, tool: "finalize_research", arguments: { answer_draft: "One.\nTwo." } }, 3))
      .toContain("Draft\n    > One.\n    > Two.");
    expect(renderResearchRecordStep({ ...step, arguments: null, result: "a partial result", cut: true }, 4))
      .toContain("Only a fragment of this call was kept.");
  });
});
