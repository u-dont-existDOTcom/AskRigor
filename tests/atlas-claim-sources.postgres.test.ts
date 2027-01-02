import { joinedInventory } from "./helpers/w142-result-inventory.js";
import { forTextClients } from "../apps/research-mcp/src/tool-result.js";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { PostgresEvidenceRepository, PostgresAtlasPageSource, PostgresAtlasPersonClaimStore } from "@askrigor/evidence-repository";

import { planCardPublication } from "../apps/research-mcp/src/atlas/publication.js";
import { recordOf, FREE } from "./helpers/atlas-participation-fixture.js";
import { VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { loadAtlasFinding, loadAtlasFindings } from "../apps/research-mcp/src/atlas/page-data.js";
import { personDigestOf, personEvidenceKey, personSentencesOf, relevantRemovalNumbers, personSentenceKey } from "../apps/research-mcp/src/atlas/person-claims.js";
import { reviewClaimSource } from "../apps/research-mcp/src/atlas/claim-source-review.js";
import { personDisputeOf, personDisputeReply } from "../apps/research-mcp/src/atlas/person-dispute-pages.js";
import { atlasLookupToolResult, lookupAtlas } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { renderAtlasFinding,renderAtlasFindings } from "../apps/research-mcp/src/atlas/pages.js";

const URL = process.env.ASKRIGOR_PERSON_PG_URL;
const digest = "a".repeat(64), evidence = "b".repeat(64);
const day = "2026-12-25T12:00:00Z";
const source = [{ name: "the paper", link: "https://example.test/paper" }];
const details = [{ place: "Declaration", words: "Invented exact words.", part: "Invented exact words." }];

describe.skipIf(URL === undefined)("W60 claim sources, PostgreSQL", () => {
  it("keeps private words private, ends records transactionally and never recreates erased records", { timeout: 120_000 }, async () => {
    const db = new pg.Client({ connectionString: URL });
    await db.connect();
    try {
      await db.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_reader') THEN CREATE ROLE askrigor_reader NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN CREATE ROLE askrigor_research_review NOLOGIN; END IF; END $$");
      const repo = new PostgresEvidenceRepository({ connectionString: URL!, schema: "living_evidence" });
      await repo.migrate();
      await db.query("GRANT USAGE ON SCHEMA living_evidence TO askrigor_reader, askrigor_research_review; GRANT SELECT ON ALL TABLES IN SCHEMA living_evidence TO askrigor_reader");
      await repo.migrate();
      await (repo as unknown as { pool: pg.Pool }).pool.end();
      await db.query("SET search_path TO living_evidence, pg_catalog");
      expect((await db.query("SELECT has_table_privilege('askrigor_reader','atlas_claim_sources','SELECT') AS public, has_table_privilege('askrigor_reader','atlas_claim_source_details','SELECT') AS private")).rows[0]).toEqual({ public: true, private: false });
      await db.query("GRANT EXECUTE ON FUNCTION record_atlas_claim_source(text,text,text,text,text,text[],text,jsonb,jsonb,timestamptz), remove_atlas_claim_source(text,text,timestamptz), list_atlas_claim_sources() TO askrigor_research_review");
      const pub = async (n: number, f: string, state = "accepted", forgotten = false) => {
        await db.query(`INSERT INTO atlas_publications(publication_number, card_number, card_sha256, finding_number,
          published_json, state, atlas_number, published_at,state_changed_at,card_forgotten_at)
          VALUES ($1,$2,$3,1,'{}',$4,$5,$6,$6,$7)`, [`P-${n}`, n, forgotten ? null : n.toString(16).padStart(64,"0"), state, f, day, forgotten ? day : null]);
      };
      const read = async (n: number, key: string, label = "person") => {
        await db.query("SELECT save_atlas_person_reading('publication',$1,$2,$3,'synthetic',$4)",
          [`P-${n}`, digest, JSON.stringify([{ key, evidence, label, kind: "other", foldedNames: ["velmor"], support: "none", privateIndividual: false }]), day]);
      };
      const record = async (n: number, key: string, d = digest, at = day, label = "person") =>
        (await db.query("SELECT record_atlas_claim_source($1,$2,$3,$4,'other',ARRAY['velmor'],$5,$6,$7,$8) AS result",
          [`P-${n}`, key,d,label,evidence,JSON.stringify(source), JSON.stringify(details),at])).rows[0].result;
      const records = async () => (await db.query("SELECT * FROM list_atlas_claim_sources()")).rows;
      const count = async (n: number) => (await db.query("SELECT count(*)::int AS n FROM atlas_claim_sources WHERE publication_number=$1", [`P-${n}`])).rows[0].n;
      const k = (n: number) => n.toString(16).padStart(64,"0");
      await pub(971001,"F-971001"); await read(971001,k(1));
      await db.query("SET ROLE askrigor_research_review");
      expect(await record(971001,k(1),"c".repeat(64))).toBe("stale_reading");
      expect(await record(971001,k(1))).toBe("recorded");
      expect(await record(971001,k(1),digest,"2026-12-26T12:00:00Z")).toBe("unchanged");
      expect(await records()).toHaveLength(1);
      expect((await records())[0].recorded_at.toISOString()).toBe("2026-12-25T12:00:00.000Z");
      // A changed detail is not idempotent: it ends the prior record without overwriting its first date or words.
      expect((await db.query("SELECT record_atlas_claim_source($1,$2,$3,'person','other',ARRAY['velmor'],$4,$5,$6,$7) AS result",
        ["P-971001",k(1),digest,evidence,JSON.stringify(source),JSON.stringify([{...details[0],place:"Invented second place"}]),"2026-12-26"])).rows[0].result).toBe("recorded");
      const history=await records();
      expect(history).toHaveLength(2);
      expect(history[0]).toMatchObject({end_reason:"replaced",details});
      expect(history[1].details[0].place).toBe("Invented second place");
      await db.query("RESET ROLE");
      await pub(971002,"F-971002"); await read(971002,k(1)); expect(await record(971002,k(1))).toBe("recorded");
      await db.query("INSERT INTO atlas_person_removals(subject_kind,subject_id,sentence_key,state,changed_at) VALUES ('publication','P-971002',$1,'taken_off',$2)", [k(1),day]);
      expect((await records()).every(r => r.ended_at !== null)).toBe(true);
      expect(await record(971001,k(1))).toBe("removed_or_disputed");
      // Four stored person outcomes, including a queued stale digest, and a waiting company.
      for (let i=0;i<5;i++) {
        const n=971010+i, key=k(10+i), label=i===4?"organization":"person";
        await pub(n,`F-${n}`); await read(n,key,label); expect(await record(n,key,digest,day,label)).toBe("recorded");
        const wanted=i===1||i===4?"queued":"taken_off";
        const result=await db.query(`SELECT outcome FROM submit_atlas_person_dispute($1,'publication',$2,$3,'wrong',$4,false,$5,
          ARRAY['velmor'],ARRAY[]::text[],'Invented sentence.','Invented dispute.',NULL,NULL,$6,$7,100,100,100,$8,$8)`,
          [`synthetic-dispute-${n}`,`P-${n}`,key,wanted,k(n),day,i===2?0:100,i===3?"c".repeat(64):digest]);
        expect(result.rows[0].outcome).toBe(["taken_off","queued","over_ceiling","queued","queued"][i]);
        expect((await records()).find(r=>r.publication_number===`P-${n}`).ended_at===null).toBe(i===4);
      }
      // Explicit removal and the 90-day job wipe private details, leave history.
      await db.query("SELECT remove_atlas_claim_source('P-971014',$1,$2)", [k(14),day]);
      await db.query("SELECT purge_atlas_person_disputes(greatest(clock_timestamp(), '2026-12-25'::timestamptz) + interval '1 day')");
      expect((await db.query("SELECT count(*)::int AS n FROM atlas_claim_source_details")).rows[0].n).toBe(0);
      // Each erasure path, two P-numbers on the same finding, twice; no later record.
      for (let i=0;i<3;i++) {
        const a=971100+i*2,b=a+1,f=`F-${a}`;
        for (const n of [a,b]) {
          await pub(n,f,i===1?"edited":"accepted",i===2); await read(n,k(n));
          expect(await record(n,k(n))).toBe("recorded");
          await db.query("SELECT remove_atlas_claim_source($1,$2,$3)",[`P-${n}`,k(n),day]);
          expect(await record(n,k(n))).toBe("recorded");
        }
        for (let twice=0;twice<2;twice++) {
          if(i===0) await db.query("SELECT * FROM erase_atlas_publication_texts($1,$2)",[f,day]);
          if(i===1) await db.query("SELECT * FROM withdraw_atlas_publications($1,NULL,'card_forgotten',NULL,$2)",[[a,b],day]);
          if(i===2) await db.query("SELECT * FROM edit_atlas_publications($1,$2)",[f,day]);
          for(const n of [a,b]) {
            expect(await count(n)).toBe(0);
            expect(await record(n,k(n))).toBe("erased");
          }
        }
      }
      expect((await db.query("SELECT count(*)::int AS n FROM atlas_claim_source_details")).rows[0].n).toBe(0);

      // The production readers and reviewer store, each on its actual restricted role, not an alternate page view.
      await db.query("ALTER ROLE askrigor_reader LOGIN PASSWORD 'synthetic-reader'; ALTER ROLE askrigor_research_review LOGIN PASSWORD 'synthetic-review'");
      await db.query("GRANT EXECUTE ON FUNCTION save_atlas_person_reading(text,text,text,jsonb,text,timestamptz), submit_atlas_person_dispute(text,text,text,text,text,text,boolean,text,text[],text[],text,text,text,text,timestamptz,integer,integer,integer,integer,text,text), decide_atlas_person_claim(text,text,text,text,text,text[],text[],bigint,text,timestamptz) TO askrigor_research_review");
      const roleUrl = (name:string,password:string) => {
        const url=new globalThis.URL(URL!);url.username=name;url.password=password;return url.toString();
      };
      const options={connectionString:roleUrl("askrigor_reader","synthetic-reader"),schema:"living_evidence"};
      const rawPages=new PostgresAtlasPageSource(options),
        pages=new PostgresAtlasPageSource({...options,personClaimsSince:"2026-12-25T00:00:00Z"});
      const reviewer=new PostgresAtlasPersonClaimStore({connectionString:roleUrl("askrigor_research_review","synthetic-review"),schema:"living_evidence"});
      try {
        const text="Invented Velmor Example sells its own invented product.";
        const plan=planCardPublication({record:recordOf({...VELMOR_CARD,findings:[{...VELMOR_CARD.findings[0]!,claim:text}]}),
          setAside:false,route:{route:"save",account:FREE}});
        const json=plan.drafts[0]!.published;
        const currentDigest=async(raw:import("../apps/research-mcp/src/atlas/page-data.js").ShownFinding)=>
          personDigestOf(raw,relevantRemovalNumbers(raw,await pages.read(reads=>reads.personClaims!.listTakenOffMemory())));
        const saveReading=async(id:string,label:"person"|"organization",favourable=false,omitSentence=false)=>{
          const raw=(await loadAtlasFinding(rawPages,id))!.finding;
          await reviewer.saveReading({publicationNumber:raw.publicationNumber,digest:await currentDigest(raw),model:"synthetic",at:day,
            sentences:personSentencesOf(raw).filter(s=>!omitSentence||s.text!==text).map(s=>({key:s.key,evidence:personEvidenceKey(raw),
              label:s.text===text?label:"none",kind:s.text===text?"other":null,origin:null,backing:null,support:"none",
              everyClaimSupported:false,favourable:s.text===text&&favourable,privateIndividual:false,repeats:null,foldedNames:s.text===text?["velmor example"]:[]}))});
        };
        const populate=async(n:number,label:"person"|"organization")=>{
          await db.query(`INSERT INTO atlas_publications(publication_number,card_number,card_sha256,finding_number,
            published_json,state,published_at,state_changed_at) VALUES($1,$2,$3,1,$4,'unreviewed',$5,$5)`,
            [`P-${n}`,n,k(n),JSON.stringify(json),day]);
          const id=`P-${n}`;
          await saveReading(id,label);
          return id;
        };
        const person=await populate(973001,"person"), company=await populate(973002,"organization"), other=await populate(973003,"person");
        const deps={store:reviewer,load:(p:string)=>loadAtlasFinding(pages,p,{inspectClaimSources:true})};
        const date=new Date(day);
        for(const id of [person,company]){
          const before=await loadAtlasFinding(pages,id);
          expect(before!.finding.claim).toContain("It might be false");
          const result=await reviewClaimSource(deps,"record_claim_source",{publicationNumber:id,sentence:text,
            sources:[{name:"the paper",link:"https://example.test/declaration",place:"Declaration",words:text,part:text}]},date);
          expect(result.ok,result.text).toBe(true);
          const after=(await loadAtlasFinding(pages,id))!;
          expect(after.finding.claim).toContain("Checked against the paper");
          expect(after.finding.personClaims!.sentences.find(s=>s.text===text)?.verdict).toBe("unverified");
          expect(after.finding.personClaims!.contentDigest).toBe(before!.finding.personClaims!.contentDigest);
          const html=renderAtlasFinding(after);
          expect(html).toContain('href="https://example.test/declaration" rel="nofollow noopener noreferrer"');
          expect(after.finding.personClaims!.noindex).toBe(id===person);
        }
        expect((await loadAtlasFinding(pages,other))!.finding.claim).toContain("It might be false");
        const list=renderAtlasFindings(await loadAtlasFindings(pages));
        expect(list).toContain("Checked against the paper");
        expect(list).not.toContain("https://example.test/declaration");
        const lookup=await lookupAtlas({topic_key:json.topic!.key,limit:20},{source:pages,now:()=>date});
        expect(lookup.findings.find(f=>f.publication_number===person)?.wording).toContain("Left out here: a claim about a named person.");
        expect(lookup.findings.find(f=>f.publication_number===person)?.wording).not.toContain(text);
        expect(lookup.findings.find(f=>f.publication_number===company)?.wording).toContain("Checked against the paper");
        const lookupResult = await joinedInventory("Atlas lookup with reviewed claim", () =>
          forTextClients("search_research_frontiers", () => atlasLookupToolResult({topic_key:json.topic!.key,limit:20},{source:pages,now:()=>date}))({}, {}));
        expect(lookupResult.structuredContent?.findings).toEqual(lookup.findings);
        expect(JSON.stringify(lookupResult.structuredContent?.ai_guidance ?? [])).not.toContain("Checked against the paper");
        expect(JSON.stringify(lookupResult.structuredContent?.ai_guidance ?? [])).not.toContain("Left out here: a claim about a named person.");

        const listed=await reviewClaimSource(deps,"list_claim_sources",undefined,date);
        expect(listed.claimSources?.filter(r=>r.applies).map(r=>r.publicationNumber)).toEqual([person,company]);
        // A new copy elsewhere invalidates a previously valid note even when the reviewer re-reads it.
        const disputeInput=async(id:string,token:string)=>{
          const finding=(await loadAtlasFinding(pages,id))!.finding;
          const parsed=personDisputeOf(new URLSearchParams({token,sentence:personSentenceKey(text),what:"Invented dispute."}),finding,token,date);
          if(!parsed.ok)throw Error(parsed.problem);
          return parsed.input;
        };
        const dispute=async(id:string,token:string)=>reviewer.submitDispute(await disputeInput(id,token));
        expect((await dispute(company,"synthetic-company-token")).outcome).toBe("queued");
        expect((await loadAtlasFinding(pages,company))!.finding.claim).toContain("Checked against the paper");
        expect(personDisputeReply("queued",false,false,true).text).toContain("it stays as it is until then");
        const recordFor=async(id:string)=>(await reviewer.listClaimSources()).find(r=>r.publicationNumber===id);
        expect((await recordFor(company))?.endedAt).toBeNull();
        const recordCompany=async(n:number)=>{
          const id=await populate(n,"organization");
          const result=await reviewClaimSource(deps,"record_claim_source",{publicationNumber:id,sentence:text,
            sources:[{name:"the paper",link:"https://example.test/declaration",place:"Declaration",words:text,part:text}]},date);
          expect(result.ok,result.text).toBe(true);
          expect((await loadAtlasFinding(pages,id))!.finding.claim).toContain("Checked against the paper");
          return id;
        };
        // A queued favourable-person report must end the old company record, even if the original reading returns.
        const reclassified=await recordCompany(973004);
        await saveReading(reclassified,"person",true);
        expect((await loadAtlasFinding(pages,reclassified))!.finding.claim).toContain("It might be false");
        const personReport=await disputeInput(reclassified,"synthetic-reclassified-token");
        expect(personReport.wanted).toBe("queued");
        expect((await reviewer.submitDispute(personReport)).outcome).toBe("queued");
        expect.soft((await recordFor(reclassified))?.endReason,"reclassified person report").toBe("disputed");
        await saveReading(reclassified,"organization");
        const returned=(await loadAtlasFinding(pages,reclassified))!;
        expect.soft(returned.finding.claim,"original company reading returns").toContain("It might be false");
        expect.soft(renderAtlasFinding(returned)).not.toContain("Checked against the paper");
        // A report that was prepared on a company page may reach the store after its reading or sentence disappears.
        for(const [n,missing] of [[973005,"reading"],[973006,"sentence"]] as const){
          const id=await recordCompany(n);
          const input=await disputeInput(id,`synthetic-missing-${missing}-token`);
          if(missing==="reading"){
            await db.query("DELETE FROM atlas_person_readings WHERE subject_kind='publication' AND subject_id=$1",[id]);
          }else{
            await saveReading(id,"organization",false,true);
          }
          expect((await reviewer.submitDispute(input)).outcome).toBe("queued");
          expect.soft((await recordFor(id))?.endReason,`missing ${missing}`).toBe("disputed");
        }

        const changed={...json,source_details:[{source:json.sources[0]!,title:text,year:null}]};
        await db.query("UPDATE atlas_publications SET published_json=$2 WHERE publication_number=$1",[person,JSON.stringify(changed)]);
        const changedRaw=(await loadAtlasFinding(rawPages,person))!.finding;
        await reviewer.saveReading({publicationNumber:person,digest:await currentDigest(changedRaw),model:"synthetic",at:day,
          sentences:personSentencesOf(changedRaw).map(s=>({key:s.key,evidence:personEvidenceKey(changedRaw),
            label:s.text===text?"person":"none",kind:s.text===text?"other":null,origin:null,backing:null,support:"none",
            everyClaimSupported:false,favourable:false,privateIndividual:false,repeats:null,foldedNames:s.text===text?["velmor example"]:[]}))});
        expect((await loadAtlasFinding(pages,person))!.finding.claim).toContain("It might be false");
        expect((await reviewClaimSource(deps,"list_claim_sources",undefined,date)).claimSources?.find(r=>r.publicationNumber===person&&r.endedAt===null)?.reason).toContain("outside");
        expect((await reviewClaimSource(deps,"record_claim_source",{publicationNumber:person,sentence:text,
          sources:[{name:"the paper",link:"https://example.test/declaration",place:"Declaration",words:text,part:text}]},date)).text).toContain("outside");
        const removed=await dispute(person,"synthetic-person-token");
        expect(removed.outcome).toBe("taken_off");
        expect((await loadAtlasFinding(pages,person))!.finding.claim).not.toContain(text);
        expect((await loadAtlasFinding(pages,company))!.finding.claim).not.toContain(text);
        const ended=(await reviewer.listClaimSources()).filter(r=>[person,company].includes(r.publicationNumber));
        expect(ended.every(r=>r.endedAt!==null)).toBe(true);
        expect(await reviewer.decide({publicationNumber:person,sentenceKey:personSentenceKey(text),action:"restore",
          sentence:null,foldedNames:[],contextKeys:[],disputeNumber:removed.disputeNumber,resolution:"Invented put-back",at:day})).toBe(true);
        const restored=(await loadAtlasFinding(pages,person))!.finding;
        expect(restored.claim).toContain("It might be false");
        expect(restored.claim).not.toContain("Checked against");

      } finally {await rawPages.close();await pages.close();await reviewer.close();}

      // Retention is measured from the end date, not the record date. Include all three labels,
      // either side of the cutoff, exactly at it, and an active record of each.
      const cutoff = "2026-12-28T12:00:00Z";
      const retentionNumbers: string[] = [];
      for (const [i,label] of ["person","unsure","organization"].entries()) {
        for (const [j,end] of ["2026-12-27T12:00:00Z",cutoff,"2026-12-29T12:00:00Z",null].entries()) {
          const n=974100+i*4+j, key=k(n);
          await pub(n,`F-${n}`); await read(n,key,label);
          expect(await record(n,key,digest,day,label)).toBe("recorded");
          if (end!==null) await db.query("SELECT remove_atlas_claim_source($1,$2,$3)",[`P-${n}`,key,end]);
          retentionNumbers.push(`P-${n}`);
        }
      }
      const retentionRows=async()=> (await records()).filter(r=>retentionNumbers.includes(r.publication_number))
        .sort((a,b)=>a.publication_number.localeCompare(b.publication_number));
      const beforeRetention=await retentionRows();
      expect(beforeRetention).toHaveLength(12);
      expect(beforeRetention.every(r=>r.details!==null && r.folded_names.length===1)).toBe(true);
      const due=(await db.query("SELECT count(*)::int AS n FROM atlas_person_disputes WHERE received_at < $1 AND text_deleted_at IS NULL",[cutoff])).rows[0].n;
      const purge=async()=> (await db.query("SELECT purge_atlas_person_disputes($1) AS purged",[cutoff])).rows[0].purged;
      expect(await purge()).toBe(due);
      const afterRetention=await retentionRows();
      expect(afterRetention).toEqual(beforeRetention.map((row,index)=> index%4===0
        ? {...row,folded_names:[],details:null} : row));
      for (const label of ["person","unsure"]) {
        await expect(db.query("UPDATE atlas_claim_sources SET folded_names='{}' WHERE publication_number=ANY($1) AND label=$2 AND ended_at IS NULL",
          [retentionNumbers,label])).rejects.toMatchObject({code:"23514"});
      }
      const replayRepo=new PostgresEvidenceRepository({connectionString:URL!,schema:"living_evidence"});
      try { await replayRepo.migrate(); }
      finally { await (replayRepo as unknown as { pool: pg.Pool }).pool.end(); }
      expect(await purge()).toBe(0);
      expect(await retentionRows()).toEqual(afterRetention);
    } finally { await db.end(); }
  });
});
