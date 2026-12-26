import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ResearchRecordStep } from "@askrigor/evidence-repository";
import { expect, it } from "vitest";
import { researchRecordAttachment } from "../apps/research-mcp/src/atlas/research-record-download.js";
import { finalizeResearch } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";

// One hosted, exact-base acceptance only. Normal behavioral regressions are unconditional in
// research-record-attachment.test.ts and finalization-repairs.test.ts. This additionally proves
// each old review's eight individual removals makes its behavioral assertion fail. All mutants
// live in isolated files under a temporary archive and never modify the checked-out sources.
it.runIf(process.env.GITHUB_ACTIONS === "true" &&
  process.env.ASKRIGOR_EXPLORER_BASE === "b9233fa3f8ad6e9655287d23ea1581f3ee3b60db")(
  "W139 detects all eight independent safeguard breaks", async () => {
    const root = mkdtempSync(resolve(".w139-breaks-"));
    try {
      const archive = join(root, "head.tar");
      execFileSync("git", ["archive", "--output", archive, "HEAD",
        "apps/research-mcp", "packages", "protocols", "tsconfig.base.json"]);
      execFileSync("tar", ["-xf", archive, "-C", root]);
      const src = join(root, "apps/research-mcp/src");
      function mutate(file: string, name: string, before: string, after: string): string {
        const original = readFileSync(join(src, file), "utf8");
        expect(original.split(before)).toHaveLength(2);
        const alternate = file.replace(/\.ts$/, "." + name + ".ts");
        writeFileSync(join(src, alternate), original.replace(before, after));
        return join(src, alternate);
      }
      const step: ResearchRecordStep = {
        id: "1", receivedAt: "2026-12-08T22:00:00.000Z", app: "chatgpt", route: "/mcp",
        outcome: "answered", tool: "finalize_research", arguments: { receipts: [] },
        result: { structuredContent: { status: "not_ready", next_steps: ["synthetic problem"] } }, cut: false,
      };
      const search = { ...step, tool: "search_pubmed", arguments: {},
        result: { structuredContent: { research_receipt: "rr1~literature_search~new~1~" + "b".repeat(22) } } };
      const line = "Later steps with a receipt absent from that submission: ";
      const render = async (download: typeof researchRecordAttachment, rows: ResearchRecordStep[]) => {
        const data = [];
        for await (const part of download("group", rows.length, null, async function* () {
          yield* rows.map((entry, i) => ({ ...entry, id: String(i + 1) }));
        })) data.push(part);
        return data.join("").split("Complete data (JSON)")[0]!;
      };
      const cut = { cut: true };
      const interrupted = { outcome: "interrupted" as const, replyDelivery: "disconnected" as const };
      const guards: Array<[string, string, string, ResearchRecordStep[], string, boolean]> = [
        ["later-bound", "pending.later.length < 16 && ", "", [step, ...Array(17).fill(search)],
          line + Array.from({ length: 16 }, (_, i) => i + 2).join(", ") + ".", true],
        ["access-management", ' && step.tool !== "manage_research_access"', "",
          [step, { ...search, tool: "manage_research_access" }, search], line + "3.", true],
        ["cut-open", 'step.cut || step.outcome === "interrupted" ||', 'step.outcome === "interrupted" ||',
          [step, { ...step, ...cut }, search], "Resume a check", false],
        ["cut-later", "&& !step.cut &&", "&&", [step, { ...search, ...cut }, search], line + "3.", true],
        ["interrupted-open", 'step.cut || step.outcome === "interrupted" ||', "step.cut ||",
          [step, { ...step, ...interrupted }, search], "Resume a check", false],
        ["interrupted-later", ' && step.outcome !== "interrupted"', "", [step, { ...search, ...interrupted }, search], line + "3.", true],
      ];
      for (const [name, before, after, rows, expected, positive] of guards) {
        const path = mutate("atlas/research-record-download.ts", name, before, after);
        const { researchRecordAttachment: broken }: { researchRecordAttachment: typeof researchRecordAttachment } =
          await import(/* @vite-ignore */ path);
        const assert = async (download: typeof researchRecordAttachment) => {
          const preview = await render(download, rows);
          if (positive) expect(preview).toContain(expected);
          else expect(preview).not.toContain(expected);
        };
        await assert(researchRecordAttachment);
        await expect(assert(broken)).rejects.toThrow();
        console.log("W139_MUTANT " + name + " detected");
      }
      const secret = "synthetic-w139-mutation-test-secret-0123456789";
      const doi = "10.1000/mutation";
      const quote = "full text read, methods audited by AskRigor";
      const source = { id: doi, status: "validated", read_depth: "full_text_audited", funding: "not_checked", answer_marker: "Trial" };
      const reading = { source: doi, reading: "full_text_audited", quote };
      const audit = issueResearchReceipt("study_audit", { doi, content: "a".repeat(16) }, { secret });
      const failure = issueResearchReceipt("full_text_route_failure", {
        doi, pmcid: "PMC9990001", routes: ["europe_pmc"], http: ["500"], state: "PROVIDER_UNAVAILABLE", t: "1"
      }, { secret });
      const read = issueResearchReceipt("full_text_read", { doi, content: "a".repeat(16) }, { secret });
      const safety_claims = [{ quote: "Harm was reported.", direction: "harm", exposure: "drug", basis: "not_quantified" }];
      const base = { research_target: "Synthetic study", answer_draft: "[Trial](https://doi.org/" + doi + ") (" + quote + "). Harm was reported.",
        key_sources: [source], receipts: [audit], later_inputs: { source_reading: [reading] }, safety_claims };
      const retryPath = mutate("research-finalization-gate.ts", "retry", 'read ? undefined : "retry_full_text_after_minute"', '"retry_full_text_after_minute"');
      const { finalizeResearch: retryMutant }: { finalizeResearch: typeof finalizeResearch } = await import(/* @vite-ignore */ retryPath);
      const retryAssertion = (check: typeof finalizeResearch) => {
        const result = check({ ...base, key_sources: [{ ...source, status: "lead_only", read_depth: "full_text_read" }],
          later_inputs: {}, receipts: [failure, read] }, { secret });
        expect(result.status).toBe("not_ready");
        expect(result.notes?.some(note => note.includes("call acquire_open_full_text again at least a minute"))).toBe(true);
        expect(result.repair_plan?.advisory.map(({ action }) => action)).not.toContain("retry_full_text_after_minute");
      };
      retryAssertion(finalizeResearch);
      expect(() => retryAssertion(retryMutant)).toThrow();
      console.log("W139_MUTANT already-read-retry detected");
      mutate("finalization-repairs.ts", "hint", 'malformedReading || required.includes("correct_source_reading")', 'required.includes("correct_source_reading")');
      const hintPath = mutate("research-finalization-gate.ts", "hint", "./finalization-repairs.js", "./finalization-repairs.hint.js");
      const { finalizeResearch: hintMutant }: { finalizeResearch: typeof finalizeResearch } = await import(/* @vite-ignore */ hintPath);
      const hintAssertion = (check: typeof finalizeResearch) => {
        const result = check({ ...base, later_inputs: { source_reading: [
          reading, { source: "10.1000/unrelated", read_depth: "abstract_only" }
        ] } }, { secret });
        expect(result.repair_plan?.required).toEqual([{ action: "assess_and_search_named_harms", next_step_indexes: [0] }]);
        expect(result.repair_plan?.source_reading).toEqual({
          field: "later_inputs.source_reading", entry_fields: ["source", "reading", "quote"]
        });
      };
      hintAssertion(finalizeResearch);
      expect(() => hintAssertion(hintMutant)).toThrow();
      console.log("W139_MUTANT malformed-reading-hint detected");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);
