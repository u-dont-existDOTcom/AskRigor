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
  it("clears unchecked subjects and rejects foreign or duplicate samples",()=>{
    const form=new URLSearchParams({csrf:"x",return:"/atlas/account",revision:"",terms:"plain",length:"standard",
      layout:"automatic",subject:"statistics","term-health":"placebo","term-statistics":"median"});
    expect(preferencesOf(form)?.subjects).toEqual({statistics:["median"]});
    form.append("term-statistics","median");
    expect(preferencesOf(form)).toBeUndefined();
  });
});
