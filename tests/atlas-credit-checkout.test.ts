import { afterEach,describe,expect,it } from "vitest";
import { fixture,closeAtlasServers,SUBJECT } from "./helpers/atlas-participation-fixture.js";
import { CREDIT_CHECKOUT_PATH } from "../apps/research-mcp/src/atlas/credit-checkout.js";
afterEach(closeAtlasServers);
describe("credit checkout route is absent unless explicitly injected as sandbox",()=>{
  it("ordinary AskRigor account never exposes a funding control or route",async()=>{
    const f=await fixture();
    const cookie=await f.signIn(SUBJECT);
    expect((await f.get("/atlas/account",cookie)).body).not.toContain(CREDIT_CHECKOUT_PATH);
    expect((await f.get(CREDIT_CHECKOUT_PATH,cookie)).response.status).toBe(404);
    expect((await f.post(CREDIT_CHECKOUT_PATH,{offer:"fixture_small_v1"},{cookie})).status).toBe(404);
  });
  it("a quote that expires while verifying a request is refused before order creation",async()=>{
    let tick=Date.now(),advance=false,starts=0;
    const f=await fixture({now:()=>tick,creditCheckout:{mode:"sandbox",view:async()=>({available:0,offers:[{id:"test_v1",amountMinor:100,currency:"USD",units:40}],orders:[]}),start:async()=>{starts++;return "created";}},
      wrapStore:store=>new Proxy(store,{get(target,prop){
        if(prop==="sessionCurrent")return async(...args:Parameters<typeof store.sessionCurrent>)=>{
          const current=await target.sessionCurrent(...args);
          if(advance){advance=false;tick+=11*60*1000;}
          return current;
        };
        const value=Reflect.get(target,prop);return typeof value==="function"?value.bind(target):value;
      }})});
    const cookie=await f.signIn(SUBJECT),page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
    const field=(name:string)=>new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!;
    const fields=Object.fromEntries(["offer","request","expires","price","currency","units","csrf"].map(name=>[name,field(name)]));
    advance=true;
    expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(403);
    expect(starts).toBe(0);
  });
});
