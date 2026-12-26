import { readFile } from "node:fs/promises";

import { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";

import {
  InMemoryResearchContributorAccessStore,
  PostgresResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
} from "@askrigor/evidence-repository";

const agreement = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
};
const subject = "auth0|synthetic-learning";
const now = "2026-12-20T00:00:00.000Z";

function fixture() {
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({
    store, identitySecret: Buffer.alloc(32, 7), now: () => now,
  });
  return { store, service, key: service.accountKeyForSubject(subject) };
}

describe("the free account's conversation learning choice", () => {
  it.each([true, false, undefined])("records the signup choice %s apart from all other settings", async (choice) => {
    const { service, key } = fixture();
    expect(await service.conversationLearningPreference(key)).toBeUndefined();
    expect(await service.setConversationLearning(key, true)).toBe(false);
    expect(await service.acceptFreeContributorFromNotice(subject, agreement, null, true, choice)).toBe(true);
    expect(await service.conversationLearningEnabled(key)).toBe(choice === true);
    expect((await service.readSignInNotice(subject)).account?.conversationLearning).toBe(choice);
    expect(await service.failedSearchPreference(key)).toEqual({ enabled: true });
    expect(await service.setConversationLearning(key, false)).toBe(true);
    await service.acceptFreeContributor(subject, agreement);
    expect(await service.conversationLearningPreference(key)).toBe(false);
    expect(await service.setConversationLearning(key, true)).toBe(true);
    expect(await service.conversationLearningEnabled(key)).toBe(true);
    expect(await service.failedSearchPreference(key)).toEqual({ enabled: true });
  });

  it("does not infer permission from an earlier agreement, a raw subject or an invalid setting", async () => {
    const { service, key } = fixture();
    await service.acceptFreeContributor(subject, agreement);
    expect(await service.conversationLearningPreference(key)).toBe(false);
    await expect(service.setConversationLearning(subject, true)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(await service.setConversationLearning(key, "false" as never)).toBe(false);
    expect(await service.conversationLearningEnabled(key)).toBe(false);
  });

  it.each(["sign-in", "chat"] as const)("ends an earlier yes when renewing in %s, but allows an explicit account-page choice", async route => {
    const { service, key, store } = fixture();
    await service.acceptFreeContributor(subject, agreement);
    const row = (await store.getAccount(key))!;
    expect(await store.saveAccountIfUnchanged({ ...row, noticeVersion: "free-contributor-v4-2026-10-25" }, row,
      { conversationLearning: true })).toBe(true);
    const earlier = (await service.readSignInNotice(subject)).account!;
    expect(earlier.conversationLearning).toBe(true);
    expect(await service.conversationLearningEnabled(key)).toBe(false);
    if (route === "sign-in") {
      expect(await service.acceptFreeContributorFromNotice(subject, agreement, earlier, false, true)).toBe(true);
    } else await service.acceptFreeContributor(subject, agreement);
    expect((await service.readSignInNotice(subject)).account?.conversationLearning).toBe(false);
    expect(await service.conversationLearningEnabled(key)).toBe(false);
    expect(await service.setConversationLearning(key, true)).toBe(true);
    // Repeating the same accepted notice is not a renewal.
    await service.acceptFreeContributor(subject, agreement);
    expect(await service.conversationLearningEnabled(key)).toBe(true);
  });

  it("cannot overwrite a concurrent opt-out from a stale sign-in form", async () => {
    const { service, key, store } = fixture();
    await service.acceptFreeContributor(subject, agreement);
    const row = (await store.getAccount(key))!;
    await store.saveAccountIfUnchanged({ ...row, noticeVersion: "free-contributor-v4-2026-10-25" }, row, { conversationLearning: true });
    const stale = (await service.readSignInNotice(subject)).account!;
    expect(stale.conversationLearning).toBe(true);
    expect(await service.setConversationLearning(key, false)).toBe(true);
    expect(await service.acceptFreeContributorFromNotice(subject, agreement, stale, true, true)).toBe(false);
    expect((await service.readSignInNotice(subject)).account?.keepFailedSearches).toBeUndefined();
    expect((await service.readSignInNotice(subject)).account?.conversationLearning).toBe(false);
  });

  it.each(["paid", "revoked"])("clears permission when access changes to %s, including after return", async (mode) => {
    const { service, key, store } = fixture();
    await service.acceptFreeContributorFromNotice(subject, agreement, null, false, true);
    if (mode === "paid") {
      store.grantPrivateEntitlement({
        entitlementId: "fixture", accountKey: key, status: "ACTIVE", source: "OWNER_GRANTED",
        externalReferenceSha256: null, grantedAt: now, expiresAt: null, revokedAt: null,
      });
      await service.activatePaidPrivate(subject);
      const paid = (await service.readSignInNotice(subject)).account;
      expect(await service.acceptFreeContributorFromNotice(subject, agreement, paid, false, true)).toBe(false);
    } else {
      await service.revoke(subject);
    }
    expect(await service.conversationLearningPreference(key)).toBeUndefined();
    expect(await service.conversationLearningEnabled(key)).toBe(false);
    expect(await service.setConversationLearning(key, true)).toBe(false);
    await service.acceptFreeContributor(subject, agreement);
    expect(await service.conversationLearningEnabled(key)).toBe(false);
  });

  it("guards PostgreSQL inserts, renewed acceptances and later changes without changing ordinary reads", async () => {
    const { service, key, store } = fixture();
    await service.acceptFreeContributorFromNotice(subject, agreement, null, false, true);
    const row = (await store.getAccount(key))!;
    const query = vi.spyOn(Pool.prototype, "query").mockResolvedValue({ rowCount: 0, rows: [] } as never);
    const postgres = new PostgresResearchContributorAccessStore({ connectionString: "postgresql://127.0.0.1/fixture" });
    try {
      await postgres.getAccount(key);
      expect(query.mock.calls[0]![0]).not.toContain("conversation_learning");
      await postgres.getAccount(key, true);
      expect(query.mock.calls[1]![0]).toContain("conversation_learning");
      expect(await postgres.saveAccountIfUnchanged(row, null, { conversationLearning: true })).toBe(false);
      expect(query.mock.calls[2]![0]).toContain("ON CONFLICT (account_key) DO NOTHING");
      expect((query.mock.calls[2]![1] as unknown[]).at(-1)).toBe(true);
      expect(await postgres.saveAccountIfUnchanged(row, row, { conversationLearning: false })).toBe(false);
      expect(query.mock.calls[3]![0]).toContain("conversation_learning IS NOT DISTINCT FROM $16");
      expect(query.mock.calls[3]![0]).toContain("conversation_learning = $17");
      expect((query.mock.calls[3]![1] as unknown[]).slice(-3)).toEqual([null, true, false]);
      expect(await postgres.setConversationLearning(key, true)).toBe(false);
      expect(query.mock.calls[4]![0]).toContain("status = 'ACTIVE' AND mode = 'FREE_CONTRIBUTOR'");
      expect(query.mock.calls[4]![1]).toEqual([key, true, expect.arrayContaining([RESEARCH_USE_NOTICE_VERSION]), null, null]);
    } finally {
      query.mockRestore();
      await postgres.close();
    }
  });

  it("ships a nullable preference, the reset trigger and a narrow update grant", async () => {
    const migration = await readFile("packages/evidence-repository/migrations/0069_conversation_learning.sql", "utf8");
    const role = await readFile("infra/living-evidence-production/provision-research-access-role.sh", "utf8");
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS conversation_learning boolean;");
    expect(migration).toContain("BEFORE INSERT OR UPDATE OF status, mode, notice_version, conversation_learning ON research_use_accounts");
    expect(migration).toContain("NEW.conversation_learning := false");
    expect(migration).toContain("GRANT UPDATE (conversation_learning)");
    expect(role).toContain("GRANT UPDATE (conversation_learning)");
  });
});
