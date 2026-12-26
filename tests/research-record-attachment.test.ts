import { FULL_CALL_LOG_TRUNCATED, type ResearchRecordStep } from "@askrigor/evidence-repository";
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
  it("locates the last unfinished check and later receipt candidates only inside one private research", async () => {
    const existing = "rr1~literature_search~old~1~" + "a".repeat(22);
    const candidate = "rr1~literature_search~new~1~" + "b".repeat(22);
    const check = { ...step, tool: "finalize_research",
      arguments: { receipts: [" " + existing + " "], later_inputs: { source_reading: [{ source: "S", reading: "abstract_only", quote: "private line" }] } },
      result: { structuredContent: { status: "not_ready", next_steps: ["private problem", "another correction"] } } };
    const search = { ...step, tool: "search_pubmed", arguments: {}, result: { structuredContent: { research_receipt: candidate } } };
    const rows = [check, { ...search, result: { structuredContent: { research_receipt: existing } } },
      { ...search, result: { structuredContent: { data: [{ title: candidate }] } } }, { ...search, cut: true },
      { ...search, tool: "get_youtube_video" }, { ...search, replyDelivery: "disconnected" as const },
      { ...search, result: { structuredContent: { research_receipt: "rr1~broken" } } },
      { ...search, result: { content: [{ type: "text", text: "Prose research_receipt: " + candidate }] } },
      { ...search, result: { content: [{ type: "text", text: "research_receipt: " + candidate + " directions" }] } },
      { ...search, result: { ...search.result, content: [{ type: "text", text: "research_receipt: " + candidate }] } },
      { ...search, result: { structuredContent: { finalization_receipt: candidate } } }];
    async function render(group: string, steps: ResearchRecordStep[]) {
      const parts = [];
      const snapshot = steps.map((entry, i) => ({ ...entry, id: String(i + 1),
        ...(entry.cut ? { arguments: null, result: "Partial" + FULL_CALL_LOG_TRUNCATED } : {}) }));
      for await (const part of researchRecordAttachment(group, steps.length, null, async function* () { yield* snapshot; })) parts.push(part);
      const data = parts.join("");
      expect(reconstructResearchRecord(data).steps[0]).toEqual(check);
      return data.split("Complete data (JSON)")[0]!;
    }
    const preview = await render("group", rows);
    expect(preview).toContain("Step 1 returned not_ready with 2 open steps.");
    expect(preview).toContain("Later steps with a receipt absent from that submission: 6, 9, 10.");
    expect(preview).toContain("Check relevance and validity");
    for (const raw of [candidate, existing, "private problem", "private line"]) expect(preview).not.toContain(raw);
    for (const group of ["all", "ungrouped"]) expect(await render(group, rows)).not.toContain("Resume a check");
    for (const status of ["ready_with_limits", "stopped", "receipts_unavailable"]) {
      expect(await render("group", [...rows, { ...check, result: { structuredContent: { status } } }]))
        .not.toContain("Resume a check");
    }
    expect(await render("group", [...rows, { ...check, cut: true }])).not.toContain("Resume a check");
    const updated = await render("group", [...rows, { ...check, arguments: { receipts: [candidate] } }, search]);
    expect(updated).toContain("Step 12 returned not_ready");
    expect(updated).not.toContain("Later steps with a receipt");
    expect(updated).toContain("Never repeat an unconfirmed save");
    for (const receipts of [undefined, [3], Array(301).fill(existing)]) {
      const unsure = await render("group", [check, { ...check, arguments: { receipts } }, search]);
      expect(unsure).toContain("Step 2 returned not_ready");
      expect(unsure).not.toContain("Later steps with a receipt");
    }
  });

  it("bounds receipt candidates and excludes access management, even with a receipt-shaped field", async () => {
    const check = { ...step, tool: "finalize_research", arguments: { receipts: [] },
      result: { structuredContent: { status: "not_ready", next_steps: ["synthetic problem"] } } };
    const result = { structuredContent: { research_receipt: "rr1~literature_search~new~1~" + "b".repeat(22) } };
    const search = { ...step, tool: "search_pubmed", arguments: {}, result };
    const render = async (rows: ResearchRecordStep[]) => {
      const data = [];
      for await (const chunk of researchRecordAttachment("group", rows.length, null,
        async function* () { yield* rows.map((row, index) => ({ ...row, id: String(index + 1) })); })) data.push(chunk);
      return data.join("").split("Complete data (JSON)")[0]!;
    };
    const preview = await render([check, { ...search, tool: "manage_research_access" }, ...Array(17).fill(search)]);
    expect(preview).toContain("Later steps with a receipt absent from that submission: " +
      Array.from({ length: 16 }, (_, i) => i + 3).join(", ") + ".");
  });

  it.each([
    ["cut", { cut: true }],
    ["interrupted", { outcome: "interrupted", replyDelivery: "disconnected" as const }],
  ])("excludes both checks and receipt candidates marked %s", async (_state, invalid) => {
    const check = { ...step, tool: "finalize_research", arguments: { receipts: [] },
      result: { structuredContent: { status: "not_ready", next_steps: ["synthetic problem"] } } };
    const search = { ...step, tool: "search_pubmed", arguments: {}, result: { structuredContent: {
      research_receipt: "rr1~literature_search~new~1~" + "b".repeat(22) } } };
    // Defensive streaming fixtures: deliberately retain the structured-looking body in a row marked
    // cut/interrupted. The complete-data decoder would reject that inconsistent shape; the readable
    // preview must independently refuse it, rather than rely on an absent body.
    const preview = async (rows: ResearchRecordStep[]) => {
      const data = [];
      for await (const chunk of researchRecordAttachment("group", rows.length, null,
        async function* () { yield* rows.map((row, index) => ({ ...row, id: String(index + 1) })); })) data.push(chunk);
      return data.join("").split("Complete data (JSON)")[0]!;
    };
    expect(await preview([check, { ...check, ...invalid }, search])).not.toContain("Resume a check");
    expect(await preview([check, { ...search, ...invalid }, search]))
      .toContain("Later steps with a receipt absent from that submission: 3.");
  });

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
