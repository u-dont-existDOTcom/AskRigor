import pg from "pg";
import { describe, expect, it } from "vitest";
import { PostgresEvidenceRepository } from "@askrigor/evidence-repository";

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
    } finally { await db.end(); }
  });
});
