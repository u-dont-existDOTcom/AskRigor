import pg from "pg";
import { describe, expect, it } from "vitest";
import { PostgresEvidenceRepository, PostgresAtlasWriter, PostgresAtlasReader, PostgresAtlasPublicationStore,
  PostgresAtlasPageSource, prepareAtlasFindingIntent, deterministicUuid, sha256 } from "@askrigor/evidence-repository";
import { planCardPublication } from "../apps/research-mcp/src/atlas/publication.js";
import { recordOf, FREE } from "./helpers/atlas-participation-fixture.js";
import { VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { loadAtlasFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";

// The hosted PostgreSQL wrapper supplies this URL for each file’s own disposable database.
// Existing migrations only; no W72 migration.
const URL = process.env.ASKRIGOR_PERSON_PG_URL;
describe.skipIf(URL === undefined)("W72 official warnings real PostgreSQL round trip", () => {
  it("stores a declaration in existing publication and version JSON, updates, removes and erases it", {timeout:120_000}, async () => {
    const options={connectionString:URL!,schema:"living_evidence"};
    const repository=new PostgresEvidenceRepository(options);
    const db=new pg.Client({connectionString:URL});
    const writer=new PostgresAtlasWriter(options);
    const reader=new PostgresAtlasReader(options);
    const store=new PostgresAtlasPublicationStore(options);
    const pages=new PostgresAtlasPageSource(options);
    const time="2026-12-25T12:00:00.000Z";
    const warnings={entries:[{status:"read" as const, agency:"Example regulator",country:"Exampleland",product:"Example A",
      form:"tablet",route:"oral",use:"Adults",source_type:"label" as const,printed_date:"2026",opened_on:"2026-12-25",
      url:"https://example.org/label",warnings:[{warning:"The invented label reports an interaction.",basis:"reports_unknown_rate" as const,evidence:"Rate unknown."}]}]};
    const protocols=[{name:"HRP",version:"20.6.59",sha256:sha256("synthetic")}];
    const decidedWith={askrigorVersion:"0.1.0",build:"unknown",protocols};
    const madeWith={...decidedWith,depth:"standard",status:"ready"};
    const source={kind:"study",identifiers:[{scheme:"doi",value:"10.0000/synthetic-w72"}],
      check:{provider:"crossref",title:"An invented trial",publishedYear:2025,retractionStatus:"none_found",
        notices:[],ownerConfirmed:false,envelopeSha256:sha256("synthetic"),checkedAt:time}};
    const content={wording:"An invented trial reports an effect.",appliesTo:"Adults",certainty:"low",
      usualAnswer:"Unknown.",whyNotUsual:"The trial is small.",whatWouldChangeIt:"A replication.",
      whoElse:"Adults",whatItChanges:"Uncertainty",tags:["full_text_read"],verifiedBases:["full_text_audit"],numbers:[]};
    const apply=async(n:number,payload:unknown)=>{
      const prepared=prepareAtlasFindingIntent(payload);
      return writer.contributeAtlasFinding({intentId:deterministicUuid("w72-postgres-"+n),intentKind:prepared.payload.kind,
        publicNumber:"F-1001",payload:prepared.payload,payloadSha256:prepared.payloadSha256,createdAt:time});
    };
    const revise=(version:number, research?:object)=>({schema:"askrigor.atlas-finding-intent.v1",kind:"revise",
      publicNumber:"F-1001",version,changeKind:"corrected",note:"Declaration corrected.",
      content:{...content,...(research?{research}:{})},sources:[source],acceptedWordingKey:sha256("accepted-"+version),
      researchCheckedOn:"2026-12-25",madeWith});
    try {
      await db.connect();
      await db.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_reader') THEN CREATE ROLE askrigor_reader NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN CREATE ROLE askrigor_research_review NOLOGIN; END IF; END $$");
      await repository.migrate();
      const record=recordOf(VELMOR_CARD);
      const draft=planCardPublication({record,setAside:false,route:{route:"save",account:FREE}}).drafts[0]!;
      await store.publish({cardNumber:4242,cardSha256:record.card_sha256,findings:[{...draft,published:{...draft.published,official_warnings:warnings}}],publishedAt:time,revive:false});
      const page=async()=>renderAtlasFinding((await loadAtlasFinding(pages,"P-1001"))!);
      expect(await page()).toContain("The invented label reports an interaction");
      const accepted={schema:"askrigor.atlas-finding-intent.v1",kind:"accept",entryKind:"finding",leadOrigin:null,
        editedAtAcceptance:false,topic:{key:"velmor-syndrome",label:"Velmor syndrome"},question:"What is the effect?",
        content:{...content,research:{official_warnings:warnings}},sources:[source],
        wordingKeys:{card:sha256("accepted"),accepted:sha256("accepted")},researchCheckedOn:"2026-12-25",madeWith};
      expect((await apply(1,accepted)).status).toBe("inserted");
      expect((await apply(1,accepted)).status).toBe("idempotent_replay");
      const versions=async()=>(await reader.readAtlasState({publicNumbers:["F-1001"]})).findings[0]!.versions;
      expect((await versions()).at(-1)!.content.research?.official_warnings).toEqual(warnings);
      await store.decide({cardNumber:4242,findingNumber:1,state:"accepted",atlasNumber:"F-1001",decidedAt:time});
      expect(await page()).toContain("The invented label reports an interaction");
      const replacement={...warnings,reviewer:{read_by:"person",chosen_by:"ai"}};
      await apply(2,revise(1,{official_warnings:replacement}));
      expect(await page()).toContain("AskRigor&#39;s reviewer read this label");
      expect(await page()).toContain("An AI chose these");
      await apply(3,revise(2));
      expect(await page()).not.toContain("Official warnings");
      expect((await versions()).at(-1)!.content.research?.official_warnings).toBeUndefined();
      await apply(4,{schema:"askrigor.atlas-finding-intent.v1",kind:"erase",publicNumber:"F-1001",version:3,
        scope:"earlier_versions",reasonCode:"could_identify_a_person",decidedWith});
      expect(JSON.stringify(await versions())).not.toContain("official_warnings");
    } finally {
      await Promise.all([writer.close(),reader.close(),store.close(),pages.close(),(repository as unknown as {pool:pg.Pool}).pool.end()]);
      await db.end();
    }
  });
});
