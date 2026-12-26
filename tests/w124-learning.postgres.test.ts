import { describe, expect, it } from "vitest";
import pg from "pg";
import { PostgresEvidenceRepository, PostgresFollowUpSignalStore, RESEARCH_USE_NOTICE_VERSION,
  PostgresResearchContributorAccessStore, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { liveFollowUpRuleNames } from "../apps/research-mcp/src/conversation-learning.js";
const url = process.env.ASKRIGOR_PERSON_PG_URL;
const subject = "auth0|w124-fictional";
const agreement = { noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true, proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true } as const;
describe.skipIf(!url)("W124 learning PostgreSQL", () => {
  it("serializes an arriving contribution with a downgrade, opt-out, revoke and paid mode; old writes cannot reactivate opt-in", {timeout: 180000}, async () => {
    const client = new pg.Client({connectionString:url});
    const pool = new pg.Pool({connectionString:url, options: "-c role=askrigor_research_access"});
    const repo = new PostgresEvidenceRepository({connectionString:url!});
    const accessStore = new PostgresResearchContributorAccessStore({connectionString:url!});
    const service = new ResearchContributorAccessService({store:accessStore,identitySecret:new Uint8Array(32).fill(42)});
    const key=service.accountKeyForSubject(subject);
    const store = new PostgresFollowUpSignalStore(pool, "living_evidence", liveFollowUpRuleNames);
    const signal = {gap:"comparison",effect:"conclusion",rule:"NotFlatMerge",reason:"not_selected"} as const;
    try {
      await client.connect();
      await client.query("CREATE ROLE askrigor_reader NOLOGIN; CREATE ROLE askrigor_research_access NOLOGIN; CREATE ROLE askrigor_error_log_reader NOLOGIN");
      await repo.migrate();
      // Same base grants as provision-research-access-role.sh; the migration grants only its new columns/tables.
      await client.query("GRANT USAGE ON SCHEMA living_evidence TO askrigor_research_access; GRANT SELECT ON TABLE living_evidence.research_use_accounts TO askrigor_research_access");
      expect((await pool.query("SELECT current_user AS role")).rows[0].role).toBe("askrigor_research_access");
      await client.query("SET search_path TO living_evidence,pg_catalog");
      await service.acceptFreeContributor(subject,agreement);
      expect(await service.storedResearchPrivacy(key)).toBe("minimal");
      expect(await store.record(key,signal)).toBe(false);
      const initialRevision = await service.privacyChoiceRevision(key);
      expect(initialRevision).toBeDefined();
      expect(await service.setConversationLearning(key,true,false,initialRevision)).toBe(true);
      expect(await service.setConversationLearning(key,false,true,await service.privacyChoiceRevision(key))).toBe(true);
      expect(await service.setConversationLearning(key,true,false,initialRevision)).toBe(false);
      expect(await service.setResearchPrivacy(key,"balanced","minimal",await service.privacyChoiceRevision(key))).toBe(true);
      expect(await service.setResearchPrivacy(key,"minimal","balanced",await service.privacyChoiceRevision(key))).toBe(true);
      expect(await service.setResearchPrivacy(key,"personalized","minimal",initialRevision)).toBe(false);
      expect(await service.setConversationLearning(key,true,false)).toBe(true);
      expect(await service.setResearchPrivacy(key,"balanced","minimal")).toBe(true);
      const delayed = async (sql:string) => {
        await client.query("BEGIN");
        try {
          await client.query(sql,[key]);
          let done=false;
          let observed=false;
          const work=store.record(key,signal).finally(()=>{done=true});
          // Observe the writer waiting on the actual account lock, not just a fixed sleep.
          for(let i=0;i<100&&!done;i++){
            const r=await client.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND query LIKE '%WITH eligible AS%' AND wait_event_type='Lock'");
            if(r.rows[0].n>0){observed=true;break;}
            await new Promise(resolve=>setTimeout(resolve,20));
          }
          expect(done).toBe(false);
          expect(observed).toBe(true);
          await client.query("COMMIT");
          return await work;
        } catch(e){await client.query("ROLLBACK");throw e;}
      };
      expect(await delayed("UPDATE research_use_accounts SET research_privacy='minimal' WHERE account_key=$1")).toBe(true);
      expect((await client.query("SELECT count(*)::int AS n FROM follow_up_rule_details")).rows[0].n).toBe(0);
      expect(await service.setResearchPrivacy(key,"personalized","balanced")).toBe(false);
      expect(await service.setResearchPrivacy(key,"personalized","minimal")).toBe(true);
      expect(await store.record(key,signal)).toBe("rule_detail");
      expect(await delayed("UPDATE research_use_accounts SET conversation_learning=false WHERE account_key=$1")).toBe(false);
      expect(await service.setConversationLearning(key,true,true)).toBe(false);
      expect(await service.setConversationLearning(key,true,false)).toBe(true);
      // This is the old-image shape: no write to the new learning or privacy columns.
      expect(await delayed("UPDATE research_use_accounts SET mode='PAID_PRIVATE', notice_version=NULL, agreement_json='{}' WHERE account_key=$1")).toBe(false);
      expect((await client.query("SELECT conversation_learning FROM research_use_accounts WHERE account_key=$1",[key])).rows[0].conversation_learning).toBe(false);
      await service.acceptFreeContributor(subject,agreement);
      expect(await store.record(key,signal)).toBe(false);
      await service.setConversationLearning(key,true);
      expect(await delayed("UPDATE research_use_accounts SET status='REVOKED',mode=NULL,activated_at=NULL,revoked_at=clock_timestamp() WHERE account_key=$1")).toBe(false);
      expect(await service.storedResearchPrivacy(key)).toBeUndefined();
      expect(await store.record(key,signal)).toBe(false);
      for (const method of ["chat", "sign-in"] as const) {
        await service.acceptFreeContributor(subject,agreement);
        // Synthetic legacy row that accepted an older notice and had opted in then.
        await client.query("UPDATE research_use_accounts SET notice_version='free-contributor-v4-2026-10-25' WHERE account_key=$1",[key]);
        await client.query("UPDATE research_use_accounts SET conversation_learning=true WHERE account_key=$1",[key]);
        expect(await store.record(key,signal)).toBe(false);
        const old = (await service.readSignInNotice(subject)).account!;
        expect(old.conversationLearning).toBe(true);
        if (method === "chat") await service.acceptFreeContributor(subject,agreement);
        else expect(await service.acceptFreeContributorFromNotice(subject,agreement,old,false,true)).toBe(true);
        expect((await service.readSignInNotice(subject)).account?.conversationLearning).toBe(false);
        expect(await store.record(key,signal)).toBe(false);
      }
      expect((await client.query("SELECT observations::int AS n FROM follow_up_signals")).rows[0].n).toBe(2);
      expect((await client.query("SELECT rule_name, reason, observations::int AS n FROM follow_up_rule_details")).rows).toEqual([{ rule_name:"NotFlatMerge", reason:2, n:1 }]);
      expect((await client.query("SELECT has_table_privilege('askrigor_reader','living_evidence.follow_up_rule_details','SELECT') AS allowed")).rows[0].allowed).toBe(false);
      expect((await client.query("SELECT has_table_privilege('askrigor_error_log_reader','living_evidence.follow_up_rule_details','SELECT') AS allowed")).rows[0].allowed).toBe(true);
    } finally { await accessStore.close(); await repo.close(); await pool.end(); await client.end(); }
  });
});
