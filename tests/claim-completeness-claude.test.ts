import { vi, afterEach, describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { reviewWithClaude } from "../scripts/lib/claim-completeness-claude.mjs";
vi.mock("node:child_process", () => ({ spawnSync: vi.fn() }));
const spawn = vi.mocked(spawnSync);
const packet = { question: "Did the synthetic class help?", sources: [{ id: "a", text: "No change." }],
  claims: [{ id: "c", claim: "No change", material: true, state: "supported",
    reason: "", evidence: [{ source_id: "a", passage: "No change." }] }], answer: "No change." };
const auth = { loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty", subscriptionType: "max" };
const fake = (stdout: unknown, status = 0) => ({ status, stdout: JSON.stringify(stdout), stderr: "", signal: null, pid: 5, output: [] } as never);
const cleanEnv = () => {
  for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_USE_BEDROCK",
    "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY", "ANTHROPIC_FOUNDRY_API_KEY", "AWS_BEARER_TOKEN_BEDROCK",
    "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_CUSTOM_HEADERS"]) vi.stubEnv(k, undefined);
};
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("local Claude reader process boundary (no network or real provider)", () => {
  it("does not launch a process without specific consent", () => {
    expect(reviewWithClaude(packet, false)).toMatchObject({ status: "unavailable" });
    expect(spawn).not.toHaveBeenCalled();
  });
  it("rejects an override before even checking auth", () => {
    cleanEnv(); vi.stubEnv("ANTHROPIC_API_KEY", "synthetic");
    expect(reviewWithClaude(packet, true)).toMatchObject({ status: "unavailable", reason: "provider_override_present" });
    expect(spawn).not.toHaveBeenCalled();
  });
  it("auth check uses empty stdin and never passes the packet to a key-authenticated route", () => {
    cleanEnv(); spawn.mockReturnValueOnce(fake({ ...auth, apiKeySource: "synthetic" }));
    expect(reviewWithClaude(packet, true)).toMatchObject({ status: "unavailable", reason: "subscription_not_verified" });
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(spawn.mock.calls[0]?.[1]).toEqual(["auth", "status", "--json"]);
    expect(spawn.mock.calls[0]?.[2]).toMatchObject({ input: "" });
  });
  it("uses the same execution context for one inference, passes no prior verdict, and binds actual answer", () => {
    cleanEnv();
    const review = { coverage: "complete", rows: [{ id: "c", disposition: "covered", answer_quote: "No change.", reason: "Null result" }], unsupported_or_omitted: [] };
    spawn.mockReturnValueOnce(fake(auth)).mockReturnValueOnce(fake({ result: JSON.stringify(review), modelUsage: { "claude-opus-5-6": {} } }));
    const out = reviewWithClaude(packet, true);
    expect(out).toMatchObject({ status: "caller_review_received", draft_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      declarationCheck: { status: "structurally_complete" }, model: ["claude-opus-5-6"] });
    expect(spawn).toHaveBeenCalledTimes(2);
    const first = spawn.mock.calls[0]![2] as { cwd: string; env: unknown; input: string };
    const second = spawn.mock.calls[1]![2] as { cwd: string; env: unknown; input: string };
    expect(second.cwd).toBe(first.cwd);
    expect(second.env).toEqual(first.env);
    expect(JSON.parse(second.input.slice(second.input.lastIndexOf("\n\n") + 2))).toEqual(packet);
    expect(spawn.mock.calls[1]![1]).toContain("--strict-mcp-config");
    expect(spawn.mock.calls[1]![1]).toContain("--no-session-persistence");
    expect((spawn.mock.calls[1]![1] as string[])[(spawn.mock.calls[1]![1] as string[]).indexOf("--tools") + 1]).toBe("");
  });
  it("does not report an unreadable model result as a clean answer", () => {
    cleanEnv(); spawn.mockReturnValueOnce(fake(auth)).mockReturnValueOnce(fake({ result: "broken" }));
    expect(reviewWithClaude(packet, true)).toMatchObject({ status: "unavailable", reason: "unusable_review" });
    expect(spawn).toHaveBeenCalledTimes(2);
  });
  it("returns a flagged issue as incomplete, rather than declaring the answer correct", () => {
    cleanEnv();
    const review = { coverage: "partial", rows: [{ id: "c", disposition: "covered", answer_quote: "No change.", reason: "Partial read" }], unsupported_or_omitted: ["No follow-up provided."] };
    spawn.mockReturnValueOnce(fake(auth)).mockReturnValueOnce(fake({ result: JSON.stringify(review) }));
    expect(reviewWithClaude(packet, true)).toMatchObject({ status: "caller_review_received", declarationCheck: { status: "incomplete" } });
  });
});
