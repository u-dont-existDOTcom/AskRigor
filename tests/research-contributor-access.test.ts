import { createManageResearchAccessHandler, manageResearchAccessInputSchema, planBuildingLine, waitForPendingMenuChoices, withResearchMenuReading }
  from "../apps/research-mcp/src/research-contributor-access-tool.js";
import { ASKED_REQUEST, MENU_PLACEHOLDERS, ORDINARY_STEERING_WORDING, RESEARCH_MENU_SHAPE, STEER_PROGRESS, STEER_REPLAN, STEER_REGISTER, CHATGPT_PLAN_ENDING } from "../apps/research-mcp/src/research-steering.js";
import { withLaterInputs, laterInputShape } from "../apps/research-mcp/src/later-inputs.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import type { ResearchPlanner } from "../apps/research-mcp/src/research-planner.js";
import { describe, expect, it, vi } from "vitest";

import {
  deterministicUuid,
  EARLIER_RESEARCH_USE_NOTICE_VERSIONS,
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE,
  RESEARCH_USE_NOTICE_VERSION,
  DEFAULT_RESEARCH_STEERING,
  DEFAULT_ANSWER_PREFERENCES,
  ResearchAccessError,
  ResearchContributorAccessService,
  PAID_PRIVATE_MAP_ONLY,
  RESEARCH_MAP_CONSENT,
  sha256,
  researchAccountReference,
  type ContributionPrivacyBoundary,
  type LivingEvidenceContribution,
  type ResearchFrontierContribution,
} from "../packages/evidence-repository/src/index.js";

const IDENTITY_SECRET = new TextEncoder().encode(
  "synthetic-research-identity-secret-with-at-least-thirty-two-bytes",
);
const SUBJECT = "auth0|synthetic-free-user";
const NOW = "2026-09-01T01:00:00.000Z";
const PRIVACY_BOUNDARY: ContributionPrivacyBoundary = {
  rawChatPersisted: false,
  promptPersisted: false,
  accountIdentityInPayload: false,
  privateHealthNarrativePersisted: false,
  uploadContentPersisted: false,
  rawSourceContentPersisted: false,
  rawProviderResponsePersisted: false,
  communityDataPersisted: false,
};

function agreement() {
  return {
    noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    eligibleDeidentifiedResearchContributionRequired: true,
    prohibitedPrivateAndRawContentExcluded: true,
    proposalReviewAndNoAuthorityAcknowledged: true,
    paidPrivateAlternativeAcknowledged: true,
  } as const;
}

function fixture() {
  const store = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({
    store,
    identitySecret: IDENTITY_SECRET,
    now: () => NOW,
    randomUuid: () => "99999999-9999-4999-a999-999999999999",
  });
  return { store, service };
}

describe("research contributor access", () => {
  it("keeps the one-chat limit and the balanced first-menu advice together in the first check-in", async () => {
    const { service, store } = fixture();
    const key = service.accountKeyForSubject(SUBJECT);
    let dev = false;
    const handler = createManageResearchAccessHandler({ service,
      devAccountKeys: () => new Set(dev ? [researchAccountReference(key)] : []),
    });
    const { execute } = withLaterInputs("manage_research_access", manageResearchAccessInputSchema, handler);
    const call = async () => {
      const result = await execute({ action: "inspect" }, { authInfo: {
        token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject: SUBJECT },
      } });
      expect(result.structuredContent?.settings_guidance).toEqual(expect.any(String));
      return result;
    };
    const guidance = "This account uses AskRigor for free: it can run one AskRigor chat at a time. If a step is refused for too many requests, tell the person so.";
    const oldStyle = "balanced (asks questions that could redirect the research, shows the menu of next tasks when your " +
      "choices could steer the research, as they usually can unless the question is precise, and asks again when the " +
      "plan changes on the way or a later step could take more than about 10 minutes; otherwise the research goes on, " +
      "saying first how it read the question and how long it may take)";
    const newStyle = "balanced (shows the menu of next tasks and asks when a question needs your answer before research, " +
      "and asks again when the plan changes on the way or a later step could take more than about 10 minutes; otherwise " +
      "the research goes on, saying first how it read the question and how long it may take)";
    const count = (text: string, words: string) => text.split(words).length - 1;
    const measure = async (kind: "free" | "paid" | "dev") => {
      const result = await call();
      const text = result.content.map(block => block.type === "text" ? block.text : "").join(" ");
      const settings = String(result.structuredContent?.settings_guidance);
      expect(result.isError).not.toBe(true);
      expect(count(text, guidance)).toBe(kind === "free" ? 1 : 0);
      expect(count(settings, guidance)).toBe(kind === "free" ? 1 : 0);
      expect(count(text, newStyle)).toBe(1);
      expect(text).not.toContain(oldStyle);
      expect(result.structuredContent?.steering).toMatchObject({ style: "balanced" });
      // Parent source diff: the sole inspect-output change from accepted 813 is STYLE_WORDS.balanced;
      // from pre-merge 830 it is the free guidance in text and settings. Reverse those exact substitutions
      // in this synthetic callback result (not an independently executed parent). Both text and wire JSON.
      const wire = JSON.stringify(result);
      const base813 = wire.replace(newStyle, oldStyle);
      const base830 = wire.replaceAll(" " + guidance, "");
      const text830 = text.replace(" " + guidance, "");
      const bytes = (s: string) => Buffer.byteLength(s, "utf8");
      console.log("W155_CHECKIN " + JSON.stringify({ kind,
        accepted813: { text: bytes(text.replace(newStyle, oldStyle)), wire: bytes(base813) },
        preMerge830: { text: bytes(text830), wire: bytes(base830) },
        joined: { text: bytes(text), wire: bytes(wire) } }));
      expect(clientResultBytes(result)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    };
    expect(JSON.stringify(await call())).not.toContain(guidance);
    await service.acceptFreeContributor(SUBJECT, agreement());
    await measure("free");
    dev = true;
    await measure("dev");
    dev = false;
    store.grantPrivateEntitlement({
      entitlementId: "88888888-8888-4888-a888-888888888888", accountKey: key, status: "ACTIVE",
      source: "OWNER_GRANTED", externalReferenceSha256: null, grantedAt: "2026-08-31T00:00:00.000Z",
      expiresAt: "2026-09-02T00:00:00.000Z", revokedAt: null,
    });
    await service.activatePaidPrivate(SUBJECT);
    await measure("paid");
  });

  it("reads an account by the key derived from its subject, as the Atlas account page does", async () => {
    const { store, service } = fixture();
    const accountKey = service.accountKeyForSubject(SUBJECT);
    await expect(service.inspectByAccountKey(accountKey)).resolves.toEqual(await service.inspect(SUBJECT));
    await service.acceptFreeContributor(SUBJECT, agreement());
    await service.setDetailedLessonReports(SUBJECT, true);
    await expect(service.inspectByAccountKey(accountKey)).resolves.toEqual(await service.inspect(SUBJECT));
    await expect(service.activeAccountByKey(accountKey)).resolves.toEqual(await service.activeAccount(SUBJECT));
    await expect(service.activeAccountByKey(accountKey)).resolves.toMatchObject({
      mode: "FREE_CONTRIBUTOR", detailedLessonReports: true, noticeVersion: RESEARCH_USE_NOTICE_VERSION,
    });
    // Only a key AskRigor derives is read: never a subject, nor a key in another form.
    for (const refused of [SUBJECT, accountKey.toUpperCase(), accountKey.slice(1), `${accountKey} `]) {
      await expect(service.inspectByAccountKey(refused)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
      await expect(service.activeAccountByKey(refused)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    }
    expect(store.allAccounts()).toHaveLength(1);
  });

  it("publishes the exact choice before enrollment and stores only a keyed identity", async () => {
    const { store, service } = fixture();

    await expect(service.inspect(SUBJECT)).resolves.toMatchObject({
      status: "UNENROLLED",
      mode: null,
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      notice: RESEARCH_USE_NOTICE,
      paidCheckoutAvailable: false,
    });
    const active = await service.acceptFreeContributor(SUBJECT, agreement());
    expect(active).toMatchObject({
      status: "ACTIVE",
      mode: "FREE_CONTRIBUTOR",
      contributionRequired: true,
      paidCheckoutAvailable: false,
    });

    const records = store.allAccounts();
    expect(records).toHaveLength(1);
    expect(records[0]!.accountKey).toMatch(/^[a-f0-9]{64}$/u);
    expect(JSON.stringify(records)).not.toContain(SUBJECT);
    expect(records[0]!.agreement).toEqual(agreement());
  });

  it("rejects ambiguous or incomplete free-contributor agreement", async () => {
    const { store, service } = fixture();

    await expect(service.acceptFreeContributor(SUBJECT, {
      ...agreement(),
      eligibleDeidentifiedResearchContributionRequired: false,
    })).rejects.toThrow();
    expect(store.allAccounts()).toHaveLength(0);
  });

  it("preserves a partial formal frontier as a pending, non-authoritative proposal", async () => {
    const { store, service } = fixture();
    await service.acceptFreeContributor(SUBJECT, agreement());
    const payload = partialFrontier();

    const inserted = await service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload,
    });
    expect(inserted.status).toBe("inserted");
    expect(inserted.record).toMatchObject({
      proposalKind: "RESEARCH_FRONTIER",
      partial: true,
      status: "PENDING_REVIEW",
    });
    expect(store.allProposals()).toHaveLength(1);
    expect(JSON.stringify(store.allProposals()[0]!.payload)).not.toContain(SUBJECT);

    const replay = await service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload,
    });
    expect(replay.status).toBe("idempotent_replay");
    expect(replay.record.proposalId).toBe(inserted.record.proposalId);
    expect(store.allProposals()).toHaveLength(1);
  });

  it("accepts complete source-bound analysis but rejects topic-only and community analysis", async () => {
    const { store, service } = fixture();
    await service.acceptFreeContributor(SUBJECT, agreement());
    const sourceAnalysis = completeSourceAnalysis();

    const inserted = await service.submitProposal(SUBJECT, {
      proposalKind: "SOURCE_ANALYSIS",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: sourceAnalysis,
    });
    expect(inserted.record.partial).toBe(false);
    expect(inserted.record.status).toBe("PENDING_REVIEW");

    const topicOnly = structuredClone(sourceAnalysis);
    topicOnly.source = null;
    topicOnly.analysis.analysisKind = "topic_synthesis";
    await expect(service.submitProposal(SUBJECT, {
      proposalKind: "SOURCE_ANALYSIS",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: topicOnly,
    })).rejects.toMatchObject({ code: "CONTRIBUTION_PRIVACY_REJECTED" });

    const community = completeSourceAnalysis();
    community.source!.identifiers = [{
      scheme: "url",
      value: "https://www.youtube.com/watch?v=synthetic",
    }];
    await expect(service.submitProposal(SUBJECT, {
      proposalKind: "SOURCE_ANALYSIS",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: community,
    })).rejects.toMatchObject({ code: "CONTRIBUTION_PRIVACY_REJECTED" });

    expect(store.allProposals()).toHaveLength(1);
  });

  it.each(["RESEARCH_FRONTIER", "SOURCE_ANALYSIS"] as const)(
    "rejects sandbox identifier values in %s before persistence, regardless of scheme case or identifier label",
    async (proposalKind) => {
      const { store, service } = fixture();
      await service.acceptFreeContributor(SUBJECT, agreement());
      for (const value of ["sandbox:/mnt/data/report.json", "SaNdBoX:/mnt/data/report.json", "SANDBOX:report.json"]) {
        for (const scheme of ["url", "other"] as const) {
          const submission = service.submitProposal(SUBJECT, {
            proposalKind,
            privacyBoundary: PRIVACY_BOUNDARY,
            payload: contributionWithIdentifier(proposalKind, scheme, value),
          });
          await expect(submission).rejects.toBeInstanceOf(ResearchAccessError);
          // Owner question 127: the rejection names the rule and the exact identifier, never the link.
          await expect(submission).rejects.toMatchObject({
            name: "Error",
            code: "CONTRIBUTION_PRIVACY_REJECTED",
            total: 1,
            problems: [{
              path: proposalKind === "SOURCE_ANALYSIS"
                ? "payload.source.identifiers[1].value"
                : "payload.frontier.candidateVersions[0].identifiers[1].value",
              rule: "sandbox_locator",
              expected: expect.stringContaining("a sandbox: link points into another session and can never be opened"),
            }],
          });
          const rejection = await submission.catch((error: unknown) => error);
          expect(`${(rejection as Error).message}${JSON.stringify(rejection)}`).not.toContain(value.slice(8));
        }
      }
      expect(store.allProposals()).toHaveLength(0);
    },
  );

  it.each(["RESEARCH_FRONTIER", "SOURCE_ANALYSIS"] as const)(
    "accepts an ordinary HTTPS identifier in %s, even when sandbox: appears later in the URL",
    async (proposalKind) => {
      const { store, service } = fixture();
      await service.acceptFreeContributor(SUBJECT, agreement());
      await expect(service.submitProposal(SUBJECT, {
        proposalKind,
        privacyBoundary: PRIVACY_BOUNDARY,
        payload: contributionWithIdentifier(proposalKind, "url", "https://example.org/study/sandbox:report.json"),
      })).resolves.toMatchObject({ status: "inserted", record: { status: "PENDING_REVIEW", proposalKind } });
      expect(store.allProposals()).toHaveLength(1);
    },
  );

  it("rejects prohibited keys and obvious contact details before persistence", async () => {
    const { store, service } = fixture();
    await service.acceptFreeContributor(SUBJECT, agreement());

    const prohibited = partialFrontier() as unknown as Record<string, unknown>;
    prohibited.rawChat = "private conversation";
    const rejection = await service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: prohibited,
    }).catch((error: unknown) => error);
    // Owner question 127: every problem, the prohibited key first; the key and its value are not repeated.
    expect(rejection).toMatchObject({
      code: "CONTRIBUTION_PRIVACY_REJECTED",
      problems: [
        { path: "payload.*", rule: "prohibited_key" },
        { path: "payload", rule: "unknown_keys" },
      ],
    });
    expect(`${(rejection as Error).message}${JSON.stringify(rejection)}`).not.toMatch(/rawChat|private conversation/u);

    const contact = partialFrontier();
    contact.question.normalizedQuestion =
      "Please identify records for private.person@example.com";
    await expect(service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: contact,
    })).rejects.toMatchObject({ code: "CONTRIBUTION_PRIVACY_REJECTED" });
    expect(store.allProposals()).toHaveLength(0);
  });

  it("classifies only active paid mode with a live stored entitlement, without writing the account", async () => {
    const store = new InMemoryResearchContributorAccessStore();
    let now = NOW;
    const service = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET, now: () => now });
    const key = service.accountKeyForSubject(SUBJECT);
    expect(await service.hasActivePaidPrivateAccess(key)).toBe(false);
    store.grantPrivateEntitlement({
      entitlementId: "88888888-8888-4888-a888-888888888888", accountKey: key, status: "ACTIVE",
      source: "OWNER_GRANTED", externalReferenceSha256: null, grantedAt: "2026-08-31T00:00:00.000Z",
      expiresAt: "2026-09-02T00:00:00.000Z", revokedAt: null,
    });
    expect(await service.hasActivePaidPrivateAccess(key)).toBe(false);
    await service.activatePaidPrivate(SUBJECT);
    const before = await store.getAccount(key);
    expect(await service.hasActivePaidPrivateAccess(key)).toBe(true);
    now = "2026-09-02T00:00:00.000Z";
    expect(await service.hasActivePaidPrivateAccess(key)).toBe(false);
    expect(await store.getAccount(key)).toEqual(before);
  });

  it("fails paid-private mode closed without an entitlement and never contributes with one", async () => {
    const { store, service } = fixture();
    await expect(service.activatePaidPrivate(SUBJECT)).rejects.toMatchObject({
      code: "PAID_PRIVATE_ENTITLEMENT_REQUIRED",
    });

    const accountKey = service.accountKeyForSubject(SUBJECT);
    store.grantPrivateEntitlement({
      entitlementId: "88888888-8888-4888-a888-888888888888",
      accountKey,
      status: "ACTIVE",
      source: "OWNER_GRANTED",
      externalReferenceSha256: null,
      grantedAt: "2026-08-31T00:00:00.000Z",
      expiresAt: "2026-09-02T00:00:00.000Z",
      revokedAt: null,
    });
    const active = await service.activatePaidPrivate(SUBJECT);
    expect(active).toMatchObject({
      status: "ACTIVE",
      mode: "PAID_PRIVATE",
      contributionRequired: false,
      privateEntitlementRequired: true,
      paidCheckoutAvailable: false,
    });
    await expect(service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: partialFrontier(),
    })).rejects.toMatchObject({ code: "PAID_PRIVATE_DOES_NOT_CONTRIBUTE", message: PAID_PRIVATE_MAP_ONLY });
    expect(store.allProposals()).toHaveLength(0);

    // Owner answer 143a: only this research's map, with the user's yes and the receipt of the check that offered it,
    // which the caller checked; the consent alone, or a receipt the caller did not check, files nothing.
    const receipt = "rr1~finalization~map=offered~1~synthetic";
    const consented = {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: partialFrontier(),
      userConsent: RESEARCH_MAP_CONSENT,
      finalizationReceipt: receipt,
    };
    await expect(service.submitProposal(SUBJECT, consented)).rejects.toMatchObject({
      code: "PAID_PRIVATE_DOES_NOT_CONTRIBUTE",
    });
    await expect(service.submitProposal(SUBJECT, consented, {
      paidPrivateConsent: { receiptSha256: sha256("another receipt") },
    })).rejects.toMatchObject({ code: "PAID_PRIVATE_DOES_NOT_CONTRIBUTE" });
    // A paid private account files a map, never an analysis or a topic link, even with a checked consent.
    await expect(service.submitProposal(SUBJECT, { ...consented, proposalKind: "SOURCE_ANALYSIS" }, {
      paidPrivateConsent: { receiptSha256: sha256(receipt) },
    })).rejects.toMatchObject({ code: "PAID_PRIVATE_DOES_NOT_CONTRIBUTE" });
    expect(store.allProposals()).toHaveLength(0);
    const filed = await service.submitProposal(SUBJECT, consented, {
      paidPrivateConsent: { receiptSha256: sha256(receipt) },
    });
    expect(filed.status).toBe("inserted");
    expect(filed.record.consentReceiptSha256).toBe(sha256(receipt));
    expect(store.allProposals()).toHaveLength(1);
  });

  // Owner answer 307b (15 November 2026): word for word as the owner chose it, the second sentence now ends "never
  // YouTube comments." and a new sentence follows it, "A card may link a video that a person named." (a YouTube video
  // the asker, someone reporting what worked for them, or AskRigor's owner named; videos AskRigor itself finds through
  // YouTube's search stay out, and cards still hold no YouTube comments). All other sentences stay as in v5 (owner
  // answer 253a), and every earlier account accepts v6 before free research.
  it("pins the seventh free contributor notice, word for word, after the six earlier versions", () => {
    expect(RESEARCH_USE_NOTICE_VERSION).toBe("free-contributor-v7-2026-12-27");
    expect(EARLIER_RESEARCH_USE_NOTICE_VERSIONS).toEqual([
      "free-contributor-v1-2026-09-01",
      "free-contributor-v2-2026-09-30",
      "free-contributor-v3-2026-10-22",
      "free-contributor-v4-2026-10-25",
      "free-contributor-v5-2026-11-05",
      "free-contributor-v6-2026-11-15",
    ]);
    expect(RESEARCH_USE_NOTICE).toBe([
      "Free AskRigor use is reciprocal: what AskRigor learns from your research is saved for its research library.",
      "That includes deidentified structured research progress and, for each finished research answer whose " +
        "findings would help other people, a findings card: the question in general terms, the main findings and " +
        "how certain they are, the public studies behind them, and what public online communities reported, " +
        "summarized without their posts or names: the communities, counts of what people reported, and links to the " +
        "forum threads AskRigor read, never YouTube comments.",
      "A card may link a video that a person named.",
      "AskRigor never saves raw chat, prompts, identity or contact details, private health narratives, uploads, or " +
        "raw source or provider bodies.",
      "Saved research is reviewed and does not become evidence, conclusions, or scientific authority merely because " +
        "it was saved or repeated.",
      "Your findings cards are published in AskRigor's public Atlas as soon as they are saved, written without you and marked \"Not checked by supervisors yet\" until AskRigor's owner has reviewed them, and people who sign in can vote and comment on them.",
      "If you ask to delete a findings card, the card and everything in the card system that ties it to you are removed, and it leaves the Atlas unless AskRigor's owner has already accepted its findings; no reason is needed. If your account holds saved research or a full call log, copies can stay there until you delete them or they expire; the Privacy page says how.",
      "An accepted finding stays while it is valid: it is corrected or taken down when someone shows it is wrong, " +
        "and rewritten or removed if it could identify anyone.",
      "Paid private access saves research findings or lesson feedback only when you accept saving them for that " +
        "answer, and requires an active verified entitlement.",
    ].join(" "));
  });

  it.each(EARLIER_RESEARCH_USE_NOTICE_VERSIONS.slice(0, -1))("asks a free account that accepted %s to accept the current notice", async (earlier) => {
    const { store, service } = fixture();
    await service.acceptFreeContributor(SUBJECT, agreement());
    const [account] = store.allAccounts();
    await store.saveAccount({ ...account!, noticeVersion: earlier, agreement: { ...agreement(), noticeVersion: earlier } });

    await expect(service.inspect(SUBJECT)).resolves.toMatchObject({
      status: "UNENROLLED",
      mode: null,
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      notice: RESEARCH_USE_NOTICE,
    });
    await expect(service.requireActive(SUBJECT)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REQUIRED" });
    await expect(service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: partialFrontier(),
    })).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REQUIRED" });
    // Only the current notice can be accepted.
    await expect(service.acceptFreeContributor(SUBJECT, { ...agreement(), noticeVersion: earlier })).rejects.toThrow();

    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.requireActive(SUBJECT)).resolves.toBe("FREE_CONTRIBUTOR");
    expect(store.allAccounts()[0]).toMatchObject({ noticeVersion: RESEARCH_USE_NOTICE_VERSION });
  });

  it("blocks all later use after revocation", async () => {
    const { store, service } = fixture();
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.requireActive(SUBJECT)).resolves.toBe("FREE_CONTRIBUTOR");
    await service.submitProposal(SUBJECT, {
      proposalKind: "RESEARCH_FRONTIER",
      privacyBoundary: PRIVACY_BOUNDARY,
      payload: partialFrontier(),
    });

    const revoked = await service.revoke(SUBJECT);
    expect(revoked.status).toBe("REVOKED");
    expect(store.allProposals()).toMatchObject([{
      status: "WITHDRAWN",
      reviewReason: "contributor_access_revoked",
    }]);
    await expect(service.requireActive(SUBJECT)).rejects.toMatchObject({
      code: "RESEARCH_ACCESS_REVOKED",
    });
  });

  // Owner answer 140b (2026-10-20): the plain-answer note is a stored choice, on by default.
  it("stores the plain-answer note setting, on by default, which saving or revoking the account leaves as it is", async () => {
    const { store, service } = fixture();
    await expect(service.setPlainAnswerNote(SUBJECT, false)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REQUIRED" });
    expect(store.allAccounts()).toEqual([]);
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toEqual({
      mode: "FREE_CONTRIBUTOR", plainAnswerNote: true, detailedLessonReports: false, findingsSave: true,
      noticeVersion: RESEARCH_USE_NOTICE_VERSION, steering: DEFAULT_RESEARCH_STEERING,
    });
    await expect(service.setPlainAnswerNote(SUBJECT, false)).resolves.toBe(false);
    await expect(service.activeAccount(SUBJECT)).resolves.toEqual({
      mode: "FREE_CONTRIBUTOR", plainAnswerNote: false, detailedLessonReports: false, findingsSave: true,
      noticeVersion: RESEARCH_USE_NOTICE_VERSION, steering: DEFAULT_RESEARCH_STEERING,
    });
    // Accepting again saves the account row anew; the choice is the account's, not the agreement's.
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ plainAnswerNote: false });
    await service.revoke(SUBJECT);
    await expect(service.setPlainAnswerNote(SUBJECT, true)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REVOKED" });
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ plainAnswerNote: false });
    await service.setPlainAnswerNote(SUBJECT, true);
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ plainAnswerNote: true });
    // Only the choice is kept: no text field joins the account row (how the notice was accepted is the row's own).
    expect(Object.keys(store.allAccounts()[0]!).sort()).toEqual([
      "accountKey", "activatedAt", "agreement", "createdAt", "mode", "noticeAcceptedBy", "noticeVersion",
      "plainAnswerNote", "revokedAt", "status", "updatedAt"
    ]);
  });

  // Owner question 154 (2026-10-21): detailed lesson reports are a stored choice, off by default, that the user turns on.
  it("stores the detailed lesson reports setting, off by default, which saving or revoking the account leaves as it is", async () => {
    const { store, service } = fixture();
    await expect(service.setDetailedLessonReports(SUBJECT, true)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REQUIRED" });
    expect(store.allAccounts()).toEqual([]);
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ detailedLessonReports: false });
    await expect(service.setDetailedLessonReports(SUBJECT, true)).resolves.toBe(true);
    await expect(service.activeAccount(SUBJECT)).resolves.toEqual({
      mode: "FREE_CONTRIBUTOR", plainAnswerNote: true, detailedLessonReports: true, findingsSave: true,
      noticeVersion: RESEARCH_USE_NOTICE_VERSION, steering: DEFAULT_RESEARCH_STEERING,
    });
    // Each setting changes only itself.
    await service.setPlainAnswerNote(SUBJECT, false);
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ plainAnswerNote: false, detailedLessonReports: true });
    // Accepting again saves the account row anew; the choice is the account's, not the agreement's.
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ detailedLessonReports: true });
    await service.revoke(SUBJECT);
    await expect(service.setDetailedLessonReports(SUBJECT, false)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REVOKED" });
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ detailedLessonReports: true });
    await expect(service.setDetailedLessonReports(SUBJECT, false)).resolves.toBe(false);
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ plainAnswerNote: false, detailedLessonReports: false });
    // Only the choice is kept: no report or text field joins the account row.
    expect(Object.keys(store.allAccounts()[0]!).sort()).toEqual([
      "accountKey", "activatedAt", "agreement", "createdAt", "detailedLessonReports", "mode", "noticeAcceptedBy",
      "noticeVersion", "plainAnswerNote", "revokedAt", "status", "updatedAt"
    ]);
  });

  it("stores findings-card saving on by default, preserves it through save and revocation, and changes only itself", async () => {
    const { store, service } = fixture();
    await expect(service.setFindingsSave(SUBJECT, false)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REQUIRED" });
    expect(store.allAccounts()).toEqual([]);
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ findingsSave: true });
    await service.setPlainAnswerNote(SUBJECT, false);
    await service.setDetailedLessonReports(SUBJECT, true);
    await expect(service.setFindingsSave(SUBJECT, false)).resolves.toBe(false);
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({
      findingsSave: false, plainAnswerNote: false, detailedLessonReports: true,
    });
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ findingsSave: false });
    await service.revoke(SUBJECT);
    await expect(service.setFindingsSave(SUBJECT, true)).rejects.toMatchObject({ code: "RESEARCH_ACCESS_REVOKED" });
    await service.acceptFreeContributor(SUBJECT, agreement());
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({ findingsSave: false });
    await expect(service.setFindingsSave(SUBJECT, true)).resolves.toBe(true);
    await expect(service.activeAccount(SUBJECT)).resolves.toMatchObject({
      findingsSave: true, plainAnswerNote: false, detailedLessonReports: true,
    });
    expect(Object.keys(store.allAccounts()[0]!).sort()).toEqual([
      "accountKey", "activatedAt", "agreement", "createdAt", "detailedLessonReports", "findingsSave", "mode",
      "noticeAcceptedBy", "noticeVersion", "plainAnswerNote", "revokedAt", "status", "updatedAt",
    ]);
  });

  it("rejects identity secrets that cannot protect a stable OAuth subject", () => {
    expect(() => new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(),
      identitySecret: new Uint8Array(31),
    })).toThrow("RESEARCH_IDENTITY_SECRET_TOO_SHORT");
  });
});

function partialFrontier(): ResearchFrontierContribution {
  const base = "synthetic:contributor-frontier";
  const query = "prolactinoma spontaneous remission formal evidence";
  const laneId = deterministicUuid(`${base}:lane`);
  const passId = deterministicUuid(`${base}:pass`);
  return {
    schemaVersion: 1,
    idempotencyKey: "synthetic:contributor-frontier:partial",
    contributionId: deterministicUuid(`${base}:contribution`),
    persistenceBoundary: {
      rawSourceContentPersisted: false,
      rawProviderResponsePersisted: false,
      personalDataPersisted: false,
      communityDataPersisted: false,
    },
    run: {
      runId: deterministicUuid(`${base}:run`),
      runKind: "live_research",
      startedAt: "2026-09-01T00:00:00.000Z",
      completedAt: "2026-09-01T00:01:00.000Z",
      protocolManifests: [{
        name: "Synthetic protocol",
        version: "1",
        revisionDate: "2026-09-01",
        sha256: "1".repeat(64),
      }],
      provenanceNote: "Synthetic deidentified formal-source frontier.",
    },
    topic: {
      topicId: deterministicUuid(`${base}:topic`),
      canonicalKey: "prolactinoma.spontaneous-remission",
      label: "Prolactinoma spontaneous remission",
    },
    question: {
      questionId: deterministicUuid(`${base}:question`),
      normalizedQuestion: "What precedes spontaneous prolactinoma remission?",
      dimensions: {
        population: "People with documented prolactinoma",
        programOrExposure: "Biological or environmental transition",
        comparator: "Similar non-remission cases",
        outcome: "Treatment-free remission or regression",
        horizon: null,
        setting: null,
      },
    },
    frontier: {
      frontierId: deterministicUuid(`${base}:frontier`),
      lanes: [{
        laneId,
        canonicalKey: "pubmed.formal",
        sourceClass: "study",
        provider: "pubmed",
        label: "PubMed formal evidence",
      }],
      passes: [{
        passId,
        laneId,
        deidentifiedQuery: query,
        declaredQuerySha256: sha256(query),
        executedAt: "2026-09-01T00:00:30.000Z",
        coverageBasis: "provider_unspecified",
        requestedWindow: null,
        confirmedWindow: null,
        coverageRelation: "unscoped",
        deltaFromPassId: null,
        status: "partial",
        accessStatus: "partial",
        exhausted: false,
        retrievedCandidateCount: 0,
        screenedCandidateCount: 0,
        selectedCandidateCount: 0,
        nextCapability: "Continue the formal PubMed search.",
        blockedReasonCode: null,
        receiptSha256: sha256("synthetic partial receipt"),
        limitations: ["The corpus is partial and remains eligible for bounded review."],
      }],
      candidateVersions: [],
      trailVersions: [{
        trailId: deterministicUuid(`${base}:trail`),
        versionId: deterministicUuid(`${base}:trail-version`),
        trailKind: "unattempted_search",
        laneId,
        targetWindow: null,
        description: "Continue discovery for formal comparison cohorts.",
        rationale: "The initial pass stopped before exhaustion.",
        priority: "high",
        state: "ready",
        nextCapability: "Continue the PubMed search and screen new candidates.",
        blockedReasonCode: null,
        resolutionNote: null,
        previousVersionId: null,
      }],
    },
  };
}

function contributionWithIdentifier(
  kind: "RESEARCH_FRONTIER" | "SOURCE_ANALYSIS",
  scheme: "url" | "other",
  value: string,
): ResearchFrontierContribution | LivingEvidenceContribution {
  if (kind === "SOURCE_ANALYSIS") {
    const payload = completeSourceAnalysis();
    payload.source!.identifiers.push({ scheme, value });
    return payload;
  }
  const payload = partialFrontier();
  payload.frontier.candidateVersions.push({
    candidateId: deterministicUuid("synthetic:contributor-frontier:candidate"),
    versionId: deterministicUuid("synthetic:contributor-frontier:candidate-version"),
    observedInPassId: payload.frontier.passes[0]!.passId,
    candidateKind: "study",
    identifiers: [{ scheme: "doi", value: "10.0000/synthetic.1" }, { scheme, value }],
    displayTitle: "Synthetic formal study",
    publicationDate: null,
    decision: "deferred",
    decisionReason: "Full-text review remains open.",
    relevanceSummary: "Synthetic candidate for source-linked analysis.",
    sourceFamilyId: null,
    previousVersionId: null,
  });
  payload.frontier.passes[0]!.retrievedCandidateCount = 1;
  payload.frontier.passes[0]!.screenedCandidateCount = 1;
  return payload;
}

function completeSourceAnalysis(): LivingEvidenceContribution {
  const content = "# Synthetic source analysis\nThe report preserves a complete performed method analysis for a formal study fixture.\n";
  return {
    schemaVersion: 1,
    idempotencyKey: "synthetic:contributor-source-analysis:complete",
    run: {
      runId: "11111111-1111-4111-a111-111111111111",
      runKind: "live_research",
      startedAt: "2026-09-01T00:00:00.000Z",
      completedAt: "2026-09-01T00:01:00.000Z",
      protocolManifests: [{
        name: "Synthetic protocol",
        version: "1",
        revisionDate: "2026-09-01",
        sha256: "2".repeat(64),
      }],
      provenanceNote: "Synthetic formal study analysis.",
    },
    topic: {
      topicId: "22222222-2222-4222-a222-222222222222",
      canonicalKey: "prolactinoma.synthetic-study",
      label: "Synthetic prolactinoma study",
    },
    source: {
      familyId: "33333333-3333-4333-a333-333333333333",
      versionId: "44444444-4444-4444-a444-444444444444",
      sourceKind: "study",
      identityHash: "3".repeat(64),
      displayTitle: "Synthetic formal prolactinoma study",
      identifiers: [{ scheme: "doi", value: "10.0000/synthetic.1" }],
      sourceContentSha256: "4".repeat(64),
      accessStatus: "complete",
      retrievedAt: "2026-09-01T00:00:10.000Z",
      sourceLocator: "Synthetic full-text fixture",
      rawContentPersisted: false,
    },
    analysis: {
      analysisId: "55555555-5555-4555-a555-555555555555",
      versionId: "66666666-6666-4666-a666-666666666666",
      analysisKind: "study_method_audit",
      relationship: "initial",
      previousVersionId: null,
      captureStatus: "complete_performed_analysis",
      authoredAt: "2026-09-01T00:01:00.000Z",
      coverageStatement: "Complete synthetic performed analysis.",
      declaredWholeTextSha256: sha256(content),
      sections: [{
        ordinal: 0,
        sectionKey: "000-synthetic-source-analysis",
        title: "Synthetic source analysis",
        content,
      }],
      domains: [],
      claimCapabilities: [],
      futureAnalysisItems: [],
    },
    receipts: [],
  };
}

// Part A: use the real runtime handler with local fakes; no provider or network calls.
describe("the first line and menu outline (22 Nov 2026)", () => {
  const plain = { researchTarget: "Whether the proposed method works", text: "It may work.", claims: ["It may work."] };
  async function accessTool(mode: "ordinary" | "planned" | "failed" | "paused" | "aside" = "ordinary", accepted = true) {
    const { service } = fixture();
    if (accepted) await service.acceptFreeContributor(SUBJECT, agreement());
    const task = { task: "Read the original study", kind: "full_text" as const, could_change: "conclusion" as const };
    const planner: ResearchPlanner = {
      enabled: true, dailyCapUsd: 1,
      ...(mode === "paused" ? { pausedUntil: () => Date.now() + 60_000 } : {}),
      plan: async () => ({ planning: mode === "failed" ? { status: "skipped", reason: "error" } :
        { status: "planned", plan: { about: "The method and its nearest alternative.", steering_choice: "none",
          tasks: [task], searches: 1, lane: mode === "aside" ? "aside" : "research", goOn: false } },
      cached: false, costUsd: 0, milliseconds: 1 }),
    };
    const handler = createManageResearchAccessHandler({ service,
      plainAnswer: { sign: () => "rr1~synthetic-plain-answer-receipt" },
      researchPlanner: () => mode === "ordinary" ? undefined : planner,
      devAccountKeys: () => new Set(mode === "ordinary" ? [] : [researchAccountReference(service.accountKeyForSubject(SUBJECT))]),
    });
    const { execute } = withLaterInputs("manage_research_access", manageResearchAccessInputSchema, handler);
    const call = (input: Record<string, unknown>, chatGpt = false) => execute(input, {
      ...(chatGpt ? { _meta: { "openai/test": true } } : {}),
      authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject: SUBJECT } },
    });
    return { call, service };
  }
  const words = (result: Awaited<ReturnType<Awaited<ReturnType<typeof accessTool>>["call"]>>) =>
    result.content.map(block => block.type === "text" ? block.text : "").join("\n");
  it("keeps both first-line instructions verbatim", () => {
    expect(planBuildingLine(true)).toBe("If this inspect starts research on a question of theirs, then before your next call, tell the person in one line, in their language: you are building the research plan, about a minute; then you will show it and say whether you are waiting for their choice or starting, and how they can change it.");
    expect(planBuildingLine(false)).toBe("If this inspect starts research on a question of theirs, then before your next call, tell the person in one line, in their language: you are taking a first look to build the research plan, a few minutes; then you will show it and say whether you are waiting for their choice or starting, and how they can change it.");
  });
  it.each(["ordinary", "planned", "paused"] as const)("appends the correct first line on %s", async mode => {
    const { call } = await accessTool(mode);
    const result = await call({ action: "inspect" });
    const line = planBuildingLine(mode === "planned");
    expect(words(result)).toContain(line);
    expect(result.structuredContent?.next_step).toContain(line);
    if (mode === "planned") expect(result.structuredContent?.next_step).toBe(`${ASKED_REQUEST} ${line}`);
  });
  it.each(["ordinary", "planned"] as const)("omits the first line for ChatGPT and before consent on %s", async mode => {
    const active = await accessTool(mode);
    const chat = await active.call({ action: "inspect" }, true);
    expect(words(chat)).not.toContain("If this inspect starts research on a question of theirs, then before your next call, tell the person in one line");
    expect(chat.structuredContent?.next_step ?? "").not.toContain(planBuildingLine(mode === "planned"));
    const inactive = await accessTool(mode, false);
    const held = await inactive.call({ action: "inspect" });
    expect(words(held)).not.toContain("If this inspect starts research on a question of theirs, then before your next call, tell the person in one line");
    expect(held.structuredContent?.next_step).toContain("notice");
  });
  it.each(["ordinary", "failed", "paused"] as const)("hands over an outline without a plan on %s", async mode => {
    const { call } = await accessTool(mode);
    const result = await call({ action: "register_plain_answer", plainAnswer: plain });
    expect(result.isError, words(result)).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ menu_outline: { researchMenu: {
      research_target: plain.researchTarget, plain_answer_receipt: "rr1~synthetic-plain-answer-receipt",
      tasks: [{ task: MENU_PLACEHOLDERS.task, kind: MENU_PLACEHOLDERS.kind, could_change: MENU_PLACEHOLDERS.could_change }],
    } } });
    const outline = result.structuredContent?.menu_outline as { researchMenu: Record<string, unknown> };
    if (mode === "ordinary") {
      const wording = String(outline.researchMenu.steering_could_help).slice(1, -1);
      expect(wording).toBe("true only for one question in their language in steering_choice: " +
        "a fact only they can give, needed to decide on one person or thing " +
        "(unless every likely value has the same safe answer), or different meanings of their words, not sides, " +
        "uses, forms, doses or routes of one thing: searches did not settle which, none is clearly likeliest, " +
        "one answer cannot serve them. Else false; say your reading in the answer; give each serious-risk " +
        "reading or situation a task of its own that could change the conclusion");
      expect(Buffer.byteLength(wording)).toBeLessThanOrEqual(505);
      expect(RESEARCH_MENU_SHAPE).toContain(`steering_could_help, ${ORDINARY_STEERING_WORDING}; and tasks,`);
      expect(outline.researchMenu).not.toHaveProperty("steering_choice");
    } else {
      expect(outline.researchMenu).not.toHaveProperty("steering_choice");
      expect(JSON.stringify(outline)).not.toContain("steering_choice");
    }
    expect(result.structuredContent?.next_step).toContain("Fill in menu_outline for your plan_research call.");
    expect(words(result)).toContain("Fill in menu_outline for your plan_research call.");
    expect(clientResultBytes(result)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
  });
  it.each(["planned", "aside"] as const)("has no outline when AskRigor hands over %s", async mode => {
    const { call } = await accessTool(mode);
    const result = await call({ action: "register_plain_answer", plainAnswer: plain,
      later_inputs: { asked: "Is this method useful?" } });
    expect(result.isError, words(result)).not.toBe(true);
    expect(result.structuredContent).toHaveProperty("research_plan");
    expect(result.structuredContent).not.toHaveProperty("menu_outline");
    expect(words(result)).not.toContain("Fill in menu_outline");
  });
  it("says when a failed plan needs more time, except on ChatGPT", async () => {
    const { call } = await accessTool("failed");
    const line = "Tell the person in one line that the plan will take a few minutes more: you are taking a first look yourself.";
    for (const chat of [false, true]) {
      const result = await call({ action: "register_plain_answer", plainAnswer: plain }, chat);
      expect(words(result).includes(line)).toBe(!chat);
      expect(String(result.structuredContent?.next_step).includes(line)).toBe(!chat);
    }
  });
  it("routes the plan text and structured instructions using this call's ChatGPT signal", async () => {
    const { call } = await accessTool();
    const menu = { research_target: plain.researchTarget, steering_choice: "none",
      tasks: [{ task: "Read the original study", kind: "full_text", could_change: "conclusion" }] };
    for (const chat of [false, true]) {
      const result = await call({ action: "plan_research", later_inputs: { researchMenu: menu } }, chat);
      expect(result.isError, words(result)).not.toBe(true);
      for (const text of [words(result), String(result.structuredContent?.next_step)]) {
        expect(text.includes(CHATGPT_PLAN_ENDING)).toBe(chat);
        expect(text.includes("Before your first research call, show the person")).toBe(!chat);
        expect(text).toContain(STEER_REPLAN);
        expect(text).toContain(STEER_REGISTER);
      }
      if (chat) expect(words(result)).not.toContain("show the menu as what you are doing");
    }
  });
  it("W194: strips the registration's later_inputs.research_id from the recorded plan_research input shape", async () => {
    const { call } = await accessTool();
    const researchMenu = { research_target: plain.researchTarget, steering_choice: "none",
      tasks: [{ task: "Read the original study", kind: "full_text", could_change: "conclusion" }] };
    // Same location and form as call 7 of the acceptance run; the private signed value must not be copied.
    const research_id = "ar-r1." + "a".repeat(64) + "." + "b".repeat(43);
    const response = await call({ action: "plan_research", later_inputs: { researchMenu, research_id } });
    expect(response.isError).not.toBe(true);
    expect(response.structuredContent).toMatchObject({ ok: true, researchMenu: { tasks: [{ task: "Read the original study" }] } });
    expect(words(response)).not.toContain("ignored later_inputs.research_id");
    expect(JSON.stringify(response)).not.toContain(research_id);
  });

  it.each(["balanced", "autonomous", "guided"] as const)("takes a steer through runtime parsing on %s without learning a menu choice", async style => {
    const { call, service } = await accessTool("planned");
    await service.setResearchSteering(SUBJECT, { style, learnMenuChoices: true });
    const result = await call({ action: "plan_research", later_inputs: { researchMenu: {
      research_target: plain.researchTarget, steering_choice: "none", done: [1],
      person_steered: true, person_reason: "Now read the original study only.",
      allocation: [{ task: 2, minutes: 3 }], person_answered: true,
      tasks: [{ task: "Find the study", kind: "study_search", could_change: "conclusion" },
        { task: "Read the original study", kind: "full_text", could_change: "detail", person_asked: true }],
    } } });
    expect(result.isError, words(result)).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ researchMenu: { person_steered: true,
      next: "go_on", tasks: [{}, { person_asked: true }] } });
    for (const text of [words(result), String(result.structuredContent?.next_step)]) {
      expect(text).toContain(STEER_PROGRESS);
      expect(text).toContain(STEER_REPLAN);
      expect(text).toContain(STEER_REGISTER);
    }
    await waitForPendingMenuChoices(service);
    expect(await service.menuChoices(service.accountKeyForSubject(SUBJECT))).toEqual([]);
  });
  it.each(["true", true])("explains unusable steer input %j through the runtime handler", async person_steered => {
    const { call } = await accessTool();
    const result = await call({ action: "plan_research", later_inputs: { researchMenu: {
      research_target: plain.researchTarget, steering_choice: "none", done: [1], person_steered,
      person_reason: person_steered === true ? " " : "Only the original study.",
      tasks: [{ task: "Find the study", kind: "study_search", could_change: "conclusion" },
        { task: "Read the original study", kind: "full_text", could_change: "conclusion" }],
    } } });
    expect(result.isError, words(result)).not.toBe(true);
    const reason = person_steered === true ? "it goes with the person's words, word for word, in person_reason." : "it must be boolean true.";
    expect(result.structuredContent).toMatchObject({ researchMenu: { next: "ask", person_steered_invalid: true },
      problems: [`later_inputs.researchMenu.person_steered: not used; ${reason}`] });
    for (const text of [words(result), String(result.structuredContent?.next_step)]) {
      expect(text).toContain(`later_inputs.researchMenu.person_steered: not used; ${reason}`);
      expect(text).toContain("Before I go on, I need your choice on the plan; your last message didn't reach me as a change.");
      expect(text).not.toContain("The plan changed with what I found");
    }
  });
  it.each([
    [false, false], [null, false], [undefined, false],
    [false, true], [null, true], [undefined, true],
  ])("keeps no-steer input %j silent through runtime parsing, re-plan=%j", async (person_steered, replanned) => {
    const { call } = await accessTool();
    const result = await call({ action: "plan_research", later_inputs: { researchMenu: {
      research_target: plain.researchTarget, steering_choice: "Which outcome matters most to you?",
      ...(replanned ? { done: [1] } : {}),
      ...(person_steered === undefined ? {} : { person_steered }),
      tasks: [{ task: "Find the study", kind: "study_search", could_change: "conclusion" },
        { task: "Read the original study", kind: "full_text", could_change: "conclusion" }],
    } } });
    expect(result.isError, words(result)).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ researchMenu: { next: "ask" } });
    expect(result.structuredContent).not.toHaveProperty("problems");
    expect(result.structuredContent).not.toHaveProperty("researchMenu.person_steered_problem");
    expect(result.structuredContent).not.toHaveProperty("researchMenu.person_steered_invalid");
    for (const text of [words(result), String(result.structuredContent?.next_step)]) {
      expect(text).not.toContain("person_steered: not used");
      expect(text).not.toContain("your last message didn't reach me as a change");
    }
  });
  it("keeps an unusable-steer diagnostic when a dev menu needs its steering judgment corrected", async () => {
    const { call } = await accessTool("planned");
    for (const steering_choice of [undefined, "none_needed"]) {
      const result = await call({ action: "plan_research", later_inputs: { researchMenu: {
        research_target: plain.researchTarget, person_steered: "true", person_reason: "Only the original study.",
        ...(steering_choice === undefined ? {} : { steering_choice }),
        tasks: [{ task: "Read the original study", kind: "full_text", could_change: "conclusion" }],
      } } });
      expect(result.isError).toBe(true);
      expect(result.structuredContent).not.toHaveProperty("researchMenu");
      expect(result.structuredContent).not.toHaveProperty("next_step");
      expect(result.structuredContent?.problems).toContain("later_inputs.researchMenu.person_steered: not used; it must be boolean true.");
      expect(words(result)).toContain("later_inputs.researchMenu.person_steered: not used; it must be boolean true.");
    }
  });
  it("keeps a ChatGPT steer display in the answer ending through the runtime handler", async () => {
    const { call } = await accessTool();
    const result = await call({ action: "plan_research", later_inputs: { researchMenu: {
      research_target: plain.researchTarget, steering_choice: "none", done: [1], person_steered: true,
      person_reason: "Read the original study only.",
      tasks: [{ task: "Find the study", kind: "study_search", could_change: "conclusion" },
        { task: "Read the original study", kind: "full_text", could_change: "conclusion", person_asked: true }],
    } } }, true);
    expect(result.isError, words(result)).not.toBe(true);
    for (const text of [words(result), String(result.structuredContent?.next_step)]) {
      expect(text).not.toContain("Show the person now");
      expect(text).toContain("What I did: [each task done, one line]. Not done: [the open tasks, numbered, with their minutes].");
      expect(text).toContain("In What I did, give what each finished task found; then say what changed because of their message;");
    }
  });
  it.each([300, 301, 5000])("bounds the outline target at %i characters and keeps the result within the client limit", async length => {
    const { call } = await accessTool();
    const target = "問".repeat(length);
    const result = await call({ action: "register_plain_answer", plainAnswer: { ...plain, researchTarget: target } });
    expect(result.isError, words(result)).not.toBe(true);
    const outline = result.structuredContent?.menu_outline as { researchMenu: { research_target: string } };
    expect(outline.researchMenu.research_target).toBe(length <= 300 ? target : MENU_PLACEHOLDERS.research_target);
    expect(clientResultBytes(result)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
  });
});

describe("source-fit trial leaves the actual research menu unchanged", () => {
  async function run(enabled: boolean, correction: boolean, notice: boolean) {
    vi.stubEnv("ASKRIGOR_APIFY_SOURCE_FIT_SHADOW", enabled ? "dev" : "off");
    vi.stubEnv("ASKRIGOR_OAUTH_ALLOWED_SUBJECT", SUBJECT);
    try {
      const { service } = fixture();
      await service.acceptFreeContributor(SUBJECT, agreement());
      const toolListVersion = notice ? "1a2b3c4d5e6f7a8b" : undefined;
      const handler = createManageResearchAccessHandler({
        service, toolListVersion,
        devAccountKeys: () => new Set([researchAccountReference(service.accountKeyForSubject(SUBJECT))]),
      });
      const { execute } = withLaterInputs("manage_research_access", manageResearchAccessInputSchema, handler);
      return await withResearchMenuReading(execute, { toolListVersion })({
        action: "plan_research",
        later_inputs: { researchMenu: {
          research_target: "Is the synthetic method practical?",
          steering_choice: "none", steering_could_help: false,
          tasks: [{ task: "Read the original report", kind: "full_text", could_change: "conclusion" }],
          ...(correction ? { ignored_field: "synthetic" } : {}),
        } },
      }, { authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject: SUBJECT } } });
    } finally { vi.unstubAllEnvs(); }
  }

  it("matches switch off through the composed handler with and without corrections and tool-list notices", async () => {
    const base = await run(false, false, false);
    expect(base.structuredContent).toMatchObject({ ok: true, researchMenu: { next: "go_on" } });
    for (const correction of [false, true]) for (const notice of [false, true]) {
      const off = await run(false, correction, notice);
      expect(await run(true, correction, notice)).toEqual(off);
      expect(off.structuredContent?.source_fit_advisory).toBeUndefined();
      expect(off.content.length).toBe(base.content.length + Number(correction) + Number(notice));
    }
  });
});


describe("W109 opening preferences", () => {
  it("adds one block only for a signed-in active development account with effective choices; old result is identical", async () => {
    const {service} = fixture();
    const key = service.accountKeyForSubject(SUBJECT);
    const handler = createManageResearchAccessHandler({service});
    const extra = {authInfo:{token:"synthetic",clientId:"synthetic",scopes:["research:use"],
      expiresAt:Date.now()/1000+600,extra:{subject:SUBJECT}}};
    const call = () => handler({action:"inspect"},extra);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",key);
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
    try {
      const saved = await service.saveAnswerPreferences(key,null,{...DEFAULT_ANSWER_PREFERENCES,length:"concise",subjects:{statistics:["median","confidence-interval"]}});
      expect(JSON.stringify(await call())).not.toContain("This person's saved AskRigor answer preferences.");
      await service.acceptFreeContributor(SUBJECT,agreement());
      vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","");
      const before = await call();
      vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
      const after = await call();
      expect(after.structuredContent).toEqual(before.structuredContent);
      expect(after.content.slice(0,-1)).toEqual(before.content);
      expect(after.content.at(-1)).toMatchObject({type:"text",text:expect.stringContaining("Concise answers.")});
      expect(after.content.at(-1)).toMatchObject({type:"text",text:expect.stringContaining("Before sending, look through the answer for terms at least as hard as the unknown ones, those not listed here included: none may stand without everyday words beside it or in its place.")});
      expect(await call()).toEqual(after);
      vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","off");
      expect(JSON.stringify(await call())).toBe(JSON.stringify(before));
      vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
      const reset = await service.saveAnswerPreferences(key,saved!.revision,DEFAULT_ANSWER_PREFERENCES);
      expect(reset).not.toBeNull();
      expect(await call()).toEqual(before);
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS","");
      expect(await call()).toEqual(before);
    } finally { vi.unstubAllEnvs(); }
  });
});


describe("W109 explicit chat edits",()=>{
  it("proposes without writing, binds confirmation to account and revision, preserves subjects, refuses replay",async()=>{
    const {service}=fixture();
    const key=service.accountKeyForSubject(SUBJECT), otherSubject="auth0|synthetic-other-pref";
    const otherKey=service.accountKeyForSubject(otherSubject);
    await service.acceptFreeContributor(SUBJECT,agreement());
    await service.acceptFreeContributor(otherSubject,agreement());
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","dev");
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",key+","+otherKey);
    try {
      const initial=await service.saveAnswerPreferences(key,null,{...DEFAULT_ANSWER_PREFERENCES,subjects:{statistics:["median"]}});
      const handler=createManageResearchAccessHandler({service});
      const {execute}=withLaterInputs("manage_research_access",manageResearchAccessInputSchema,handler);
      const call=(input:Record<string,unknown>,subject=SUBJECT)=>execute(input,{authInfo:{token:"synthetic",clientId:"synthetic",
        scopes:["research:use"],expiresAt:Date.now()/1000+600,extra:{subject}}});
      const propose=async()=>{
        const res=await call({action:"prepare_answer_preferences",later_inputs:{answerPreferences:{length:"concise"}}});
        expect(res.isError).not.toBe(true);
        const content=res.content[0];
        expect(content?.type).toBe("text");
        const words=content?.type==="text"?content.text:"";
        expect(words).toContain("Nothing has been saved");
        return words.match(/"preferencesConfirmation":"([0-9a-f]{32})"/u)![1]!;
      };
      const confirm=(code:string,subject=SUBJECT)=>call({action:"confirm_answer_preferences",later_inputs:{preferencesConfirmation:code}},subject);
      const oldCode=await propose();
      expect(await service.readAnswerPreferences(key)).toEqual(initial);
      expect((await confirm(oldCode,otherSubject)).isError).toBe(true);
      const newSave=await service.saveAnswerPreferences(key,initial!.revision,{...initial!.choices,layout:"bullets"});
      expect((await confirm(oldCode)).isError).toBe(true);
      expect(await service.readAnswerPreferences(key)).toEqual(newSave);
      const code=await propose();
      expect((await confirm(code)).isError).not.toBe(true);
      expect((await service.readAnswerPreferences(key))?.choices).toEqual({...newSave!.choices,length:"concise"});
      expect((await confirm(code)).isError).toBe(true);
      expect(await service.readAnswerPreferences(otherKey)).toBeNull();
      expect((await call({action:"prepare_answer_preferences",later_inputs:{answerPreferences:{subjects:{}}}})).isError).toBe(true);
      expect((await call({action:"inspect",later_inputs:{answerPreferences:{length:"detailed"}}})).isError).toBe(true);
      expect((await call({action:"prepare_answer_preferences",answerPreferences:{length:"detailed"}})).isError).toBe(true);
    } finally {vi.unstubAllEnvs();}
  });
});

import { issueResearchReceipt, plainAnswerAccountBinding } from "../apps/research-mcp/src/research-receipts.js";
import { researchRequestProposalSchema, researchRequestDigest, requestAccountLaterInputs } from "../apps/research-mcp/src/atlas/research-request-contract.js";
import type { AtlasResearchRequestStore } from "@askrigor/evidence-repository";
it("submits and withdraws a checked research request through the real account operation", async () => {
  const { service } = fixture();
  await service.acceptFreeContributor(SUBJECT, agreement());
  const account = service.accountKeyForSubject(SUBJECT);
  const key = "a".repeat(64);
  const secret = "fixture-research-request-signing-secret-only";
  const proposal = researchRequestProposalSchema.parse({
    question:"Could a matched stimulus alter perception?",category:"methods",importance:"Distinguish two mechanisms.",
    gap:"The exact comparison was not located.",design:"Compare matched conditions.",limitations:"The searches could miss studies.",
    closest:[],humanTrial:false,registryReason:"Not a human trial.",
    searches:[{database:"pubmed",query:"matched stimulus",screened:0,returned:0,searchedOn:"2026-09-01"},
      {database:"openalex",query:"matched perception",screened:0,returned:0,searchedOn:"2026-09-01"}],checkedOn:"2026-09-01",
  });
  const finalizationReceipt = issueResearchReceipt("finalization",
    {status:"ready",rqa:plainAnswerAccountBinding(secret,account),rqd:researchRequestDigest(proposal)},{secret});
  const store:AtlasResearchRequestStore={
    hasStored:vi.fn(async()=>false),
    read:vi.fn(async()=>[]),
    write:vi.fn(async(_actor,operation)=>operation==="submit"?{ok:true,id:"RR-1001"}:{ok:true}),
  };
  const handler=createManageResearchAccessHandler({service,atlasResearchRequests:{
    enabled:true,store,secret,participantKeyFor:()=>key,publicOrigin:"https://example.test"
  }});
  const {execute}=withLaterInputs("manage_research_access",manageResearchAccessInputSchema,handler,
    {...laterInputShape("manage_research_access"),...requestAccountLaterInputs},{handler:"validates"});
  const call=(input:Record<string,unknown>)=>execute(input,{authInfo:{token:"fixture-token",clientId:"fixture-client",
    scopes:["research:use"],expiresAt:Math.floor(Date.now()/1000)+60,extra:{subject:SUBJECT}}});
  const submit={action:"submit_research_request",later_inputs:{atlasResearchRequest:{proposal,finalizationReceipt,confirmed:true}}};
  expect((await call({...submit,later_inputs:{atlasResearchRequest:{proposal,finalizationReceipt,confirmed:false}}})).isError).toBe(true);
  expect((await call({...submit,later_inputs:{atlasResearchRequest:{proposal:{...proposal,design:"Changed"},finalizationReceipt,confirmed:true}}})).isError).toBe(true);
  expect(store.write).not.toHaveBeenCalled();
  const result=await call(submit);
  expect(result.structuredContent).toMatchObject({ok:true,researchRequest:{id:"RR-1001",page:"https://example.test/atlas/research-requests/RR-1001"}});
  expect(store.write).toHaveBeenCalledWith(key,"submit",null,expect.objectContaining({proposal}));
  expect((await call({action:"withdraw_research_request",later_inputs:{researchRequestNumber:"RR-1001"}})).structuredContent)
    .toMatchObject({ok:true,researchRequest:{id:"RR-1001",page:null}});
  expect(store.write).toHaveBeenLastCalledWith(key,"withdraw","RR-1001");

  vi.mocked(store.write).mockClear();
  const readOnlyHandler=createManageResearchAccessHandler({service,atlasResearchRequests:{
    enabled:false,readOnly:true,store,secret,participantKeyFor:()=>key,publicOrigin:"https://example.test"
  }});
  const readOnly=withLaterInputs("manage_research_access",manageResearchAccessInputSchema,readOnlyHandler,
    {...laterInputShape("manage_research_access"),...requestAccountLaterInputs},{handler:"validates"});
  const readOnlyCall=(input:Record<string,unknown>)=>readOnly.execute(input,{authInfo:{token:"fixture-token",clientId:"fixture-client",
    scopes:["research:use"],expiresAt:Math.floor(Date.now()/1000)+60,extra:{subject:SUBJECT}}});
  const refused=await readOnlyCall(submit);
  expect(refused.isError).toBe(true);
  expect(refused.content).toEqual(expect.arrayContaining([expect.objectContaining({type:"text",text:expect.stringContaining("Research requests are closed. Nothing was sent.")})]));
  expect(store.write).not.toHaveBeenCalled();
  expect((await readOnlyCall({action:"withdraw_research_request",later_inputs:{researchRequestNumber:"RR-1001"}})).structuredContent)
    .toMatchObject({ok:true,researchRequest:{id:"RR-1001",page:null}});
  expect(store.write).toHaveBeenCalledTimes(1);
  expect(store.write).toHaveBeenCalledWith(key,"withdraw","RR-1001");
});

it.each(["FREE_CONTRIBUTOR","PAID_PRIVATE"] as const)("W114 measures the first ordinary inspect byte cost for %s",async mode=>{
  const run=async(enabled:boolean)=>{
    const {store,service}=fixture();
    if(mode==="FREE_CONTRIBUTOR") await service.acceptFreeContributor(SUBJECT,agreement());
    else {
      store.grantPrivateEntitlement({entitlementId:"88888888-8888-4888-a888-888888888888",
        accountKey:service.accountKeyForSubject(SUBJECT),status:"ACTIVE",source:"OWNER_GRANTED",
        externalReferenceSha256:null,grantedAt:"2026-08-31T00:00:00.000Z",expiresAt:null,revokedAt:null});
      await service.activatePaidPrivate(SUBJECT);
    }
    const write=vi.fn(async()=>({ok:true}));
    const handler=createManageResearchAccessHandler({service,atlasResearchRequests:{enabled,
      store:{read:vi.fn(async()=>[]),write},participantKeyFor:()=>"a".repeat(64),publicOrigin:"https://example.test"}});
    const result=await handler({action:"inspect"},{authInfo:{token:"fixture-token",clientId:"fixture-client",
      scopes:["research:use"],expiresAt:Math.floor(Date.now()/1000)+60,extra:{subject:SUBJECT}}});
    expect(result.structuredContent).toMatchObject({ok:true});
    expect(write).not.toHaveBeenCalled();
    return {text:result.content.reduce((sum,block)=>sum+(block.type==="text"?Buffer.byteLength(block.text,"utf8"):0),0),
      structured:Buffer.byteLength(JSON.stringify(result.structuredContent),"utf8"),total:clientResultBytes(result)};
  };
  const off=await run(false), on=await run(true);
  const delta={text:on.text-off.text,structured:on.structured-off.structured,total:on.total-off.total};
  expect(delta.total).toBe(delta.text+delta.structured);
  expect(delta.text).toBeGreaterThan(0);
  expect(delta.structured).toBeGreaterThan(0);
  console.log("W114 first inspect bytes",mode,JSON.stringify({off,on,delta}));
});

it.each(["FREE_CONTRIBUTOR","PAID_PRIVATE"] as const)("W119 combined first inspect sizes and simultaneous account isolation: %s",async mode=>{
  const {store,service}=fixture();
  const other="auth0|w119-second-synthetic-account", subjects=[SUBJECT,other];
  const keys=subjects.map(subject=>service.accountKeyForSubject(subject));
  for(const [i,subject] of subjects.entries()){
    if(mode==="FREE_CONTRIBUTOR") await service.acceptFreeContributor(subject,agreement());
    else {
      store.grantPrivateEntitlement({entitlementId:i===0?"88888888-8888-4888-a888-888888888888":"88888888-8888-4888-a888-888888888889",
        accountKey:keys[i]!,status:"ACTIVE",source:"OWNER_GRANTED",externalReferenceSha256:null,
        grantedAt:"2026-08-31T00:00:00.000Z",expiresAt:null,revokedAt:null});
      await service.activatePaidPrivate(subject);
    }
  }
  const saved=await service.saveAnswerPreferences(keys[0]!,null,{...DEFAULT_ANSWER_PREFERENCES,
    length:"concise",subjects:{statistics:["median"]}});
  expect(saved).not.toBeNull();
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",keys.join(","));
  const write=vi.fn(async()=>({ok:true}));
  const run=async(enabled:boolean)=>{
    vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES",enabled?"dev":"off");
    const handler=createManageResearchAccessHandler({service,atlasResearchRequests:{enabled,
      store:{read:vi.fn(async()=>[]),write},participantKeyFor:subject=>service.accountKeyForSubject(subject),publicOrigin:"https://example.test"}});
    const replies=await Promise.all(subjects.map(subject=>handler({action:"inspect"},
      {authInfo:{token:"fixture-token",clientId:"fixture-client",scopes:["research:use"],
        expiresAt:Math.floor(Date.now()/1000)+60,extra:{subject}}})));
    for(const r of replies) {
      expect(r.structuredContent).toMatchObject({ok:true});
      expect(JSON.stringify(r).includes("Research requests: only where completed research")).toBe(enabled);
      expect(clientResultBytes(r)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    }
    expect(JSON.stringify(replies[0]).includes("Concise answers.")).toBe(enabled);
    expect(JSON.stringify(replies[0]).includes("knows median")).toBe(enabled);
    expect(JSON.stringify(replies[1])).not.toContain("This person's saved AskRigor answer preferences.");
    expect(write).not.toHaveBeenCalled();
    const sizes=replies.map(r=>({text:r.content.reduce((sum,block)=>sum+(block.type==="text"?Buffer.byteLength(block.text,"utf8"):0),0),
      structured:Buffer.byteLength(JSON.stringify(r.structuredContent),"utf8"),total:clientResultBytes(r),wire:Buffer.byteLength(JSON.stringify(r),"utf8")}));
    return {replies,sizes};
  };
  try {
    const off=await run(false), on=await run(true);
    expect(on.replies[0]!.content.at(-1)).toMatchObject({type:"text",text:expect.stringContaining("never what is checked or what has to be said about limits, harms, money and safety.")});
    expect(await service.readAnswerPreferences(keys[0]!)).toEqual(saved);
    expect(await service.readAnswerPreferences(keys[1]!)).toBeNull();
    console.log("W119 first inspect bytes",mode,JSON.stringify({withPreferences:{off:off.sizes[0],on:on.sizes[0]},withoutPreferences:{off:off.sizes[1],on:on.sizes[1]}}));
  } finally {vi.unstubAllEnvs();}
});
