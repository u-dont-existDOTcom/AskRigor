import { afterEach,describe,expect,it } from "vitest";
import { fixture,closeAtlasServers,SUBJECT,rawRequest,tokenFor } from "./helpers/atlas-participation-fixture.js";
import { CREDIT_CHECKOUT_PATH } from "../apps/research-mcp/src/atlas/credit-checkout.js";
import { ATLAS_SESSION_SECONDS } from "../apps/research-mcp/src/atlas/participation.js";
afterEach(closeAtlasServers);
describe("credit checkout route is absent unless explicitly injected as sandbox",()=>{
  it("ordinary AskRigor account never exposes a funding control or route",async()=>{
    const f=await fixture();
    const cookie=await f.signIn(SUBJECT);
    expect((await f.get("/atlas/account",cookie)).body).not.toContain(CREDIT_CHECKOUT_PATH);
    expect((await f.get(CREDIT_CHECKOUT_PATH,cookie)).response.status).toBe(404);
    expect((await f.post(CREDIT_CHECKOUT_PATH,{offer:"fixture_small_v1"},{cookie})).status).toBe(404);
  });
  it("requires the configured checkout host and a current session even for an unexpired offer",async()=>{
    let starts=0;
    const tick=Date.now();
    const f=await fixture({now:()=>tick,creditCheckout:{
      mode:"sandbox",view:async()=>({available:0,offers:[{id:"test_v1",amountMinor:100,currency:"USD",units:40}],orders:[]}),
      start:async()=>{starts++;return "created";}
    }});
    const cookie=await f.signIn(SUBJECT);
    const page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
    const fields=Object.fromEntries(["offer","request","expires","price","currency","units","csrf"].map(name=>[
      name,new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!
    ]));
    expect(Number(fields.expires)).toBeGreaterThan(tick);
    const post=await rawRequest(f.base,CREDIT_CHECKOUT_PATH,{
      method:"POST",headers:{host:"other.example",origin:f.base,cookie,"content-type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams(fields).toString()
    });
    expect(post.status).toBe(403);
    expect(starts).toBe(0);
    const account=await f.get("/atlas/account",cookie);
    const action="/atlas/auth/logout-everywhere";
    expect((await f.post(action,{csrf:tokenFor(account.body,action),return:"/atlas/account"},{cookie})).status).toBe(303);
    expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(403);
    expect(starts).toBe(0);
  });
  it("a quote that expires while verifying a request is refused before order creation",async()=>{
    let tick=Date.now(),advance=false,reads=0,starts=0;
    const f=await fixture({now:()=>tick,creditCheckout:{mode:"sandbox",view:async()=>({available:0,offers:[{id:"test_v1",amountMinor:100,currency:"USD",units:40}],orders:[]}),start:async()=>{starts++;return "created";}},
      wrapStore:store=>new Proxy(store,{get(target,prop){
        if(prop==="sessionCurrent")return async(...args:Parameters<typeof store.sessionCurrent>)=>{
          const current=await target.sessionCurrent(...args);
          if(advance && ++reads===2){tick+=11*60*1000;}
          return current;
        };
        const value=Reflect.get(target,prop);return typeof value==="function"?value.bind(target):value;
      }})});
    const cookie=await f.signIn(SUBJECT),page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
    const field=(name:string)=>new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!;
    const fields=Object.fromEntries(["offer","request","expires","price","currency","units","csrf"].map(name=>[name,field(name)]));
    advance=true;
    expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(403);
    expect(reads).toBe(2);
    expect(tick).toBeGreaterThan(Number(fields.expires));
    expect(starts).toBe(0);
  });
  it("refuses when a session ends between the first and second session reads",async()=>{
    let posting=false,reads=0,starts=0;
    const tick=Date.now();
    const f=await fixture({now:()=>tick,creditCheckout:{
      mode:"sandbox",view:async()=>({available:0,offers:[{id:"test_v1",amountMinor:100,currency:"USD",units:40}],orders:[]}),
      start:async()=>{starts++;return "created";}
    },wrapStore:store=>new Proxy(store,{get(target,prop){
      if(prop==="sessionCurrent")return async(...args:Parameters<typeof store.sessionCurrent>)=>{
        const current=await target.sessionCurrent(...args);
        return posting && ++reads===2 ? false : current;
      };
      const value=Reflect.get(target,prop);return typeof value==="function"?value.bind(target):value;
    }})});
    const cookie=await f.signIn(SUBJECT),page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
    const fields=Object.fromEntries(["offer","request","expires","price","currency","units","csrf"].map(name=>[
      name,new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!
    ]));
    expect(Number(fields.expires)).toBeGreaterThan(tick);
    posting=true;
    const refused=await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie});
    expect(refused.status).toBe(403);
    expect(await refused.text()).toContain("Sign in again");
    expect(reads).toBe(2);
    expect(starts).toBe(0);
  });
  it("refuses when the session expires after the second read but the quote is still valid",async()=>{
    let tick=Date.now(),posting=false,reads=0,starts=0;
    const sessionExpiry=tick+ATLAS_SESSION_SECONDS*1000;
    const f=await fixture({now:()=>tick,creditCheckout:{
      mode:"sandbox",view:async()=>({available:0,offers:[{id:"test_v1",amountMinor:100,currency:"USD",units:40}],orders:[]}),
      start:async()=>{starts++;return "created";}
    },wrapStore:store=>new Proxy(store,{get(target,prop){
      if(prop==="sessionCurrent")return async(...args:Parameters<typeof store.sessionCurrent>)=>{
        const current=await target.sessionCurrent(...args);
        if(posting && ++reads===2) {
          expect(current).toBe(true);
          expect(tick).toBeLessThan(sessionExpiry);
          tick=sessionExpiry;
        }
        return current;
      };
      const value=Reflect.get(target,prop);return typeof value==="function"?value.bind(target):value;
    }})});
    const cookie=await f.signIn(SUBJECT);
    tick=sessionExpiry-60*1000;
    const page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
    const fields=Object.fromEntries(["offer","request","expires","price","currency","units","csrf"].map(name=>[
      name,new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!
    ]));
    posting=true;
    const refused=await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie});
    expect(refused.status).toBe(403);
    expect(reads).toBe(2);
    expect(tick).toBe(sessionExpiry);
    expect(Number(fields.expires)).toBeGreaterThan(tick);
    expect(starts).toBe(0);
  });
  it("binds the rendered token to both the amount and units of the offer",async()=>{
    let starts=0;
    const tick=Date.now();
    const f=await fixture({now:()=>tick,creditCheckout:{
      mode:"sandbox",view:async()=>({available:0,offers:[{id:"test_v1",amountMinor:100,currency:"USD",units:40}],orders:[]}),
      start:async()=>{starts++;return "created";}
    }});
    const cookie=await f.signIn(SUBJECT),page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
    const fields=Object.fromEntries(["offer","request","expires","price","currency","units","csrf"].map(name=>[
      name,new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!
    ]));
    for(const change of [{price:"101"},{units:"41"},{currency:"EUR"}]){
      expect([400,403]).toContain((await f.post(CREDIT_CHECKOUT_PATH,{...fields,...change},{cookie})).status);
      expect(starts).toBe(0);
    }
    expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(303);
    expect(starts).toBe(1);
  });
});
