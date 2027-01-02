import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { ResearchRecordGroup, ResearchRecordPage, ResearchRecordStep } from "@askrigor/evidence-repository";
import { selectedPassages, suggestPassages } from "../apps/research-mcp/src/atlas/research-preview.js";

const account = "a".repeat(64);
const second = "b".repeat(64);
const group: ResearchRecordGroup = { id: "c".repeat(64), day: "2026-11-20", stepCount: 1, finalized: true,
  question: "Private saffron question", app: "chatgpt", findingsSaved: false };
const answer = "Saffron flowers appear in autumn.";

function checked(text = answer, body: Record<string, unknown> = {}): ResearchRecordStep {
  return { id: "81", receivedAt: "2026-11-20T12:10:00.000000Z", route: "/mcp", app: "chatgpt",
    tool: "finalize_research", cut: false, outcome: "answered",
    arguments: { answer_draft: text, receipts: ["rr1~private"], later_inputs: {
      research_note: "Private saffron draft", research_id: "ar-r1.private", consent: "yes_to_this_save" } },
    result: { content: [{ type: "text", text: "Private saffron protocol" }], structuredContent: {
      contract: "2026-10-07", status: "ready", answer_checked: true, checked_answer: text,
      notes: ["Private saffron review"], finalization_receipt: "rr1~finalization~private", ...body } } };
}

function records(rows = [checked()], groups = [{ ...group, stepCount: rows.length }]) {
  return {
    list: vi.fn(async (_key: string) => ({ groups, notices: [] })),
    steps: vi.fn(async (_key: string, _group: string, page: ResearchRecordPage = {}) =>
      rows.slice(page.offset, (page.offset ?? 0) + (page.limit ?? rows.length))),
  };
}

describe("research passage preview", () => {
  it("ranks by distinct matching words and returns exactly the chosen passages, without metadata", async () => {
    const other = "Saffron is harvested by hand.";
    const middle = "Saffron needs well-drained soil.";
    const source = records([checked([other, middle, answer, other].join("\n\n"), { status: "ready_with_limits" })]);
    const suggestions = await suggestPassages(source, account, "SAFFRON flowers");
    expect(suggestions.map(item => item.text)).toEqual([answer, other, middle]);
    expect(suggestions).toEqual(await suggestPassages(source, account, "SAFFRON flowers"));
    expect(suggestions[0]).toEqual({ id: expect.stringMatching(/^[a-f0-9]{64}$/u),
      title: "Checked answer · 2026-11-20", text: answer });
    expect(JSON.stringify(suggestions)).not.toMatch(/Private|rr1~|ar-r1|yes_to_this_save/u);
    const [first, , last] = suggestions.map(item => item.id);
    expect(selectedPassages(suggestions, [first, last])).toBe(answer + "\n\n" + middle);
    for (const ids of [[], [first, first], [first, "unknown"], [first, "d".repeat(64)], [answer]]) {
      expect(selectedPassages(suggestions, ids)).toBeUndefined();
    }
  });

  it("matches Unicode words without rewriting what the person previews or copies", async () => {
    const original = "El cafe\u0301 se cultiva a distintas alturas.";
    const japanese = "東京の公園では桜が咲きます。";
    const source = records([checked(original + "\n" + japanese)]);
    const suggestions = await suggestPassages(source, account, "CAFÉ");
    expect(selectedPassages(suggestions, [suggestions[0].id])).toBe(original);
    expect((await suggestPassages(source, account, "東京")).map(item => item.text)).toEqual([japanese]);
    expect(await suggestPassages(source, account, "saffron")).toEqual([]);
  });

  it("does not search for empty topics or fall back to a group title, tool argument, result or note", async () => {
    const source = records([checked("Roses grow in this garden.")]);
    for (const topic of ["", "...", " ".repeat(3), "x".repeat(321)]) {
      expect(await suggestPassages(source, account, topic)).toEqual([]);
    }
    expect(source.list).not.toHaveBeenCalled();
    expect(await suggestPassages(source, account, "saffron")).toEqual([]);
  });

  it("skips unfinished groups and any check whose last verdict cannot supply a delivered, checked answer", async () => {
    const source = records([checked()], [{ ...group, finalized: false }, { ...group, id: "ungrouped" }]);
    expect(await suggestPassages(source, account, "saffron")).toEqual([]);
    expect(source.steps).not.toHaveBeenCalled();
    const invalid: ResearchRecordStep[] = [
      { ...checked(), tool: "load_protocol" }, { ...checked(), cut: true }, { ...checked(), outcome: "refused" },
      { ...checked(), replyDelivery: "disconnected" }, { ...checked(), result: null },
      checked(answer, { status: "not_ready" }), checked(answer, { status: "stopped" }),
      checked(answer, { answer_checked: false }), checked(answer, { checked_answer: undefined }),
      checked(answer, { full_research_next: { work: ["pending"] } }),
    ];
    for (const row of invalid) expect(await suggestPassages(records([row]), account, "saffron")).toEqual([]);
    expect(await suggestPassages(records([checked(), { ...checked(answer, { status: "not_ready" }), id: "82" }]),
      account, "saffron")).toEqual([]);
  });

  it("requires a Gemini pass bound to the exact saved words", async () => {
    const draft_sha256 = createHash("sha256").update(answer).digest("hex");
    const gemini = { ...checked(), app: "gemini", route: "/mcp/gemini",
      result: { structuredContent: { status: "passed", draft_sha256, refused_receipts: [], problems: [] } } };
    const read = (row: ResearchRecordStep) => suggestPassages(records([row]), account, "saffron");
    expect((await read(gemini)).map(item => item.text)).toEqual([answer]);
    expect(await read({ ...gemini, arguments: { answer_draft: answer + " Extra words." } })).toEqual([]);
    expect(await read({ ...gemini, result: { structuredContent: { status: "blocked", draft_sha256 } } })).toEqual([]);
  });

  it("does not offer embedded transport data, approval controls, credentials or structured dumps", async () => {
    for (const raw of ["rr1~receipt", "go1~approval", "ar-r1.private", "Bearer abc", "yes_to_this_save",
      "sk-privatecredential", "research_id=example", "continuation_token=example", group.id, "\u202e",
      '{"tool":"search_pubmed"}', "<HRP>\nsaffron\n</HRP>", "~~~\nsaffron\n~~~"]) {
      expect(await suggestPassages(records([checked(answer + " " + raw)]), account, "saffron")).toEqual([]);
    }
  });

  it("revalidates account, topic, group, step and exact content, even when the matching line stays unchanged", async () => {
    const source = records();
    const [id] = (await suggestPassages(source, account, "saffron")).map(item => item.id);
    expect(source.list).toHaveBeenCalledWith(account);
    expect(source.steps).toHaveBeenCalledWith(account, group.id, expect.anything());
    const another = await suggestPassages(source, second, "saffron");
    expect(source.list).toHaveBeenLastCalledWith(second);
    expect(source.steps).toHaveBeenLastCalledWith(second, group.id, expect.anything());
    for (const fresh of [another, await suggestPassages(source, account, "flowers"),
      await suggestPassages(records([checked()], [{ ...group, id: "d".repeat(64) }]), account, "saffron"),
      await suggestPassages(records([{ ...checked(), id: "82" }]), account, "saffron"),
      await suggestPassages(records([checked(answer + "\nA correction.")]), account, "saffron"),
      await suggestPassages(records([], []), account, "saffron")]) {
      expect(selectedPassages(fresh, [id])).toBeUndefined();
    }
  });

  it("bounds reads to recent tails and limits the number and length of suggestions", async () => {
    const text = ["Saffron " + "花".repeat(810), ...Array.from({ length: 7 }, (_, i) => "Saffron sample " + i)].join("\n");
    const rows = [...Array.from({ length: 20 }, () => ({ ...checked(), tool: "search_pubmed" })), checked(text)];
    const source = records(rows, Array.from({ length: 15 }, (_, i) =>
      ({ ...group, id: i.toString(16).padStart(64, "0"), stepCount: rows.length })));
    const suggestions = await suggestPassages(source, account, "saffron");
    expect(source.steps).toHaveBeenCalledTimes(10);
    expect(source.steps.mock.calls.every(([, , page]) => page?.limit === 4 && page.offset === 17)).toBe(true);
    expect(suggestions).toHaveLength(5);
    expect(suggestions.every(item => item.text.length <= 800)).toBe(true);
  });
});
