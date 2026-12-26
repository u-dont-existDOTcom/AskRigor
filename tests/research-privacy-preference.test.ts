import { describe, expect, it } from "vitest";
import {
  InMemoryResearchContributorAccessStore,
  PostgresResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService,
  type ResearchPrivacy,
} from "../packages/evidence-repository/src/index.js";

const subject = "auth0|synthetic-privacy";
const other = "auth0|synthetic-other";
const agreement = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
} as const;

function fixture() {
  const store = new InMemoryResearchContributorAccessStore();
  let now = "2026-11-20T00:00:00.000Z";
  const service = new ResearchContributorAccessService({
    store, identitySecret: new Uint8Array(32).fill(42), now: () => now,
  });
  const key = service.accountKeyForSubject(subject);
  return { store, service, key, advance: (at: string) => { now = at; } };
}

describe("account research privacy", () => {
  it("keeps three independent choices across account saves, without changing steering or another account", async () => {
    const { service, key } = fixture();
    await service.acceptFreeContributor(subject, agreement);
    await service.acceptFreeContributor(other, agreement);
    const otherKey = service.accountKeyForSubject(other);
    const steering = await service.setResearchSteering(subject, { style: "guided" });
    expect(await service.storedResearchPrivacy(key)).toBe("minimal");
    for (const [level] of [["minimal", false], ["personalized", true], ["balanced", true]] as const) {
      expect(await service.setResearchPrivacy(key, level)).toBe(true);
      await service.acceptFreeContributor(subject, agreement);
      expect(await service.storedResearchPrivacy(key)).toBe(level);
      expect((await service.activeAccount(subject)).steering).toEqual(steering);
      expect(await service.storedResearchPrivacy(otherKey)).toBe("minimal");
    }
  });

  it("refuses unknown and revoked accounts and retains minimal when the account is reactivated", async () => {
    const { service, key } = fixture();
    async function expectInactive() {
      expect(await service.storedResearchPrivacy(key)).toBeUndefined();
      expect(await service.setResearchPrivacy(key, "personalized")).toBe(false);
    }
    await expectInactive();
    await service.acceptFreeContributor(subject, agreement);
    await service.setResearchPrivacy(key, "minimal");
    expect(await service.setResearchPrivacy(key, "personalized", "balanced")).toBe(false);
    await service.revoke(subject);
    await expectInactive();
    await service.acceptFreeContributor(subject, agreement);
    expect(await service.storedResearchPrivacy(key)).toBe("minimal");
  });

  it("refuses stale forms even after returning to the same setting", async () => {
    const { service, key } = fixture();
    await service.acceptFreeContributor(subject, agreement);
    const rev = await service.privacyChoiceRevision(key);
    expect(rev).toBeDefined();
    expect(await service.setResearchPrivacy(key,"balanced","minimal",rev)).toBe(true);
    expect(await service.setResearchPrivacy(key,"minimal","balanced",await service.privacyChoiceRevision(key))).toBe(true);
    expect(await service.setResearchPrivacy(key,"personalized","minimal",rev)).toBe(false);
    const off = await service.privacyChoiceRevision(key);
    expect(await service.setConversationLearning(key,true,false,off)).toBe(true);
    expect(await service.setConversationLearning(key,false,true,await service.privacyChoiceRevision(key))).toBe(true);
    expect(await service.setConversationLearning(key,true,false,off)).toBe(false);
  });

  it("requires a current paid entitlement even when the account saved personalized", async () => {
    const { store, service, key, advance } = fixture();
    const expiresAt = "2026-11-21T00:00:00.000Z";
    store.grantPrivateEntitlement({
      entitlementId: "88888888-8888-4888-a888-888888888888", accountKey: key,
      status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null,
      grantedAt: "2026-11-19T00:00:00.000Z", expiresAt, revokedAt: null,
    });
    await service.activatePaidPrivate(subject);
    expect(await service.setResearchPrivacy(key, "personalized")).toBe(true);
    advance(expiresAt);
    await expect(service.activeAccount(subject)).rejects.toThrow();
  });

  it("never treats an invalid level, missing support or read failure as permission", async () => {
    const { store, service, key } = fixture();
    await service.acceptFreeContributor(subject, agreement);
    await service.setResearchPrivacy(key, "minimal");
    for (const invalid of ["guided", "Balanced", "balanced ", "", true, null, ["personalized"]]) {
      expect(await service.setResearchPrivacy(key, invalid as ResearchPrivacy)).toBe(false);
      expect(await service.storedResearchPrivacy(key)).toBe("minimal");
    }
    Object.assign(store, { storedResearchPrivacy: async () => "unknown" });
    expect(await service.storedResearchPrivacy(key)).toBeUndefined();
    store.storedResearchPrivacy = async () => { throw new Error("synthetic outage"); };
    Object.assign(store, { storedResearchPrivacy: undefined, setResearchPrivacy: undefined });
    expect(await service.storedResearchPrivacy(key)).toBeUndefined();
    expect(await service.setResearchPrivacy(key, "personalized")).toBe(false);
  });

  it("uses parameterized reads and updates on only the active row and never grants a missing or corrupt row", async () => {
    const { key } = fixture();
    const calls: Array<[string, unknown[]]> = [];
    let rows: Array<{ research_privacy: unknown }> = [{ research_privacy: "minimal" }];
    const pool = {
      async query(sql: string, values: unknown[]) {
        calls.push([sql.replace(/\s+/gu, " ").trim(), values]);
        return { rows, rowCount: rows.length };
      },
    };
    const store: PostgresResearchContributorAccessStore = Object.assign(
      Object.create(PostgresResearchContributorAccessStore.prototype), { schema: "living_evidence", pool, reads: pool },
    );
    expect(await store.storedResearchPrivacy(key)).toBe("minimal");
    expect(await store.setResearchPrivacy(key, "personalized")).toBe(true);
    expect(calls).toEqual([
      ["SELECT research_privacy FROM living_evidence.research_use_accounts WHERE account_key = $1 AND status = 'ACTIVE'", [key]],
      ["UPDATE living_evidence.research_use_accounts SET research_privacy = $2 WHERE account_key = $1 AND status = 'ACTIVE' AND ($3::text IS NULL OR research_privacy = $3) AND ($4::bigint IS NULL OR privacy_choice_revision = $4)",
        [key, "personalized", null, null]],
    ]);
    rows = [{ research_privacy: "unknown" }];
    expect(await store.storedResearchPrivacy(key)).toBeUndefined();
    rows = [];
    expect(await store.storedResearchPrivacy(key)).toBeUndefined();
    expect(await store.setResearchPrivacy(key, "balanced")).toBe(false);
  });
});
