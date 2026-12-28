import { randomBytes, randomUUID } from "node:crypto";
import {
  InMemoryResearchDossierPublications, InMemoryResearchDossierStore, RESEARCH_USE_NOTICE_VERSION, sha256,
} from "@askrigor/evidence-repository";
import { saveResearchDossier } from "../apps/research-mcp/src/findings/dossier.js";
import type { DossierConflictReader } from "../apps/research-mcp/src/findings/dossier-conflict-reading.js";
import type { DossierPrivacyReader } from "../apps/research-mcp/src/findings/dossier-privacy-reading.js";
import {
  publicDossierOf, publicSizeProblems, readPublicDossier,
} from "../apps/research-mcp/src/findings/dossier-publication.js";
import {
  discoveryQueryDigest, issueResearchReceipt, plainAnswerAccountBinding, researchTargetDigest,
  type ResearchReceiptClaims, type ResearchReceiptKind,
} from "../apps/research-mcp/src/research-receipts.js";

// Invented studies and receipts. No account lookup, source retrieval, production store or public HTTP readback.
export async function runSyntheticFlow(privacyReading: DossierPrivacyReader, conflictReader: DossierConflictReader) {
  const dossiers = new InMemoryResearchDossierStore();
  const publisher = new InMemoryResearchDossierPublications({
    dossiers, project: stored => ({ ...publicDossierOf(stored) }), sizesComplete(payload) {
      const dossier = readPublicDossier(payload);
      return dossier !== undefined && publicSizeProblems(dossier).length === 0;
    },
  });
  const key = () => randomBytes(32).toString("hex");
  const secret = key();
  const question = "How does a longer practice break affect puzzle accuracy in adults?";
  const target = researchTargetDigest(question);
  const query = "practice break duration and puzzle accuracy";
  const gap = { status: "not_researched", reason: "Outside this comparison." };
  let privacyCalled = false;
  let conflictCalled = false;
  async function submit(owner: boolean) {
    const accountKey = key();
    const pmid = owner ? "990000001" : "990000002";
    const now = () => new Date(owner ? "2026-12-20T12:00:00Z" : "2026-12-20T13:00:00Z");
    const ago = (seconds: number) => new Date(now().getTime() - seconds * 1000);
    const sign = (kind: ResearchReceiptKind, claims: ResearchReceiptClaims, seconds: number) =>
      issueResearchReceipt(kind, claims, { secret, now: () => ago(seconds) });
    const claim = owner ? "Longer breaks improved puzzle accuracy compared with shorter breaks."
      : "Longer breaks reduced puzzle accuracy compared with shorter breaks.";
    const value = {
      scope: "public", names_living_people: false, question,
      topic: { key: "practice-breaks", name: "Practice breaks", other_names: [], related: [] },
      value: { saves_work: owner ? "some" : "substantial", confidence: "high", adds: ["f1"],
        quick_answer: "Breaks may improve puzzle performance.",
        reason: "Separates the randomized sample from the measured groups and identifies the exact comparator." },
      searches: [{ id: "q1", database: "pubmed", query }],
      studies: [{ id: "s1", kind: "human_trial", participants: 80, population: "Adults", identifiers: [pmid],
        comparator: "Shorter breaks", decision: "used" }],
      results: [{ id: "r1", study: "s1", outcome: "Puzzle accuracy", direction: owner ? "benefit" : "harm",
        certainty: "moderate", comparator: "Shorter breaks", group_sizes: { option: 37, comparator: 39 } }],
      findings: [{ id: "f1", claim, applies_to: "Adults", population_key: "adults", kind: owner ? "helps" : "harms",
        importance: "important", certainty: "moderate", rests_on: ["r1"], what_would_change_it: "A larger trial." }],
      coverage: { benefits: { status: "entries" }, harms: owner ? gap : { status: "entries" },
        null_results: gap, conflicts: gap, mainstream_options: gap, people_reports: gap },
      open_trails: ["Longer follow-up."],
    };
    const outcome = await saveResearchDossier(dossiers, {
      automatic: owner ? "owner" : "contributor", publicationEpoch: randomUUID(), publicationSince: ago(40).toISOString(),
      account: { accountKey, mode: "FREE_CONTRIBUTOR", noticeVersion: RESEARCH_USE_NOTICE_VERSION, findingsSave: true },
      dossier: { given: true, value }, shortLookup: false, callSavingOff: false, commentsRead: false,
      cardId: undefined, atlasReuse: [], validatedSources: 1, secret, now, versions: { askrigor: "1.0.0", build: "fixture" },
      receipts: [
        sign("plain_answer", { target, acct: plainAnswerAccountBinding(secret, accountKey), claims: ["practice"] }, 30),
        sign("literature_search", { src: "pubmed", q: discoveryQueryDigest([query]), n: 1, ret: 1, ids: [pmid], target }, 20),
        sign("pubmed_record", { pmid, abs: "1" }, 10),
      ],
      finalizationReceipt: sign("finalization", { target, answer: sha256(claim), status: "ready", validated: 1 }, 0),
      privacyReading: async (texts) => { privacyCalled = true; return privacyReading(texts); },
      publication: { publisher, conflictReader: async (request) => { conflictCalled = true; return conflictReader(request); } },
    });
    return outcome?.disposition;
  }
  const first = await submit(true);
  const second = await submit(false);
  return {
    firstSave: first?.status ?? "missing", firstPublication: first?.publication?.status ?? "missing",
    secondSave: second?.status ?? "missing", secondPublication: second?.publication?.status ?? "missing",
    importantConflictHeld: second?.publication?.status === "held" &&
      second.publication.hold_reasons?.includes("important_conflict") === true,
    privacyCalled, conflictCalled, shownCount: (await publisher.listShown({ limit: 2 })).length,
  };
}
