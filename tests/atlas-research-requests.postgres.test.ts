import { describe,it,expect } from "vitest";
import pg from "pg";
import { PostgresEvidenceRepository } from "@askrigor/evidence-repository";
const URL=process.env.ASKRIGOR_REQUEST_PG_URL;
describe.skipIf(!URL)("research request PostgreSQL lifecycle",()=>{
 it("protects private data and enforces proposal, voting and discussion lifecycle",{timeout:120000},async()=>{
  const client=new pg.Client({connectionString:URL});await client.connect();
  const repo=new PostgresEvidenceRepository({connectionString:URL!,schema:"living_evidence"});
  try{
   await client.query("CREATE ROLE askrigor_reader NOLOGIN; CREATE ROLE askrigor_research_access NOLOGIN; CREATE ROLE askrigor_research_review NOLOGIN");
   await repo.migrate();
   await client.query("GRANT USAGE ON SCHEMA living_evidence TO askrigor_reader; GRANT SELECT ON ALL TABLES IN SCHEMA living_evidence TO askrigor_reader");
   await repo.migrate();
   for(const table of ["atlas_research_requests","atlas_research_request_votes","atlas_research_request_comments","atlas_research_request_flags","atlas_research_request_spent"]){
    expect((await client.query("SELECT has_table_privilege('askrigor_reader',$1,'SELECT') AS allowed",["living_evidence."+table])).rows[0].allowed).toBe(false);
   }
   await client.query("SET search_path TO living_evidence,pg_catalog");
   const write=async(actor:string,op:string,id:string|null,value:object={})=>(await client.query("SELECT write_atlas_research_request($1,$2,$3,$4::jsonb) AS v",[actor,op,id,JSON.stringify(value)])).rows[0].v;
   const read=async(actor:string|null,id:string|null,cat:string|null=null)=>(await client.query("SELECT read_atlas_research_requests($1,$2,$3,false,0) AS v",[actor,id,cat])).rows[0].v;
   const a="a".repeat(64),b="b".repeat(64),value={titleKey:"c".repeat(64),receipt:"d".repeat(64),proposal:{question:"Synthetic question?",category:"methods",importance:"Test"}};
   expect((await read(null,null)).map((r:{id:string})=>r.id)).toContain("RR-0001");
   const first=await write(a,"submit",null,value);expect(first).toMatchObject({ok:true,duplicate:false});
   const id=first.id;
   expect(await write(a,"submit",null,value)).toMatchObject({id,duplicate:true});
   expect(await write(b,"withdraw",id)).toEqual({ok:false});
   await write(b,"vote",id);await write(b,"vote",id);
   await write(b,"comment",id,{body:"Test discussion"});
   const rows=await read(b,id);expect(rows[0]).toMatchObject({votes:1,voted:true,owned:false});
   expect(JSON.stringify(rows)).not.toContain(a);expect(JSON.stringify(rows)).not.toContain(b);
   expect(await read(null,null,"nutrition")).toEqual([]);
   const comment=rows[0].comments[0].id;
   expect(await write(a,"delete",id,{comment})).toEqual({ok:false});
   await write(a,"flag",id,{comment});await write(a,"flag",id,{comment});
   expect((await read(a,id))[0].comments[0].flags).toBe(1);
   expect(await write(b,"forget",null)).toEqual({ok:true});
   expect((await read(a,id))[0]).toMatchObject({votes:0,comments:[]});
   expect(await write(a,"withdraw",id)).toEqual({ok:true});expect(await read(null,id)).toEqual([]);
   expect(await write(a,"submit",null,value)).toEqual({ok:false});
   await client.query("SELECT moderate_atlas_research_request('RR-0001',null)");
   await repo.migrate();
   expect(await read(null,"RR-0001")).toEqual([]);
   expect((await client.query("SELECT has_function_privilege('askrigor_research_access','living_evidence.moderate_atlas_research_request(text,text)','EXECUTE') AS allowed")).rows[0].allowed).toBe(false);
  }finally{await client.end();await (repo as unknown as {pool:pg.Pool}).pool.end();}
 });
});
