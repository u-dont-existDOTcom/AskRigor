import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { checkSense, senseCheckGuidance, senseCheckInput, senseCheckText, SENSE_CHECK_RUBRIC_ID, splitSenseCheck }
  from "../apps/research-mcp/src/sense-check.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

function review(kind: string | null, decision = "confirm", id = "f1") {
  return { id, decision, kind, reason: "Independently assessed the passage." };
}

function declared(answer: string, findings: unknown[], verdicts?: unknown[], secondCompany = "openai",
  candidates = findings as ReturnType<typeof flag>[]) {
  return { mode: "caller", first: { company: "anthropic", ...wholeRead, findings,
    rubric_id: SENSE_CHECK_RUBRIC_ID, reader_input: senseCheckInput(question, answer) },
    ...(verdicts === undefined ? {} : { second: { company: secondCompany, ...wholeRead, verdicts,
      rubric_id: SENSE_CHECK_RUBRIC_ID, reader_input: senseCheckInput(question, answer, "asked",
        candidates.map((item) => ({ position: findings.indexOf(item) + 1, quotes: item.quotes }))) } }) };
}

describe("the person's AI as the sense-check reader", () => {
  it.each(planted)("reports a confirmed %s for this exact draft without any network call", async (kind, quotes, term) => {
    const answer = quotes.join("\n\n");
    const network = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", network);
    const result = await checkSense(declared(answer, [flag(kind, quotes, term)], [review(kind)]), answer, question);
    expect(network).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "complete", draft_sha256: createHash("sha256").update(answer).digest("hex"),
      fix: [{ kind }], notes: [] });
    expect(result.fix[0]!.quotes.map(({ start, end }) => answer.slice(start, end))).toEqual(quotes);
  });

  it("leaves a clean control unflagged and needs no second read", async () => {
    const answer = "The gate closes at six. A notice lists the time.";
    const result = await checkSense(declared(answer, []), answer, question);
    expect(result).toMatchObject({ status: "complete", fix: [], notes: [] });
    expect(senseCheckText(result)).toContain("declared no flags");
  });

  it("does not apply an empty finding list to a different draft, question or rubric", async () => {
    const answer = "The gate closes at six.";
    const declaration = declared(answer, []);
    for (const [request, draft, asked] of [
      [declaration, "The gate stays open all night.", question],
      [declaration, answer, "When is the south door locked?"],
      [{ ...declaration, first: { ...declaration.first, rubric_id: "superseded-rubric" } }, answer, question],
    ] as const) {
      const result = await checkSense(request, draft, asked);
      expect(result).toMatchObject({ status: "unavailable", reason_code: "unbound_input", readers: [], fix: [] });
      expect(senseCheckText(result)).not.toContain("declared no flags");
    }
  });

  it("keeps a confirmed clarity flag tied to its passage and labels caller provenance honestly", async () => {
    const answer = "The uploader contacts the reviewer after it fails. It then tries again.";
    const issue = flag("unclear_sentence", [answer], null);
    const result = await checkSense(declared(answer, [issue], [review("unclear_sentence")]), answer, question);
    expect(result).toMatchObject({ status: "complete", scope: "whole_answer", fix: [{ kind: "unclear_sentence" }],
      readers: [
        { stage: "first", origin: "caller_declared", company: "anthropic" },
        { stage: "second", origin: "caller_declared", company: "openai" },
      ] });
    expect(result.fix[0]!.quotes.map(({ start, end }) => answer.slice(start, end))).toEqual([answer]);
  });

  it("does not confirm a flag using a second reader bound to different candidates", async () => {
    const [kind, quotes, term] = planted[0];
    const answer = quotes.join(" ");
    const declaration = declared(answer, [flag(kind, quotes, term)], [review(kind)], "openai", []);
    const result = await checkSense(declaration, answer, question);
    expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ status: "open" }],
      readers: [{ stage: "first", origin: "caller_declared" }] });
    expect(result.limits).toContain("The second reader's declared input or rubric does not match this draft and candidate quotations.");
  });

  it("gives the second reader neutral positional IDs and maps reversed verdicts back to the findings", async () => {
    const first = flag("unclear_sentence", ["The desk opens early."], null, "unclear_opening");
    const second = flag("unexplained_term", ["Access requires a delta wedge."], "delta wedge", "undefined_term");
    const findings = [first, second];
    const answer = findings.map((item) => item.quotes[0]!.text).join(" ");
    const verdicts = [review(second.kind, "confirm", "f2"), review(null, "reject", "f1")];
    const request = declared(answer, findings, verdicts);
    expect(JSON.parse(request.second!.reader_input).candidates).toEqual([
      { id: "f1", quotes: [first.quotes[0]!.text] }, { id: "f2", quotes: [second.quotes[0]!.text] },
    ]);
    expect(await checkSense(request, answer, question)).toMatchObject({
      fix: [{ id: "f2", kind: second.kind }], notes: [{ id: "f1", status: "rejected" }],
    });
  });

  it("tells the second reader that the positional IDs and the passages are hints only", () => {
    // Review finding 4 (12 Dec 2026): the explanation of the IDs is kept, and the candidates are not established problems.
    expect(senseCheckGuidance().second_reader).toContain("The candidate IDs (f followed by the original finding " +
      "position) and exact passages are hints only. Read each in the full draft and independently decide");
  });

  it.each(["Several witnesses showed up.", "This is repeated. This is repeated."])(
    "keeps an absent or ambiguous quotation open even after a declared confirmation", async (answer) => {
      const forged = "This is repeated.";
      const result = await checkSense(declared(answer, [flag("does_not_follow", [forged], null)], [review("does_not_follow")], "openai", []),
        answer, question);
      expect(result).toMatchObject({ status: "partial", fix: [], notes: [{ status: "open", quotes: [] }] });
    },
  );

  it("keeps same-company confirmation, conflicting classifications and missing or duplicated verdicts open", async () => {
    const [kind, quotes, term] = planted[0];
    const finding = flag(kind, quotes, term);
    const answer = quotes.join(" ");
    for (const request of [
      declared(answer, [finding], [review(kind)], "anthropic"),
      declared(answer, [finding], [review("contradiction")]),
      declared(answer, [finding], [review(kind), review(kind)]),
      declared(answer, [finding]),
    ]) {
      expect(await checkSense(request, answer, question)).toMatchObject({
        status: "partial", fix: [], notes: [{ status: "open" }],
      });
    }
  });

  it("returns rejections as notes and does not copy an unusable declaration into the result", async () => {
    const [kind, quotes, term] = planted[0];
    const answer = quotes.join(" ");
    const rejected = await checkSense(declared(answer, [flag(kind, quotes, term)], [review(null, "reject")]), answer, question);
    expect(rejected).toMatchObject({ status: "complete", fix: [], notes: [{ status: "rejected" }] });
    const invalid = await checkSense({ unpublished: "private fixture detail" }, "", null);
    expect(invalid.status).toBe("unavailable");
    expect(JSON.stringify(invalid)).not.toContain("private fixture detail");
  });

  it("strips just the sense declaration from old clients' JSON-string later inputs", () => {
    expect(splitSenseCheck({ later_inputs: '{"sense_check":false,"ai_readings":"caller"}' }).ordinary)
      .toEqual({ later_inputs: '{"ai_readings":"caller"}' });
  });
});

describe("partial replies from the person's readers", () => {
  it.each(["over the count limit", "with a 601-character reason"])(
    "retains the usable findings when one finding is %s", async (problem) => {
      const findings = planted.map(([kind, quotes, term], index) => flag(kind, quotes, term, String(index)));
      const answer = planted.flatMap(([, quotes]) => [...quotes]).join(" ");
      const overCount = problem === "over the count limit";
      const rawFindings = overCount ? findings : [findings[0], { ...findings[1], reason: "x".repeat(601) }, findings[2]];
      const usable = overCount ? findings.slice(0, 3) : [findings[0]!, findings[2]!];
      const verdicts = usable.map((item) => review(item.kind, "confirm", `f${findings.indexOf(item) + 1}`));
      const request = declared(answer, rawFindings, verdicts, "openai", usable);
      // A skipped finding leaves a gap: the candidates after it keep their original positions in the second reader's packet.
      expect((JSON.parse(request.second!.reader_input) as { candidates: { id: string }[] }).candidates.map(({ id }) => id))
        .toEqual(overCount ? ["f1", "f2", "f3"] : ["f1", "f3"]);
      const result = await checkSense(request, answer, question);
      expect(result).toMatchObject({ status: "partial", notes: [{
        position: overCount ? 4 : 2, status: "open", quotes: [],
        reason: expect.stringContaining(overCount ? "three-finding limit" : "reason exceeded its length limit"),
      }] });
      expect(result.fix.map(({ kind }) => kind)).toEqual(usable.map(({ kind }) => kind));
    });
});

describe("the instruction the person's AI gets", () => {
  const { instruction } = senseCheckGuidance();

  it("reads the draft only once the ordinary check has passed on it, then sends that same draft with the declaration", () => {
    expect(instruction).toContain("ready or ready_with_limits and full_research_next is absent");
    expect(instruction).toContain("call finalize_research again with the same answer_draft, unchanged, the same other inputs");
    expect(instruction).toContain("round_token and its carry_forward as carried_state");
    expect(instruction).not.toContain("Before finalize_research");
  });

  it("names what a repeated round with the same draft does", () => {
    expect(instruction).toContain("Every submission reruns finalize_research");
    expect(instruction).toContain("a pass with no next steps does not advance the round counter");
    expect(instruction).toContain("a findings_card in it is sent to the library again");
    expect(instruction).toContain("a research_dossier in it is sent for saving again");
  });

  it.each([
    ["claude", "claude auth status --json", "ANTHROPIC_API_KEY"],
    ["codex", "codex login status reports a ChatGPT sign-in", "OPENAI_API_KEY"],
    ["gemini", "select the Google sign-in (oauth-personal)", "GEMINI_API_KEY"],
  ])("tells the AI how to check that %s runs on the person's subscription, not an API key", (cli, subscription, key) => {
    expect(instruction.toLowerCase()).toContain(`for ${cli}, `);
    expect(instruction).toContain(subscription);
    expect(instruction).toContain(key);
  });

  it("checks the Claude sign-in and provider in the reader environment before supplying any text", () => {
    expect(instruction).toContain("before supplying the question or draft");
    expect(instruction).toContain("same execution environment");
    for (const field of ['loggedIn true', 'authMethod "claude.ai"', 'apiProvider "firstParty"', "subscriptionType"]) {
      expect(instruction).toContain(field);
    }
    expect(instruction).not.toContain("stream-json");
  });

  it("requires no API key source in the Claude status and no key, token, endpoint or provider setting for the run", () => {
    // Review finding 1 (12 Dec 2026): with ANTHROPIC_API_KEY set, every other field the status check requires stays
    // the same, and the status shows nothing for a bearer token or another endpoint.
    expect(instruction).toContain("no apiKeySource field in the status");
    expect(instruction).toContain("check that no ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, ANTHROPIC_BASE_URL, " +
      "CLAUDE_CODE_USE_BEDROCK or CLAUDE_CODE_USE_VERTEX is set for the run.");
    expect(instruction).toContain("Keep account details from the status out of the declaration.");
  });

  it("names every AskRigor reader a resubmission can call again", () => {
    // Review finding 3 (12 Dec 2026): the draft review, the second reader and the meaning judge, not only the first.
    expect(instruction).toContain("AskRigor's own readers of the ordinary check (the draft review, the second reader, " +
      "the meaning judge) are tried again on a resubmission when their earlier reading did not complete");
    expect(instruction).toContain("an enabled dossier privacy reader reads a dossier resubmitted for saving before " +
      "duplicate detection; each can incur another model call.");
    expect(instruction).not.toContain("timed out");
  });

  it("keeps the person's authorization, leaves out an unchecked reader and names no paid reader", () => {
    expect(instruction).toContain("the person has authorized that provider to see these words");
    expect(instruction).toContain("Without that check, leave that reader out.");
    expect(instruction).toContain("The sense check uses readers you run");
    expect(instruction).not.toMatch(/venice|"mode":"server"/iu);
  });
});

describe("no model provider behind the sense check", () => {
  const source = new URL("../apps/research-mcp/src/", import.meta.url);
  const specifiers = (file: string) => [...readFileSync(new URL(file, source), "utf8")
    .matchAll(/(?:^|\n)\s*(?:import|export)\b[^;]*?\bfrom\s+"([^"]+)"|\bimport\(\s*"([^"]+)"\s*\)/gu)]
    .map((match) => match[1] ?? match[2]!);

  it("imports no provider, SDK or network module anywhere in the sense check's own module graph", () => {
    const seen = new Set<string>();
    const packages = new Set<string>();
    const pending = ["sense-check.ts", "sense-check-history.ts"];
    while (pending.length > 0) {
      const file = pending.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      for (const specifier of specifiers(file)) {
        if (specifier.startsWith("./")) pending.push(specifier.slice(2).replace(/\.js$/u, ".ts"));
        else packages.add(specifier);
      }
      const text = readFileSync(new URL(file, source), "utf8");
      expect(text, file).not.toMatch(/\bfetch\s*\(|https?:\/\/|process\.env\.[A-Z_]*(?:API_KEY|VENICE)/u);
    }
    expect([...seen].sort()).toEqual(["full-protocol.ts", "sense-check-history.ts", "sense-check.ts"]);
    expect([...packages].sort()).toEqual(["node:crypto", "zod"]);
    expect(existsSync(new URL("sense-check-venice.ts", source))).toBe(false);
  });
});
