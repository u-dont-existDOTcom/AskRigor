import { createAccountRequestLimiter } from "../apps/research-mcp/src/account-request-limit.js";
import { MCP_REQUEST_LIMITS } from "../apps/research-mcp/src/config.js";
import { afterEach, describe, expect, it } from "vitest";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { fixture, closeAtlasServers, bytes, SUBJECT, OTHER_SUBJECT, tokenFor } from "./helpers/atlas-participation-fixture.js";
import { preferencesOf, PREFERENCES_PATH } from "../apps/research-mcp/src/atlas/account-preferences.js";
afterEach(closeAtlasServers);

describe("signed-in preferences editor",()=>{
  it("uses the session account, rejects stale or other-account forms, and clears in two steps while off",async()=>{
    const service=new ResearchContributorAccessService({store:new InMemoryResearchContributorAccessStore(),identitySecret:bytes(11)});
    const key=service.accountKeyForSubject(SUBJECT);
    let enabled=true;
    const f=await fixture({preferences:{service,enabled:account=>enabled&&account===key}});
    const cookie=await f.signIn(), other=await f.signIn(OTHER_SUBJECT);
    expect((await f.get("/atlas/account")).body).not.toContain(PREFERENCES_PATH);
    expect((await f.get("/atlas/account",other)).body).not.toContain(PREFERENCES_PATH);
    const before=await f.get("/atlas/account",cookie);
    expect(before.response.status).toBe(200);
    expect(before.response.headers.get("cache-control")).toBe("private, no-store");
    expect(before.body).toContain("Plain words (recommended)");
    expect(before.body).toContain("Your AI gets your saved choices when it checks in with AskRigor at the start of research. In a chat that is already open, ask it to check in with AskRigor again.");
    expect(before.body).toContain("These choices don't change the evidence AskRigor looks for, the checks it makes, or what it needs to tell you about risks and uncertainty.");
    expect(before.body).not.toContain("They don't change the evidence AskRigor looks for");
    expect(before.body).toContain("AskRigor keeps these choices and gives them to your AI app each time you start research with AskRigor. That app has its own privacy rules.");
    expect(before.body).toContain("You change your subjects, or clear everything, on this page.");
    const fields={csrf:tokenFor(before.body,PREFERENCES_PATH),return:"/atlas/account",revision:"",
      terms:"plain",length:"concise",layout:"automatic",subject:"statistics","term-statistics":"median"};
    expect((await f.post(PREFERENCES_PATH,fields,{cookie:other})).status).toBe(403);
    expect((await f.post(PREFERENCES_PATH,fields,{cookie})).status).toBe(303);
    expect((await service.readAnswerPreferences(key))?.choices.subjects).toEqual({statistics:["median"]});
    expect((await service.inspect(SUBJECT)).status).toBe("UNENROLLED");
    expect((await f.post(PREFERENCES_PATH,fields,{cookie})).status).toBe(409);
    const savedBeforeOff=await service.readAnswerPreferences(key);
    enabled=false;
    const refused=await f.post(PREFERENCES_PATH,{...fields,revision:savedBeforeOff!.revision,length:"detailed"},{cookie});
    expect(refused.status).toBe(404);
    expect(await service.readAnswerPreferences(key)).toEqual(savedBeforeOff);
    const off=await f.get("/atlas/account",cookie);
    expect(off.body).toContain("Clear saved answer preferences");
    expect(off.body).not.toContain("Save answer preferences");
    const confirmed=await f.get("/atlas/account?clear-preferences=1",cookie);
    const rev=(await service.readAnswerPreferences(key))!.revision;
    const clear={csrf:tokenFor(confirmed.body,PREFERENCES_PATH+"/clear"),return:"/atlas/account",revision:rev,confirm:"yes"};
    expect((await f.post(PREFERENCES_PATH+"/clear",clear,{cookie})).status).toBe(303);
    expect(await service.readAnswerPreferences(key)).toBeNull();
  });
  it("shares account slots with two chats and refuses preference, privacy, report, request and reader routes before work", async () => {
    const service = new ResearchContributorAccessService({store: new InMemoryResearchContributorAccessStore(), identitySecret: bytes(11)});
    const key = service.accountKeyForSubject(SUBJECT);
    const limiter = createAccountRequestLimiter({now: () => 0, policies: {
      ...MCP_REQUEST_LIMITS, free: {...MCP_REQUEST_LIMITS.free, concurrency: 2}
    }});
    const f = await fixture({readerPages: true, requestPages: {researchRequests: true, requestsPlugin: true},
      serverOptions: {accountRequestLimiter: limiter, researchContributorAccessService: service},
      preferences: {service, enabled: account => account === key}});
    const cookie = await f.signIn();
    const before = await f.get("/atlas/account", cookie);
    expect(before.response.status).toBe(200);
    const form = {csrf: tokenFor(before.body, PREFERENCES_PATH), return: "/atlas/account", revision: "",
      terms:"plain", length:"concise", layout:"automatic", subject:"statistics", "term-statistics":"median"};
    const chat1 = limiter.admit(key, "free"), chat2 = limiter.admit(key, "free");
    if (!("release" in chat1) || !("release" in chat2)) throw Error("synthetic chat admission failed");
    try {
      for (const path of ["/atlas/account", "/atlas/findings/P-1001", "/atlas/research-requests"]) {
        const refused = await f.get(path, cookie);
        expect(refused.response.status).toBe(503);
        expect(refused.response.headers.get("retry-after")).toBe("2");
      }
      for (const path of [PREFERENCES_PATH, "/atlas/account/research-privacy", "/atlas/research-requests/RR-0001/action", "/atlas/findings/P-1001/report"]) {
        const refused = await f.post(path, form, {cookie});
        expect(refused.status).toBe(503);
        expect(refused.headers.get("retry-after")).toBe("2");
      }
      expect(await service.readAnswerPreferences(key)).toBeNull();
      chat2.release();
      expect((await f.post(PREFERENCES_PATH,form,{cookie})).status).toBe(303);
      expect((await service.readAnswerPreferences(key))?.choices.subjects).toEqual({statistics:["median"]});
    } finally { chat1.release(); chat2.release(); }
  });
  it("clears unchecked subjects and rejects foreign or duplicate samples",()=>{
    const form=new URLSearchParams({csrf:"x",return:"/atlas/account",revision:"",terms:"plain",length:"standard",
      layout:"automatic",subject:"statistics","term-health":"placebo","term-statistics":"median"});
    expect(preferencesOf(form)?.subjects).toEqual({statistics:["median"]});
    form.append("term-statistics","median");
    expect(preferencesOf(form)).toBeUndefined();
  });
});
