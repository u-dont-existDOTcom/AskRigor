import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { PostgresAtlasPageSource, PostgresAtlasWriter, PostgresEvidenceRepository, prepareAtlasFindingIntent,
  sha256, atlasPublishedFindingSchema, type AtlasPageSource } from "@askrigor/evidence-repository";
import { createAtlasPagesHandler } from "../apps/research-mcp/src/atlas/pages-http.js";
import { AtlasChangeSignal } from "../apps/research-mcp/src/atlas/change-signal.js";
import { shownFindings } from "../apps/research-mcp/src/atlas/page-data.js";
import { ATLAS_READER_TEXTS, readerEvidenceDigest, readerFindingDigest, type AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";
import { personBundleOf, personDigestOf, parsePersonReply } from "../apps/research-mcp/src/atlas/person-claims.js";
import { readTraditionCandidates, loadTraditionCatalog } from "../apps/research-mcp/src/atlas/traditions-data.js";
import { traditionsPath } from "../apps/research-mcp/src/atlas/traditions-tree.js";
import { findingPath } from "../apps/research-mcp/src/atlas/pages.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { ruleReply } from "./helpers/atlas-person-fixtures.js";

// The hosted PostgreSQL job gives each file its own empty database. No provider calls, no real findings.
// Time the actual loopback HTTP handler (including the body), not fixture preparation or direct SQL.
const URL = process.env.ASKRIGOR_PERSON_PG_URL;
const day = "2026-12-19";
const time = day + "T12:00:00.000Z";
const count = 400;
const repetitions = 12;
const number = (i: number) => "P-" + (976100 + i);
const atlasNumber = (i: number) => "F-" + (976100 + i);
const subject = (i: number) => "Velmor compound " + String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26);
const doi = (i: number) => "10.5555/invented-traditions-" + i;
const sectionKeys = ["tibetan-medicine", "ayurveda-and-siddha", "tcm", "ccm"];
const texts = ATLAS_READER_TEXTS as Record<string, AtlasReaderText>;

async function seed(client: pg.Client, writer: PostgresAtlasWriter, source: PostgresAtlasPageSource) {
  const topic = { key: "velmor-syndrome", label: "Velmor syndrome (invented)" };
  const protocols = [{ name: "HRP", version: "20.6.30", sha256: sha256("synthetic-hrp") }];
  for (let i = 0; i < count; i++) {
    const wording = "The invented study of " + subject(i) + " gave no clear estimate of change in tremor.";
    const question = "Does " + subject(i) + " change tremor in adults?";
    const key = sha256("synthetic-wording:" + wording);
    const prepared = prepareAtlasFindingIntent({
      schema: "askrigor.atlas-finding-intent.v1", kind: "accept", entryKind: "finding", leadOrigin: null,
      editedAtAcceptance: false, topic, question, wordingKeys: { card: key, accepted: key },
      content: { wording, appliesTo: "Adults in the invented study.", certainty: "low", usualAnswer: "There is no clear answer.",
        whyNotUsual: "One invented study.", whatWouldChangeIt: "A second trial.", whoElse: null, whatItChanges: null,
        tags: [], verifiedBases: ["full_text_audit"], numbers: [] },
      sources: [{ kind: "study", identifiers: [{ scheme: "doi", value: doi(i) }], check: {
        provider: "crossref", title: "Invented trial of " + subject(i), publishedYear: 2026,
        retractionStatus: "none_found", notices: [], ownerConfirmed: false,
        envelopeSha256: sha256("synthetic-envelope:" + i), checkedAt: time } }],
      researchCheckedOn: day, madeWith: { askrigorVersion: "0.1.0", build: "unknown", protocols, depth: "standard", status: "complete" },
    });
    await writer.contributeAtlasFinding({ intentId: randomUUID(), intentKind: "accept", publicNumber: atlasNumber(i),
      payload: prepared.payload, payloadSha256: prepared.payloadSha256, createdAt: time });
    const published = atlasPublishedFindingSchema.parse({
      schema: "askrigor.atlas-publication.v2", topic, claim: wording, certainty: "low", applies_to: "Adults in the invented study.",
      kind: null, subject: null, subject_type: null, direction: null, numbers: null, searches: null, sources: ["doi:" + doi(i)],
      why_not_usual: "One invented study.", what_would_change_it: "A second trial.", verified_bases: ["full_text_audit"],
      saved_on: day, askrigor_version: "0.1.0", question, usual_answer: "There is no clear answer.",
    });
    await client.query(`INSERT INTO atlas_publications
      (publication_number, card_number, card_sha256, finding_number, published_json, state, atlas_number, published_at, state_changed_at)
      VALUES ($1,$2,$3,1,$4,'accepted',$5,$6,$6)`,
      [number(i), 976100 + i, sha256("synthetic-card:" + i), JSON.stringify(published), atlasNumber(i), time]);
  }
  // Both switch positions keep the existing reader layout and person gate enabled.
  for (let start = 0; start < count; start += 100) {
    const numbers = Array.from({ length: 100 }, (_, j) => number(start + j));
    const raw = await source.read(async reads => {
      const pubs = await reads.listPublications({ publicationNumbers: numbers, limit: 100, states: ["accepted"] });
      return shownFindings(reads, pubs, true);
    });
    expect(raw).toHaveLength(100);
    for (const shown of raw) {
      const i = Number(shown.publicationNumber.slice(2)) - 976100;
      texts[shown.publicationNumber] = {
        title: subject(i) + " and tremor", question: "Does " + subject(i) + " change tremor?",
        howMuch: "The invented study gave no clear estimate.", howMuchLine: "No clear estimate of change.",
        howSureWhy: "One invented study.", who: "Adults in the invented study.", studied: "An invented comparison in adults.",
        means: "It does not establish an effect.", wouldChange: "A better study.", numbersFrom: ["doi:" + doi(i)],
        written: day, checkedBy: "Synthetic fixture.", findingDigest: readerFindingDigest(shown), evidenceDigest: readerEvidenceDigest(shown),
      };
      const bundle = personBundleOf(shown, []);
      const parsed = parsePersonReply(ruleReply(bundle, () => undefined), shown, bundle);
      if (!parsed.ok) throw new Error(parsed.problem);
      await client.query("SELECT save_atlas_person_reading('publication',$1,$2,$3::jsonb,'fixture',$4)",
        [shown.publicationNumber, personDigestOf(shown), JSON.stringify(parsed.sentences), time]);
    }
  }
  const candidates = await source.read(reads => readTraditionCandidates(reads, Array.from({ length: count }, (_, i) => number(i))));
  expect(candidates.size).toBe(count);
  return candidates;
}

async function serverFor(source: AtlasPageSource, traditions: boolean) {
  const signal = new AtlasChangeSignal();
  let reads = 0;
  const measuredSource: AtlasPageSource = { read: work => { reads++; return source.read(work); } };
  const handler = createAtlasPagesHandler({ enabled: true, source: measuredSource, readerPages: true, traditions, signal });
  const server = createAskRigorHttpServer({ publicServerEnabled: false, atlasPagesHandler: handler });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  return {
    signal, reads: () => reads,
    async get(path: string) {
      const started = performance.now();
      const response = await fetch("http://127.0.0.1:" + (server.address() as AddressInfo).port + path);
      const body = await response.text();
      return { ms: performance.now() - started, status: response.status, body };
    },
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  };
}
const quantile = (times: number[], q: number) => {
  const sorted = [...times].sort((a, b) => a - b);
  return q === 0.5 ? (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2 : sorted[Math.ceil(q * sorted.length) - 1]!;
};
const ms = (n: number) => n.toFixed(1);

describe.skipIf(URL === undefined)("W121 real PostgreSQL Traditions request cost", () => {
  it("measures 400 findings, 16/40/120 current labels, paired switch-off/on HTTP routes", { timeout: 300_000 }, async () => {
    const client = new pg.Client({ connectionString: URL });
    const repository = new PostgresEvidenceRepository({ connectionString: URL! });
    const writer = new PostgresAtlasWriter({ connectionString: URL! }, { now: () => time });
    const source = new PostgresAtlasPageSource({ connectionString: URL!, personClaimsSince: "2026-12-01T00:00:00.000Z" });
    await client.connect();
    try {
      await client.query("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN CREATE ROLE askrigor_reader NOLOGIN; END IF; END $$");
      await repository.migrate();
      await client.query("SET search_path TO living_evidence, pg_catalog");
      const candidates = await seed(client, writer, source);
      for (const labels of [16, 40, 120]) {
        await client.query("DELETE FROM atlas_tradition_sets");
        for (let i = 0; i < labels; i++) {
          const identity = candidates.get(number(i))!.identity;
          const set = { ...identity, labels: [{ section: sectionKeys[i % 4]!, group: "useful",
            tradition: subject(i) + ": invented traditional use in a paste; the invented study used a powder." }] };
          await client.query("INSERT INTO atlas_tradition_sets (atlas_number,publication_number,label_set) VALUES ($1,$2,$3)",
            [identity.atlasNumber, identity.item, JSON.stringify(set)]);
        }
        await client.query("UPDATE atlas_tradition_revision SET revision = revision + 1");
        await client.query("ANALYZE");
        const catalog = await loadTraditionCatalog(source);
        expect(catalog.sections.map(s => s.entries.length)).toEqual([labels / 4, labels / 4, labels / 4, labels / 4]);
        const off = await serverFor(source, false), on = await serverFor(source, true);
        try {
          const cached = "/atlas/topics", section = traditionsPath("tibetan-medicine"), finding = findingPath(number(0));
          // Warm TCP, DB pool and ordinary HTML cache. Confirm off really hits its page cache.
          expect((await off.get(cached)).status).toBe(200);
          expect((await on.get(cached)).body).toContain('href="/atlas/traditions"');
          const before = off.reads();
          expect((await off.get(cached)).body).not.toContain('href="/atlas/traditions"');
          expect(off.reads()).toBe(before);
          const warmOn = on.reads();
          expect((await on.get(cached)).status).toBe(200);
          expect(on.reads()).toBe(warmOn); // the warm catalogue plus HTML cache need no database read
          for (const route of [
            { name: "cached topics", path: cached, cold: false, offStatus: 200 },
            { name: "first-load section", path: section, cold: true, offStatus: 404 },
            { name: "finding (repeated)", path: finding, cold: false, offStatus: 200 },
            { name: "first-load finding", path: finding, cold: true, offStatus: 200 },
          ]) {
            const times = [[], []] as [number[], number[]];
            if (route.name === "finding (repeated)") {
              expect((await off.get(finding)).status).toBe(200);
              expect((await on.get(finding)).status).toBe(200);
            }
            for (let rep = 0; rep < repetitions; rep++) {
              if (route.cold) { off.signal.announce(); on.signal.announce(); }
              // Alternate which switch position goes first; a pair shares the same database and fixture.
              for (const mode of rep % 2 === 0 ? [0, 1] : [1, 0]) {
                const result = await (mode === 0 ? off : on).get(route.path);
                expect(result.status, route.name + " mode " + mode).toBe(mode === 0 ? route.offStatus : 200);
                if (mode === 1) expect(result.body).toContain('href="/atlas/traditions"');
                if (mode === 1 && route.path === section) expect(result.body).toContain(subject(0));
                times[mode as 0 | 1].push(result.ms);
              }
            }
            const [a, b] = times;
            console.log(`W121_COST labels=${labels} route="${route.name}" statuses=${route.offStatus}/200 n=${repetitions} off_median_ms=${ms(quantile(a, .5))} on_median_ms=${ms(quantile(b, .5))} delta_ms=${ms(quantile(b, .5)-quantile(a, .5))} off_p95_ms=${ms(quantile(a, .95))} on_p95_ms=${ms(quantile(b, .95))}`);
          }
        } finally { await Promise.all([off.close(), on.close()]); }
      }
      // Actual canonical writer and publication erasure, not a deletion in a mock.
      // The measured 120 current sets include these independently bound TCM/CCM pairs.
      const pair=(a:number,b:number,line:string)=>({tcmItem:number(a),ccmItem:number(b),line,
        tcmBinding:candidates.get(number(a))!.identity.binding,ccmBinding:candidates.get(number(b))!.identity.binding});
      const erasedLine=pair(2,3,"Synthetic first comparison");
      const unaffectedLine=pair(6,7,"Synthetic unrelated comparison");
      await client.query("UPDATE atlas_tradition_revision SET disagreements=$1::jsonb",[JSON.stringify([erasedLine,unaffectedLine])]);
      const state=async()=>(await client.query("SELECT inspect_atlas_traditions() AS state")).rows[0].state;
      const before=await state();
      const label=(value:typeof before,num:string)=>value.sets.find((item:{item:string})=>item.item===num);
      // Retraction of the underlying source does not erase the reviewed text.
      await client.query(`INSERT INTO atlas_source_checks(check_id,source_family_id,provider,title,published_year,retraction_status,notices,
        owner_confirmed,envelope_sha256,checked_at,run_id)
        SELECT $1,source_family_id,provider,title,published_year,'retracted',notices,true,$2,checked_at+interval '1 day',run_id
        FROM atlas_source_checks WHERE title=$3 ORDER BY checked_at DESC LIMIT 1`,
        [randomUUID(),sha256("synthetic retraction"),"Invented trial of "+subject(3)]);
      expect(await state()).toEqual(before);
      const decidedWith={askrigorVersion:"0.1.0",build:"unknown",protocols:[{name:"HRP",version:"20.6.30",sha256:sha256("synthetic-hrp")}]};
      const withdrawal=prepareAtlasFindingIntent({schema:"askrigor.atlas-finding-intent.v1",kind:"withdraw",publicNumber:atlasNumber(2),
        version:1,note:"Synthetic withdrawal.",decidedWith});
      await writer.contributeAtlasFinding({intentId:randomUUID(),intentKind:"withdraw",publicNumber:atlasNumber(2),
        payload:withdrawal.payload,payloadSha256:withdrawal.payloadSha256,createdAt:time});
      expect(await state()).toEqual(before);
      const erasure=prepareAtlasFindingIntent({schema:"askrigor.atlas-finding-intent.v1",kind:"erase",publicNumber:atlasNumber(2),
        version:2,scope:"all_versions",reasonCode:"could_identify_a_person",decidedWith});
      await writer.contributeAtlasFinding({intentId:randomUUID(),intentKind:"erase",publicNumber:atlasNumber(2),
        payload:erasure.payload,payloadSha256:erasure.payloadSha256,createdAt:time});
      const after=await state();
      expect(label(after,number(2))).toBeUndefined();
      expect(label(after,number(3))).toEqual(label(before,number(3)));
      expect(label(after,number(6))).toEqual(label(before,number(6)));
      expect(after.disagreements).toEqual([unaffectedLine]);
      expect(after.revision).toBe(before.revision+1);

      // The publication-only erasure uses the same transaction, including rollback.
      await client.query("BEGIN");
      try {
        await client.query("SELECT * FROM erase_atlas_publication_texts($1,$2)",[atlasNumber(6),time]);
        const inside=await state();
        expect(label(inside,number(6))).toBeUndefined();
        expect(inside.disagreements).toEqual([]);
        expect(label(inside,number(7))).toEqual(label(before,number(7)));
      } finally { await client.query("ROLLBACK"); }
      expect(await state()).toEqual(after);
    } finally {
      for (let i = 0; i < count; i++) delete texts[number(i)];
      await Promise.all([client.end(), writer.close(), source.close(), (repository as unknown as { pool: pg.Pool }).pool.end()]);
    }
  });
});
