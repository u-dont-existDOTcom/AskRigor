import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("instruction boundary source contracts (not live compliance)", () => {
  it("keeps shared authority here and sends only GPT workers to the supervisor rules", () => {
    const shared = read("AGENTS.md").replace(/\s+/gu, " ");
    const worker = read("project/GPT_WORKER_RULES.md").replace(/\s+/gu, " ");
    for (const heading of ["Chat-to-Work authority gate", "Internal supervisor routing"]) {
      expect(shared).toContain(
        `## ${heading} GPT workers (Codex, ChatGPT Work) read \`project/GPT_WORKER_RULES.md\` before any work. Claude sessions skip it.`
      );
      expect(worker).toContain(`## ${heading}`);
    }

    for (const rule of [
      "it files validator requests as `CLAUDE_SESSION`, never `CODEX`",
      "A Claude session reports to the owner directly, in its replies and on the owner questions page, and queues nothing for a ChatGPT supervisor.",
      "npx tsx scripts/validate-chat-work-authority-policy.mts",
      "paid model API inference is forbidden and the maximum model API spend is USD 0",
      "owner answer 221 (2 November 2026) allows Claude API inference for the meaning judge on the owner's dev accounts and for trying an AskRigor web app",
    ]) {
      expect(shared).toContain(rule);
      expect(worker).not.toContain(rule);
    }
    for (const rule of [
      "Exact source message identity and body SHA-256 are required for reasoning-reserved actions.",
      "Worker summaries or asserted Chat origin are not receipts.",
      "This routing is for GPT workers supervised through Mission Control.",
      "Bind the exact packet/digest, configured AskRigor Project Manager or specialist destination, and provider receipt.",
    ]) {
      expect(worker).toContain(rule);
      expect(shared).not.toContain(rule);
    }
  });

  it("keeps the new public gates independent of development imports", () => {
    for (const [path, tag] of [
      ["protocols/Universal_Instructions.xml", "instruction_obligation_lifecycle"],
      ["protocols/HRP_Full.xml", "InstructionObligationLifecycle"]
    ]) {
      const matches = [...read(path).matchAll(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "g"))];
      expect(matches).toHaveLength(1);
      const gate = matches[0][0];
      expect(gate).toContain('ruleId="portable.obligation-boundary.v1"');
      for (const forbidden of ["universal-dev-architecture", "u-dont-existDOTcom", "DEVELOPMENT_INHERITANCE.md", "handoff:"])
        expect(gate).not.toContain(forbidden);
    }
  });

  it("adds the worker file and supervisor routing only to the GPT role", () => {
    const { roles } = JSON.parse(read("scripts/instruction-layering-profile.json"));
    const workerFile = "project/GPT_WORKER_RULES.md";
    const routing = "patterns/runtime-chat-work-authority-admission-and-internal-routing.md";
    expect(roles.askrigor_gpt_worker).toMatchObject({
      audience: "internal",
      inherits: ["askrigor_internal"],
      local_sources: [workerFile],
      external_sources: expect.arrayContaining([expect.stringContaining(routing)]),
    });
    for (const name of Object.keys(roles)) {
      if (name === "askrigor_gpt_worker") continue;
      const role = roles[name];
      expect(role.local_sources ?? []).not.toContain(workerFile);
      expect(role.external_sources ?? []).not.toContainEqual(expect.stringContaining(routing));
      expect(role.inherits ?? []).not.toContain("askrigor_gpt_worker");
    }
  });

  it("keeps public role profiles separate from internal governance", () => {
    const profile = JSON.parse(read("scripts/instruction-layering-profile.json"));
    for (const role of Object.values(profile.roles) as Array<{ audience: string; inherits?: string[]; local_sources?: string[] }>) {
      if (role.audience !== "public") continue;
      for (const parent of role.inherits ?? []) expect(profile.roles[parent].audience).toBe("public");
      expect((role.local_sources ?? []).join(" ")).not.toContain("DEVELOPMENT_INHERITANCE.md");
      expect((role.local_sources ?? []).join(" ")).not.toContain("AGENTS.md");
    }
  });

  it("binds the controlled shell to its generated source without private policy", () => {
    const source = read("project/CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md").trimEnd() + "\n";
    expect(read("docs/custom-gpt-instructions.md")).toBe(source);
    expect(source.length).toBeLessThanOrEqual(8000);
    expect(source).toContain("actual rendered answer");
    expect(source).toContain("finalization.reader_facing.report");
    expect(source).not.toContain("DEVELOPMENT_INHERITANCE.md");
  });
});
