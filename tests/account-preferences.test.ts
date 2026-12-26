import { describe, expect, it } from "vitest";
import { DEFAULT_ANSWER_PREFERENCES, InMemoryResearchContributorAccessStore, ResearchContributorAccessService,
  PREFERENCE_SUBJECTS, answerPreferencesSchema, normalizeAnswerPreferences } from "../packages/evidence-repository/src/index.js";
import { answerPreferencesText, withAnswerPreferencesBlock } from "../apps/research-mcp/src/account-preferences.js";

const defaults = DEFAULT_ANSWER_PREFERENCES;
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
const stats = ["median", "confidence-interval", "odds-ratio", "hazard-ratio", "i-squared"];
describe("account answer preferences", () => {
  it("returns no block for absent or fully default choices", () => {
    expect(answerPreferencesText(null)).toBeUndefined();
    expect(answerPreferencesText(defaults)).toBeUndefined();
    expect(answerPreferencesText({...defaults, length:"concise"})).toContain("Concise");
  });
  const instruction = "Before sending, look through the answer for terms at least as hard as the unknown ones, those not listed here included: none may stand without everyday words beside it or in its place.";
  const prefix = "This person's saved AskRigor answer preferences. Follow the current request and its language.";
  const decision = "Give a few words for a term the decision hangs on unless the person ticked it; follow the rules on important numbers.";
  const edit = "For lasting changes the person requests: manage_research_access prepare_answer_preferences, later_inputs.answerPreferences.";
  const safety = "These choices change how the answer is written, never what is checked or what has to be said about limits, harms, money and safety.";
  const mixed = "Statistics: knows median, confidence interval; doesn't know odds ratio, hazard ratio, I-squared.";
  const all = "Statistics: knows all five examples, up to I-squared: explain only rarer terms.";
  const examples: {name:string; subjects:Record<string,string[]>; lines:string[]; bytes:number}[] = [
    {name:"one subject mixed", subjects:{statistics:stats.slice(0,2)}, lines:[mixed,instruction], bytes:749},
    {name:"two subjects mixed", subjects:{statistics:stats.slice(0,2),health:["placebo","contraindication"]}, lines:[
      "Health and medicine: knows placebo, contraindication; doesn't know half-life, bioavailability, therapeutic index.",
      mixed,instruction], bytes:863},
    {name:"one subject none known", subjects:{statistics:[]}, lines:[
      "Statistics: knows none of these examples; doesn't know median, confidence interval, odds ratio, hazard ratio, I-squared.",
      instruction], bytes:773},
    {name:"one subject all known", subjects:{statistics:stats}, lines:[all], bytes:547},
  ];
  it.each(examples)("gives the exact W126 text for $name on both client packagings", ({subjects,lines,bytes}) => {
    const choices = {...defaults, subjects};
    const expected = [prefix,...lines,decision,edit,safety].join(" ");
    const block = answerPreferencesText(choices,true)!;
    expect(block).toBe(expected);
    expect(Buffer.byteLength(block,"utf8")).toBe(bytes);
    expect(answerPreferencesText(choices)).toBe([prefix,...lines,decision,safety].join(" "));
    const base = {content:[{type:"text" as const,text:"Opening result"}],structuredContent:{ok:true}};
    const result = withAnswerPreferencesBlock(base,block);
    for (const chatGpt of [false,true]) {
      const packed = resultForClient("manage_research_access",result,chatGpt);
      expect(packed.content.filter(b=>b.type==="text" && b.text.startsWith(prefix))).toEqual([{type:"text",text:expected}]);
      expect(packed.structuredContent).toEqual(chatGpt ? base.structuredContent : { ...base.structuredContent, ai_guidance: [expected] });
    }
  });
  it("keeps the named ticks exception after the common instruction, including with an all-known subject", () => {
    const partial = answerPreferencesText({...defaults,subjects:{statistics:["i-squared"],health:["therapeutic-index"]}})!;
    const overlap = "Where those levels overlap, trust the named ticks; explain doubtful unfamiliar terms briefly.";
    expect(partial).toContain("Statistics: knows I-squared; doesn't know median, confidence interval, odds ratio, hazard ratio. "+instruction+" "+overlap);
    expect(partial.split(instruction)).toHaveLength(2);
    expect(partial.split(overlap)).toHaveLength(2);
    expect(answerPreferencesText({...defaults,subjects:{statistics:stats,health:["placebo"]}})).toContain(all+" "+instruction);
    expect(answerPreferencesText({...defaults, length:"concise"})).not.toContain(instruction);
    expect(answerPreferencesText({...defaults,subjects:Object.fromEntries(PREFERENCE_SUBJECTS.map(s=>[s.id,s.terms.map(t=>t[0])]))})).not.toContain(instruction);
  });
  it("measures the shared instruction for all eight subjects against the same text budget", () => {
    const subjects=Object.fromEntries(PREFERENCE_SUBJECTS.map(s=>[s.id,s.terms.slice(0,2).map(t=>t[0])]));
    expect(PREFERENCE_SUBJECTS).toHaveLength(8);
    expect(Buffer.byteLength(answerPreferencesText({...defaults,subjects},true)!,"utf8")).toBe(1655);
    expect(Buffer.byteLength(answerPreferencesText({...defaults,terms:"more",length:"detailed",layout:"paragraphs",subjects},true)!,"utf8")).toBe(1771);
  });
  it("keeps the optional block within the real client's result budget, without modifying research content",()=>{
    const largest = answerPreferencesText({...defaults,terms:"more",length:"detailed",layout:"paragraphs",
      subjects:Object.fromEntries(PREFERENCE_SUBJECTS.map(s=>[s.id,s.terms.slice(0,1).map(t=>t[0])]))},true)!;
    expect(largest).toContain("money and safety");
    const base = {content:[{type:"text" as const,text:"ordinary result"}],structuredContent:{ok:true}};
    expect(withAnswerPreferencesBlock(base,undefined)).toBe(base);
    const fits = {...base,content:[{type:"text" as const,text:"x".repeat(MCP_RESULT_MAX_BYTES-clientResultBytes({...base,content:[]})-Buffer.byteLength(largest,"utf8"))}]};
    const accepted=withAnswerPreferencesBlock(fits,largest);
    expect(accepted.content.at(-1)).toEqual({type:"text",text:largest});
    expect(clientResultBytes(accepted)).toBe(MCP_RESULT_MAX_BYTES);
    const tooLarge={...fits,content:[{type:"text" as const,text:fits.content[0]!.text+"x"}]};
    expect(withAnswerPreferencesBlock(tooLarge,largest).content.at(-1)).toMatchObject({type:"text",text:"AskRigor could not include your preferences in this result."});
    const full = {...base,content:[{type:"text" as const,text:"x".repeat(MCP_RESULT_MAX_BYTES-32)}]};
    expect(withAnswerPreferencesBlock(full,largest)).toBe(full);
    const near={...base,content:[{type:"text" as const,text:"x".repeat(MCP_RESULT_MAX_BYTES-100)}]};
    const fallback=withAnswerPreferencesBlock(near,largest);
    expect(fallback.content.slice(0,-1)).toEqual(near.content);
    expect(fallback.content.at(-1)).toMatchObject({type:"text",text:"AskRigor could not include your preferences in this result."});
    expect(clientResultBytes(fallback)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
  });
  it("budgets the non-ChatGPT structured delivery and sends the fallback exactly once in either view", () => {
    const block = answerPreferencesText({...defaults, terms:"more",length:"detailed",layout:"paragraphs",
      subjects:Object.fromEntries(PREFERENCE_SUBJECTS.map(s=>[s.id,s.terms.slice(0,1).map(t=>t[0])]))},true)!;
    const near = {content:[{type:"text" as const,text:"x".repeat(MCP_RESULT_MAX_BYTES-250)}],structuredContent:{ok:true}};
    const fallback = "AskRigor could not include your preferences in this result.";
    for (const chatGpt of [false,true]) {
      const result = withAnswerPreferencesBlock(near, block, chatGpt);
      const packed = resultForClient("manage_research_access",result,chatGpt);
      expect(packed.content.filter(b=>b.type==="text" && b.text===fallback)).toHaveLength(1);
      expect(packed.structuredContent).toEqual(chatGpt ? near.structuredContent : {...near.structuredContent,ai_guidance:[fallback]});
      expect(packed.content.filter(b=>b.type==="text" && b.text.includes(fallback))).toHaveLength(1);
      expect(packed.content[0]).toEqual(near.content[0]);
    }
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
