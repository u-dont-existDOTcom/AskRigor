import { describe, expect, it } from "vitest";
import { DEFAULT_ANSWER_PREFERENCES, InMemoryResearchContributorAccessStore, ResearchContributorAccessService,
  answerPreferencesSchema, normalizeAnswerPreferences } from "../packages/evidence-repository/src/index.js";
import { answerPreferencesText } from "../apps/research-mcp/src/account-preferences.js";

const defaults = DEFAULT_ANSWER_PREFERENCES;
const stats = ["median", "confidence-interval", "odds-ratio", "hazard-ratio", "i-squared"];
describe("account answer preferences", () => {
  it("returns no block for absent or fully default choices", () => {
    expect(answerPreferencesText(null)).toBeUndefined();
    expect(answerPreferencesText(defaults)).toBeUndefined();
    expect(answerPreferencesText({...defaults, length:"concise"})).toContain("Concise");
  });
  it("uses known and unknown terms, not a count or grade", () => {
    const partial = answerPreferencesText({...defaults, subjects:{statistics:stats.slice(0,2)}})!;
    expect(partial).toContain("knows median, confidence interval");
    expect(partial).toContain("doesn't know odds ratio, hazard ratio, I-squared");
    expect(partial).not.toContain("2/5");
    expect(partial).toContain("Judge other terms");
    const all = answerPreferencesText({...defaults, subjects:{statistics:stats}})!;
    expect(all).toContain("knows all five examples, up to I-squared");
    expect(all).toContain("explain only rarer terms");
    expect(all).toContain("limits, harms, money and safety");
    expect(answerPreferencesText({...defaults, subjects:{statistics:[]}})).toContain("doesn't know median");
  });
  it("rejects foreign terms, free text, duplicate ticks and extra fields", () => {
    for (const subjects of [{statistics:["placebo"]}, {private:["median"]}, {statistics:["median","median"]}]) {
      expect(answerPreferencesSchema.safeParse({...defaults, subjects}).success).toBe(false);
    }
    expect(answerPreferencesSchema.safeParse({...defaults, freeText:"my name"}).success).toBe(false);
    expect(normalizeAnswerPreferences({...defaults, subjects:{statistics:["median","retired-term"]}}).subjects).toEqual({statistics:["median"]});
  });
  it("saves before joining, isolates accounts, rejects stale saves and clears without enrollment", async () => {
    const store = new InMemoryResearchContributorAccessStore();
    const service = new ResearchContributorAccessService({store, identitySecret:new Uint8Array(32).fill(7)});
    const a = service.accountKeyForSubject("test-a"), b = service.accountKeyForSubject("test-b");
    expect(await service.readAnswerPreferences(a)).toBeNull();
    const next = {...defaults, length:"concise" as const};
    const saved = await service.saveAnswerPreferences(a, null, next);
    expect(saved).not.toBeNull();
    expect(await service.readAnswerPreferences(b)).toBeNull();
    expect((await service.inspectByAccountKey(a)).status).toBe("UNENROLLED");
    expect(await service.saveAnswerPreferences(a, null, defaults)).toBeNull();
    expect(await service.clearAnswerPreferences(a, "11111111-1111-4111-8111-111111111111")).toBe(false);
    expect(await service.clearAnswerPreferences(a, saved!.revision)).toBe(true);
    expect(await service.readAnswerPreferences(a)).toBeNull();
  });
});
