import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  InMemoryAtlasCanonicalStore,
  InMemoryAtlasReviewStore,
  InMemoryResearchDossierStore,
  RESEARCH_USE_NOTICE_VERSION,
  deterministicUuid,
  sha256,
  type ResearchDossierStore,
} from "@askrigor/evidence-repository";

import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { findingsCardDigest, findingsCardSchema } from "../apps/research-mcp/src/findings/card.js";
import { STUDY_FIGURE_GUIDANCE } from "../apps/research-mcp/src/findings/card-reminder.js";
import { publicDossierOf } from "../apps/research-mcp/src/findings/dossier-publication.js";
import { dossierPrivacyRule } from "../apps/research-mcp/src/findings/dossier-privacy.js";
import {
  DOSSIER_FINDING_KINDS,
  RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA,
  researchDossierFromCall,
  researchDossierDigest,
  researchDossierInputSchema,
  researchDossierLine,
  saveResearchDossier,
  type ResearchDossierSaveRequest,
} from "../apps/research-mcp/src/findings/dossier.js";
import { GitHubFindingsReview } from "../apps/research-mcp/src/findings/github-findings-review.js";
import { GitHubFindingsQueue } from "../apps/research-mcp/src/findings/github-findings.js";
import { DEFAULT_FINDINGS_REPOSITORY } from "../apps/research-mcp/src/findings/runtime.js";
import { FindingsSaveService, findingsThreadKey } from "../apps/research-mcp/src/findings/service.js";
import { AtlasSourceCheckCache } from "../apps/research-mcp/src/findings/source-checks.js";
import { forumThreadDigest } from "../apps/research-mcp/src/forum-thread-links.js";
import { createResearchContributionReviewHandler } from "../apps/research-mcp/src/research-contribution-review-tool.js";
import {
  discoveryQueryDigest,
  plainAnswerAccountBinding,
  issueResearchReceipt,
  researchTargetDigest,
} from "../apps/research-mcp/src/research-receipts.js";
import { VELMOR_CARD } from "./helpers/atlas-scenario.js";
import { FakeGitHub } from "./helpers/fake-github-findings.js";
import {
  PHONE_NUMBERS_AND_CONTACTS_AMONG_IDENTIFIERS,
  REGISTRY_NUMBER_SENTENCES,
  SOURCE_IDENTIFIER_SENTENCES,
} from "./helpers/research-identifier-texts.js";

// Codex's review of AskRigor#477 stage 1 (16 Nov 2026): one regression for each finding the memory stores and the
// dossier's own checks can show. The database's (the account lock, the retry table's rows, ARD numbers past 9999) are
// in scripts/research-contributor-access-postgres-acceptance.mts. Every study, person and identifier is invented.

const SECRET = "research-dossier-review-secret-0123456789abcdef";
const NOW = new Date("2026-11-16T16:00:00.000Z");
const TARGET_DIGEST = researchTargetDigest("Magnesium for night cramps in adults");
const ANSWER_DIGEST = createHash("sha256").update("The checked answer.", "utf8").digest("hex");
const ACCOUNT = "a".repeat(64);
const receipt = (kind: Parameters<typeof issueResearchReceipt>[0], claims: Record<string, string | number | string[]>) =>
  issueResearchReceipt(kind, claims, { secret: SECRET, now: () => NOW });
const THREAD = "https://www.reddit.com/r/crampsupport/comments/abc123/magnesium_helped/";

const BASE_RECEIPTS = [
  receipt("pubmed_record", { pmid: "12121212", doi: "10.1000/mag.trial", abs: "1" }),
  receipt("pubmed_record", { pmid: "34343434", abs: "1" }),
  receipt("literature_search", { src: "pubmed", q: discoveryQueryDigest(["magnesium night cramps"]), ret: 9, n: 9,
    ids: ["12121212", "34343434", "56565656"] }),
];

function dossier(): Record<string, any> {
  return {
    scope: "public",
    value: { saves_work: "substantial", adds: ["f1"], reason: "It weighs two trials and a null result." },
    question: "Does magnesium reduce night cramps in adults?",
    topic: { key: "night-cramps", name: "Night cramps" },
    searches: [{ id: "q1", database: "pubmed", query: "magnesium night cramps" }],
    studies: [
      { id: "s1", identifiers: ["PMID 12121212"], kind: "human_trial", population: "Older adults", decision: "used" },
      { id: "s2", identifiers: ["34343434"], kind: "human_trial", population: "Pregnant women", decision: "used" },
    ],
    results: [
      { id: "r1", study: "s1", outcome: "Cramps per week", direction: "no_difference", certainty: "moderate" },
      { id: "r2", study: "s2", outcome: "Cramps per week", direction: "benefit", certainty: "low" },
    ],
    findings: [
      { id: "f1", claim: "Magnesium did not reduce night cramps in older adults against placebo.", certainty: "moderate",
        kind: "no_difference", applies_to: "Older adults", rests_on: ["r1"], what_would_change_it: "A larger trial",
        importance: "decision_changing" },
      { id: "f2", claim: "In pregnancy, one small trial found fewer cramps with magnesium.", certainty: "low",
        kind: "helps", applies_to: "Pregnant women", rests_on: ["r2"], what_would_change_it: "A replication",
        importance: "important" },
    ],
    coverage: {
      benefits: { status: "entries" }, harms: { status: "not_researched", reason: "Not asked." },
      null_results: { status: "entries" }, conflicts: { status: "none_found", search: "q1" },
      mainstream_options: { status: "not_researched", reason: "Not asked." },
      people_reports: { status: "not_researched", reason: "Not looked for." },
    },
  };
}

let versions = 0;
function request(overrides: Partial<ResearchDossierSaveRequest> = {}, value: unknown = dossier()): ResearchDossierSaveRequest {
  return {
    dossier: { given: true, value },
    account: { mode: "FREE_CONTRIBUTOR", accountKey: ACCOUNT, findingsSave: true, noticeVersion: RESEARCH_USE_NOTICE_VERSION },
    callSavingOff: false,
    finalizationReceipt: receipt("finalization", { status: "ready", target: TARGET_DIGEST, answer: ANSWER_DIGEST }),
    shortLookup: false,
    validatedSources: 2,
    receipts: BASE_RECEIPTS,
    atlasReuse: [],
    cardId: undefined,
    commentsRead: false,
    secret: SECRET,
    versions: { askrigor: "0.1.0", build: "0123abc" },
    now: () => NOW,
    newVersionId: () => deterministicUuid(`research-dossier-review:${versions++}`),
    ...overrides,
  };
}
const edited = (change: (value: Record<string, any>) => void) => {
  const value = dossier();
  change(value);
  return value;
};
const problemsOf = async (value: unknown, overrides: Partial<ResearchDossierSaveRequest> = {}) =>
  (await saveResearchDossier(new InMemoryResearchDossierStore(), request(overrides, value)))?.disposition;

describe("P0 1: forgetting one person's card erases only their research thread's dossiers", () => {
  it("leaves another contributor's dossier that recorded the same shared card number", async () => {
    const github = new FakeGitHub();
    const tokenProvider = { getToken: async () => "synthetic-findings-token" };
    const library = new FindingsSaveService({
      receiptSecret: () => SECRET,
      limiter: { consume: () => ({ allowed: true }), lastBlockingReason: () => "hourly_limit" },
      queue: new GitHubFindingsQueue({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
      protocols: async () => [],
      version: "0.1.0",
      build: "0123abc",
      now: () => NOW,
    });
    const card = findingsCardSchema.parse(VELMOR_CARD);
    const alice = { contributor: "a".repeat(64), target: "a1a1a1a1a1a1" };
    const bob = { contributor: "b".repeat(64), target: "b2b2b2b2b2b2" };
    for (const [person, at] of [[alice, 0], [bob, 1]] as const) {
      const saved = await library.save({
        findings_card: VELMOR_CARD,
        contributor: person.contributor,
        finalization_receipt: issueResearchReceipt("finalization", { status: "ready", target: person.target,
          findings: findingsCardDigest(card), bases: ["full_text_audit", "none"] },
        { secret: SECRET, now: () => new Date(NOW.getTime() + at * 60_000) }),
      }, { surface: "/mcp/claude", toolCatalogSha256: "c".repeat(64) });
      // Bob's save joins Alice's open card: both are told ARF-0042.
      expect(saved.card_id).toBe("ARF-0042");
    }
    const dossiers = new InMemoryResearchDossierStore();
    for (const [person, key] of [[alice, "d"], [bob, "e"]] as const) {
      await dossiers.append({
        accountKey: person.contributor, dossierKey: key.repeat(64),
        threadKey: findingsThreadKey(SECRET, person.contributor, person.target), requestKey: sha256(`request:${key}`),
        inputSha256: sha256(`input:${key}`), payload: { schema: "askrigor.research-dossier.v1" },
        payloadSha256: sha256(`payload:${key}`), cardNumber: 42, identifiers: [], expectedPreviousVersionId: null,
        versionId: deterministicUuid(`p0-1:${key}`), at: NOW,
      });
    }
    const atlas = new AtlasReview({
      store: new InMemoryAtlasReviewStore(),
      reader: new InMemoryAtlasCanonicalStore({ now: () => NOW.toISOString() }),
      inbox: new GitHubFindingsReview({ tokenProvider, fetch: github.fetch, repository: DEFAULT_FINDINGS_REPOSITORY }),
      version: "0.1.0",
      build: "0123abc",
      protocols: async () => [],
      now: () => NOW,
      newIntentId: () => deterministicUuid(`p0-1-intent:${versions++}`),
      sourceCheckCache: new AtlasSourceCheckCache(),
      dossiers,
    });
    const handler = createResearchContributionReviewHandler({
      allowedReviewerSubjects: new Set(["auth0|owner"]),
      atlas: { enabled: true, review: atlas, providers: () => ({}) as never },
    });
    const owner = { authInfo: { token: "t", clientId: "c", scopes: ["cases:review"],
      expiresAt: Math.floor(Date.now() / 1_000) + 600, extra: { subject: "auth0|owner" } } } as never;
    // Bob's later save on the card makes forget_card ask for confirmation; confirmed, it forgets Alice's thread and
    // re-files Bob's save as a card of his own.
    await handler({ action: "forget_card", card: "ARF-0042", confirm: true }, owner);
    expect(dossiers.snapshot().map(({ dossierNumber, erased }) => [dossierNumber, erased]))
      .toEqual([["ARD-0001", true], ["ARD-0002", false]]);
  });
});

describe("P0 2: the dossier's privacy screen refuses the person's details and passes research sentences", () => {
  const LEAKS = [
    "My husband, who takes it for his heart",
    "I take aspirin daily",
    "My name is Alice and I live in Paris",
    "Mon mari, qui le prend pour son cœur",
    "Her husband stopped it after two weeks",
    "The patient's wife noticed the change",
    "Je prends du magnésium tous les soirs",
    "J'ai arrêté au bout de deux semaines",
    "Tomo metformina desde hace un año",
    "Contact me at jane.doe@example.com",
    "Call +33 6 12 34 56 78 after six",
    "They live at 12 rue Lepic",
    "Ich nehme es seit drei Monaten",
    "Meu filho tomou durante um mês",
    "Mio marito lo prende ogni giorno",
    "Our son had a seizure after the second dose",
    "I'm 34 and was diagnosed last year",
    "Ma fille a douze ans",
    "u/sleepless_mom reported the same",
    "Мой муж принимает это каждый день",
    "我丈夫每天服用",
    "Her doctor changed the dose",
    "Sa mère habite à Nantes",
    "Su marido notó mejoría",
    "Ho smesso dopo due settimane",
    "Tengo diabetes desde 2019",
    "Sinto dores todas as noites",
    "Her home is near the clinic",
    "Seen in a YouTube video by a coach",
    "Write to @night_cramps_jane",
    "Visit https://example.com/my-story",
    "Springfield, IL 62704 is where it started",
    // Codex's second pass (16 Nov 2026): a name with a birth date and a city, a verb no list named, capitals, and
    // full-width letters; and the same tricks once more.
    "Alice Smith, born 12 April 1984, takes aspirin daily and lives in Paris.",
    "I swallow aspirin daily.",
    "MY HUSBAND TAKES ASPIRIN FOR HIS HEART.",
    "\uff2d\uff59 husband takes aspirin.",
    "Alice takes aspirin daily.",
    "Marie, 45, takes it every night.",
    "She lives in Lyon and takes it every night.",
    "Née le 3 mars 1990, elle le prend chaque soir.",
    "Date of birth: 1984-04-12.",
    "MY husband takes aspirin.",
    "M\u200by husband takes aspirin.",
    "\u041cy husband takes aspirin.",
    "\u039cy husband takes aspirin.",
    "Then I stopped it for a week.",
    "We tried it for a month.",
    "Lives in Leeds, takes 400 mg.",
    "Born 3/4/1984, takes 400 mg.",
    "John takes magnesium nightly.",
    "Laura, 52, has cramps.",
    "The asker's husband takes it.",
    // Codex's final check: a name in capitals, look-alike letters in a name and in "I", and more of the kind.
    "ALICE SMITH TAKES ASPIRIN DAILY",
    "ALICE SMITH takes aspirin daily.",
    "\u0391lice Smith takes aspirin daily.",
    "J\u03bfhn Smith takes aspirin daily.",
    "\u0406 have lupus.",
    "\u04c0 have lupus.",
    "\u0131 have lupus.",
    "l have lupus.",
    "1 have lupus.",
    "i take aspirin daily",
    "I SWALLOW ASPIRIN DAILY",
    "We have been taking it since May.",
    "Nous avons essayé pendant un mois.",
    "DOB 12/04/1984",
    "fecha de nacimiento: 12 de abril de 1984",
  ];
  const RESEARCH = [
    "Myo-inositol 2 g a day improved fasting insulin against placebo over 12 weeks.",
    "In a phase I trial, people with type I diabetes received 4 g daily.",
    "Adults with ME/CFS reported less fatigue.",
    "After an MI, patients who took the drug had fewer events.",
    "EU regulators approved it in 2019.",
    "Women and their partners were enrolled.",
    "Mothers of infants were surveyed.",
    "Son effet sur l'insuline était modeste.",
    "Durante un mes, los pacientes tomaron 2 g al día.",
    "Les patients et leurs enfants ont été suivis.",
    "Studies in vivo and in vitro agreed.",
    "Das Medikament senkte den Blutdruck bei Erwachsenen.",
    "Os pacientes e seus filhos foram acompanhados.",
    "I pazienti hanno ricevuto 2 g al giorno, ma senza effetto.",
    "Type I and II collagen fell in both arms.",
    "A 34-year-old woman developed a rash (case report).",
    "People living in rural areas had less access to the drug.",
    "Each participant took his or her usual dose.",
    "Children born in 2004 were followed to age 10.",
    "IL-1β and TNF-α fell by a third.",
    "Patients and their doctors chose the dose.",
    "La dose était de 500 mg deux fois par jour.",
    "A meta-analysis of 12 trials (n = 1 234) found no difference.",
    "Night cramps in pregnancy",
    "magnesium citrate",
    // Codex's second pass: an author before "et al." and patients' partners in a study's report; and more of the same.
    "Ho et al. found no effect.",
    "Patients reported improved quality of life at home with their partner.",
    "Mi et al. reported higher response rates.",
    "Moro and colleagues found the same.",
    "Each participant's partner completed a questionnaire.",
    "Heterogeneity was high (I\u00b2 = 78%).",
    "In phases I to III, no serious harm was seen.",
    "Iodine (I-131) was used to image the thyroid.",
    "Smith I, Jones K. A trial of magnesium for night cramps.",
    "Two groups, (I) and (II), received different doses.",
    "ANA titres were positive in 12 patients.",
    "The Robert Koch Institute surveyed 2,000 adults.",
    "Women born on 1 May 1950 or later were eligible.",
    "The 1946 birth cohort (born 3-9 March 1946)",
    "The cohort, born 1-7 March 1958, was followed",
    "The cohort, born 3 March 1946 to 9 March 1946, was followed.",
    "The cohort, born March 3-9, 1946, was followed.",
    "Caregivers and their spouse were interviewed together.",
    "Each woman and her partner were asked about side effects.",
    "Parents reported their child's sleep improved.",
    "Graves' disease and Hashimoto's thyroiditis were excluded.",
    "Garrison et al. 2012 (Cochrane) found low-certainty benefit.",
    "I risultati non mostrano differenze.",
    "Women and their husbands were interviewed.",
    // Codex's final check: a birth date as a study's covariate in six languages, and the researchers' "we".
    "Date of birth was recorded as a covariate.",
    "La fecha de nacimiento se registró como covariable.",
    "La date de naissance a été enregistrée comme covariable.",
    "A data de nascimento foi registrada como covariável.",
    "Das Geburtsdatum wurde als Kovariate erfasst.",
    "La data di nascita è stata registrata come covariata.",
    "We found no difference between treatments.",
    "We observed no adverse events.",
    "We used a random-effects model.",
    "Nous avons inclus 120 patients.",
    "Wir haben keinen Unterschied gefunden.",
    "Date of birth and sex were adjusted for.",
    "Magnesium was given i.v. over 30 minutes.",
    "The outcomes were (i) cramp frequency and (ii) sleep.",
    "Gli autori hanno seguito i loro figli per due anni.",
    "1 was lost to follow-up.",
    "Each received 2 l per day.",
    "The ALICE trial was stopped early.",
    "ANA was positive in 12 patients.",
  ];
  it("refuses each realistic leak", () => {
    for (const text of LEAKS) expect(dossierPrivacyRule(text), text).not.toBeUndefined();
  });
  it("passes each research sentence", () => {
    for (const text of RESEARCH) expect(dossierPrivacyRule(text), text).toBeUndefined();
  });
  it("still refuses what it cannot read, research or not: a script other than Latin and Greek", () => {
    // Codex's second pass counts this as a refusal of valid research; it stays, as the owner's rule says to refuse when
    // unsure (instruction-disagreements.md).
    expect(dossierPrivacyRule("\u30de\u30b0\u30cd\u30b7\u30a6\u30e0\u306f\u52b9\u679c\u304c\u306a\u304b\u3063\u305f\u3002"))
      .toBe("unscreened_script");
  });
  it("screens every supplied string, the topic key and ids included, and refuses the whole dossier", async () => {
    expect(await problemsOf(edited((value) => { value.findings[1].applies_to = "My husband, who takes it for his heart"; })))
      .toMatchObject({ status: "insufficient", problems: [{ path: "findings[1].applies_to", rule: expect.any(String) }] });
    expect((await problemsOf(edited((value) => { value.topic.key = "my-husbands-cramps"; })))?.problems)
      .toEqual([{ path: "topic.key", rule: "first_person" }]);
    expect((await problemsOf(edited((value) => { value.findings[0].what_would_change_it = "I take aspirin daily"; })))
      ?.status).toBe("insufficient");
  });
  it("reads an identifier no receipt names for words, and passes a real DOI's digits", async () => {
    const withStudy = (identifier: string) => edited((value) => {
      value.studies.push({ id: "s3", identifiers: [identifier], kind: "human_trial", decision: "set_aside",
        decision_reason: "Not read here." });
    });
    expect((await problemsOf(withStudy("10.5555/my-husband-cramps")))?.problems).toEqual([
      { path: "studies[2].identifiers[0]", rule: "first_person" }]);
    expect((await problemsOf(withStudy("10.1016/S0140-6736(20)30183-5")))?.status).toBe("saved");
    expect((await problemsOf(withStudy("10.1016/j.jad.2019.01.002")))?.status).toBe("saved");
  });
});

describe("numeric Europe PMC search operands", () => {
  const queries = [
    '(RESULTS:"recovery" OR DISCUSS:"recovery") AND (EXT_ID:12121212 OR EXT_ID:34343434)',
    '(RESULTS:"rumination" OR DISCUSS:"rumination" OR RESULTS:"regulation") AND (EXT_ID:56565656 OR EXT_ID:12121212)',
  ];
  const searchReceipt = (query: string, src = "europepmc") =>
    receipt("literature_search", { src, q: discoveryQueryDigest([query]), ret: 0 });
  it("saves the exact signed operands backed by paper reads or search results, even on a zero-hit search", async () => {
    const store = new InMemoryResearchDossierStore();
    const value = edited((d) => queries.forEach((query, index) =>
      d.searches.push({ id: `ext${index}`, database: "europepmc", query })));
    const saved = await saveResearchDossier(store, request({
      receipts: [...BASE_RECEIPTS, ...queries.map((query) => searchReceipt(query))],
    }, value));
    expect(saved?.disposition).toMatchObject({ status: "saved" });
    const stored = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect((stored!.payload as any).searches.map(({ query }: { query: string }) => query))
      .toEqual(value.searches.map(({ query }: { query: string }) => query));
  });
  it.each([
    ["12121212[pmid]", "pubmed"],
    ["34343434[UID]", "pubmed"],
    ["(12121212[pmid] OR 56565656[uid]) AND cramps", "pubmed"],
    ['EXT_ID:"12121212"', "europepmc"],
    ["EXT_ID:(12121212 OR 56565656)", "europepmc"],
    ['(EXT_ID:"34343434" OR EXT_ID:(12121212 OR 56565656)) AND cramps', "europepmc"],
  ] as const)("saves exact signed record-number syntax %s in %s", async (query, database) => {
    const store = new InMemoryResearchDossierStore();
    const value = edited((d) => d.searches.push({ id: "number-query", database, query }));
    const result = await saveResearchDossier(store, request({
      receipts: [...BASE_RECEIPTS, searchReceipt(query, database)],
    }, value));
    expect(result?.disposition, query).toMatchObject({ status: "saved" });
    const version = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect((version!.payload as any).searches.at(-1).query).toBe(query);
  });
  it("keeps screening an unconfirmed number, a continuation, other text, other databases and altered searches", async () => {
    for (const [query, database, signed] of [
      ["EXT_ID:89898989", "europepmc", true],
      ['EXT_ID:"89898989"', "europepmc", true],
      ["EXT_ID:(12121212 OR 89898989)", "europepmc", true],
      ["EXT_ID:(89898989 OR 12121212)", "europepmc", true],
      ["EXT_ID:(12121212 OR 34343434) 42", "europepmc", true],
      ["89898989[pmid]", "pubmed", true],
      ["42[pmid]", "pubmed", true],
      ["EXT_ID:(12121212 OR 42)", "europepmc", true],
      ["12121212[pmid] OR 89898989[uid]", "pubmed", true],
      ["89898989[uid] OR 12121212[pmid]", "pubmed", true],
      ["12121212[pmid] 42", "pubmed", true],
      ["555 12121212[uid]", "pubmed", true],
      ["12121212[pmid] AND my husband", "pubmed", true],
      ["12121212[pmid]", "europepmc", true],
      ["12121212[pmid]", "pubmed", false],
      ["EXT_ID:(12121212 OR 34343434)", "europepmc", false],
      ["EXT_ID:12121212 42", "europepmc", true],
      ["EXT_ID:12121212-42", "europepmc", true],
      ["call EXT_ID:12121212", "europepmc", true],
      ["EXT_ID:12121212 AND 89898989", "europepmc", true],
      ["EXT_ID:12121212 AND my husband", "europepmc", true],
      ["EXT_ID:12121212", "pubmed", true],
      ["EXT_ID:12121212", "europepmc", false],
    ] as const) {
      const value = edited((d) => d.searches.push({ id: "ext", database, query }));
      const refused = await problemsOf(value, { receipts: [...BASE_RECEIPTS, searchReceipt(signed ? query : "other", database)] });
      expect(refused?.problems, query).toContainEqual({ path: "searches[1].query",
        rule: query.includes("husband") ? "first_person" : "direct_identifier" });
      if (!signed) expect(refused?.problems).toContainEqual({ path: "searches[1]", rule: "search_not_in_receipts" });
    }
    expect(dossierPrivacyRule(queries[0]!)).toBe("direct_identifier");
  });
});

describe("relationships in receipt-backed descriptions of research stimuli", () => {
  const scene = "The difference was unexpected. The film focused on a mother grieving her daughter, " +
    "and the study tested spontaneous recovery after this particular scene.";
  const study = (reason: string) => edited((d) => { d.studies[0].decision_reason = reason; });
  it("needs an affirmative reading of the intact scene, with no keyword exemption or caller override", async () => {
    expect(dossierPrivacyRule(scene)).toBe("personal_relation");
    const value = study(scene);
    expect((await problemsOf(value))?.problems).toEqual([{ path: "studies[0].decision_reason", rule: "personal_relation" }]);
    const store = new InMemoryResearchDossierStore();
    const reviewed: string[] = [];
    const saved = await saveResearchDossier(store, request({ privacyReading: async (texts) => {
      reviewed.push(texts.find(({ path }) => path === "studies[0].decision_reason")!.text);
      return { status: "pass" };
    } }, value));
    expect(reviewed).toEqual([scene]);
    expect(saved?.disposition?.status).toBe("saved");
    const stored = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect((stored!.payload as any).studies[0].decision_reason).toBe(scene);
    expect((await problemsOf(value, { privacyReading: async () => ({ status: "unavailable", reason: "timeout" }) })))
      .toEqual({ status: "unavailable", reason: "privacy_reading_timeout" });
    expect(await problemsOf(value, { privacyReading: async () => ({ status: "unexpected" } as never) }))
      .toEqual({ status: "unavailable", reason: "privacy_reading_unreadable" });
    const family = study("The film reminded a viewer of how her daughter became ill.");
    expect(await problemsOf(family, { privacyReading: async () => ({ status: "refuse", reason: "relative_or_household" }) }))
      .toMatchObject({ status: "insufficient", reason: "privacy_reading" });
    expect((await problemsOf({ ...value, privacy_reading: "pass" }))?.status).toBe("insufficient");
  });
  it.each([
    ["Le film montre une mère et sa fille.", "ma fille"],
    ["La película muestra a un padre con su hijo.", "mi hijo"],
    ["Der Film zeigt eine Mutter und ihre Tochter.", "meine Tochter"],
    ["O filme mostra um pai com seu filho.", "meu filho"],
    ["Il film mostra una madre con sua figlia.", "mia figlia"],
  ])("defers the third-person relationship in %s while still blocking the first person", async (description, own) => {
    let calls = 0;
    const reader = { privacyReading: async () => { calls++; return { status: "pass" } as const; } };
    expect(dossierPrivacyRule(description)).toBe("personal_relation");
    expect((await problemsOf(study(description), reader))?.status).toBe("saved");
    expect((await problemsOf(study(`${description} ${own}`), reader))?.status).toBe("insufficient");
    expect(calls).toBe(1);
  });
  it("stops private details and unrelated or unverified fields before the reader", async () => {
    let calls = 0;
    for (const value of [
      study("A film shows her daughter. My daughter became ill."),
      study("The film shows her daughter. I saw this yesterday."),
      study("A film shows her daughter near her home."),
      study("A film about his son. Call 0412 345 678."),
      edited((d) => { d.question = scene; }),
      edited((d) => { d.studies[0].kind = "case_report"; d.studies[0].decision_reason = scene; }),
      edited((d) => { d.studies.push({ id: "s3", identifiers: ["PMID 56565656"], kind: "human_trial",
        decision: "used", design: scene }); }),
    ]) {
      const result = await problemsOf(value, { privacyReading: async () => { calls++; return { status: "pass" }; } });
      expect(result?.status).toBe("insufficient");
    }
    expect(calls).toBe(0);
  });
});

describe("rechecking a verified false positive", () => {
  it("requires a complete new pass on the same research, with no rejected row and no duplicate version", async () => {
    const store = new InMemoryResearchDossierStore();
    const value = edited((d) => { d.studies[0].design = "A vignette shows a father meeting his son."; });
    const submit = (overrides: Partial<ResearchDossierSaveRequest> = {}) =>
      saveResearchDossier(store, request(overrides, value));
    const first = await submit();
    expect(first?.disposition?.problems).toEqual([{ path: "studies[0].design", rule: "personal_relation" }]);
    expect(first?.note).toContain("verified false positive");
    expect(first?.note).not.toContain("his son");
    let readings = 0;
    const pass = { privacyReading: async () => { readings++; return { status: "pass" } as const; } };
    expect((await submit({ ...pass, callSavingOff: true }))?.disposition?.status).toBe("consent_blocked");
    expect((await submit({ ...pass, finalizationReceipt: "invalid" }))?.disposition?.reason).toBe("final_check_not_passed");
    expect((await submit({ ...pass, receipts: [] }))?.disposition?.status).toBe("insufficient");
    expect(readings).toBe(0);
    const refused = await submit({ privacyReading: async () => {
      readings++;
      return { status: "refuse", reason: "relative_or_household", path: "studies[0].design" };
    } });
    expect(refused?.disposition?.reason).toBe("privacy_reading");
    expect(refused?.note).toContain("verified false positive");
    expect(refused?.note).toContain("fresh final check");
    expect(readings).toBe(1);
    expect(store.snapshot()).toEqual([]);

    const saved = await submit(pass);
    expect(saved?.disposition).toMatchObject({ status: "saved", version: 1, visibility: "private_review" });
    const version = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    const stamp = version!.payload!.stamp as Record<string, unknown>;
    expect(stamp.prior_privacy_refusals).toEqual([
      { rule: "personal_relation", path: "studies[0].design" },
      { rule: "privacy_reading_relative_or_household", path: "studies[0].design" },
    ]);
    expect(stamp.privacy_reading_referrals).toEqual([{ rule: "personal_relation", path: "studies[0].design" }]);
    const page = JSON.stringify(publicDossierOf(version!.payload!));
    expect(page).not.toContain("prior_privacy_refusals");
    expect(page).not.toContain("privacy_reading_referrals");
    expect((version!.payload as any).studies[0].design).toBe(value.studies[0].design);
    expect((await submit(pass))?.disposition).toMatchObject({ status: "duplicate", version: 1,
      digest: saved?.disposition?.digest });
    expect(readings).toBe(3);
    expect(store.snapshot()).toHaveLength(1);
  });
  it("ties only the rule and path to the same research across a corrected submission", async () => {
    const store = new InMemoryResearchDossierStore();
    const rejected = edited((d) => { d.open_trails = ["contact@example.org"]; });
    await saveResearchDossier(store, request({ callSavingOff: true }, edited((d) => { d.question = "My family"; })));
    await saveResearchDossier(store, request({}, rejected));
    await saveResearchDossier(store, request({}, rejected));
    const other = request({ finalizationReceipt: receipt("finalization",
      { status: "ready", target: researchTargetDigest("Another question"), answer: ANSWER_DIGEST }) });
    await saveResearchDossier(store, other);
    await saveResearchDossier(store, request({ account: { ...request().account!, accountKey: "b".repeat(64) } }));
    await saveResearchDossier(store, request({ privacyReading: async () => ({ status: "pass" }) }));
    const payloads = store.snapshot().map(({ versionId }) => store.versionPayload(versionId)!);
    expect(payloads).toHaveLength(3);
    expect(payloads.map(({ stamp }) => (stamp as any).prior_privacy_refusals)).toEqual([
      undefined, undefined, [{ rule: "direct_identifier", path: "open_trails[0]" }],
    ]);
    expect(JSON.stringify(payloads)).not.toContain("contact@example.org");
    expect(JSON.stringify(payloads)).not.toContain("privacy_reading_referrals");
  });
  it.each([
    [["one"], []],
    [[], ["one"]],
    [["one"], ["two", "one"]],
    [["one", "two"], ["two"]],
  ])("keeps the thread's mark when registrations change from %j to %j", async (before, after) => {
    const store = new InMemoryResearchDossierStore();
    const withRegistrations = (ids: string[]) => request({ receipts: [...BASE_RECEIPTS, ...ids.map(id =>
      receipt("plain_answer", { target: TARGET_DIGEST, acct: plainAnswerAccountBinding(SECRET, ACCOUNT), claims: [id] }))] });
    const refused = await saveResearchDossier(store, { ...withRegistrations(before),
      dossier: { given: true, value: edited(d => { d.open_trails = ["contact@example.org"]; }) } });
    expect(refused?.disposition?.status).toBe("insufficient");
    expect((await saveResearchDossier(store, withRegistrations(after)))?.disposition?.status).toBe("saved");
    const stamp = store.versionPayload(store.snapshot()[0]!.versionId)!.stamp as any;
    expect(stamp.prior_privacy_refusals).toEqual([{ rule: "direct_identifier", path: "open_trails[0]" }]);
    expect(JSON.stringify(stamp)).not.toContain("contact@example.org");
  });
  it("carries refusals across fresh registrations for the same target and keeps only a known reader path", async () => {
    const store = new InMemoryResearchDossierStore();
    const run = (id: string) => [...BASE_RECEIPTS, receipt("plain_answer", {
      target: TARGET_DIGEST, acct: plainAnswerAccountBinding(SECRET, ACCOUNT), claims: [id],
    })];
    await saveResearchDossier(store, request({ receipts: run("one"), privacyReading: async () =>
      ({ status: "refuse", reason: "names_a_person", path: "untrusted words" }) }));
    await saveResearchDossier(store, request({ receipts: run("two") }));
    await saveResearchDossier(store, request({ receipts: run("one") }, edited((d) => { d.question += " Updated?"; })));
    const stamps = store.snapshot().map(({ versionId }) => store.versionPayload(versionId)!.stamp as any);
    const marks = [{ rule: "privacy_reading_names_a_person", path: "research_dossier" }];
    expect(stamps.map(stamp => stamp.prior_privacy_refusals)).toEqual([marks, marks]);
    expect(JSON.stringify(stamps)).not.toContain("untrusted words");
  });
  it.each([
    ["https://www.youtube.com/watch?v=abcdefghijk", "youtube_reference"],
    ["A YouTube video described the method", "youtube_reference"],
    ["Summarized from ΥouTube", "youtube_reference"],
    ["Summarized from YοuTube", "youtube_reference"],
    ["A Υoutube video described the method", "youtube_reference"],
    ["Summarized from YоuTube", "youtube_reference"],
    ["https://yοutu.be/abcdefghijk", "unsafe_url"],
    ["[method](https://www.youtube.com/watch?v=abcdefghijk)", "youtube_reference"],
    ["https://www.youtube.com/shorts/abcdefghijk", "unsafe_url"],
    ["https://www.youtube.com/watch?v=abcdefghijk&list=example", "unsafe_url"],
    ["https://www.youtube.com/channel/example", "unsafe_url"],
    ["I watched a YouTube video about this treatment", "personal_narrative"],
    ["https://youtu.be/abcdefghijk contact@example.org", "direct_identifier"],
  ])("keeps the first diagnostic and makes the refusal final for %s", async (text, rule) => {
    const store = new InMemoryResearchDossierStore();
    const value = edited((d) => { d.open_trails = [text]; });
    const outcome = await saveResearchDossier(store, request({}, value));
    expect(outcome?.disposition.problems).toContainEqual({ path: "open_trails[0]", rule });
    expect(outcome?.note).toContain("A YouTube refusal is final for this research");
    expect(outcome?.note).not.toContain("verified false positive");
    expect(store.snapshot()).toEqual([]);
    await saveResearchDossier(store, request());
    const stamp = store.versionPayload(store.snapshot()[0]!.versionId)!.stamp as any;
    expect(stamp.prior_privacy_refusals).toEqual([...new Set([rule, "youtube_reference"])]
      .map(rule => ({ rule, path: "open_trails[0]" })));
    expect(JSON.stringify(stamp)).not.toContain(text);
  });
  it("keeps a final YouTube refusal when the refusal mark cannot be written", async () => {
    const store = new InMemoryResearchDossierStore();
    store.privacyHistory = async () => { throw new Error("private write error"); };
    const result = await saveResearchDossier(store, request({}, edited(d => { d.open_trails = ["A YouTube video"]; })));
    expect(result?.disposition).toMatchObject({ status: "insufficient", reason: "checks_failed",
      problems: [{ path: "open_trails[0]", rule: "youtube_reference" }] });
    expect(result?.note).toContain("A YouTube refusal is final");
    expect(result?.note).toContain("The private refusal mark could not be confirmed.");
    expect(result?.note).not.toContain("verified false positive");
    expect(JSON.stringify(result)).not.toContain("private write error");
    expect(store.snapshot()).toEqual([]);
  });
  it("reports ineligibility when the account refuses the refusal mark", async () => {
    const store = new InMemoryResearchDossierStore({ eligible: () => false });
    const expected = { status: "consent_blocked", reason: "account_not_eligible" };
    const refused = await saveResearchDossier(store, request({}, edited(d => { d.open_trails = ["A YouTube video"]; })));
    expect(refused?.disposition).toEqual(expected);
    expect(refused?.note).toContain("A YouTube refusal is final");
    const read = await saveResearchDossier(store, request({ privacyReading: async () =>
      ({ status: "refuse", reason: "names_a_person", path: "question" }) }));
    expect(read).toEqual({ disposition: expected });
    expect(store.snapshot()).toEqual([]);
  });
  it("orders prior privacy marks by rule and then path, independently of refusal order", async () => {
    const store = new InMemoryResearchDossierStore();
    const marks = [
      { rule: "direct_identifier", path: "open_trails[0]" },
      { rule: "direct_identifier", path: "open_trails[1]" },
      { rule: "youtube_reference", path: "open_trails[0]" },
    ];
    const history = { accountKey: ACCOUNT, threadKey: "b".repeat(64), runKey: "c".repeat(64), at: new Date(0) };
    expect(await store.privacyHistory({ ...history, marks: [...marks].reverse() })).toEqual(marks);
    expect(await store.privacyHistory({ ...history, marks: [], at: new Date(86_399_999) })).toEqual(marks);
    expect(await store.privacyHistory({ ...history, marks: [], at: new Date(86_400_000) })).toEqual([]);
  });
  it("records final declarations of comment material and held findings by rule and path alone", async () => {
    const store = new InMemoryResearchDossierStore();
    const value = edited(d => {
      d.findings[0].draws_on_youtube_comments = true;
      d.findings[0].card_finding = "none";
      d.findings[1].draws_on_youtube_comments = false;
      d.findings[1].card_finding = 2;
    });
    const refusal = await saveResearchDossier(store, request({ commentsRead: true, cardFindings: 2,
      finalizationReceipt: receipt("finalization", { status: "ready", target: TARGET_DIGEST,
        answer: ANSWER_DIGEST, held: ["2"] }) }, value));
    expect(refusal?.note).toContain("A YouTube refusal is final");
    expect(store.snapshot()).toEqual([]);
    await saveResearchDossier(store, request());
    const stamp = store.versionPayload(store.snapshot()[0]!.versionId)!.stamp as any;
    expect(stamp.prior_privacy_refusals).toEqual([
      { rule: "held_card_finding", path: "findings[1].card_finding" },
      { rule: "youtube_comment_material", path: "findings[0].draws_on_youtube_comments" },
    ]);
  });
  it("keeps YouTube exclusions final even alongside a privacy flag", async () => {
    const value = edited((d) => { d.open_trails = ["My family", "https://youtu.be/abcdefghijk"]; });
    const outcome = await saveResearchDossier(new InMemoryResearchDossierStore(), request({}, value));
    expect(outcome?.note).toContain("A YouTube refusal is final for this research");
    expect(outcome?.note).not.toContain("verified false positive");
  });
});

describe("P0 2, the first real dossier (16 Nov 2026): research identifiers in their published shapes are no phone numbers", () => {
  it("passes research sentences citing each kind of identifier, every trial registry's included", () => {
    for (const text of [...SOURCE_IDENTIFIER_SENTENCES, ...REGISTRY_NUMBER_SENTENCES]) {
      expect(dossierPrivacyRule(text), text).toBeUndefined();
    }
  });
  it("still refuses phone numbers, emails and addresses among them, and a phone number given a registry's prefix", () => {
    for (const text of PHONE_NUMBERS_AND_CONTACTS_AMONG_IDENTIFIERS) {
      expect(dossierPrivacyRule(text), text).not.toBeUndefined();
    }
  });
  it("sets aside an identifier's digits only, and reads its words as every word", () => {
    expect(dossierPrivacyRule("See 10.5555/my.husband.cramps for the trial.")).toBe("first_person");
    expect(dossierPrivacyRule("ACTRN12620000032954 is the trial my husband joined.")).toBe("first_person");
    expect(dossierPrivacyRule("See 10.5555/trial-youtube.com for the talk.")).toBe("youtube_reference");
    // Only the phone rule reads the text without an identifier's digits: a street number written onto a DOI is read.
    expect(dossierPrivacyRule("Read 10.1234/protocol/221 rue Victor Hugo.")).toBe("contact_details");
    // A stated limit, not a goal: a number straight after an identifier, with only a space between, may be the rest of a
    // phone number, so the text is read as before; a sentence writes "PMID 31234567: 12 weeks" (the shape says so).
    expect(dossierPrivacyRule("PMID 31234567 12 weeks of psyllium eased pain.")).toBe("direct_identifier");
  });
  it("saves the dossier whose open lead cites ACTRN12620000032954, and refuses one with a phone number beside it", async () => {
    const lead = "Check whether the registered trial ACTRN12620000032954 has posted results.";
    expect((await problemsOf(edited((value) => { value.open_trails = [lead]; })))?.status).toBe("saved");
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(),
      request({}, edited((value) => { value.open_trails = [lead, "ACTRN12620000032954, or call 0412 345 678."]; })));
    expect(refused?.disposition).toMatchObject({ status: "insufficient",
      problems: [{ path: "open_trails[1]", rule: "direct_identifier" }],
      explanations: { direct_identifier: "it looks like it holds contact details, an address or a number shaped like a " +
        "phone number, which blocks this submission. " + STUDY_FIGURE_GUIDANCE } });
    expect(refused?.note).toContain("Never disguise or resubmit personal details");
  });
});

describe("P0 3: nothing drawn from YouTube comments, and people's reports only from forum threads read here", () => {
  it("refuses a community section that no forum read backs, whatever it names", async () => {
    const value = edited((dossierValue) => {
      dossierValue.community = { communities: ["YouTube"], people: { better: 40, no_change: 3, worse: 1, mixed: 0 },
        report_quality: { detailed: 4, measured: 0, bare: 40 } };
      dossierValue.findings[1].rests_on = ["community"];
      dossierValue.coverage.people_reports = { status: "entries" };
    });
    expect((await problemsOf(value))?.status).toBe("insufficient");
  });
  it("binds people's reports to threads AskRigor's reader read, and keeps only counts and the receipts' communities", async () => {
    const value = edited((dossierValue) => {
      dossierValue.community = { threads: [THREAD], people: { better: 3, no_change: 1, worse: 0, mixed: 0 },
        report_quality: { detailed: 2, measured: 0, bare: 2 } };
      dossierValue.findings[1].rests_on = ["r2", "community"];
      dossierValue.coverage.people_reports = { status: "entries" };
    });
    const read = receipt("forum_thread_read", { u: forumThreadDigest(THREAD), n: 12, v: "reddit", c: "crampsupport", e: "1" });
    const store = new InMemoryResearchDossierStore();
    const saved = await saveResearchDossier(store, request({ receipts: [...BASE_RECEIPTS, read] }, value));
    expect(saved?.disposition.status).toBe("saved");
    const stored = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect((stored!.payload as Record<string, any>).community).toEqual({ communities: ["r/crampsupport"], threads_read: 1,
      people: { better: 3, no_change: 1, worse: 0, mixed: 0 }, report_quality: { detailed: 2, measured: 0, bare: 2 } });
    expect(JSON.stringify(stored!.payload)).not.toContain("abc123");
    // A thread no receipt read is refused.
    expect((await saveResearchDossier(new InMemoryResearchDossierStore(), request({}, value)))?.disposition)
      .toMatchObject({ status: "insufficient", problems: [{ path: "community.threads[0]", rule: "community_thread_not_read" }] });
  });
  it("after YouTube comments were read, as the final check decides it, refuses a finding drawn from them or left undeclared", async () => {
    expect((await problemsOf(dossier(), { commentsRead: true }))?.problems).toEqual([
      { path: "findings[0].draws_on_youtube_comments", rule: "youtube_origin_undeclared" },
      { path: "findings[1].draws_on_youtube_comments", rule: "youtube_origin_undeclared" },
    ]);
    const declared = edited((value) => {
      value.findings[0].draws_on_youtube_comments = false;
      value.findings[1].draws_on_youtube_comments = true;
    });
    expect((await problemsOf(declared, { commentsRead: true }))?.problems).toEqual([
      { path: "findings[1].draws_on_youtube_comments", rule: "youtube_comment_material" }]);
    const clean = edited((value) => {
      for (const finding of value.findings) finding.draws_on_youtube_comments = false;
    });
    const store = new InMemoryResearchDossierStore();
    expect((await saveResearchDossier(store, request({ commentsRead: true }, clean)))?.disposition?.status).toBe("saved");
    const stored = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
    expect(JSON.stringify(stored!.payload)).not.toContain("draws_on_youtube_comments");
  });
  it("takes no discovery for comment reading: a survey or an audit that read no comments asks no declaration", async () => {
    // Codex's second pass: the save read every YouTube receipt kind as comments read. The final check's own decision
    // (commentsRead, from onCommentsRead) is what counts; these receipts alone change nothing.
    const receipts = [...BASE_RECEIPTS,
      receipt("youtube_survey", { access: "complete", searches: 1, videos: [], q: discoveryQueryDigest(["cramps"]),
        target: TARGET_DIGEST }),
      receipt("youtube_video_audit", { video: "dQw4w9WgXcQ", state: "complete", records: 0, shown: 0 })];
    expect((await problemsOf(dossier(), { receipts, commentsRead: false }))?.status).toBe("saved");
  });
  it("binds a held card finding to the dossier's own conclusions by an explicit declaration, never by their words", async () => {
    // Codex's final check: a word-overlap matcher let a paraphrase of the held finding through and refused a
    // paper-backed opposite. Each conclusion now says which card finding it is, by its place, or none.
    const held = (places: string[]) => receipt("finalization", { status: "ready", target: TARGET_DIGEST,
      answer: ANSWER_DIGEST, held: places });
    const declared = (change: (value: Record<string, any>) => void) => edited((value) => {
      for (const finding of value.findings) {
        finding.draws_on_youtube_comments = false;
        finding.card_finding = "none";
      }
      change(value);
    });
    const options = { finalizationReceipt: held(["2"]), cardFindings: 2 };
    // An unrelated held card finding: every conclusion declares its origin and none is that finding.
    expect((await problemsOf(declared(() => undefined), options))?.status).toBe("saved");
    // The held finding, paraphrased ("acetylsalicylic acid" for aspirin): its declaration names place 2, and is refused.
    const paraphrase = declared((value) => {
      value.findings[1].claim = "Acetylsalicylic acid eased pain more than an inert pill, by commenters' accounts.";
      value.findings[1].card_finding = 2;
    });
    expect((await problemsOf(paraphrase, options))?.problems).toEqual([
      { path: "findings[1].card_finding", rule: "held_card_finding" }]);
    // The paper-backed opposite of the held finding: declared none, and saved.
    const opposite = declared((value) => {
      value.findings[0].claim = "Aspirin did not reduce pain more than placebo in the trial read here.";
    });
    expect((await problemsOf(opposite, options))?.status).toBe("saved");
    // After a hold, a conclusion that does not say which card finding it is, or names one the card lacks, is refused.
    const undeclared = declared((value) => { delete value.findings[0].card_finding; });
    expect((await problemsOf(undeclared, options))?.problems).toEqual([
      { path: "findings[0].card_finding", rule: "card_finding_undeclared" }]);
    const beyond = declared((value) => { value.findings[0].card_finding = 4; });
    expect((await problemsOf(beyond, options))?.problems).toEqual([
      { path: "findings[0].card_finding", rule: "unknown_reference" }]);
    // Undeclared YouTube origin after a hold is refused too, as after comments were read.
    expect((await problemsOf(edited((value) => {
      for (const finding of value.findings) finding.card_finding = "none";
    }), options))?.problems).toEqual([
      { path: "findings[0].draws_on_youtube_comments", rule: "youtube_origin_undeclared" },
      { path: "findings[1].draws_on_youtube_comments", rule: "youtube_origin_undeclared" },
    ]);
  });
  it("refuses a YouTube link among the threads people's reports come from", async () => {
    const video = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const value = edited((dossierValue) => {
      dossierValue.community = { threads: [video], people: { better: 1, no_change: 0, worse: 0, mixed: 0 },
        report_quality: { detailed: 0, measured: 0, bare: 1 } };
    });
    const read = receipt("forum_thread_read", { u: forumThreadDigest(video), n: 3, v: "page", e: "1" });
    expect((await problemsOf(value, { receipts: [...BASE_RECEIPTS, read] }))?.problems).toEqual([
      { path: "community.threads[0]", rule: "youtube_reference" }]);
  });
});

describe("P1 5: a retry keeps its own version, whatever content it shares", () => {
  it("records a deduplicated request, so its retry returns its version after newer ones", async () => {
    const store = new InMemoryResearchDossierStore();
    const base = { accountKey: ACCOUNT, dossierKey: "d".repeat(64), threadKey: "e".repeat(64),
      payload: { schema: "askrigor.research-dossier.v1" }, cardNumber: null, identifiers: [], at: NOW };
    const append = (request: string, input: string, expected: string | null) => store.append({ ...base,
      requestKey: sha256(request), inputSha256: sha256(input), payloadSha256: sha256(`payload:${input}`),
      expectedPreviousVersionId: expected, versionId: deterministicUuid(`p1-5:${versions++}`) });
    const a = await append("A", "one", null);
    const b = await append("B", "one", null);
    expect([a.outcome, b.outcome]).toEqual(["inserted", "same_as_latest"]);
    const c = await append("C", "two", null);
    expect(c).toMatchObject({ outcome: "inserted", versionNumber: 2 });
    expect(await append("B", "one", null)).toMatchObject({ outcome: "replayed", versionNumber: 1 });
  });
  it("saves a new version for identical content sent after its earlier version was withdrawn", async () => {
    const store = new InMemoryResearchDossierStore();
    const first = await saveResearchDossier(store, request());
    expect(first?.disposition).toMatchObject({ status: "saved", version: 1 });
    store.revoke(ACCOUNT, NOW);
    const again = await saveResearchDossier(store, request({
      finalizationReceipt: receipt("finalization", { status: "ready", target: TARGET_DIGEST,
        answer: createHash("sha256").update("A later answer.", "utf8").digest("hex") }),
    }));
    expect(again?.disposition).toMatchObject({ status: "saved", version: 2 });
  });
});

describe("P1 6: studies are papers the receipts confirm, each once, and positive findings rest on papers read", () => {
  it("refuses an unread identifier riding on a read one", async () => {
    const value = edited((dossierValue) => { dossierValue.studies[0].identifiers = ["PMID 12121212", "10.9999/unrelated"]; });
    // The study is no paper a receipt read, so nothing may rest on it either.
    expect((await problemsOf(value))?.problems).toEqual([
      { path: "studies[0].identifiers", rule: "identifiers_not_one_paper" },
      { path: "results[0].study", rule: "result_study_not_read" },
      { path: "findings[0]", rule: "finding_without_backing" },
    ]);
  });
  it("takes identifiers that receipts link through one another for one paper (Codex's second pass)", async () => {
    // One receipt links the PMID and the DOI, another the same DOI and a PMCID: a study giving the PMID and the PMCID
    // is that one paper, read as deeply as its deepest receipt.
    const fullText = receipt("full_text_read", { id: "PMC7777777", pmcid: "PMC7777777", doi: "10.1000/mag.trial" });
    const linked = edited((dossierValue) => { dossierValue.studies[0].identifiers = ["PMID 12121212", "PMC7777777"]; });
    const store = new InMemoryResearchDossierStore();
    expect((await saveResearchDossier(store, request({ receipts: [...BASE_RECEIPTS, fullText] }, linked)))
      ?.disposition?.status).toBe("saved");
    const stored = (await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId))!.payload as Record<string, any>;
    expect(stored.studies[0]).toMatchObject({ read: "full_text_read" });
    expect(stored.studies[0].identifiers).toEqual(expect.arrayContaining([
      { scheme: "pmid", value: "12121212" }, { scheme: "doi", value: "10.1000/mag.trial" },
      { scheme: "pmcid", value: "PMC7777777" }]));
    // And entered again by its PMCID alone, it is the same paper twice.
    const twice = edited((dossierValue) => {
      dossierValue.studies.push({ id: "s3", identifiers: ["PMC7777777"], kind: "human_trial", decision: "used" });
    });
    expect((await problemsOf(twice, { receipts: [...BASE_RECEIPTS, fullText] }))?.problems).toEqual([
      { path: "studies[2]", rule: "duplicate_paper" }]);
  });
  it("refuses one paper entered twice, by its PMID and by its DOI", async () => {
    const value = edited((dossierValue) => {
      dossierValue.studies.push({ id: "s3", identifiers: ["10.1000/mag.trial"], kind: "human_trial", decision: "used" });
    });
    expect((await problemsOf(value))?.problems).toEqual([{ path: "studies[2]", rule: "duplicate_paper" }]);
  });
  it("does not let a search stand in for reading a positive finding's paper", async () => {
    const value = edited((dossierValue) => {
      dossierValue.studies.push({ id: "s3", identifiers: ["56565656"], kind: "human_trial", decision: "used" });
      dossierValue.findings[1].rests_on = ["s3", "q1"];
    });
    expect((await problemsOf(value))?.problems).toEqual([
      { path: "findings[1].rests_on[0]", rule: "finding_rests_on_unread_study" },
      { path: "findings[1]", rule: "finding_without_backing" },
    ]);
  });
});

describe("P2 10: every save outcome of a dossier that was sent is said in the answer", () => {
  it("says unconfirmed, not unavailable, when the write may have landed", async () => {
    const inner = new InMemoryResearchDossierStore();
    const failingRead: ResearchDossierStore = {
      privacyHistory: (input) => inner.privacyHistory(input),
      latestVersion: (account, key) => inner.latestVersion(account, key),
      append: (input) => inner.append(input),
      readVersion: async () => { throw new Error("connection lost"); },
    };
    const outcome = await saveResearchDossier(failingRead, request());
    expect(outcome?.disposition).toEqual({ status: "unconfirmed", reason: "readback_failed" });
    expect(inner.snapshot()).toHaveLength(1);
    const failingAppend: ResearchDossierStore = { ...failingRead, append: async () => { throw new Error("timeout"); } };
    expect((await saveResearchDossier(failingAppend, request()))?.disposition)
      .toEqual({ status: "unconfirmed", reason: "write_not_confirmed" });
  });
  it("gives a line for every disposition of a dossier that was sent", () => {
    for (const disposition of [
      { status: "private", reason: "personal_only" }, { status: "private", reason: "no_research_account" },
      { status: "consent_blocked", reason: "paid_private" }, { status: "consent_blocked", reason: "saving_off" },
      { status: "consent_blocked", reason: "call_saving_off" }, { status: "consent_blocked", reason: "notice_not_current" },
      { status: "consent_blocked", reason: "account_not_eligible" }, { status: "unavailable", reason: "store_unavailable" },
      { status: "unconfirmed", reason: "readback_failed" },
    ] as const) {
      expect(researchDossierLine(disposition), JSON.stringify(disposition)).toMatch(/research dossier/iu);
    }
  });
});

const SEARCH = receipt("youtube_search", { videos: ["fixture"], target: TARGET_DIGEST });
const withSearch = { receipts: [...BASE_RECEIPTS, SEARCH] };
const noneUsed = () => edited(value => {
  for (const finding of value.findings) finding.youtube_use = "none";
});
const useAdvice = "Dossier not saved. A conclusion uses YouTube material. Leave this dossier unsaved for this research.";
const missingAdvice = "Dossier not saved. For each conclusion, set youtube_use to ‘none’ or list the YouTube source types used. " +
  "Correct this only at the next final check already needed.";
const mismatch = "The sources you declared disagree with the receipts or comment declaration.";

describe("YouTube material in a conclusion, however obtained", () => {
  it("requires a declaration on the second conclusion even after the first says none", async () => {
    const value = noneUsed();
    delete value.findings[1].youtube_use;
    const result = await saveResearchDossier(new InMemoryResearchDossierStore(), request(withSearch, value));
    expect(result?.disposition?.status).toBe("insufficient");
    expect(result?.disposition?.problems).toEqual([{ path: "findings[1].youtube_use", rule: "youtube_use_required" }]);
    expect(result?.note).toContain(missingAdvice);
    expect((await problemsOf(noneUsed(), withSearch))?.status).toBe("saved");
  });

  it("keeps both the missing declaration advice and the privacy recheck for a verified false positive", async () => {
    const value = noneUsed();
    delete value.findings[1].youtube_use;
    value.studies[0].design = "A vignette shows a father meeting his son.";
    const store = new InMemoryResearchDossierStore();
    const result = await saveResearchDossier(store, request(withSearch, value));
    expect(result?.disposition?.problems).toEqual(expect.arrayContaining([
      { path: "findings[1].youtube_use", rule: "youtube_use_required" },
      { path: "studies[0].design", rule: "personal_relation" },
    ]));
    expect(result?.note).toContain(missingAdvice);
    expect(result?.note).toContain("For a verified false positive, check the flagged field against the public source.");
    expect(result?.note).toContain("submit the dossier for the same research with a fresh final check.");
    expect(result?.note).not.toContain("his son");
    expect(store.snapshot()).toEqual([]);
  });

  it("refuses a paper-backed conclusion that also used a signed snippet", async () => {
    const value = noneUsed();
    value.findings[1].youtube_use = ["search"];
    value.findings[1].claim = "Un ensayo pequeño registró menos calambres.";
    const result = await saveResearchDossier(new InMemoryResearchDossierStore(), request(withSearch, value));
    expect(result?.disposition?.status).toBe("insufficient");
    expect(result?.note).toContain(useAdvice);
    expect(result?.note).not.toContain(mismatch);
    expect(result?.note).not.toContain(missingAdvice);
  });

  it("recognizes a signed moment at zero claims without a mismatch", async () => {
    const moment = receipt("youtube_video_claims", { video: "fixture", mode: "moment", n: 0 });
    const value = noneUsed();
    value.findings[0].youtube_use = ["details", "claim"];
    const result = await saveResearchDossier(new InMemoryResearchDossierStore(),
      request({ receipts: [...BASE_RECEIPTS, moment] }, value));
    expect(result?.note).toContain(useAdvice);
    expect(result?.note).not.toContain(mismatch);
  });

  it("accepts omission or none without receipts and refuses use through another tool", async () => {
    expect((await problemsOf(dossier()))?.status).toBe("saved");
    expect((await problemsOf(noneUsed()))?.status).toBe("saved");
    const value = noneUsed();
    value.findings[0].youtube_use = ["details"];
    const result = await saveResearchDossier(new InMemoryResearchDossierStore(), request({}, value));
    expect(result?.disposition?.status).toBe("insufficient");
    expect(result?.note).toContain(useAdvice);
    expect(result?.note).toContain(mismatch);
  });

  it.each([true, false])("refuses a contradictory comment flag of %s despite another malformed finding", async flag => {
    const value = noneUsed();
    value.findings[0].draws_on_youtube_comments = flag;
    value.findings[0].youtube_use = flag ? "none" : ["comments"];
    value.findings[1].youtube_use = [];
    const result = await saveResearchDossier(new InMemoryResearchDossierStore(), request({
      receipts: [...BASE_RECEIPTS, receipt("youtube_comments_read", { video: "fixture", records: 1 })],
      commentsRead: true,
    }, value));
    expect(result?.note).toContain(mismatch);
    expect(result?.note).toContain(useAdvice);
    expect(result?.note).not.toContain("Correct this");
  });
});

it("keeps a declared use as a private mark and rechecks a later none on the same run", async () => {
  const store = new InMemoryResearchDossierStore();
  const value = noneUsed();
  value.findings[0].youtube_use = ["search"];
  const first = request(withSearch, value);
  const refused = await saveResearchDossier(store, first);
  expect(refused?.disposition?.status).toBe("insufficient");
  expect(refused?.note).toContain(useAdvice);
  expect(store.snapshot()).toEqual([]);
  const later = { ...first, dossier: { given: true as const, value: noneUsed() } };
  const saved = await saveResearchDossier(store, later);
  expect(saved?.disposition?.status).toBe("saved");
  expect(store.snapshot()).toHaveLength(1);
  const payload = store.versionPayload(store.snapshot()[0]!.versionId)!;
  expect(payload.stamp).toMatchObject({
    prior_privacy_refusals: [{ rule: "youtube_reference", path: "findings[0].youtube_use" }],
  });
  expect(JSON.stringify(payload)).not.toContain(SEARCH);
  expect(JSON.stringify(payload.findings)).not.toContain("youtube_use");
  const unchecked = await saveResearchDossier(store, { ...later, receipts: [] });
  expect(unchecked?.disposition?.status).toBe("insufficient");
});

it.each(DOSSIER_FINDING_KINDS)("keeps backing independent and refuses declared use for %s", async kind => {
  const value = noneUsed();
  Object.assign(value.findings[0], { kind, rests_on: ["q1"] });
  const ordinary = await problemsOf(value, withSearch);
  if (kind === "not_known") expect(ordinary?.status).toBe("saved");
  else expect(ordinary?.problems).toContainEqual({ path: "findings[0]", rule: "finding_without_backing" });

  // Give each kind sufficient independent backing. It cannot excuse a declared use.
  if (kind !== "not_known") value.findings[0].rests_on = ["r1"];
  expect((await problemsOf(value, withSearch))?.status).toBe("saved");
  value.findings[0].youtube_use = ["search"];
  const refused = await saveResearchDossier(new InMemoryResearchDossierStore(), request(withSearch, value));
  expect(refused?.disposition?.problems).toEqual([{ path: "findings[0].youtube_use", rule: "youtube_material" }]);
  expect(refused?.note).toContain(useAdvice);
});

it("discards youtube_use before the digest and storage as well as the reading texts", async () => {
  const store = new InMemoryResearchDossierStore();
  const append = vi.spyOn(store, "append");
  const fields: string[] = [];
  const saved = await saveResearchDossier(store, request({
    ...withSearch, privacyReading: async texts => {
      fields.push(...texts.map(field => field.path));
      return { status: "pass" };
    },
  }, noneUsed()));
  expect(saved?.disposition?.status).toBe("saved");
  const write = append.mock.calls[0]![0];
  const stored = await store.readVersion(ACCOUNT, store.snapshot()[0]!.versionId);
  expect.soft(write.inputSha256).toBe(researchDossierDigest(researchDossierInputSchema.parse(dossier())));
  expect.soft(JSON.stringify(stored!.payload)).not.toContain("youtube_use");
  expect.soft(JSON.stringify(stored!.payload)).not.toContain(SEARCH);
  expect(fields).toContain("findings[0].claim");
  expect.soft(fields.some(path => path.includes("youtube_use"))).toBe(false);
  expect((await saveResearchDossier(store, request()))?.disposition?.status).toBe("duplicate");
});

it("can miss a paraphrase in another language outside the conclusions", async () => {
  const value = noneUsed();
  value.open_trails = ["Una pista procedía de la plataforma de vídeos del botón rojo."];
  expect((await problemsOf(value, withSearch))?.status).toBe("saved");
  value.open_trails = ["Una pista procedía de YouTube."];
  expect((await problemsOf(value, withSearch))?.problems).toContainEqual({
    path: "open_trails[0]", rule: "youtube_reference",
  });
});

describe("exact youtube_use inputs and actionable diagnostics", () => {
  it.each([
    { use: [] }, { use: ["claim", "claim"] }, { use: ["Search"] }, { use: "search" },
    { use: ["none"] }, { use: ["details", "none"] }, { use: "None" }, { use: null },
  ])("rejects $use in both schemas even without a receipt", async ({ use }) => {
    const value = noneUsed();
    value.findings[1].youtube_use = use;
    for (const schema of [researchDossierInputSchema, RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA]) {
      expect(schema.safeParse(value).success).toBe(false);
    }
    const result = await saveResearchDossier(new InMemoryResearchDossierStore(), request({}, value));
    expect(result?.disposition?.problems).toEqual([{ path: "findings[1].youtube_use", rule: "youtube_use_required" }]);
    expect(result?.note).toContain(missingAdvice);
    expect(result?.note).not.toContain(useAdvice);
  });

  it("keeps the declaration in the schema that omits population_key and honors the top-level fallback", async () => {
    const value = noneUsed();
    const all = ["comments", "claim", "details", "search"];
    value.findings[1].youtube_use = all;
    for (const schema of [researchDossierInputSchema, RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA]) {
      expect(schema.parse(value).findings[1]!.youtube_use).toEqual(all);
    }
    const fallback = researchDossierFromCall({ later_inputs: {}, research_dossier: value });
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(), request({ dossier: fallback }));
    expect(refused?.note).toContain(useAdvice);
    const nested = researchDossierFromCall({ later_inputs: { research_dossier: noneUsed() }, research_dossier: value });
    expect((await saveResearchDossier(new InMemoryResearchDossierStore(), request({ dossier: nested })))?.disposition?.status)
      .toBe("saved");
    value.findings[1].population_key = "adults";
    expect(researchDossierInputSchema.safeParse(value).success).toBe(true);
    expect(RELEASED_RESEARCH_DOSSIER_INPUT_SCHEMA.safeParse(value).success).toBe(false);
  });

  it.each(["missing", "malformed", "use"])("keeps the path and advice for %s after shortening to 50 problems", async mode => {
    const value = noneUsed();
    value.results = Array.from({ length: 60 }, (_, i) => ({ ...value.results[0], id: "r" + i, study: "absent" }));
    if (mode === "missing") delete value.findings[1].youtube_use;
    if (mode === "use") value.findings[1].youtube_use = ["claim"];
    if (mode === "malformed") {
      value.findings[1].youtube_use = [];
      for (const result of value.results) delete result.outcome;
    }
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(), request(withSearch, value));
    expect(refused?.disposition?.problems).toHaveLength(50);
    expect(refused?.disposition?.problems).toContainEqual({
      path: "findings[1].youtube_use", rule: mode === "use" ? "youtube_material" : "youtube_use_required",
    });
    expect(refused?.note).toContain("findings[1].youtube_use");
    expect(refused?.note).toContain(mode === "use" ? useAdvice : missingAdvice);
    if (mode === "use") {
      expect(refused?.note).toContain(mismatch);
      expect(refused?.note).not.toContain("Correct this");
    }
  });

  it("keeps a signed held position final despite none and a missing sibling declaration", async () => {
    const value = noneUsed();
    value.findings[0].card_finding = 2;
    delete value.findings[1].youtube_use;
    const refused = await saveResearchDossier(new InMemoryResearchDossierStore(), request({
      ...withSearch, cardFindings: 2, finalizationReceipt: receipt("finalization", {
        status: "ready", target: TARGET_DIGEST, answer: ANSWER_DIGEST, held: ["2"],
      }),
    }, value));
    expect(refused?.disposition?.problems).toContainEqual({ path: "findings[0].card_finding", rule: "held_card_finding" });
    expect(refused?.note).toContain(useAdvice);
    expect(refused?.note).not.toContain("Correct this");
  });
});
