import pg from "pg";
import { describe, expect, it, vi } from "vitest";
import { PostgresAtlasPageSource, PostgresAtlasPublicationStore, PostgresEvidenceRepository } from "@askrigor/evidence-repository";
import { createAtlasPagesHandlerFromEnv } from "../apps/research-mcp/src/atlas/pages-http.js";
import { atlasResearchRequestDoorFromEnv } from "../apps/research-mcp/src/atlas/research-request-door.js";
import { planCardPublication } from "../apps/research-mcp/src/atlas/publication.js";
import { lookupAtlas } from "../apps/research-mcp/src/atlas/lookup-tool.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { publicEvidenceGapIntakeConfigFromEnv } from "../apps/research-mcp/src/public-evidence-gap-http.js";
import { PUBLIC_DOSSIER_SCHEMA } from "../apps/research-mcp/src/findings/dossier-publication.js";
import { VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { closeAtlasServers, FREE, recordOf, SAVED_AT, serve } from "./helpers/atlas-participation-fixture.js";

// Hosted PostgreSQL acceptance only. These are deliberately invented restored rows, not production data.
// A positive check with the feature on rules out a test that passes because its fixture was never showable.
const URL = process.env.ASKRIGOR_PERSON_PG_URL;
const name = "W385 Invented Name", comment = "W385 invented comment on zentarine", report = "W385 invented report on zentarine";
const reportName = "W385 Invented Reporter", proposal = "W385 invented proposal on zentarine?";
const progress = "W385 invented progress on zentarine", requestComment = "W385 invented research discussion";
const dossier = "W385 invented dossier on zentarine?", dossierClaim = "W385 invented dossier claim";
const dossierTopic = "W385 invented dossier topic", findingName = "W385 Invented Finding Author";
const held = [name, comment, proposal, progress, requestComment, dossier, dossierClaim, dossierTopic];
const residual = [report, reportName];

const closed = {
  ASKRIGOR_ATLAS_PARTICIPATION: "off",
  ASKRIGOR_ATLAS_RESEARCH_REQUESTS: "off",
  ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN: "off",
  ASKRIGOR_PUBLIC_DOSSIERS: "off",
  ASKRIGOR_EVIDENCE_GAP_INTAKE_ENABLED: "false",
};

describe.skipIf(!URL)("W385 restored Atlas: what the switches actually conceal", () => {
  it("keeps comments, votes, requests and dossiers out, but identifies the still-public report", { timeout: 180000 }, async () => {
    const client = new pg.Client({ connectionString: URL });
    await client.connect();
    const repo = new PostgresEvidenceRepository({ connectionString: URL! });
    const publication = new PostgresAtlasPublicationStore({ connectionString: URL! });
    let lookupSource: PostgresAtlasPageSource | undefined;
    try {
      await client.query("CREATE ROLE askrigor_reader NOLOGIN; CREATE ROLE askrigor_research_access NOLOGIN; CREATE ROLE askrigor_research_review NOLOGIN");
      await repo.migrate();
      await client.query("SET search_path TO living_evidence,pg_catalog");
      await client.query("GRANT USAGE ON SCHEMA living_evidence TO askrigor_reader,askrigor_research_access,askrigor_research_review; GRANT SELECT ON ALL TABLES IN SCHEMA living_evidence TO askrigor_reader");
      await repo.migrate();
      const roleUrl = async (role: string) => {
        const password = "synthetic-w385-" + role;
        await client.query("ALTER ROLE " + role + " LOGIN PASSWORD '" + password + "'");
        const u = new globalThis.URL(URL!); u.username = role; u.password = password; return u.toString();
      };
      const readerUrl = await roleUrl("askrigor_reader"), accessUrl = await roleUrl("askrigor_research_access");
      const card = structuredClone(VELMOR_CARD);
      card.findings[0]!.claim += " The invented author is " + findingName + ".";
      const record = recordOf(card);
      const plan = planCardPublication({ record, setAside: false, route: { route: "save", account: FREE } });
      const [finding] = await publication.publish({ cardNumber: 4242, cardSha256: record.card_sha256,
        findings: plan.drafts, publishedAt: SAVED_AT, revive: false });
      expect(finding!.publicationNumber).toBe("P-1001");
      const a = "a".repeat(64), b = "b".repeat(64);
      await client.query("INSERT INTO atlas_participants(participant_key,commenter_tag,display_name,created_at,updated_at) VALUES ($1,'U-aaaaaaaaaaaa',$2,now(),now())", [a,name]);
      await client.query("INSERT INTO atlas_comments(comment_number,publication_number,participant_key,display_name,body,state,posted_at,state_changed_at) VALUES (1001,'P-1001',$1,$2,$3,'shown',now(),now())", [a,name,comment]);
      await client.query("INSERT INTO atlas_votes(publication_number,participant_key,vote,voted_at) VALUES ('P-1001',$1,'agree',now())", [a]);
      await client.query("INSERT INTO atlas_reports(report_number,participant_key,door,display_name,problem,tried,what_happened,state,received_at,checked_at,state_changed_at) VALUES (1001,$1,'form',$2,'Invented itch','Invented cream',$3,'published',now(),now(),now())", [a,reportName,report]);
      await client.query("INSERT INTO atlas_report_answers(report_number,participant_key,answer,answered_at) VALUES (1001,$1,'worked',now())", [b]);
      await client.query("INSERT INTO atlas_placements(item_number,category_key,subcategory_key,placed_at) VALUES ('R-1001','health','skin-hair-and-nails',now())");
      const requestNumber = (await client.query("INSERT INTO atlas_research_requests(author_key,title_key,proposal,reviewed_at) VALUES ($1,'w385-fixture',$2,now()) RETURNING number", [a,JSON.stringify({
        question: proposal, category: "methods", importance: "Invented importance", gap: "Invented gap",
        design: "Invented design", limitations: "Invented limitations", closest: [], humanTrial: false,
        checkedOn: "2026-12-28", searches: ["pubmed","openalex"].map(database => ({ database,
          query: "zentarine", screened: 1, returned: 1, searchedOn: "2026-12-28" })),
      })])).rows[0].number;
      await client.query("INSERT INTO atlas_research_request_votes(request_number,participant_key) VALUES ($1,$2)", [requestNumber,b]);
      await client.query("INSERT INTO atlas_research_request_comments(request_number,participant_key,body,reviewed_at) VALUES ($1,$2,$3,now())", [requestNumber,b,requestComment]);
      await client.query("INSERT INTO atlas_research_request_progress(request_number,participant_key,stage,body,reviewed_at) VALUES ($1,$2,'in_progress',$3,now())", [requestNumber,b,progress]);

      const payload = { schema: PUBLIC_DOSSIER_SCHEMA, question: dossier,
        topic: { key: "w385-invented", name: dossierTopic, other_names: [], related: [] },
        forms: [], searches: [], studies: [], results: [],
        findings: [{ id: "f1", claim: dossierClaim, certainty: "low", kind: "context",
          applies_to: "Invented sample", rests_on: [], what_would_change_it: "Another study", importance: "context", hard_to_find: false }],
        coverage: {}, open_trails: [], value: { judged_by: "researching_ai" },
        checked: { on: SAVED_AT, askrigor_version: "0.1.0", receipts_checked: 0, checks: [], not_checked: [], privacy_reading: true },
      };
      // An accepted, detached copy is deliberately still shown by the database view, independently of its former account.
      const json = JSON.stringify(payload);
      // Enter this synthetic detached copy through the actual conflict-admission gate, which authorizes exactly
      // one shown write of the PostgreSQL-canonical payload in the same transaction. Do not set the guard marker ourselves.
      await client.query("BEGIN");
      try {
        await client.query("INSERT INTO research_dossier_publications(public_number,created_at,detached_at) VALUES ('D-1001',now(),now())");
        const gate = await client.query(`SELECT refusal,candidates FROM research_dossier_show_refusal(
          $1::jsonb,'D-1001',1,false,'{}'::text[],'read','{}'::text[],NULL,'{}'::text[])`, [json]);
        expect(gate.rows).toEqual([{ refusal: null, candidates: [] }]);
        await client.query(`INSERT INTO research_dossier_public_versions(public_number,version_number,detached_at,state,topic_key,
          public_payload,public_sha256,origin,privacy_read,names_living_person,accepted_at,decided_at,created_at)
          VALUES ('D-1001',1,now(),'shown','w385-invented',$1::jsonb,
            encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex'),'{}',true,false,now(),now(),now())`, [json]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }

      const key = (i: number) => Buffer.alloc(32,i).toString("base64url");
      const env = {
        ASKRIGOR_ATLAS_PAGES: "enabled", ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED: "true",
        ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL: readerUrl,
        ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true", ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: accessUrl,
        ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: key(1), ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL: key(2),
        ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL: key(3), ASKRIGOR_ATLAS_PUBLIC_ORIGIN: "https://askrigor.example",
        ASKRIGOR_ATLAS_AUTH0_CLIENT_ID: "invented-client", ASKRIGOR_ATLAS_AUTH0_CLIENT_SECRET: "invented-client-secret",
        ASKRIGOR_OAUTH_ISSUER_URL: "https://auth.example/", ASKRIGOR_OAUTH_JWKS_URL: "https://auth.example/jwks",
      };
      vi.stubEnv("ASKRIGOR_EVIDENCE_GAP_INTAKE_ENABLED", "false");
      const get = async (base: string, path: string) => {
        const r = await fetch(base + path, { redirect: "manual" });
        return { status: r.status, body: await r.text() };
      };
      const on = await serve(createAtlasPagesHandlerFromEnv({ ...env, ASKRIGOR_ATLAS_PARTICIPATION: "enabled",
        ASKRIGOR_ATLAS_RESEARCH_REQUESTS: "enabled", ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN: "read-only",
        ASKRIGOR_PUBLIC_DOSSIERS: "enabled" }));
      const p = "/atlas/findings/P-1001", rr = "/atlas/research-requests/RR-" + requestNumber;
      const withComments = await get(on,p);
      expect(withComments.status).toBe(200);
      for (const word of [name,comment,"Agree: <strong>1</strong>"]) expect(withComments.body).toContain(word);
      const withRequests = await get(on,rr);
      expect(withRequests.status).toBe(200);
      for (const word of [proposal,progress,requestComment]) expect(withRequests.body).toContain(word);
      expect(withRequests.body).toContain("1 priority vote");
      expect(withRequests.body).toContain("1 underway");
      const withDossier = await get(on,"/atlas/dossiers/D-1001");
      expect(withDossier.status).toBe(200);
      expect(withDossier.body).toContain(dossier);
      expect(withDossier.body).toContain(dossierClaim);
      expect((await get(on,"/atlas/topics")).body).toContain(dossierTopic);
      const offEnv = { ...env, ...closed };
      const off = await serve(createAtlasPagesHandlerFromEnv(offEnv));
      for (const path of ["/atlas","/atlas/findings",p,"/atlas/topics","/atlas/topics/velmor-syndrome",
        "/atlas/search?q=zentarine","/atlas/health","/atlas/health/skin-hair-and-nails","/atlas/sitemap.xml"]) {
        const page = await get(off,path);
        expect(page.status,path).toBe(200);
        for (const word of held) expect(page.body,path).not.toContain(word);
        expect(page.body,path).not.toContain("Agree: <strong>1</strong>");
      }
      for (const path of ["/atlas/account","/atlas/account/comments","/atlas/account/reports","/atlas/research-requests",rr,
        "/atlas/dossiers/D-1001","/atlas/topics/w385-invented","/evidence-gaps/prolactinoma-spontaneous-remission",
        "/api/evidence-gaps/prolactinoma-spontaneous-remission",
        "/internal/evidence-gaps/prolactinoma-spontaneous-remission/review-queue"]) {
        const page = await get(off,path);
        expect(page.status,path).toBe(404);
        for (const word of [...held,...residual]) expect(page.body,path).not.toContain(word);
      }
      // Known limitation: participation off hides the forms, NOT published personal reports or their author names.
      // Turning Atlas pages off (or separately changing the report-reading routes and lists) is needed to hide them.
      const remaining = await get(off,"/atlas/reports/R-1001");
      expect(remaining.status).toBe(200);
      for (const word of residual) expect(remaining.body).toContain(word);
      expect(remaining.body).toContain("1 person said it worked for them too");
      expect(remaining.body).not.toContain('/atlas/reports/R-1001/answer');
      const list = await get(off,"/atlas/health/skin-hair-and-nails");
      expect(list.body).toContain("/atlas/reports/R-1001");
      expect(list.body).toContain("Invented cream");
      // A name in a finding’s actual published wording remains public too (not an account-name field).
      expect((await get(off,p)).body).toContain(findingName);

      lookupSource = new PostgresAtlasPageSource({ connectionString: readerUrl });
      const input = { query: "zentarine", research_target: "Zentarine in Velmor syndrome" };
      const frontierReader = { getResearchFrontier: async () => { throw new Error("RESEARCH_FRONTIER_NOT_FOUND"); },
        searchResearchFrontiers: async () => ({ catalog_schema: "askrigor.living-evidence.research-frontier-catalog.v1" as const,
          result_count: 0, has_more: false, matches: [] }) };
      const lookup = await lookupAtlas(input,{ source: lookupSource, reader: frontierReader });
      expect(lookup.findings.length).toBeGreaterThan(0);
      expect(JSON.stringify(lookup)).toContain(findingName);
      for (const word of [...held,...residual]) expect(JSON.stringify(lookup)).not.toContain(word);
      const door = atlasResearchRequestDoorFromEnv(offEnv);
      expect(door).toMatchObject({ enabled: false, readOnly: false });
      expect(publicEvidenceGapIntakeConfigFromEnv(offEnv)).toBeUndefined();
      const registered = new Map<string,{config: any; execute: Function}>();
      registerTools({ registerTool: (tool: string, config: any, execute: Function) => registered.set(tool,{config,execute}) } as never,
        { atlasLookupSource: lookupSource, atlasLookupReader: frontierReader, atlasResearchRequests: door });
      // lookup_atlas is the internal lookup name; current public tool catalog exposes search_research_frontiers.
      const result = await registered.get("search_research_frontiers")!.execute(input,{});
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent.findings.length).toBeGreaterThan(0);
      expect(JSON.stringify(result)).toContain(findingName);
      for (const word of [...held,...residual]) expect(JSON.stringify(result)).not.toContain(word);
      const refused = await registered.get("manage_research_access")!.execute({
        action: "withdraw_research_request", later_inputs: { researchRequestNumber: "RR-" + requestNumber },
      },{});
      expect(refused.isError).toBe(true);
      expect((await client.query("SELECT count(*)::int AS n FROM atlas_research_requests WHERE number=$1",[requestNumber])).rows[0].n).toBe(1);
    } finally {
      vi.unstubAllEnvs();
      await closeAtlasServers();
      await publication.close();
      await (repo as unknown as {pool:pg.Pool}).pool.end();
      if (lookupSource) await lookupSource.close();
      await client.end();
    }
  });
});
