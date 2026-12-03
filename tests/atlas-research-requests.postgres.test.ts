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
   for(const table of ["atlas_research_requests","atlas_research_request_votes","atlas_research_request_comments","atlas_research_request_flags","atlas_research_request_spent","atlas_research_request_progress","atlas_research_request_progress_flags"]){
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
   // One team's completion does not overwrite another team's active work.
   expect(await write(a,"progress",id,{stage:"fake",body:"Wrong status"})).toEqual({ok:false});
   expect(await write(a,"progress",id,{stage:"completed",body:"Valid body",reference:"https://example.test"})).toEqual({ok:false});
   expect(await write(a,"progress",id,{stage:"in_progress",body:"Project A underway",reference:"NCT01234567"})).toEqual({ok:true});
   expect(await write(b,"progress",id,{stage:"completed",body:"Project B finished",reference:"10.1234/fixture-study"})).toEqual({ok:true});
   const progress=(await read(a,id))[0];
   expect(progress.progress).toEqual({inProgress:1,completed:1,paused:0});
   expect(progress.ownProgress).toMatchObject({stage:"in_progress",owned:true,reference:"NCT01234567"});
   expect(JSON.stringify(progress)).not.toContain(a);expect(JSON.stringify(progress)).not.toContain(b);
   expect((await read(null,id))[0].ownProgress).toBeNull();
   expect((await read(null,null)).find((row:{id:string})=>row.id===id)).toMatchObject({progress:{inProgress:1,completed:1,paused:0},updates:[],ownProgress:null});
   const progressId=progress.ownProgress.id;
   await write(b,"flag_progress",id,{progress:progressId});await write(b,"flag_progress",id,{progress:progressId});
   expect((await read(a,id))[0].updates.find((row:{id:string})=>row.id===progressId).flags).toBe(1);
   expect(await write(a,"progress",id,{stage:"paused",body:"Project A paused"})).toEqual({ok:true});
   expect((await read(a,id))[0].progress).toEqual({inProgress:0,completed:1,paused:1});
   expect((await read(a,id))[0].ownProgress.id).toBe(progressId);
   expect((await client.query("SELECT has_function_privilege('askrigor_research_access','living_evidence.moderate_atlas_research_request_progress(text,text)','EXECUTE') AS allowed")).rows[0].allowed).toBe(false);
   expect((await client.query("SELECT moderate_atlas_research_request_progress($1,$2) AS ok",[id,progressId])).rows[0].ok).toBe(true);
   expect((await read(a,id))[0].progress).toEqual({inProgress:0,completed:1,paused:0});
   expect(await write(a,"delete_progress",id)).toEqual({ok:false});
   expect(await write(b,"forget",null)).toEqual({ok:true});
   expect((await read(a,id))[0]).toMatchObject({progress:{inProgress:0,completed:0,paused:0},updates:[],ownProgress:null});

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
