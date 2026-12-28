import { createHash } from "node:crypto";
import type { ShownFinding } from "./page-data.js";
import { contactDetailKinds } from "./contact-check.js";
import { pageGuardProblems, withoutFormatCharacters } from "./page-guard.js";

/**
 * Reader texts: each shown finding said for a person with five seconds and no training in research (the owner, 18 Nov
 * 2026, question 340c, and its direction 350a; again on 1 Dec 2026: Atlas finding pages "aren't readable or useful").
 * A finding's own fields are the research record, written by the research AI while the papers were open; they stay on
 * the page, under "The finding as the research recorded it". A reader text sits above them and says the same thing in
 * everyday words: the takeaway as one sentence, how much in people out of 100, how sure and why, what was studied, and
 * what it shows and doesn't. HRP asks for each of these (OutputFormatting: CountsOutOf100WithEvidenceGrade,
 * BottomLineEvenWhenUncertain, PlainLanguageThenTechnicalNuance, RelativeMeasureNeedsAbsoluteContext).
 *
 * The texts are kept here, reviewed in pull requests and shipped with a release, so every word a page shows was read
 * before it went live. Each was written from the finding's page and its sources (the numbers from the papers
 * themselves, never from memory) and checked by a second model, from another company where one was available, for
 * whether it says more or less than the sources do and for the glance test: someone who sees only the title and the
 * "how much" line can say what it is about, how much it helps or harms, and how sure anyone is.
 *
 * The program checks only what is exact (readerTextProblems): lengths, the page guard every page text passes, no
 * control or format characters, and that every number in the title is also in the "how much" line, so a title can't
 * rest on a figure the page doesn't show (Codex's review of the direction, 18 Nov 2026: "Titles must match their
 * numbers"). Whether a text is faithful is a judgment of meaning, made by the models that wrote and checked it and by
 * review, never by a word list.
 */
export interface AtlasReaderText {
  /** SHA-256 of the shown finding this wording was checked against. Unbound texts are never shown. */
  findingDigest?: string;
  /** V2 evidence binding; a legacy binding alone cannot publish a summary. */
  evidenceDigest?: string;
  /** An owner hold pending a grade decision; never displayed or rebound. */
  held?: string;
  /** What the recorded binary figures count; both forms are supplied, never guessed. */
  counted?: { singular: string; plural: string };
  /** The takeaway as one true sentence in everyday words: what happens, which way, roughly how much, how sure. */
  title: string;
  /** The question the finding answers, as a person would ask it. */
  question: string;
  /**
   * How much: people out of 100 (or 1,000 for rarer outcomes) in each group over the follow-up, and the difference; or,
   * when the study gave no such numbers, what it gave instead and that it can't be turned into people out of 100.
   */
  howMuch: string;
  /** Why the finding's grade (its certainty) is what it is, in a few words. */
  howSureWhy: string;
  /** The proposition this certainty rating is about, after “How sure are we that”. */
  sureOf?: string;
  /** Whom it applies to, in everyday words, and whom it wasn't tested in when that matters. */
  who: string;
  /** What was studied: the kind of study, how many people, who, where and when. */
  studied: string;
  /** What it shows and what it doesn't, with the rest of the picture a person needs to weigh it. */
  means: string;
  /** What evidence would change it, in everyday words. */
  wouldChange: string;
  /** Further study details, read under a fold; absence preserves the original layout. */
  more?: Array<{ under: string; text: string }>;
  /** Where the numbers above come from: identifiers as doi:, pmid: or pmcid:, each a source the page links. */
  numbersFrom: string[];
  /** The day the text was written, YYYY-MM-DD. */
  written: string;
  /** Who wrote and who checked it, by model, in plain words. */
  checkedBy: string;
  /**
   * How much in one line, shown large at the top of the page (the Atlas's next design, 1 Dec 2026, section 4: "one big
   * line for how much, then the detail"): the "how much" line's key figure, with no number the "how much" line doesn't
   * give. The page puts the fixed word for how sure beside it.
   */
  howMuchLine?: string;
  /**
   * The studies, one per row (route A of the same design): each study the text names, with its result as the text gives
   * it, so the page can set them side by side. Every number in a row is also in the text's own sentences.
   */
  studies?: AtlasReaderStudies;
}

/** The studies a reader text sets side by side, on one shared scale. */
export interface AtlasReaderStudies {
  /** What the scale measures, in everyday words: "change in the asthma rate per extra milligram of vaccine aluminum". */
  scale: string;
  rows: AtlasReaderStudy[];
}

/** One study in a reader text's study chart. */
export interface AtlasReaderStudy {
  /** The study as a reader would name it: "US study". */
  name: string;
  /** Which of the text's numbersFrom it is. */
  source: string;
  /** How it was done: people assigned to groups by chance, people observed as they were, or another way. */
  design: "randomized" | "observational" | "other";
  /** How many people it studied, as the text gives it. */
  people?: number;
  /** Whether the text gives that number as "about": the page says "about" too. */
  peopleApprox?: boolean;
  /** How and where, in a few words: "medical records at seven US health systems". */
  where?: string;
  results: AtlasReaderStudyResult[];
}

/** One result of a study in a reader text's study chart. */
export interface AtlasReaderStudyResult {
  /** Whom the result is for, in everyday words. */
  group: string;
  /**
   * A stored description of the study's result. For numerical rows, "higher" and "lower" describe the point
   * estimate's direction; legacy "no_difference" rows remain readable. The rendered words use the actual numbers.
   */
  finding: "higher" | "lower" | "no_difference" | "not_given";
  /** The middle value on the scale, as a percentage change: 12 for 12% higher, -5 for 5% lower. */
  percent?: number;
  /** The study’s reported interval endpoints, given together. */
  low?: number;
  high?: number;
}

export const ATLAS_READER_TEXT_LIMITS = {
  title: 100,
  titleWords: 12,
  question: 160,
  howMuch: 452, // Five exact owner edits, 26 Dec: the longest needs 452 characters.
  howSureWhy: 450,
  sureOf: 100,
  who: 260,
  studied: 260,
  means: 720,
  wouldChange: 300,
  moreEntries: 12,
  moreUnder: 60,
  moreText: 450,
  moreCharacters: 2400,
  visibleWordsWithMore: 300,
  numbersFrom: 6,
  checkedBy: 290,
  howMuchLine: 170,
  studyScale: 120,
  studyRows: 6,
  studyName: 40,
  studyWhere: 100,
  studyResults: 4,
  studyGroup: 120,
  /** The scale's ends, as percentage changes: from 99% lower to ten times higher. */
  studyPercentLowest: -99,
  studyPercentHighest: 900,
} as const;

const STUDY_DESIGNS = new Set(["randomized", "observational", "other"]);
const STUDY_FINDINGS = new Set(["higher", "lower", "no_difference", "not_given"]);

/** An identifier a reader text cites for its numbers, in the form the pages link (sourceLink in pages.ts). */
export const READER_SOURCE_IDENTIFIER = /^(?:doi:10\.\d{4,9}\/[^\s]{1,200}|pmid:[1-9][0-9]{0,8}|pmcid:PMC[1-9][0-9]{0,9})$/u;

// A control character or a format character other than the zero-width non-joiner and joiner, as challenge marks refuse.
const FORMAT_OR_CONTROL = /(?![‌‍])[\p{Cc}\p{Cf}]/u;
const NUMBER = /\d+(?:[.,]\d+)*/gu;

const words = (text: string) => text.trim().split(/\s+/u).filter((word) => word !== "").length;
const numbersIn = (text: string) => [...text.matchAll(NUMBER)].map((match) => match[0].replace(/,/gu, ""));

/** What is wrong with one text a page shows, by the rules every reader text's words pass. */
function shownTextProblems(field: string, value: unknown, limit: number): string[] {
  const problems: string[] = [];
  if (typeof value !== "string" || value.trim() !== value || value.length === 0) problems.push(`${field}: empty or untrimmed`);
  else if (value.length > limit) problems.push(`${field}: longer than ${limit} characters`);
  if (typeof value === "string" && FORMAT_OR_CONTROL.test(value)) problems.push(`${field}: a control or format character`);
  if (typeof value === "string" && pageGuardProblems(value).length > 0) problems.push(`${field}: the page guard refuses it`);
  // Contact details, as every published text is screened (publication.ts, textHoldReasons), read as a reader sees it.
  if (typeof value === "string" && contactDetailKinds(withoutFormatCharacters(value)).length > 0) {
    problems.push(`${field}: contact details`);
  }
  return problems;
}

/** The fold is optional; an explicitly supplied fold must have actual entries. Both parts are public text. */
function moreProblems(more: unknown): string[] {
  const limits = ATLAS_READER_TEXT_LIMITS;
  if (more === undefined) return [];
  if (!Array.isArray(more) || more.length === 0 || more.length > limits.moreEntries) {
    return [`more: 1 to ${limits.moreEntries} entries`];
  }
  const problems: string[] = [];
  let characters = 0;
  // Array iteration also visits holes, unlike forEach (a malformed JS object is not a valid JSON fold).
  for (const [index, entry] of more.entries()) {
    const at = `more[${index}]`;
    if (entry === null || typeof entry !== "object" || Array.isArray(entry) ||
        Object.keys(entry).length !== 2 || !Object.hasOwn(entry, "under") || !Object.hasOwn(entry, "text")) {
      problems.push(`${at}: expected under and text`);
      continue;
    }
    problems.push(...shownTextProblems(`${at}.under`, entry.under, limits.moreUnder));
    problems.push(...shownTextProblems(`${at}.text`, entry.text, limits.moreText));
    characters += (typeof entry.under === "string" ? entry.under.length : 0) + (typeof entry.text === "string" ? entry.text.length : 0);
  }
  if (characters > limits.moreCharacters) problems.push(`more: longer than ${limits.moreCharacters} characters together`);
  return problems;
}

/** All authored fold strings for readers of the whole public summary. Labels are reportable/searchable,
 * but only the prose sentences can supply a chart's required number. Safe on invalid entries during validation. */
export function readerMoreStrings(text: AtlasReaderText, includeLabels = true): string[] {
  return (Array.isArray(text.more) ? text.more : []).flatMap(entry =>
    (includeLabels ? [entry?.under, entry?.text] : [entry?.text]).filter((part): part is string => typeof part === "string"));
}

/** A number as the text check reads it: its absolute value, with no sign or thousands separator. */
const numberWords = (value: number) => String(Math.abs(value));

/**
 * What is wrong with a reader text's study chart, by exact rules: each row names one of the text's sources, every number
 * in a row is in the text's own sentences (so a chart can show nothing the words don't say), a range has both ends with
 * the middle value between them, and the direction matches the numbers: a range that includes no difference is "no
 * difference", and one that leaves it out is higher or lower by which side it is on.
 */
function studiesProblems(text: AtlasReaderText, sentenceNumbers: ReadonlySet<string>): string[] {
  const studies = text.studies;
  if (studies === undefined) return [];
  const limits = ATLAS_READER_TEXT_LIMITS;
  const problems = shownTextProblems("studies.scale", studies.scale, limits.studyScale);
  const inSentences = (field: string, value: number | string | undefined) => {
    if (value === undefined) return;
    const numbers = typeof value === "number" ? [numberWords(value)] : numbersIn(value);
    for (const number of numbers) {
      if (!sentenceNumbers.has(number)) problems.push(`${field}: the number ${number} is not in the text's sentences`);
    }
  };
  if (typeof studies.scale === "string") inSentences("studies.scale", studies.scale);
  if (!Array.isArray(studies.rows) || studies.rows.length === 0 || studies.rows.length > limits.studyRows) {
    problems.push(`studies.rows: 1 to ${limits.studyRows} studies`);
    return problems;
  }
  studies.rows.forEach((row, index) => {
    const at = `studies.rows[${index}]`;
    problems.push(...shownTextProblems(`${at}.name`, row.name, limits.studyName));
    if (typeof row.name === "string") inSentences(`${at}.name`, row.name);
    if (row.where !== undefined) {
      problems.push(...shownTextProblems(`${at}.where`, row.where, limits.studyWhere));
      if (typeof row.where === "string") inSentences(`${at}.where`, row.where);
    }
    if (!text.numbersFrom.includes(row.source)) problems.push(`${at}.source: not one of numbersFrom`);
    if (!STUDY_DESIGNS.has(row.design)) problems.push(`${at}.design: randomized, observational or other`);
    if (row.people !== undefined) {
      if (!Number.isSafeInteger(row.people) || row.people < 1) problems.push(`${at}.people: a whole number of people`);
      else inSentences(`${at}.people`, row.people);
    }
    if (!Array.isArray(row.results) || row.results.length === 0 || row.results.length > limits.studyResults) {
      problems.push(`${at}.results: 1 to ${limits.studyResults} results`);
      return;
    }
    row.results.forEach((result, resultIndex) => {
      const where = `${at}.results[${resultIndex}]`;
      problems.push(...shownTextProblems(`${where}.group`, result.group, limits.studyGroup));
      if (typeof result.group === "string") inSentences(`${where}.group`, result.group);
      if (!STUDY_FINDINGS.has(result.finding)) problems.push(`${where}.finding: higher, lower, no_difference or not_given`);
      const values = [result.percent, result.low, result.high];
      if (values.some((value) => value !== undefined && (typeof value !== "number" || !Number.isFinite(value) ||
        value < limits.studyPercentLowest || value > limits.studyPercentHighest))) {
        problems.push(`${where}: a value off the scale (${limits.studyPercentLowest}% to ${limits.studyPercentHighest}%)`);
        return;
      }
      for (const [name, value] of [["percent", result.percent], ["low", result.low], ["high", result.high]] as const) {
        inSentences(`${where}.${name}`, value);
      }
      if ((result.low === undefined) !== (result.high === undefined)) problems.push(`${where}: a range needs both ends`);
      if (result.percent === undefined) {
        if (result.low !== undefined || result.high !== undefined) problems.push(`${where}: a range needs its middle value`);
        if (result.finding === "higher" || result.finding === "lower") problems.push(`${where}: higher or lower needs its number`);
        return;
      }
      if (result.finding === "not_given") problems.push(`${where}: a result with its number is not "not_given"`);
      if (result.low !== undefined && result.high !== undefined) {
        if (!(result.low <= result.percent && result.percent <= result.high)) problems.push(`${where}: the middle value is outside its range`);
      }
      if ((result.finding === "higher" && result.percent <= 0) || (result.finding === "lower" && result.percent >= 0)) {
        problems.push(`${where}: its number goes the other way`);
      }
    });
  });
  return problems;
}

/** What is wrong with a reader text, by the exact rules above; empty when nothing is. */
export function readerTextProblems(text: AtlasReaderText): string[] {
  const problems: string[] = [];
  if (text.findingDigest !== undefined && !/^[a-f0-9]{64}$/u.test(text.findingDigest)) problems.push("findingDigest: not SHA-256");
  if (text.evidenceDigest !== undefined && !/^[a-f0-9]{64}$/u.test(text.evidenceDigest)) problems.push("evidenceDigest: not SHA-256");
  const limits = ATLAS_READER_TEXT_LIMITS;
  problems.push(...moreProblems(text.more));
  if (text.more !== undefined) {
    const visible = [text.howMuchLine, text.howMuch, text.howSureWhy, text.means, text.who, text.studied];
    const count = visible.reduce((sum, value) => sum + (typeof value === "string" ? words(value) : 0), 0);
    if (count > limits.visibleWordsWithMore) problems.push(`visible text: more than ${limits.visibleWordsWithMore} words`);
  }
  if (text.held !== undefined && (typeof text.held !== "string" || text.held.trim() === "")) problems.push("held: missing reason");
  if (text.counted !== undefined) {
    problems.push(...shownTextProblems("counted.singular", text.counted?.singular, 40));
    problems.push(...shownTextProblems("counted.plural", text.counted?.plural, 40));
  }
  const texts: Array<[keyof AtlasReaderText, string, number]> = [
    ["title", text.title, limits.title],
    ["question", text.question, limits.question],
    ["howMuch", text.howMuch, limits.howMuch],
    ["howSureWhy", text.howSureWhy, limits.howSureWhy],
    ["who", text.who, limits.who],
    ["studied", text.studied, limits.studied],
    ["means", text.means, limits.means],
    ["wouldChange", text.wouldChange, limits.wouldChange],
    ["checkedBy", text.checkedBy, limits.checkedBy],
  ];
  for (const [field, value, limit] of texts) problems.push(...shownTextProblems(field, value, limit));
  if (text.sureOf !== undefined) problems.push(...shownTextProblems("sureOf", text.sureOf, limits.sureOf));
  if (words(text.title) > limits.titleWords) problems.push(`title: more than ${limits.titleWords} words`);
  const howMuchNumbers = new Set(numbersIn(text.howMuch));
  for (const number of numbersIn(text.title)) {
    if (!howMuchNumbers.has(number)) problems.push(`title: the number ${number} is not in the "how much" line`);
  }
  if (text.howMuchLine !== undefined) {
    problems.push(...shownTextProblems("howMuchLine", text.howMuchLine, limits.howMuchLine));
    if (typeof text.howMuchLine === "string") {
      for (const number of numbersIn(text.howMuchLine)) {
        if (!howMuchNumbers.has(number)) problems.push(`howMuchLine: the number ${number} is not in the "how much" line`);
      }
    }
  }
  const sentenceNumbers = new Set([text.title, text.howMuch, text.howSureWhy, text.who, text.studied, text.means,
    text.wouldChange, ...readerMoreStrings(text, false)].flatMap((value) => typeof value === "string" ? numbersIn(value) : []));
  if (!Array.isArray(text.numbersFrom) || text.numbersFrom.length === 0 || text.numbersFrom.length > limits.numbersFrom) {
    problems.push(`numbersFrom: 1 to ${limits.numbersFrom} identifiers`);
  } else {
    for (const identifier of text.numbersFrom) {
      if (!READER_SOURCE_IDENTIFIER.test(identifier)) problems.push(`numbersFrom: ${identifier} is not doi:, pmid: or pmcid:`);
    }
    problems.push(...studiesProblems(text, sentenceNumbers));
  }
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(text.written)) problems.push("written: not YYYY-MM-DD");
  return problems;
}

/**
 * The reader texts, by publication number. Each finding's numbers were read from its papers on the day it was written
 * (the abstract on PubMed and, where the finding rests on a table, that table), and nothing else is in them.
 */
export const ATLAS_READER_TEXTS: Readonly<Record<string, AtlasReaderText>> = {
  "P-1284": {
    title: "One US study linked vaccine aluminum to slightly more asthma; Denmark's didn't",
    question: "Is the aluminum in baby vaccines linked to asthma?",
    howMuch: "About 2 in 100 US children without eczema had lasting asthma between ages 2 and 5 (children with " +
      "eczema, who get it more, were counted apart). Each extra milligram of vaccine aluminum went with a 19% " +
      "higher rate (range 14% to 25%), and 12% (range 1% to 24%) in children vaccinated on time. If aluminum were " +
      "the cause, that 12% is roughly 1 more child in 400 per extra milligram.",
    howSureWhy: "One observational study: children who got more aluminum may differ in ways the records miss, and a " +
      "nearly four times larger Danish study found no link.",
    who: "US children aged 2 to 5, by how much vaccine aluminum they got before age 2. The US study says nothing about " +
      "older children or adults.",
    studied: "Medical records of about 327,000 children at seven US health systems; asthma counted between ages 2 " +
      "and 5, up to the end of 2017. The 12% is from the 188,593 without eczema vaccinated on time. Most got about 4 " +
      "milligrams by age 2.",
    means: "It shows a link, not that aluminum causes asthma: the authors call the effect small and note that " +
      "other differences between children may explain it. The link was weaker, but still there, in children " +
      "vaccinated on time. In children with eczema (6 in 100 had asthma) the rate was 26% higher per milligram " +
      "overall (range 7% to 49%), but not clearly higher in those vaccinated on time. A check on injuries, which " +
      "aluminum can't cause, found no link; the authors say such checks are hard to read. A Danish study of " +
      "1,224,176 children found no rise in asthma, or in 49 other chronic conditions, with more vaccine aluminum.",
    wouldChange: "Another study with independent records that measures each child's aluminum dose, diagnoses asthma " +
      "the same way everywhere and accounts for differences between families and homes.",
    numbersFrom: ["doi:10.1016/j.acap.2022.08.006", "doi:10.7326/ANNALS-25-00997"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from both papers' abstracts and the US study's full text, and checked " +
      "sentence by sentence against them by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Lasting asthma, US children (no eczema, vaccinated on time): about 1 more in 400 per extra mg if " +
      "due to aluminum; Denmark: no rise",
    studies: {
      scale: "how much higher or lower the asthma rate was per extra milligram of vaccine aluminum by age 2",
      rows: [
        {
          name: "US study",
          source: "doi:10.1016/j.acap.2022.08.006",
          design: "observational",
          people: 327000,
          peopleApprox: true,
          where: "medical records at seven US health systems; lasting asthma at ages 2 to 5",
          results: [
            { group: "Children without eczema, vaccinated on time (188,593)", finding: "higher", percent: 12, low: 1, high: 24 },
            { group: "All children without eczema", finding: "higher", percent: 19, low: 14, high: 25 },
            { group: "All children with eczema", finding: "higher", percent: 26, low: 7, high: 49 },
            { group: "Children with eczema, vaccinated on time", finding: "no_difference" },
          ],
        },
        {
          name: "Danish study",
          source: "doi:10.7326/ANNALS-25-00997",
          design: "observational",
          people: 1224176,
          where: "national registers",
          results: [{ group: "All children", finding: "no_difference" }],
        },
      ],
    },
  },
  "P-1283": {
    findingDigest: "5cdc991ef4b782874b63d56b9427f4863c1b146acc25382bad071d68961d8c97",
    evidenceDigest: "11cf7b547bf9010d647d3f22675bf1b8600c69a7f9bd215a614267bafaa8b772",
    title: "California-to-Alaska hunter-gatherers: more aquatic food linked to more inequality",
    question: "What went with inequality, such as ranks within kin groups and slavery, among hunter-gatherers from California to Alaska?",
    howMuch: "Groups, not people, were scored: each of 89 got 0 to 3, one point each for unequal sharing of food and goods, ranks within kin groups, and slavery. The 34 Northwest Coast groups averaged 2.7 (diet about 80% aquatic, mainly salmon), the 55 California groups 0.5 (about 23%), though California was more crowded (0.62 against 0.36 people per square kilometer). Diet shares are estimates from old records.",
    sureOf: "hunter-gatherer groups that ate more aquatic food were more unequal",
    howSureWhy: "The link is clear, but the biggest fish-eaters lived farther north, and living north went with inequality almost as strongly, so fish and place can't be fully told apart. It is one moment in time.",
    who: "Hunter-gatherers from southern California to southeast Alaska around first contact with Europeans, many of them inland. Not studied: the Chumash (no data), farmers, other regions or modern societies.",
    studied: "89 Indigenous groups, from records made mostly in the first half of the 20th century, from people describing their grandparents' time. Four explanations were tested: scarce food, crowding or community size, raiding, and control of rich food sites.",
    means: "Owned fishing sites went with more inequality. Owned plant-gathering sites were nearly as common in the more equal California groups. The authors think a few could control rich salmon runs, but didn't measure food concentration. Scarce food, crowding and community size showed little or no link; the authors call this preliminary. Raiding, far commoner on the Northwest Coast, added little; they think it likelier a result, but can't rule out a cause. In a study of 408 societies, farmers too, larger peoples more often had inherited classes. A critic says the score is circular, as it counts unequal food; the authors say it counts how food was shared. All this shows a link, not a cause.",
    wouldChange: "Other teams' tests in other regions, methods that better separate diet from place and shared ancestry, and archaeology showing what came first: fishing, crowding, raiding or inequality.",
    numbersFrom: [
      "doi:10.1073/pnas.2016134118",
      "doi:10.1007/s10814-025-09215-y",
      "doi:10.1017/ehs.2021.32"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the main paper's full text and parts of two others; the finding was checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Inequality score (0–3): Northwest Coast 2.7 (diet about 80% aquatic), California 0.5 (about 23%); cause not shown"
  },
  "P-1279": {
    findingDigest: "89bbe06b71e6d117e4dea48fbc555ad6717b379ae1d42f7936dc5d3a241a38d7",
    evidenceDigest: "a90c189ddcd80776318ef4ea701c537431c6217fe99bafda86bc4f6d2067d3a2",
    title: "Past settlements ranked largest locally tended to have more unequal house sizes",
    question: "Were house sizes more unequal in past settlements ranked largest in their area than in those ranked smallest?",
    howMuch: "Houses, not people: 1,173 sites scored 0 (all the same size) to 1 (most unequal); average 0.30, or 0.22 at the 121 where farming wasn't common. Our example: nine in ten houses alike, the tenth six times as big, gives 0.30; four times as big, about 0.20. From early farming to empires, sites ranked largest in their area averaged about 0.10 above the smallest. The gap tended to grow; other differences may explain some.",
    sureOf: "past settlements ranked largest in their area had more unequal house sizes",
    howSureWhy: "A fairly consistent link worldwide, not proof of cause. House size only stands in for wealth, sites were picked by available data, and grand buildings, dug more often, can skew scores.",
    who: "Preindustrial societies with measurable house remains. Sites after about AD 1 in Eurasia or AD 1500 in the Americas weren't sought systematically, but many Roman-age ones in Britain are included.",
    studied: "47,019 house remains at 1,173 sites over 10,000 years, mostly Asia, Europe and the Americas (14 in Africa, 24 in Oceania). Each site's size rank was relative to other settlements in its area.",
    means: "A link, not a cause: the authors leave open which came first, unequal houses or size ranking. With farming and other factors counted in, the link held in all 4 periods after farming spread. Before that no clear link showed, but most sites then weren't in a ranking. There are exceptions: some high-ranked Greek towns had very equal houses. Two later studies, one with largely the same data, asked about actual size, not local rank. In Southwest Asia, larger settlements were clearly more unequal only in states and empires; in central Europe's Carpathian Basin, they weren't found to be.",
    wouldChange: "Independent, more representative samples with direct measures of wealth, more sites from under-represented mobile and tropical societies, Africa and Oceania, and studies designed to test whether ranking among settlements causes unequal houses, or the reverse.",
    numbersFrom: [
      "doi:10.1073/pnas.2400691122",
      "doi:10.1126/sciadv.adu0323",
      "doi:10.1371/journal.pone.0355479"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the main paper's full text and parts of two others; the finding was checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Early farming to empires, house-size inequality (0 all alike, 1 most unequal): largest-ranked sites about 0.10 above smallest"
  },
  "P-1276": {
    findingDigest: "306a30b0244198fa68117acfa1ec2f5e697964c0302f8f652bc46a75892eaff1",
    evidenceDigest: "d9d5050026b7bcbf7c9446be8b4a8913207f07516e890e269b0ef2cb3da109c3",
    counted: { singular: "office", plural: "offices" },
    title: "In one test, saying visitors were donors got more top-level congressional meetings",
    question: "Does telling a US House office that visitors are campaign donors get them a meeting with the member or chief of staff?",
    howMuch: "All visitors were local campaign donors. At random, offices were told so (64) or told only that they were constituents (127). A meeting with the member of Congress or chief of staff took place at 8 of the 64 (12.5 in 100) and 3 of the 127 (2.4 in 100): 10.1 more in 100. With so few, the true gap could be 2.7 to 20.5 (AskRigor's sum). About half of all offices gave some meeting, mostly with less senior staff.",
    sureOf: "telling House offices that visitors are donors gets the visitors more senior meetings",
    howSureWhy: "Offices were assigned by chance, but it rests on 11 top-level meetings, one group and one bill. It held after allowing for five comparisons; one overall test was borderline. No repeat was found.",
    who: "Offices of 191 US House members of one party in 2013 who hadn't signed on to a bill to ban a chemical. It measured who met the visitors, not whether votes or laws changed.",
    studied: "A randomized field experiment: in June to August 2013 a liberal group backing the bill asked 191 House offices to meet about a dozen local people from the group, all past campaign donors. A third of offices, picked at random, were told so.",
    means: "It shows access, not bought votes or laws, nor what one person gets by saying they donate. The bill never came to a vote, and the same small share of offices in both groups signed on to it. Donors didn't clearly get more meetings, only more senior ones. For the lawmaker alone (5 of 64 against 3 of 127), the gap could be chance. In two experiments about any meeting or reply, donors did no clearly better than constituents or voters: 436 congressional staffers judged a made-up request; 1,392 US local governments got a records request. Offices weren't told the donations went to their own member, but may have assumed it. The group's staff knew who was told, a possible bias, but used scripts.",
    wouldChange: "Repeat experiments with other groups, issues, parties and election cycles, and studies of whether and why offices give donors more access, and whether that changes how officials vote or which laws pass.",
    numbersFrom: [
      "doi:10.1111/ajps.12180",
      "doi:10.1177/10659129221098743",
      "doi:10.30636/jbpa.32.111"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the paper's full text and parts of two others; finding checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Gave a meeting with the lawmaker or chief of staff: 8 of 64 offices told visitors were donors, 3 of 127 not told"
  },
  "P-1251": {
    findingDigest: "ef6203fee9fec0ee8dc4f24e3e7f56d6e9f58b4b11e0067515c9467adc4575dc",
    evidenceDigest: "41b5e2b20e8f91f2fb0980c89f988d5630356ee9f89bf2bf5a1517fdd60765d5",
    title: "Emotional awareness and expression therapy eased older veterans' pain more than CBT",
    question: "Does emotional awareness and expression therapy ease chronic pain more than CBT?",
    howMuch: "Larger veteran trial: pain reduced by at least 30% in 63 in 100 on emotional awareness and expression therapy (EAET) vs 17 on cognitive behavioral therapy (CBT, usual talk therapy for pain); 6 months later, 40 vs 14. Average pain fell 2.2 out of 10 vs 0.6; at 6 months 1.3 vs 0.3. In fibromyalgia, EAET didn't clearly beat CBT on average pain or 30% relief.",
    sureOf: "emotional awareness and expression therapy eases older veterans' pain more than CBT",
    howSureWhy: "Both veteran trials found less pain with EAET, but they were small, by one team with a developer of EAET, and patients knew their therapy. In the larger, CBT had more trainee therapists than EAET.",
    who: "Older US veterans (average 72-74, 92% men) with lasting muscle or joint pain, not nerve pain or only hip or knee arthritis. The fibromyalgia trial: adults averaging 49, 94% women.",
    studied: "LA veterans' hospital trials (2020, 2024): 53 and 126 veterans assigned at random to 9 EAET or CBT sessions. Michigan: 230 adults with fibromyalgia, a condition involving widespread pain, assigned at random in groups to 8 sessions of EAET, CBT or education.",
    means: "In EAET, people face avoided feelings tied to trauma or stress, such as grief or rage, and put them into words; in CBT they learn coping skills such as muscle relaxation. In the larger veteran trial, EAET also did better on depression and felt change, not clearly on pain disrupting life. In the smaller, about 4 in 10 on EAET got at least 30% relief; on CBT, one person. In fibromyalgia, average pain (the main measure) didn't clearly differ at 6 months; EAET did better on 3 side measures: symptoms, widespread pain, pain halved (22.5 vs 8.3 in 100). Some there had worse pain or sleep on EAET, mostly briefly; a few veterans had worse pain on either. An EAET developer who is paid to teach it worked on all 3 trials.",
    wouldChange: "Larger trials by independent teams, in younger people, women and people who aren't veterans, with different kinds of chronic pain. Larger trials against CBT are already running, but none is fully independent: a developer of EAET or the veterans' team takes part in each.",
    numbersFrom: [
      "doi:10.1001/jamanetworkopen.2024.15842",
      "doi:10.1093/pm/pnaa145",
      "doi:10.1097/j.pain.0000000000001036"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from two trials' full texts, one's abstract and one's register entry; the finding was checked by two other Claude agents. Gemini 4 (Google) read an earlier version. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Older veterans with pain reduced by at least 30%: 63 in 100 on EAET, 17 on CBT; 6 months: 40 vs 14"
  },
  "P-1248": {
    title: "MDMA results can differ with the product taken and how it's given",
    question: "Why do reports about MDMA's safety and benefits sometimes disagree?",
    howMuch: "A guide to reading MDMA evidence, backed by careful but small lab trials. Blood sodium fell too " +
      "low in 30 of 81 volunteers who could drink freely and in 0 of 15 told to limit fluids in a " +
      "separate trial. MDMA comes in two mirror-image forms (like left and right hands): in 24 " +
      "volunteers the S form felt stronger than the R form at the doses given, perhaps only because it " +
      "is more potent.",
    howSureWhy: "Its examples come from careful but small lab studies of screened healthy volunteers; how much " +
      "each factor matters outside the lab isn't known.",
    who: "Anyone weighing conflicting reports on MDMA, in therapy or street use, or on other drugs and " +
      "treatments. The factors are questions to check, not proven explanations for any one report.",
    studied: "Three studies: 21 ecstasy users given MDMA, methamphetamine or a dummy pill (Chicago, 2010); 24 " +
      "healthy volunteers given ordinary MDMA, each mirror-image form or a dummy pill (Switzerland); " +
      "and blood sodium in 96 volunteers in 4 Swiss trials (2017 to 2022).",
    means: "When reports about MDMA disagree, the difference may come from what was really taken (purity, " +
      "mirror-image forms, by-products), the dose, or how it was given, such as how much people drank. " +
      "The finding says to state which of these were measured and to keep guesses and personal stories " +
      "apart from measured differences: in one trial MDMA made users feel more loving yet worse at " +
      "spotting fear in faces. It doesn't say any one factor explains a particular good or bad " +
      "experience.",
    wouldChange: "Repeated studies in people that use chemically checked products, record outcomes carefully and " +
      "follow people over time.",
    numbersFrom: ["doi:10.1001/jamanetworkopen.2024.45278","doi:10.1038/s41386-024-01972-6","doi:10.1016/j.biopsych.2010.08.003"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the three studies' full texts, and checked sentence by sentence " +
      "against them by Gemini 4 (Google); its corrections are in.",
  },
  "P-1247": {
    title: "Unlike research MDMA, street MDMA varies widely in strength and content",
    question: "Is the MDMA sold on the street the same as the MDMA tested in studies?",
    howMuch: "Of 222 MDMA powders or crystals seized in New South Wales, Australia (2021 to 2025), purity " +
      "ranged from 4% to 82%, half at 74% or more (measured as 'free base', which doesn't count the " +
      "salt part of the drug, so even pure powder scores under 100%). Of all 1,067 samples where MDMA " +
      "was the main drug (pills, capsules, powders), 33 (3 in 100) also held methamphetamine. Studies " +
      "in people use a measured dose of known MDMA.",
    howSureWhy: "Seized-drug tests are direct measurements, but police chose the samples, in one state; the R and " +
      "S comparison was one small trial at unequal doses, and by-products were tested only in lab " +
      "cells.",
    who: "People who use or study MDMA. The drug figures come from one Australian state's police seizures " +
      "and may differ elsewhere or over time.",
    studied: "Lab analysis of 3,378 street drug samples seized by New South Wales police at music festivals " +
      "and in the community, January 2021 to March 2025; a Swiss trial in 24 healthy volunteers; and a " +
      "2005 lab study of 8 MDMA by-products in cells.",
    means: "Street MDMA varies a lot in strength and can hold other drugs, so results from measured doses " +
      "may not match street experiences. MDMA has two mirror-image forms, R and S; street MDMA usually " +
      "has both, like research MDMA. In 24 volunteers the S form felt stronger at the doses given, " +
      "which doesn't show R is calmer or safer. In lab cells, 2 of 8 by-products of illegal making " +
      "blocked the same brain-chemical pumps as MDMA, but nobody has shown such by-products explain " +
      "people's experiences.",
    wouldChange: "Repeated studies in people that check exactly what MDMA product was taken, record outcomes " +
      "carefully and follow people over time.",
    numbersFrom: ["doi:10.1111/dar.70270","doi:10.1038/s41386-024-01972-6","doi:10.1124/jpet.105.084426"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from two papers' full texts and a third's abstract, and checked " +
      "sentence by sentence against them by Gemini 4 (Google); its corrections are in.",
  },
  "P-1246": {
    title: "MDMA often pushed blood sodium below normal, except in one fluid-limited study",
    question: "Can the way MDMA is taken, such as how much people drink or how hot it is, change its harms?",
    howMuch: "In careful Swiss lab trials, blood sodium fell below normal (under 135 mmol/L; 133 on average in " +
      "those affected) within 6 hours of one MDMA dose in 30 of 81 healthy volunteers who could drink " +
      "freely (37 in 100); none was severe. In a separate trial that limited fluids, 0 of 15 did; as " +
      "the groups weren't assigned at random, that only hints that limiting fluids helps.",
    howSureWhy: "The sodium counts are careful lab measurements, but the fluid comparison is between different " +
      "trials, and the nerve-injury evidence is from animals.",
    who: "Screened healthy adults given MDMA in hospital trials, and rats. It says nothing about how often " +
      "lasting injury happens in people.",
    studied: "Blood sodium in 96 healthy volunteers given one 100 or 125 mg MDMA dose in 4 Swiss trials (2017 " +
      "to 2022); and two rat studies (1988 and 1998) of repeated high doses and of room temperature.",
    means: "Low blood sodium after MDMA was common in volunteers who drank freely, and limiting fluids may " +
      "prevent it. In rats, repeated high doses destroyed serotonin nerve endings, and damage appeared " +
      "at warm room temperatures (26 to 30 °C) but not cooler ones (20 to 24 °C). Whether lasting " +
      "injury happens in people is less certain. Overheating and water-sodium imbalance can cause " +
      "serious harm. Volunteers were screened and watched, so street risks may differ.",
    wouldChange: "Repeated studies in people that check exactly what MDMA product was taken, measure harms " +
      "carefully and follow people over time.",
    numbersFrom: ["doi:10.1001/jamanetworkopen.2024.45278","pmid:2457659","pmid:9634574"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text and two rat studies' abstracts, and " +
      "checked sentence by sentence against them by Gemini 4 (Google); its corrections are in.",
  },
  "P-1245": {
    title: "A review of MDMA, empathy and emotion recognition prints self-contradicting numbers",
    question: "Can the numbers in the 2025 review of MDMA's effects on empathy and emotion recognition be trusted?",
    howMuch: "About the paper's printed numbers, not people; the clashes can be seen in the published text. One " +
      "empathy result (how much photos stirred people) is printed as 0.228, then as 0.288. For recognizing angry " +
      "faces it gives -0.227 with a 95% range of -1.189 to +0.141. That range includes no effect, yet the paper " +
      "reports a clear decrease (p<.001), then gives the same estimate as 0.523. The correct figures are unknown.",
    howSureWhy: "The contradictions can be read in the published paper itself; the correct figures, and whether " +
      "its conclusions change, remain unknown.",
    who: "Readers of this one 2025 review in Scientific Reports. This check covers only the clashes described " +
      "here; it claims no corrected results and doesn't show that the pooled studies are wrong.",
    studied: "A check of the printed numbers in a 2025 review pooling studies of MDMA's same-day effects against a " +
      "placebo: 3 or 4 studies (82 to 102 people) for empathy and 9 (294 people) for recognizing emotions in " +
      "faces, though its table lists fewer studies and people.",
    means: "The review reported that MDMA raised felt empathy but not accuracy at judging emotions in photos, and " +
      "made fearful and angry faces, but not happy ones, harder to recognize. For sad faces, it found a drop only " +
      "after leaving out one outlying result. At least two of its results contradict themselves as printed, so " +
      "their true sizes, and whether the conclusions change, are unknown until the authors correct them or someone " +
      "reanalyzes the data. These look like reporting errors, not proof that the pooled studies are wrong. (On the " +
      "review's scale, 0 means no effect, a minus sign means lower on MDMA, and 0.2 is called small, 0.5 medium " +
      "and 0.8 large.)",
    wouldChange: "A published correction, or a reproducible reanalysis, that resolves the conflicting figures and " +
      "shows whether the pooled results change.",
    numbersFrom: ["doi:10.1038/s41598-025-25610-3"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the review's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Not about people: the review's printed numbers contradict each other, so its correct figures are " +
      "unknown",
  },
  "P-1244": {
    title: "Lab tests: MDMA slightly raised concern for others but lowered fear recognition",
    question: "Does MDMA really make people better at understanding others' feelings?",
    howMuch: "In a controlled lab trial, on the higher of two MDMA doses, 21 volunteers identified fearful faces " +
      "correctly 55% of the time against 63% on a dummy pill. In 6 other trials (118 volunteers), concern for " +
      "people in photos averaged 4.70 on MDMA against 4.45 on a dummy pill (1 to 9 scale). Both differences were " +
      "clear but measured on the day only, so they can't show how many people are helped or harmed in daily life.",
    howSureWhy: "The lab results come from double-blind controlled trials (21 and 118 people) that measured " +
      "effects only on the day of each dose; the report of months-long distress is one unverified online account.",
    who: "Healthy young adults tested on the day of single MDMA doses, plus one unverified Reddit post. It doesn't " +
      "show how often months-long distress happens, that MDMA caused it, or effects on relationships.",
    studied: "A 2010 double-blind Chicago trial in which 21 healthy ecstasy users took two MDMA doses, " +
      "methamphetamine and a dummy pill in random order; a 2017 pooled analysis of 6 double-blind Swiss and Dutch " +
      "trials (118 people); and one unverified Reddit post.",
    means: "In the 2010 trial, on the higher dose people said they felt more loving and friendly, yet they were " +
      "worse at recognizing fear in faces. Their recognition of other emotions in faces, eyes and voices didn't " +
      "clearly change. In the 2017 analysis, MDMA raised concern for people in photos showing positive emotions, " +
      "not clearly for those showing negative ones, and didn't change how accurately people picked the emotion " +
      "shown. So feeling caring is not the same as reading others accurately. Same-day lab tasks can't show " +
      "lasting effects on relationships. One unverified Reddit post described psychological distress lasting " +
      "months after MDMA; a single chosen account can't show how often that happens or that MDMA caused it.",
    wouldChange: "Verified corrections to the studies or the Reddit post, studies that follow real relationships " +
      "over time, or tests comparing lab task scores with how people actually get on with others.",
    numbersFrom: ["doi:10.1016/j.biopsych.2010.08.003","doi:10.1177/0269881117699617"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from both papers' full texts, and checked sentence by sentence against " +
      "them by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Fearful faces: 55% correct on higher-dose MDMA, 63% on a dummy; concern for people in photos (1 " +
      "to 9): 4.70 on MDMA against 4.45",
  },
  "P-1242": {
    findingDigest: "05deb94ff357d42090889070d1ad4bb5a8cd93b6d8d70f608e39aadf5d4b0aa5",
    evidenceDigest: "ce60a9ac0f6e62a9a421697a244198488b06417d62ac4a748d5049645fd8c940",
    title: "Stool-test or colonoscopy invitations: similar bowel cancer deaths; under half took part",
    question: "Does inviting people to stool tests prevent as many bowel cancer deaths as inviting them to colonoscopy?",
    howMuch: "Estimated bowel cancer deaths in 10 years per 1,000 invited, allowing for shorter follow-ups: 2.4 with a stool test every 2 years (60 deaths among 26,719), 2.2 with one colonoscopy (55 among 26,332). That is 0.2 more with stool tests; plausibly 0.6 fewer to 1.0 more. The trial called under 1.6 extra per 1,000 \"no worse\", a wide limit. About 40 in 100 took the stool test, about 20 in 100 the colonoscopy.",
    sureOf: "bowel cancer deaths are about as rare after stool-test as after colonoscopy invitations",
    howSureWhy: "A large randomized trial, but only 115 people died of bowel cancer, the limit for \"no worse\" was wide next to such small risks, and fewer than half of each group took part in the trial's screening.",
    who: "People aged 50 to 69 in Spain who were sent an invitation, whether they went or not. Not for those with symptoms, strong family history, past bowel cancer or polyps, or inflammatory bowel disease.",
    studied: "57,404 people at 15 Spanish hospitals, assigned at random from June 2009 on and followed to the end of 2021. 53,051 were counted; the rest couldn't be reached, had died or weren't eligible. The FIT (hidden blood) maker gave some supplies and database help.",
    means: "Which test protects you better if you do take it isn't known. About 24 in 100 of the colonoscopy group had a stool test, half outside the trial; that makes \"no worse\" easier to reach. A later, unplanned look at those tested leaned toward colonoscopy; too few died to be sure. Major complications, such as bleeding: about 3 in 1,000 invited in each group. Per 1,000 screened it was 10 (colonoscopy group) and 8 (stool-test group), not a fair comparison. Stool-group bleeds and bowel tears followed colonoscopy for a positive test. No group went uninvited, so how many deaths either prevents is unknown.",
    wouldChange: "Longer follow-up, harms tracked for everyone invited, and a fair comparison of people who actually have each test.",
    numbersFrom: [
      "doi:10.1016/s0140-6736(25)00145-x",
      "doi:10.1016/S0140-6736(25)01372-8",
      "doi:10.1136/gutjnl-2026-338896"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's manuscript, a letter and a later analysis; the finding was checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Bowel cancer deaths in 10 years per 1,000 invited: 2.4 to stool tests, 2.2 to colonoscopy; too few deaths to rank them"
  },
  "P-1238": {
    findingDigest: "a99667490071a3d4d0d4ed304a94850de595041d78c4b6d66c01c20307501018",
    evidenceDigest: "34d6d7fb51c1a2aa64b8148eee2dbb970243625ccdd08d027ccc453e33c4e070",
    title: "Fewer bowel cancers among people invited to colonoscopy, though most didn't go",
    question: "Does being invited to one colonoscopy, a camera check of the bowel, lower the chance of getting or dying of bowel cancer?",
    howMuch: "Over 13 years (measured): bowel cancer in 1.46 in 100 invited vs 1.80 not invited: 3.4 fewer in 1,000 (likely 1.7–5.4). Only 42 in 100 invited went. Bowel cancer deaths: 0.41 vs 0.47 in 100 (1.6 fewer to 0.4 more in 1,000); no clear drop. If all went, authors estimate 1.00 in 100: 8 fewer in 1,000 (likely 3.3–12.4), not measured.",
    sureOf: "being invited to one colonoscopy lowers the chance of getting bowel cancer",
    howSureWhy: "A large randomized invitation trial; low attendance limits what it says about taking the test, not invitation. Too few bowel cancer deaths to show a clear difference.",
    who: "People aged 55 to 64 in Norway, Poland and Sweden, never screened before and invited once. Not about other ages, repeat colonoscopies, colonoscopy for symptoms or people at high risk.",
    studied: "A trial that drew lots among people aged 55 to 64: 1 in 3 was invited to one colonoscopy, the others to nothing. Results cover 84,583 people in Norway, Poland and Sweden over 13 years. Dutch data (1 in 9 people, from both groups) weren't available.",
    means: "The estimated benefit if all attended rests on assumptions; actual benefit for a person who goes and any effect on bowel cancer deaths remain uncertain. Of 11,843 who had the test in Norway, Poland and Sweden, 15 had major bleeding after a growth (polyp) was removed, none a hole in the bowel (one in excluded Dutch data), and none died of screening within 30 days. A US review found about 3 holes in 10,000. Of 9,201 answering, 20 in 100 had moderate or severe test pain. Four trials of lower-bowel checks found about 1 fewer bowel cancer death per 1,000 invited over 15 years; this trial's range allows that. None of this shows which test is better.",
    wouldChange: "Longer follow-up of bowel cancer deaths here, though the authors aren't sure a clear drop will show. A Swedish trial with an uninvited group saw no drop in bowel cancers after about 5 years (too soon to tell); it will count deaths to the end of 2030. Long-term harm counts in both groups.",
    numbersFrom: [
      "doi:10.1016/s0140-6736(26)00508-8",
      "doi:10.1001/jamainternmed.2016.0960",
      "doi:10.7326/M22-0835",
      "doi:10.1038/s41591-026-04225-9",
      "doi:10.1001/jama.2021.4417"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from parts of 3 papers and 2 abstracts; other Claude agents checked the finding and test-read an earlier text. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "13 years: 3.4 fewer bowel cancers per 1,000 invited; estimated 8 fewer if all went. Deaths: no clear drop"
  },
  "P-1227": {
    findingDigest: "1f43ff5147727e21e08f3cbdf75aa3779b0482a1730d157efda454c03df888c4",
    evidenceDigest: "e4c8438d72be1a4a20c55e70194d44e37f3beb906117f433117e8bbbed4b7d27",
    title: "Scyllo-inositol went with more serious medical problems in two Alzheimer's trials",
    question: "Did scyllo-inositol, a form of inositol tested as an Alzheimer's drug, cause serious harm?",
    howMuch: "This isn't the usual inositol supplement. Second trial, 12 weeks: a serious medical problem, any cause, in 17 of 175 on it, 5 of 175 on dummy pills (about 10 and 3 in 100); no deaths. First trial, up to 78 weeks: 22–23 in 100 on each dose, 13 on dummies; maybe chance. The 2 higher doses stopped early, so their counts may be low. Deaths: 4 of 91 on 2,000 mg, 5 of 89 on 1,000 mg, 1 of 88 on 250 mg, 0 of 83 on dummies.",
    sureOf: "scyllo-inositol raises the risk of serious medical problems in people with Alzheimer's",
    howSureWhy: "Both trials assigned people at random. By our sums, chance could explain the first gap, but less easily the second. We found no journal paper on the second; the drug's makers ran both.",
    who: "People with Alzheimer's, not ordinary inositol supplement users (usually myo-inositol). First trial: age 50–85, mild to moderate; second: 50–95, moderate to severe with agitation.",
    studied: "First: 353 people, 58 North American sites, 2007 to 2010; 250, 1,000 or 2,000 mg or dummy pills twice a day. Second (US trial register NCT01735630): 350 people, 2012 to 2015; 1,000 mg twice a day for 4 weeks, then 250 mg twice a day, or dummy pills.",
    means: "A warning sign, not proof that the drug caused harm. The first trial stopped its two higher doses early after more deaths and serious infections. Its own doctors judged 9 of the 10 deaths unrelated to the drug, and the authors say deaths and infections were like those in other Alzheimer's studies. But nobody on dummy pills died, the drug's maker Elan paid for the trial, and every author had ties to the makers. The paper calls the lowest dose acceptably safe; more people on it than on dummy pills had a serious problem, which could be chance. The drug didn't clearly help thinking, daily living or agitation.",
    wouldChange: "A trial the drug's makers didn't run, with each serious problem judged case by case by people who don't know who got the drug, and patients followed after they stop.",
    numbersFrom: [
      "doi:10.1212/wnl.0b013e3182309fa5"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the first trial's paper and both register entries; other Claude agents checked the finding and test-read an earlier text. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Alzheimer's drug, not ordinary inositol. Serious medical problems in 12 weeks: 17 of 175 on it, 5 of 175 on dummy pills"
  },
  "P-1224": {
    findingDigest: "6706c824dc91cb621185dc511b08029591a0af6d53c91c3997abfb6f27e88c37",
    evidenceDigest: "8b9cc8fd40f98aea5af1646dbeeb8df49e1353a8cd5e57b4205f65a12d4d65d4",
    title: "Resveratrol-copper wasn't shown to cut chemotherapy side effects in one small study",
    question: "Do resveratrol and copper supplements (called the Mittra protocol) reduce chemotherapy side effects?",
    howMuch: "23 of 30 takers (77 in 100) had a severe side effect; the study had hoped for 70 in 100, not the expected 90. Per 100, takers vs 208 earlier patients: severe diarrhoea 10 vs 18, moderate or severe hand-foot reactions (sore, red palms and soles) 13 vs 23, maybe chance; a severe drop in infection-fighting white blood cells 60 vs 19, fever with it 30 vs 8, too much for chance, but the groups differed in other ways too.",
    sureOf: "taking resveratrol with copper cuts chemotherapy side effects",
    howSureWhy: "One small study. Side effects were compared only with old hospital records, whose own report calls their blood-problem rates low, not with people treated at the same time.",
    who: "Adults with advanced stomach cancer (or where the gullet meets the stomach) on three-drug chemotherapy with docetaxel, taking small doses of resveratrol and copper three times a day, up to 6 months.",
    studied: "One study at Tata Memorial Centre in Mumbai, 2019 to 2021: all 30 adults (median age 54, 22 men) took resveratrol-copper with chemotherapy. Their side effects were compared with records of 208 patients treated there from 2012 to 2016.",
    means: "It's no fair test: the earlier patients were treated years before and all on one drug mix; the trial used two. The developers' team reports far fewer non-blood side effects and no harm; old records can't show that. In their other trial, without the pair but on less capecitabine (one of the drugs), severe diarrhoea (7 in 100) and moderate or severe hand-foot reactions (9) were as rare; severe white-cell drops (21) and fever with them (5) were rarer, but not all drops were counted. Other trials without the pair: drops 12 to 64, fever mostly under 10, once 30 on higher doses. The blood results are a warning, not proof of harm. Takers had less docetaxel in their blood than 12 non-takers; effect unknown.",
    wouldChange: "A trial that assigns people at random to resveratrol-copper or a dummy pill and records side effects the same way in both groups. In September 2026 the same hospital was enrolling people with various cancers in one, ReForM, mainly about severe mouth and skin side effects.",
    numbersFrom: [
      "doi:10.1007/s12032-022-01862-1",
      "doi:10.4103/ijc.IJC_353_17",
      "doi:10.1093/jncics/pkae054",
      "pmid:25491381",
      "pmid:20336533"
    ],
    written: "2026-12-24",
    checkedBy: "Written from the full paper on 1 Dec; repaired by Claude Opus 5.6 from its abstract and two more papers. Finding checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Severe side effects: 23 of 30 takers. Fever with low white cells: 30 in 100 takers, 8 in past patients; no fair test"
  },
  "P-1223": {
    findingDigest: "285028cecf70232a7ba85259cd5be7ac048e6218c76346f40a860496a43e7db4",
    evidenceDigest: "409d940d949e9b5c26241782a6f104199f0ac30382cbff6d07db939be92d1b6c",
    title: "One small study found less chemotherapy drug in the blood with resveratrol-copper",
    question: "Could the supplements resveratrol and copper weaken chemotherapy by lowering the drug level in the blood?",
    howMuch: "The study measured how much docetaxel, a chemotherapy drug given into a vein, was in the blood over the 12 hours after a dose. With resveratrol-copper (30 people were in the study) it averaged 42% less than in 12 patients on chemotherapy alone in the first round of treatment (58% of their amount) and 35% less in the second (65%). Whether this weakens the treatment wasn't fairly tested, so it isn't known.",
    sureOf: "resveratrol-copper lowers the level of the chemotherapy drug docetaxel in the blood",
    howSureWhy: "One small study with only 12 comparison patients, not assigned at random. The lower level could be chance or come from other differences between the groups.",
    who: "Adults on docetaxel chemotherapy (here with other drugs, for advanced stomach cancer) who take resveratrol 5.6 mg with a tiny dose of copper three times a day. Only docetaxel's level is given here.",
    studied: "One study at Tata Memorial Centre in Mumbai, India, 2019 to 2021: docetaxel blood levels over 12 hours after the dose, in the first two rounds of treatment, in people taking resveratrol-copper (30 were in the study) and 12 others on chemotherapy alone.",
    means: "This study didn't fairly test whether people on the supplements survive cancer less well. Less docetaxel in the blood could weaken chemotherapy. The authors say survival wasn't worse than in past patients (half of the 30 lived at least 16 months), but without a random comparison that can't settle it. AskRigor found no other published trial of this mix with chemotherapy that measured drug levels.",
    wouldChange: "A trial that assigns people at random to chemotherapy with or without resveratrol-copper and measures both docetaxel levels and how the tumours respond.",
    numbersFrom: [
      "doi:10.1007/s12032-022-01862-1"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.5 from the full paper and checked by Gemini 4 (Google) on 1 Dec 2026. Reworded by Claude Opus 5.6 with only the abstract open. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Blood docetaxel with supplements vs chemo alone: round one 42% less, round two 35% less; may be chance, cancer effect unknown"
  },
  "P-1221": {
    findingDigest: "54af6e5d57aee300e40d74396cc3a8ffe36deb8a4d680eb9460f66c93401b9e4",
    evidenceDigest: "ae5dacbe395a4977db66b96aa9cc3ee83c03e1114e0377a55b20937cdf93e26d",
    title: "Tiny trial hints at better wellbeing during chemotherapy with IP6 plus inositol",
    question: "Does a supplement of IP6 (phytic acid, found in plants) and inositol, a related substance, help women through breast-cancer chemotherapy?",
    howMuch: "End-of-treatment questionnaire averages out of 100, not women helped (7 per group): wellbeing 78 with IP6 plus inositol vs 48 with vitamin C, daily function 88 vs 56 (higher better), symptoms 14 vs 34 (authors interpret lower as better). No starting scores. White blood cell counts fell 42% with vitamin C, barely changed with the mix; platelets for clotting didn't clearly differ.",
    sureOf: "IP6 plus inositol improves wellbeing during breast cancer chemotherapy",
    howSureWhy: "With 7 per group, the quality-of-life gap could be chance; that's less likely for daily functioning and white cells. But nobody asked how the women felt before, so the groups may have differed then.",
    who: "Women with invasive breast cancer, after surgery, during six months of three-drug chemotherapy (FEC). IP6 alone wasn't tested.",
    studied: "One trial at a hospital in Zadar, Croatia, 2005 to 2007. For 6 months, 14 women took 6 g a day of IP6 plus inositol or look-alike vitamin C, assigned at random. The paper doesn't say if they knew which they got.",
    means: "This trial can't say whether the mix weakens chemotherapy: the paper reports nothing on the cancer coming back, survival, infections or side effects of the mix. It hints that women felt better at the end than with vitamin C, not that it fights cancer. The paper calls vitamin C a placebo, but it isn't inactive: if it made women feel worse (not shown), the mix would look better than it is. Two later small trials also reported better quality of life, but with IP6 as a skin gel (one added inositol capsules). The paper names the powder's company, not who paid.",
    wouldChange: "Larger independent trials comparing IP6, inositol and both together with an inactive powder, that ask about wellbeing before and after, record side effects and decide in advance what to count, such as the cancer coming back.",
    numbersFrom: [
      "doi:10.1186/1756-9966-29-12",
      "pmid:28724186",
      "doi:10.3390/jpm11080756"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's full text, parts of a second paper and one abstract; other Claude agents checked the finding and test-read an earlier text. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Wellbeing score out of 100, 7 women each: 78 with IP6 plus inositol, 48 with vitamin C; effect on chemo not reported"
  },
  "P-1220": {
    findingDigest: "51a486b7ff0b8381682b7333adb0c5dbafdf65846b8da974d3f86c2c8dd85edc",
    evidenceDigest: "391e007546eb20fd224e4a9cb59c9590bb6f490e9821aade002d99132d0d5096",
    title: "One small diabetes trial: IP6 capsules lowered sugar-damaged proteins; health benefit untested",
    question: "Do capsules of IP6 (phytate, found in beans, whole grains and nuts) improve blood sugar control in type 2 diabetes?",
    howMuch: "Averages, not people helped. After 12 weeks on IP6, AGEs (sugar-damaged blood proteins) fell about a quarter; HbA1c, the long-term sugar test (percent of a blood protein with sugar stuck to it), went from 7.8% to 7.5%. Without IP6, AGEs stayed level and HbA1c went from 7.9% to 8.0%. Fasting blood sugar didn't clearly change. The authors think IP6 cut the sticking, so HbA1c can fall without lower blood sugar.",
    sureOf: "IP6 capsules improve blood sugar control in type 2 diabetes",
    howSureWhy: "One small trial, one hospital; patients and those giving IP6 knew who took it. Registration was confirmed after the first 33 began; a later report names another main outcome. Only blood was tested.",
    who: "Adults with stable, treated type 2 diabetes who ate few beans, whole grains or nuts. Most were very overweight; over half on insulin. None had cancer, kidney failure or serious heart or liver disease.",
    studied: "A Mallorca hospital trial, published 2018: 33 adults (typical age 64, 20 women) on a set diet avoiding beans, whole grains and nuts, 12 weeks with IP6 (380 mg with each of 3 meals) and 12 without, in random order, 12 weeks apart.",
    means: "So the HbA1c test can look better without better blood sugar control; whether control itself improved wasn't shown. AGEs and HbA1c rose again after stopping. A 2023 report of the same trial has 39 people and no AGE result. Its summary says HbA1c was lower with IP6, but its chart marks no clear difference. Blood fats didn't favour IP6: cholesterol fell only without it (2018), and another fat was higher with it (2023); maybe chance. No serious side effects were reported; milder ones aren't counted. Only the 2023 report names a funder: a Spanish state institute.",
    wouldChange: "Larger independent trials, nobody knowing who takes IP6, of eye and kidney damage and side effects over years. The same team has a 56-week dummy-pill trial in over-60s with diabetes and mild memory trouble, mainly on thinking and brain iron, also HbA1c and eyes; no results found by 24 December 2026.",
    numbersFrom: [
      "doi:10.1038/s41598-018-27853-9",
      "doi:10.1038/s41387-023-00231-9",
      "doi:10.3389/fendo.2024.1332237"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's two papers and part of a new trial's plan; the finding was checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Blood sugar control unproven: HbA1c 7.8% to 7.5% on IP6, 7.9% to 8.0% without; less clear in the trial's later report"
  },
  "P-1219": {
    findingDigest: "0b3a577d21ec25c0b537c4aca496c615fcae4cd7b6a461ea5229d0340c383621",
    evidenceDigest: "b9ca338ae8886f158e661af138973918e15150601dfa1eebba852d710a02a139",
    title: "Phytate-rich meals cut iron or zinc absorption in most studies lasting days",
    question: "Does phytate (IP6), found in grains and beans, reduce how much iron and zinc the body absorbs?",
    howMuch: "One review lists less iron or zinc absorbed in 10 of 14 studies, no change in 3 and more in 1; at least 2 of those verdicts are wrong. Of 8 lasting 8 days or less it lists 7 as less, and of 5 longer ones, 2. It also lists less in 1 with no duration. It gives no average. An older review of zinc studies in adults does: with meals or diets high in phytate for their zinc, people absorbed about half as much zinc, 14 fewer of every 100 units.",
    sureOf: "eating phytate-rich food cuts the iron or zinc absorbed from that meal",
    howSureWhy: "Surer for a meal than for months. Mostly small, short, unrated. At least 2 of the review's 14 verdicts are wrong: one says 'no change' where bran cut iron uptake over 90%; one is backwards.",
    who: "People eating phytate-rich foods such as whole grains and beans. It says little about IP6 supplements, with food or without, or whether people run short of iron or zinc over time.",
    studied: "A 2024 review summing up 42 human studies, nearly all from one database. In 17, people ate phytate-rich or phytate-added food: 14 measured iron or zinc, 3 only calcium or magnesium. Of the 17, 15 had 5 to 55 adults each; one had 60 children and one 267.",
    means: "Phytate most likely cuts how much iron and zinc you take up from a meal. That doesn't show that eating beans or grains daily leaves you short of them: most longer trials comparing more with less phytate found no difference in iron or zinc levels, such as 6 months of low-phytate against usual cereal in Swedish infants. But in 55 women past menopause, 6 weeks of soy protein with its phytate lowered iron stores. IP6 capsules are barely tested: in 33 people with type 2 diabetes told to eat little phytate, 12 weeks of them with meals didn't lower iron; zinc wasn't reported. Two review authors advise a seller of a phytate-breaking supplement; the paper says it had no role.",
    wouldChange: "An independent review that finds all these studies and rates their quality, and capsule trials over 3 months that check iron and zinc and compare taking capsules with and between meals. A 56-week Spanish capsule trial measuring iron, not zinc, has started; no results found by 24 December 2026.",
    numbersFrom: [
      "doi:10.3390/nu16234069",
      "doi:10.1111/nure.12105",
      "doi:10.1093/ajcn/78.1.168",
      "doi:10.1093/ajcn/84.4.774",
      "doi:10.1038/s41598-018-27853-9",
      "doi:10.3389/fendo.2024.1332237"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from parts of 5 papers and 4 abstracts; other Claude agents checked the finding and test-read an earlier text. Gemini 4 (Google) read an earlier version. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Short studies: often less iron or zinc absorbed, in one review zinc about halved; longer trials: levels mostly the same"
  },
  "P-1218": {
    title: "One two-week trial: IP6 kept uric acid slightly lower than dummy drinks",
    question: "Does IP6 (phytic acid) lower high uric acid, which can lead to gout?",
    howMuch: "The study gave average blood uric acid, not counts of people helped. In the 25 people its main " +
      "analysis kept, uric acid stayed level over two weeks of IP6 (7.59 to 7.58 mg/dL) and rose a " +
      "little with the dummy drink (7.61 to 7.72); above 7.0 counts as high. Counting all 28 who " +
      "finished, the gap was weaker and could be chance.",
    howSureWhy: "One small two-week trial whose clear result left out 6 of the 31 people it assigned; with " +
      "everyone who finished, the result was weaker.",
    who: "Adults with high uric acid (above 7.0 but below 9.0) and no gout, mostly men, drinking 600 mg of " +
      "IP6 from rice twice a day for two weeks. Gout itself wasn't studied.",
    studied: "One trial in Japan, published 2019: 31 adults were assigned to IP6 drinks and dummy drinks for " +
      "two weeks each, in random order, with two weeks between; 28 finished and 25 were analysed for " +
      "the main result.",
    means: "It shows at most a small, short-term difference in a blood level, not that IP6 prevents gout, " +
      "which wasn't measured. The clear result depends on leaving out people whose readings swung " +
      "widely or who dropped out; with everyone who finished it was only a trend. Uric acid in urine " +
      "didn't change. No serious side effects or mineral problems were reported. The authors call two " +
      "weeks short and ask for longer studies.",
    wouldChange: "Longer independent trials that assign people at random, analyse everyone assigned as planned in " +
      "advance, report how big the effect is with its range, and count gout attacks and side effects.",
    numbersFrom: ["doi:10.1007/s11130-019-00735-9"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "In the 25 kept, uric acid stayed level on IP6 (7.59 to 7.58 mg/dL), rose on dummy (7.61 to " +
      "7.72); with all 28, could be chance",
  },
  "P-1216": {
    findingDigest: "5f17086fd35684abd3957a45b1b83d307ade25725ec85ebcfb66bd94b7aa8628",
    evidenceDigest: "db05a1b53057d416a168bc904beba323c4ed628353fe40c86d5b11837e80b6bf",
    title: "Testosterone rose in men taking D-chiro-inositol, but the studies can't show why",
    question: "Does the supplement D-chiro-inositol raise men's testosterone?",
    howMuch: "Neither study had untreated men. In 10 men aged 30 to 55 with normal testosterone, it rose 23% in a month (we can't check this figure). In 10 aged 65 to 75 with low levels, the average rose 18%, from 223 to 263 ng/dL in the blood, still just under 270, where that study's normal range starts. They also gripped a bit harder and reported slightly better erections. Oestradiol, an oestrogen, fell in the older men; in the younger it may be chance.",
    sureOf: "the supplement D-chiro-inositol raises men's testosterone",
    howSureWhy: "Two tiny studies, no untreated men, one company tied to both. Some figures clash; the 18% fits the printed averages, the 23% can't be checked.",
    who: "Mostly overweight men aged 30 to 55 with normal testosterone; overweight men aged 65 to 75 with low testosterone, sexual problems and a weak response to insulin (the hormone that lowers blood sugar).",
    studied: "Two 2021 pilot studies tested 10 men each before and after 30 days on 1 to 1.2 g a day of D-chiro-inositol, which the body also makes. There was no dummy or testosterone treatment group. Both name the same clinic in Rome, so they aren't independent checks.",
    means: "The older men's paper doesn't say how many got back to normal; on average they didn't. Without untreated men, nobody can say it caused the rise. Lo.Li. Pharma paid for the younger men's study and employs one author. The other reports no funding, but the trial register names that firm as sponsor; the paper has men joining 2019-2020, the register from 2021. A 2026 study without controls gave 15 men with acne and metabolic syndrome mostly myo-inositol plus 0.3 g a day of D-chiro-inositol for 12 weeks; testosterone didn't clearly change. No side effects were reported in a month. One paper warns that long use might push levels too high, which can shrink testicles and cause infertility; neither study reported that.",
    wouldChange: "Larger independent trials that assign men at random to D-chiro-inositol or a dummy pill. One more trial is registered, but it lists no comparison group, so it wouldn't settle this.",
    numbersFrom: [
      "doi:10.1186/s12610-021-00131-x",
      "doi:10.1186/s12610-021-00146-4",
      "pmid:42165798"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from both papers, a 2026 abstract and the trial register; finding checked against its sources by one other Claude agent. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "A month, 10 men each, all took it: testosterone up 18% in older, 23% in younger (can't be checked)"
  },
  "P-1185": {
    title: "One survey, no comparison: most patients' dental pain eased after leaf rinse",
    question: "Does a mouth rinse of boiled nguiguis leaves ease dental pain?",
    howMuch: "Pain eased in 97 in 100 patients who rinsed with boiled nguiguis leaves after having a tooth " +
      "pulled, and in 78 in 100 with pain in the tissue around a tooth. The paper's summary gives no " +
      "patient numbers and there was no comparison group, so there is no way to say how many would have " +
      "felt better without the rinse.",
    howSureWhy: "Only a short summary of one old survey can be read: it gives no patient numbers, has no " +
      "comparison group and doesn't say how pain relief was judged.",
    who: "Patients at a community dental centre in Senegal with pain after a tooth was pulled, or pain " +
      "around a tooth, using the boiled-leaf liquid as a mouth rinse, not swallowed.",
    studied: "A clinical survey at a community dental centre in Pikine, Senegal, published in French in 2000; " +
      "only its English summary could be read. Patients rinsed with liquid from boiled dried nguiguis " +
      "leaves. The paper also reports lab tests of a leaf extract.",
    means: "It shows that most patients at one clinic had less pain after using the rinse, not that the " +
      "leaves caused it: without a comparison group, the leaves can't be told apart from other reasons " +
      "pain eases. The authors call it a first report that must be followed up to confirm the plant's " +
      "effects and work out doses. In lab tests in the same paper, a freeze-dried leaf extract was " +
      "almost non-toxic by mouth and reduced pain responses from 750 mg per kg of body weight upwards; " +
      "lab tests don't show what the rinse does in people.",
    wouldChange: "The full paper's patient numbers and methods, or a trial comparing the leaf rinse with a " +
      "salt-water rinse or a standard painkiller.",
    numbersFrom: ["pmid:11372139"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the study's PubMed summary (its French full text isn't freely " +
      "available), and checked sentence by sentence against it by Gemini 4 (Google); its corrections " +
      "are in.",
    howMuchLine: "Pain eased in 97 in 100 after a tooth was pulled and in 78 in 100 with pain around a tooth, with " +
      "no comparison group",
  },
  "P-1183": {
    findingDigest: "5215bb6664a1edf105988a9c2d794e558680c2be70edf84773eca7a0cf8b636f",
    evidenceDigest: "786d306dad85daedc587c1e7dab190944a05e9706bf60086fbf07fe48617007c",
    title: "In rats, injected THC worsened absence seizures; injected CBD eased them",
    question: "Do THC and CBD in cannabis make absence seizures (brief blank spells) worse or better?",
    howMuch: "Rats, not people. Injected THC raised the brain-wave bursts that mark absence seizures, more so at higher doses, to over 200% of their starting level: more than double. Injected CBD cut them by about 50%. The summary doesn't say whether they got fewer or shorter. High-THC cannabis smoke raised them too; high-CBD smoke made no clear difference, the authors think because too little CBD reached the rats' blood.",
    sureOf: "THC worsens and CBD eases absence seizures in people",
    howSureWhy: "Short experiments by one team in one rat strain. Two small CBD studies in people, without a comparison group, did not show the clear drop seen in the rats.",
    who: "Rats bred to have absence seizures. Neither the THC result nor the CBD result has been shown to hold for people.",
    studied: "In Canada (2021), rats bred for absence seizures had 2-hour brain-wave recordings, with injected THC, injected CBD or cannabis smoke. Two US studies gave CBD to people with absence seizures: 14 aged 6+ for 90 days, 20 hard-to-treat children for about 4 weeks.",
    means: "Whether CBD helps or harms people with absence seizures isn't known. After 90 days on it, bursts had risen in 9 of 14 people and fallen in 5, which could be chance. The study in children, stopped early after a higher dose did no better, can't tell: some improved, others got worse. Doctors giving CBD for hard-to-treat epilepsy report fewer absence seizures, but without brain-wave checks or a comparison group: not proof. No study of THC alone in people with absence epilepsy was found.",
    wouldChange: "A trial in people with absence epilepsy that compares CBD with a dummy treatment and counts seizures by brain-wave recording; any study in people of what THC does to these seizures; and a second laboratory repeating the rat work.",
    numbersFrom: [
      "pmid:33370468",
      "pmid:37980860",
      "pmid:37243404"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from abstracts, a trial record and part of a review; finding checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Rat brain-wave bursts marking absence seizures: more than doubled on injected THC, fell about 50% on injected CBD"
  },
  "P-1181": {
    findingDigest: "ccd68cf1e6ac153571342cd39336d8411b2b38ed832566abb322ba32c8855bbf",
    evidenceDigest: "e5ece62ac0b8cf56c5f17e950e74123fa5332cb631ab8409663a8219dd3fefd5",
    title: "One trial: probiotic eased long COVID fatigue; sold versions lower-dose, untested",
    question: "Does SIM01, a probiotic with added fiber, ease long COVID fatigue, and do the versions on sale match the dose that was tested?",
    howMuch: "Of people with fatigue at the start, 123 of 196 (63 in 100) on the probiotic SIM01 said by 6 months it had eased enough to help daily activities, against 86 of 202 (43 in 100) on a dummy: 20 more in 100. The trial gave 20 billion live bacteria a day (10 billion twice). The maker's shop versions list the same kinds of ingredients, one sachet a day: 2 billion (G-NiiB Immunity+) or 6 billion (Immunity Elite).",
    sureOf: "SIM01, at the trial's dose, eases long COVID fatigue",
    howSureWhy: "One hospital's trial; people rated their own fatigue. After all had joined, its public record made symptom relief the main goal: a good result may have been picked. Two authors co-founded the maker.",
    who: "Hong Kong Chinese adults whose symptoms limited daily life at least 4 weeks after mostly mild or symptom-free COVID. Not tested in pregnancy, breastfeeding, weak immunity or chronic fatigue syndrome.",
    studied: "A Hong Kong hospital trial (sign-up June 2021 to August 2022) gave 463 adults with long COVID either SIM01 or a look-alike dummy at random for 6 months; 403 finished. Fatigue was one of 14 symptoms checked. SIM01 is 3 gut bacteria and 3 fibers that feed them.",
    means: "At the tested dose, fatigue and 4 other symptoms eased more often; quality of life and activity didn't clearly differ. Side effects or illnesses: 10 in 100 on SIM01, 11 on dummy. The maker cites this trial for Immunity+ and Elite, at a tenth and about a third of its dose. Those doses aren't proven to work; the paper omits exact strains. The maker calls them suitable in pregnancy and from age 2; neither was tested. Two trial designers own maker shares and get patent royalties; the maker didn't fund it. Reviewers found weak SIM01 evidence and no independent trial. In a trial of 114 people, online talk therapy (CBT) probably cut fatigue 8 points more than usual care (scale 8 to 56). It wasn't compared with SIM01.",
    wouldChange: "An independent trial of the versions sold, checking for the exact strains tested and how many live bacteria they deliver. It should measure daily function objectively and track worse fatigue after exertion, common in long COVID.",
    numbersFrom: [
      "doi:10.1016/s1473-3099(23)00685-0",
      "doi:10.1136/bmj-2024-081318"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the whole trial, part of the BMJ review and the maker's pages; finding checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Said their fatigue eased by 6 months: 63 in 100 on the probiotic, 43 on a dummy; quality of life: no clear difference"
  },
  "P-1177": {
    findingDigest: "800c69d6e36eaece287ae8cac9f3fea8f02635a7e5639a50198b7c9cbf4e8696",
    evidenceDigest: "488e5a90f82574204b75e4900d8b358c19eeaf4847801d5141f7b289ab9e5f5a",
    title: "One maker-funded trial: fewer night bathroom trips on Urox herbs; unconfirmed",
    question: "Does the Urox herbal blend cut how often people get up at night to urinate?",
    howMuch: "Average trips a night, a main measure, fell in 8 weeks from 4.0 to 2.2 with Urox and from 3.4 to 3.1 with dummy capsules. All began with two or more, the Urox group higher. Down to one or none: 17 of 70 on Urox (24 in 100), against 1 of 60 on the dummy (under 2 in 100), about 23 more in 100 (allowing for chance, 11.5 to 33.9 more). That count may have been picked later.",
    sureOf: "Urox herbs themselves cut night-time trips to the toilet",
    howSureWhy: "One 8-week trial; the maker paid and employs an author. Its plan was registered after the data were in (before analysis, authors say) without the 24-in-100 count, maybe picked later. Own diaries.",
    who: "Adults up 2+ times a night, bladder symptoms 6+ months, no bladder drug or remedy. Not: pregnant; big prostate; heart, kidney, liver, nerve disease; poor diabetes control; repeat infections; others.",
    studied: "Two Australian natural-medicine clinics put 150 adults (average age 63.5, 59% women) at random on Urox (bark, horsetail and root extracts, two 420 mg capsules a day) or dummy capsules, 75 each, for 8 weeks. Only the 130 up at least twice a night count here.",
    means: "We found no study of Urox after other bladder treatment failed, with warfarin or past 8 weeks, and it wasn't compared with any bladder drug. At 8 weeks the Urox group got up about once a night less than the dummy group, despite starting higher. Brief, non-serious complaints: 5 on Urox, 8 on dummies. Six left the Urox group (two needed surgery; one, put on the blood thinner warfarin, was told to stop taking part), two left the other; the authors blame none of it on Urox. Horsetail, one of its plants, acted as a water pill at a high dose in healthy men; a few cases tie other horsetail products to very low blood sodium, each with other possible causes.",
    wouldChange: "An independent trial, registered before it starts, comparing Urox with dummy capsules for at least six months, using more than people's own diaries, and showing who should avoid it and who benefits most.",
    numbersFrom: [
      "doi:10.1186/s12906-018-2101-4"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's full text and register entry. Other Claude agents checked the finding and test-read earlier texts. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "After 8 weeks, the Urox group got up about once a night less than the dummy group: 2.2 against 3.1 times on average"
  },
  "P-1176": {
    findingDigest: "99c2aacd8ecf34420aceba4d2740c88e9b6bc7879815420190e9eb8a10e20f49",
    evidenceDigest: "1fb8f1a52d232f7f47364011123d3492a1856253edb0e78f66c264b7bffa598f",
    held: "Pending grade decision: rating of whether ylang-ylang calms brain-wave spikes.",
    title: "One epilepsy study: ylang-ylang smell didn't reliably reduce brain-wave spikes",
    question: "Does smelling a scent calm or trigger epileptic brain activity in temporal lobe epilepsy?",
    howMuch: "Spikes are brief abnormal brain-wave bursts between seizures, not seizures. Of 55 people with temporal lobe epilepsy, 28 had fewer spikes during a first 3-minute smell of ylang-ylang oil than their usual range in the 30 minutes before, 20 stayed in it, 7 had more. In the next 15 minutes, 18 had more and 9 fewer. During a second smell, 26 had fewer and 14 more; one person had a seizure, possibly set off by it.",
    sureOf: "smelling ylang-ylang calms abnormal brain-wave spikes in temporal lobe epilepsy",
    howSureWhy: "Brain recordings in 55 patients at seven centers, each compared with their own 30 minutes at rest; but there was no fake-smell comparison, and all were on seizure medicines.",
    who: "Non-smoking adults with temporal lobe epilepsy and scarring deep in the brain (hippocampus), on seizure drugs, without smell problems or seizures that begin with a smell. Not tested during seizures.",
    studied: "At seven centers in five countries, 2009 to 2015, brain waves were recorded before, during and after two 3-minute smells of ylang-ylang oil in these 55, 26 healthy people (no spikes) and 53 with generalized epilepsy, which starts on both sides of the brain.",
    means: "The study didn't test whether a smell prevents or stops seizures. The authors say fewer spikes during the smell may just reflect alertness. They credit the smell for later rises and falls in single patients, but all 55 together showed no clear change. One seizure can't prove a trigger. Of 53 people with another type, generalized epilepsy, four had seizures too, at no set stage; in these 53, spikes after the smell fell more often than rose. In another study, 18 of 24 people (4 more were left out) had fewer seizures after 3 months of lavender, without a comparison group. Eucalyptus and camphor oils have been linked to seizures; one report had ten eucalyptus cases, mostly steam.",
    wouldChange: "A study comparing a scent with a fake one, given during actual seizures, that measures whether it stops them. A small US trial of rose scent, on breathing that stops during seizures, also counts seizures over 24 hours; no results yet, planned end May 2027.",
    numbersFrom: [
      "doi:10.1016/j.yebeh.2016.05.022",
      "doi:10.1007/s10072-022-06376-2",
      "doi:10.1002/epi4.12065"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the study's text and parts of two others; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Temporal lobe epilepsy: during first smell, spikes fell in 28 of 55, rose in 7; after, rose in 18, fell in 9"
  },
  "P-1169": {
    title: "Small trial: diabetes drug liraglutide beat usual capsules for bile acid diarrhea",
    question: "Does liraglutide work better than the usual capsules for bile acid diarrhea?",
    howMuch: "After 6 weeks, 77 in 100 on liraglutide (20 of 26) had at least a quarter fewer bowel movements " +
      "a day, against 50 in 100 on colesevelam capsules (13 of 26): about 27 more in 100. Mild nausea " +
      "lasting 10 to 21 days affected 23 in 100 on liraglutide (6 of 26) against 4 in 100 (1 of 26), a " +
      "gap that could be chance; one person in each group dropped out because of nausea.",
    howSureWhy: "One small, short trial built only to show liraglutide was no worse, so its 'better' result is " +
      "less certain; the drug's maker helped fund it.",
    who: "White adults aged 18 to 75 without diabetes, with moderate to severe bile acid diarrhea " +
      "confirmed by a scan test (SeHCAT) and not caused by bowel disease or surgery; 6 weeks only.",
    studied: "A Copenhagen hospital trial (2019 to 2021) that assigned 52 adults at random to a daily " +
      "liraglutide injection (raised from 0.6 to 1.8 mg) or colesevelam capsules (3.75 g daily) for 6 " +
      "weeks; each also got a dummy of the other so nobody knew which was real.",
    means: "It shows liraglutide helped more people than the usual capsules over 6 weeks in this small " +
      "trial; it doesn't show lasting relief or rare serious harms. Getting down to 2 or fewer bowel " +
      "movements a day with normal stools happened in 65 in 100 against 42 in 100, a gap that could be " +
      "chance. There was no dummy-only group. Novo Nordisk, which makes liraglutide, helped fund the " +
      "trial and supplied the drug; the funders had no role in its design or analysis, and the authors " +
      "call for larger trials.",
    wouldChange: "A larger trial by researchers independent of the maker, designed to show whether liraglutide is " +
      "better, with longer follow-up that reports lasting stool relief and serious side effects.",
    numbersFrom: ["doi:10.1016/s2468-1253(22)00198-4"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "77 in 100 on liraglutide had a quarter fewer bowel movements, against 50 in 100 on colesevelam: " +
      "about 27 more in 100",
  },
  "P-1168": {
    findingDigest: "078057639c8b6138bf6b8be313ec5d92b87c444bdc08e5b6418c98ab86b1c927",
    evidenceDigest: "303a973d4a144bcc0fdfae246d1e3154904d7e84f587da1b2cfd4242a3432eed",
    title: "Small ME/CFS trial: lying-down yoga group reported less fatigue",
    question: "Can yoga done lying down ease fatigue in people with ME/CFS?",
    howMuch: "On a fatigue questionnaire (0 to 33, higher is worse), the planned main result, scores fell 5.1 points with yoga, 1.8 with usual care alone; the paper doesn't say if people notice such a gap. Doctors who knew the groups rated daily functioning (0 healthy, 9 worst): it improved 1.1 against 0.3, not a planned main result. Those rated severe (7 or 8) went from 14 to 9 of 24 with yoga, 13 to 12 without: maybe chance.",
    sureOf: "lying-down yoga itself eases fatigue in ME/CFS",
    howSureWhy: "One small trial by the program's makers. Patients rated their own fatigue and knew their group, and the group without yoga got no extra sessions, so attention or hope may explain some gain.",
    who: "Hospital patients aged 20 to 70 with ME/CFS (chronic fatigue syndrome; crashes after effort), from mild to mostly in bed, new to yoga, still ill after usual care. Nobody needing constant help.",
    studied: "A trial at two Japanese hospitals, 2016 to 2019, assigning 50 adults at random to usual care with or without yoga for 12 weeks (48 counted): 25-minute one-to-one lessons at visits, mostly every 4 weeks, plus home practice about 4 times a week.",
    means: "Whether this yoga sets off a crash the next day isn't known: crashes weren't measured, nor anything past 12 weeks. It may ease fatigue; this trial can't settle it. In the 27 rated severe (too ill for light work, or mostly in bed), fatigue also fell more (6.6 against 1.1 points), with no clear gain in functioning; the 16 mostly in bed have no separate fatigue result. Harms with usual care weren't reported. One person got worse for a time after practising while unwell; no serious harm was reported. The team says some patients felt worse after ordinary yoga classes. It doesn't recommend its program to people needing constant help, and advises those mostly in bed to start with a doctor or instructor.",
    wouldChange: "A trial by another team giving both groups the same one-to-one time, with raters who don't know who did yoga, daily function measured by devices, crashes tracked for up to a week, a year or more of follow-up, and separate results for people mostly in bed or needing constant help.",
    numbersFrom: [
      "doi:10.1186/s13030-025-00339-7"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial, parts of its register entries and a passage of the team's 2019 paper; finding checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Self-rated fatigue (0 to 33) fell 5.1 points with yoga, 1.8 with usual care alone; crashes after effort weren't measured"
  },
  "P-1157": {
    findingDigest: "52af46f059f9161449a3f0c68b2d0c40d68d479c7515592f518fade0193c3f5c",
    evidenceDigest: "ff8eac3e87251f53e2a1bf969d20db917b3dd0ba162cdda19ce171ac1515bc8c",
    title: "One small study can't show whether black tea compresses help facial eczema",
    question: "Do black tea compresses help eczema on the face?",
    howMuch: "In 22 adults (21 by day 6), the middle itch score fell from 4.25 out of 10 to 0: at least half had no itch by then, some still did. Doctors' middle severity rating fell from 4 out of 5 (severe) to 0.5 (clear to nearly clear). By day 3, 8 of the 22 had improved by over three quarters on all four scores. We found no count of people clearly better by day 6. A cream followed each compress; there was no comparison group.",
    sureOf: "black tea compresses help facial eczema",
    howSureWhy: "We can't be sure the routine helps: one small study, 6 days, no comparison group, and the doctors who scored it knew the treatment.",
    who: "Adults with active, typically severe facial eczema: 18 atopic (usual long-term kind), 4 contact (from skin contact). Also treated: 5 with a rash around the mouth; 4 improved too little in a week.",
    studied: "A before-and-after study of 22 adults at a skin clinic in Lübeck, Germany, 2016 to 2017. Cloth dipped in cooled black tea (the bag's second brew) lay on the face for 20 minutes, 3 to 5 times a day for 6 days, each time followed by a cream (60% peanut oil).",
    means: "Whether plain cool water and the usual cream would do as well isn't known: cloths, cream or dropping other face products may each calm eczema. In other trials, on plain cream, 79% of 19 people with milder face/neck eczema were clear or nearly so in a week, but only 36% in a children's trial at 3 weeks. The study doesn't show that tea can replace cortisone cream. One of the 22 got a herpes infection of the eczema on day 5; the authors blamed the severe eczema, not tea. Blisters, raw spots or fever can mean such an infection, which needs a doctor fast. Some skin doctors advise against tea compresses with a nickel allergy. None of the 22 was checked after day 6 for the eczema's return.",
    wouldChange: "A trial that assigns people at random to tea compresses, plain-water compresses or no compresses, all with the same cream, scored by doctors who don't know who got which, and long enough to see whether the eczema comes back.",
    numbersFrom: [
      "doi:10.1080/09546634.2019.1573306",
      "pmcid:PMC12191366",
      "pmid:19067708"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the second author's thesis on this study and the paper's abstract; checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Day 6: 21 of 22 counted; middle itch score (0–10) 4.25 before, 0 then; all used cream too, no comparison group"
  },
  "P-1153": {
    title: "In one trial, berberine eased IBS diarrhea; it mostly returned after stopping",
    question: "Does berberine ease diarrhea-type irritable bowel syndrome (IBS), and does the benefit last " +
      "after stopping?",
    howMuch: "In a trial that assigned people at random, the average diarrhea count (the paper doesn't say per day " +
      "or week) of the 70 who finished on berberine fell from 4.67 to 1.39 after 8 weeks, against 4.19 to 3.55 for " +
      "the 62 on look-alike vitamin C tablets. Four weeks after stopping, the berberine group was back up to 3.58, " +
      "with no clear difference from the other group's 3.81. Only averages were given, not how many improved.",
    howSureWhy: "A trial that assigned people at random to berberine or look-alike tablets, but at one hospital, " +
      "counting only the 132 of 164 who finished; the look-alikes were vitamin C, not inactive dummies.",
    who: "Adults 18 to 65 in Shanghai with diarrhea-type IBS, not pregnant or breastfeeding, on 400 mg of " +
      "berberine hydrochloride a day for 8 weeks. Longer use and drug interactions weren't studied.",
    studied: "A trial at one Shanghai hospital, 2011 to 2015, that assigned 164 adults at random to look-alike " +
      "tablets of berberine hydrochloride or vitamin C (200 mg twice a day) for 8 weeks, then followed them for 4 " +
      "weeks off treatment; the 132 who finished were analyzed.",
    means: "In this trial, while people took it, berberine eased diarrhea, urgency (from week 4) and belly pain " +
      "(from week 6) more than vitamin C did, and gave better overall symptom, mood and quality-of-life scores at " +
      "week 8. Four weeks after stopping, its diarrhea benefit over vitamin C had gone; the paper doesn't say " +
      "whether its other benefits lasted. 32 of the 164 people (12 on berberine, 20 on vitamin C) were left out of " +
      "the results because they withdrew, took banned medicines such as antibiotics, or fell ill or were hurt; " +
      "uneven exclusions can tilt a comparison. Eight people on berberine had a mildly upset stomach and recovered " +
      "after about one or two weeks of follow-up; no other side effects were seen.",
    wouldChange: "Another independent trial that counts everyone who started, follows people for longer after " +
      "stopping, and checks for interactions with other medicines.",
    numbersFrom: ["doi:10.1002/ptr.5475"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Diarrhea count fell from 4.67 to 1.39 on berberine (4.19 to 3.55 on vitamin C); on berberine it " +
      "was back to 3.58 after stopping",
  },
  "P-1152": {
    findingDigest: "5b877c21d4c850c28d32836ba305e8a35038eb963cd0b82497f73a47f4547ada",
    evidenceDigest: "1012de0d425fa894d77354979ecd14cbc393ca34a44d548a5e2b20b200dd4a83",
    title: "One trial hints guar fiber slightly eases IBS bloating",
    question: "Does Sunfiber, a partially hydrolyzed (broken-down) guar gum fiber, ease IBS symptoms?",
    howMuch: "After 12 weeks, the average bloating diary score (0–70) had fallen 4.1 with fiber and 1.2 with dummy powder: about 3 points apart. The gap was 3 after 1 month, 7 after 2; why it shrank isn't explained. Over all 3 months together, chance wouldn't easily explain the gap; at week 12 alone, by our sums, it could. The paper doesn't say how many felt better or whether 3 points is noticeable.",
    sureOf: "Sunfiber (guar fiber) slightly eases IBS bloating",
    howSureWhy: "One trial, many dropouts (mostly dummy); fiber group began with worse pain and gas. Neither goal set before the trial, overall IBS severity or life quality, clearly improved more.",
    who: "Adults with irritable bowel syndrome (IBS) of any type, most with mixed constipation and diarrhea; people aged 18 to 77 could join. It tested only Sunfiber, against a dummy powder (maltodextrin).",
    studied: "At 2 Israeli hospitals, 121 adults were randomly assigned to Sunfiber (3 g a day for a week, then 6 g) or a dummy powder for 12 weeks. 13 left before starting. The other 108 were analysed; how quitters' missing scores were handled isn't said.",
    means: "It suggests slightly less bloating, but no clear gain over the dummy in overall IBS severity, belly pain, stool frequency or quality of life. Bloating plus gas eased 4.3 points against 1.1; gas alone isn't reported. 11 of 49 people on the fiber and 29 of 59 on the dummy quit within 12 weeks; no reasons given. In each group, 9 reported mild side effects. The authors say the benefit lasted 4 weeks after stopping, though scores had begun rising; they give no figures, and only 41 stayed that long. One of the two funders, Sunwic, sells guar fiber; the authors say they ran the trial independently.",
    wouldChange: "A larger independent trial against a dummy, with fewer dropouts, that sets in advance how much less bloating or better quality of life counts as meaningful, and shows the benefit lasts.",
    numbersFrom: [
      "doi:10.1186/s12986-016-0070-5"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's full text and register entry; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Bloating diary score (0–70): down 4.1 on fiber, 1.2 on dummy at 12 weeks; may be chance or too small to notice"
  },
  "P-1145": {
    findingDigest: "d748b7daa463eac46f0d50f2e7b81fcc94bb50b1d14c74a9250271e8865ffd1f",
    evidenceDigest: "e9028664414f1887537b50a7c8109861d1897b2a56d27cad252619266caad39d",
    title: "Constipated women with urine leaks: one trial favoured biofeedback over ankle stimulation",
    question: "For women with both hard-to-empty bowels and urine leaks when they cough or strain, does biofeedback training or electrical stimulation at the ankle help more?",
    howMuch: "After 15 sessions, average constipation score (0–30, lower better) fell from about 17 in each group: to 6 with biofeedback (a probe in the anus shows muscles at work, teaching relaxation when pushing), to 16 with ankle stimulation and to 7 with both. The paper doesn't say how many women improved, how noticeable the scores were or what happened later.",
    sureOf: "biofeedback helps constipation more than ankle stimulation in women who also leak urine",
    howSureWhy: "One small trial. The women knew their treatment and rated their own symptoms, 15 of 102 weren't counted, the bowel problem was judged from symptoms, and other small trials point both ways.",
    who: "Women aged 18 to 60 with long-standing constipation and straining plus urine leaks on coughing or effort, whom drugs and diet changes hadn't helped enough. No men, and no one with just one problem.",
    studied: "102 women in Ahvaz, Iran, joined a 2023-2024 randomised trial of 5 weeks of biofeedback, ankle stimulation or both. 87 were counted, 29 a group. Not counted: 5 because ankle stimulation wasn't helping them, 7 for distance, 3 unexplained.",
    means: "This trial can't show how much muscle exercises helped: only the biofeedback groups did them. Two small Egyptian trials of hard-to-empty bowels, not selected for leaks, disagree. One score fell from about 16 to 5 with ankle stimulation, 8 with biofeedback; another score halved for 17 of 21 on biofeedback, 8 of 20 on stimulation. In Iran, both together weren't clearly better than biofeedback alone; a small gain is possible. Small trials in new mothers and children found added stimulation helped. Urine leaks fell with biofeedback from about 4 in 3 days to under 1, barely with stimulation. Iran's trial doesn't report side effects.",
    wouldChange: "An independent trial in people with only this bowel problem, confirmed by tests of how they push, with equal therapist time in every group and results checked months later. Also the three-month check and quality-of-life results this trial planned but didn't report.",
    numbersFrom: [
      "doi:10.1590/s0004-2803.24612025-123",
      "doi:10.7759/cureus.80885",
      "doi:10.1186/s43166-022-00148-8",
      "doi:10.22037/ghfbb.v19i01.3213",
      "doi:10.1007/s00192-026-06564-0",
      "doi:10.14309/ajg.0000000000002188"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the whole trial and parts of three papers; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Constipation score (0–30): 17 to 6 with biofeedback (muscle-control training); ankle stimulation 17 to 16. Other trials differ"
  },
  "P-1093": {
    title: "Far fewer healed ulcers came back on DMSO in one old trial",
    question: "Can DMSO taken by mouth keep a healed duodenal ulcer from coming back?",
    howMuch: "Over one year, the ulcer came back in 2 of 31 people taking DMSO (about 6 in 100) and in 14 of " +
      "30 taking a dummy treatment (about 47 in 100): about 40 fewer in 100. These counts leave out 7 " +
      "of the 38 people given DMSO and 5 of the 35 given the dummy, who stopped, missed check-ups or " +
      "broke the trial's rules. In the same trial, 8 of 33 relapsed on cimetidine, the usual ulcer drug " +
      "then.",
    howSureWhy: "One small 1993 trial: its main counts leave out dropouts, it doesn't say if the doctors checking " +
      "for ulcers knew who got what, and it didn't test DMSO against today's germ-clearing care.",
    who: "Non-smoking adults aged 19 to 71 in Baghdad whose duodenal ulcer had just healed on cimetidine " +
      "but who still carried the H. pylori stomach germ. Not tested against clearing the germ with " +
      "antibiotics.",
    studied: "A trial at Baghdad's Medical City, Iraq, published in 1993, that assigned 146 people at random " +
      "to DMSO (500 mg four times a day, as a liquid), allopurinol, cimetidine or a dummy for a year, " +
      "with camera checks of the gut at 6 and 12 months.",
    means: "It suggests DMSO (dimethyl sulfoxide, a chemical the author gave as an antioxidant) lowered the " +
      "chance of the ulcer coming back within a year, even though the H. pylori germ was still found at " +
      "every check. Allopurinol, another antioxidant drug, did as well (2 of 32). The author reports " +
      "DMSO still beat the dummy when all 7 of its dropouts were counted as relapses (and the dummy " +
      "group's as healed), though then not clearly beating cimetidine. It doesn't show DMSO works as " +
      "well as clearing the germ with antibiotics, today's usual care, which the paper notes reduces " +
      "relapse. About 1 in 10 people on each active treatment had side effects, mostly stomach " +
      "complaints; one on DMSO stopped because of belly pain.",
    wouldChange: "An independent trial that follows everyone assigned a treatment, keeps patients and doctors " +
      "unaware of who gets DMSO, and compares it with clearing the H. pylori germ with antibiotics.",
    numbersFrom: ["doi:10.2169/internalmedicine.32.359"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "The ulcer came back in about 6 in 100 on DMSO, against about 47 in 100 on a dummy treatment, " +
      "over one year",
  },
  "P-1081": {
    findingDigest: "8a6783822643cdb7ade8df1a2805b5e25c5f5443914a63e8a4cb2fde0917a4cf",
    evidenceDigest: "83eb697b328819ab04f71545f32d1f39fe118e4558ce6a3f556924ebc4855ef3",
    title: "One trial: diet advice may cut symptom days in cold-prone toddlers",
    question: "Can eating green vegetables, beef, whole milk and butter help toddlers who keep catching colds?",
    howMuch: "In the last 3 months, half in the advice group had at most 4.8 days a month with 2 or more symptoms; half in the other group at most 7.7: about 3 fewer, over a third. Over 6 months the number of colds (5.7 against 6.8) didn't clearly differ. Antibiotics: 17 in 100 with advice, 45 without; parents knew their group and may have asked less.",
    sureOf: "diet advice cuts days with cold symptoms in toddlers who often catch colds",
    howSureWhy: "One small trial by the diet's designers. Parents knew their group and kept the diaries, which can skew results, and the gap in symptom days could still be chance.",
    who: "Dutch children aged 1 to 4 sent to a hospital clinic for repeated colds (at least 3 in 3 months), with no milk allergy, immune problem or special diet. Not tested in older children or adults.",
    studied: "At two Dutch hospitals (2015 to 2017), 125 children (118 analysed) were assigned at random to usual care alone or with advice to eat green vegetables 5 times a week, beef 3 times, 300 mL whole milk a day and butter on bread, for 6 months.",
    means: "Both groups improved: before the advice, both averaged about 14 days a month with 2 or more symptoms (an average, so not directly comparable with the middle child's 4.8 or 7.7). Days with cough, fever or a blocked nose were fewer with the advice; runny nose, sore throat, wheeze and ear trouble (1.6 days a month with the advice, 0.6 without) didn't clearly differ. By parents' records, the advice group ate 88% of the advised portions, the others 34%. The trial can't tell which food mattered. The authors noted no harms; cholesterol and weight didn't clearly differ at 6 months.",
    wouldChange: "A trial by another team, publicly registered in advance (as this one was), where whoever judges symptoms doesn't know each child's group.",
    numbersFrom: [
      "doi:10.3390/nu12010272"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's full text; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Days/month with 2+ cold symptoms: advice group 4.8, other group 7.7; preventing colds not shown"
  },
  "P-1041": {
    findingDigest: "05e1c3be5db1fbfe3757aa5d837c2f9192bd82b4331014a9983476bf60d729a8",
    evidenceDigest: "27c40faf6c7c9bf220b8283f2dbd11bbac7bf20968e14b53763a46963d383f2e",
    title: "No Clinacanthus cream we found is confirmed to match the shingles trials",
    question: "Can I buy the same Clinacanthus nutans (phaya yo, or bi phaya yaw) cream that was tested on shingles?",
    howMuch: "The 1996 report says '5%' cream, but not 5% of what or how it was made. The 1995 summary gives no strength; a 2011 review calls that product a 5% cream, a 2018 Thai journal a 2% lotion. The Thai state drug maker's cream has about 4.3 grams of extract per 100 grams; without the trials' recipes that can't be compared with 5%. Use differs too: 5 times a day in 1995, 3 in 1996, 4 on that maker's label.",
    sureOf: "a Clinacanthus cream on sale is the same as the one tested on shingles",
    howSureWhy: "It rests on finding no proof of a match, not on proof that none exists. The full 1995 report couldn't be found, and makers' registered recipes weren't seen.",
    who: "Anyone who wants to buy what was tested on shingles. The product labels compared were all from Thailand; there may be other creams.",
    studied: "Papers and labels, not patients: the report of a 1996 Thai shingles trial (120 people joined), the summary of a 1995 one (51 people), a 2011 review of those two and two on genital herpes, a Thai journal note, a news report and product pages.",
    means: "No maker's recipe was seen, so whether one matches isn't known. The nearest lead is the Thai state drug maker's cream: in 2009 the head of Thailand's Department of Medical Sciences, whose staff worked on both trials, said it treated shingles patients with its cream and taught that maker to make it. That department isn't neutral, and the news report names neither trial. A '5%' label alone doesn't show a match. Sores healed faster than with a dummy in both trials, but both were small and weak (the 1996 one lost track of 45 of 120); neither shows it can replace antiviral medicine. Creams on sale weren't checked for effect or safety. The 1996 report and 1995 summary don't say who paid.",
    wouldChange: "The original recipe for what the trials used, perhaps in the full 1995 report, and a current maker's documents showing its cream is made the same way.",
    numbersFrom: [
      "doi:10.1111/j.1365-4362.1996.tb03699.x",
      "pmid:8576675",
      "doi:10.1016/j.ctim.2010.12.003",
      "pmcid:PMC9246565"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the 1996 trial, the 1995 summary, parts of other papers and labels; finding checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "The 1996 trial's report gives a strength (5%) but no recipe; the 1995 summary gives neither, so no match could be checked"
  },
  "P-1040": {
    findingDigest: "651f887a6b3c7f66deb4c56b856bc9f6ec72ea9e9141a8dae042bbe2933ee768",
    evidenceDigest: "469c0a28bf08fc7e4bdee670908ee14f2117cd3ac94cb1cdd671130c1100d2b6",
    title: "Herbal shingles cream unproven to prevent lasting pain or clear the virus",
    question: "Does cream made from Clinacanthus nutans (Sabah snake grass) prevent lasting pain after shingles, clear the virus, or help when used with antiviral medicine?",
    howMuch: "We found no patient study of the cream together with antiviral medicine, or of whether it clears the virus. On lasting pain, a 1996 trial counted those who came back at 2 months: 3 of 40 on the cream still had pain (about 8 in 100), against 7 of 33 on a dummy cream (about 21 in 100). That gap could be chance, and 47 of the 120 people who joined have no result.",
    sureOf: "Clinacanthus cream prevents lasting shingles pain or clears the virus",
    howSureWhy: "Weak on lasting pain: one small count, and the 47 missing people could tilt it either way. We found no trial on the other two questions, but Thailand's own trial register wasn't searched.",
    who: "For people with shingles thinking of using it. The pain count is from people about 43 on average, none with eye shingles. Older people get lasting pain more often, so the count may not fit them.",
    studied: "Searches of PubMed and ClinicalTrials.gov (the US trial register), re-run on 24 Dec 2026. They found 2 small Thai shingles trials, both against a dummy cream: one from 1995 (51 people; only its summary could be read) and one from 1996 (120 people).",
    means: "Whether adding the cream to antiviral medicine speeds skin healing isn't known. No study that could be read shows the cream can replace antivirals; starting those within 72 hours of the rash is linked to milder shingles. The 1996 trial left out people who needed them, so its figures don't cover them; its patients and doctors didn't know who got the real cream. Two small trials reported faster skin healing, a separate question from lasting pain or the virus. That the cream kills the virus is an idea from lab tests. Unproven doesn't mean false. The Thai government department that developed the cream was behind both trials. Neither the 1996 report nor the 1995 summary says who paid.",
    wouldChange: "A trial of antiviral medicine plus the cream against antiviral medicine alone, set up in advance to test for the virus and count lasting nerve pain months later.",
    numbersFrom: [
      "pmid:8576675",
      "doi:10.1111/j.1365-4362.1996.tb03699.x",
      "pmid:42688447"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the 1996 trial and summaries of the 1995 trial and a 2026 review. Other Claude agents checked the finding; they and Gemini 4 (Google) read earlier texts. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Pain at 2 months: 3 of 40 on cream, 7 of 33 on dummy; chance possible, 47 of 120 missing"
  },
  "P-1039": {
    findingDigest: "fed1a483a8fe750b2aeb551062edc18ab072c48e8356088b08bf966501640146",
    evidenceDigest: "bfc3f11fcacd5a64fa7cedb5208424274177f9b57a42f8fbd48162798f9e4808",
    title: "Herb cream might speed shingles skin healing; evidence weak",
    question: "Does Clinacanthus nutans (bi phaya yaw) cream help shingles blisters heal faster?",
    howMuch: "Larger trial (1996): skin healed in 14 days on average on cream vs 18 on dummy, probably not chance. Blisters scabbed in 6.5 vs 7.7 days, within 3 days in 11 of 40 vs 3 of 35 (28 vs 9 in 100); both gaps could be chance. Smaller trial (1995): 25 of 28 scabbed within 3 days, 22 of 28 healed within 7 (89 and 79 in 100); neither happened in any of 23 on dummy.",
    sureOf: "this herb cream (Clinacanthus nutans) makes shingles skin heal faster",
    howSureWhy: "Two small, old Thai trials disagree on how much it helps. Over a third of patients stopped attending the larger. The smaller's full report wasn't read; its numbers come from a 2011 review.",
    who: "Mostly younger adults (average ages 35 and 43) with new shingles. The larger trial left out shingles of the eye and people needing antiviral medicine (it didn't say who counted).",
    studied: "Two Thai trials of the cream, 3 to 5 times a day until healed, against a dummy cream: 51 people in 1995, and 120 in 1996 (all also used salt-water compresses). In 1996, 45 stopped coming, mostly for no known reason, which left 75.",
    means: "Healing faster doesn't mean the pain stops sooner: only the 1995 trial reports faster pain relief; in 1996, pain at 2 months wasn't clearly rarer. Nothing here shows the cream can replace antiviral medicine, which is best started within 3 days of the rash. A German guideline advises that medicine from age 50, for head or neck shingles, more than mild pain or weak immunity, and considering it for others. The 1995 result looks unusually good; its judges may have known who got the cream. In 1996, side effects matched the dummy's. The Thai government department that says it developed the cream was in both trials.",
    wouldChange: "The 1995 trial's full report, and a new independent trial. Creams sold today may differ from the tested one.",
    numbersFrom: [
      "pmid:8576675",
      "doi:10.1016/j.ctim.2010.12.003",
      "doi:10.1111/j.1365-4362.1996.tb03699.x",
      "doi:10.3205/id000045"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the 1996 trial, a 2011 review, the 1995 summary and a German guideline; finding checked by two other Claude agents. Gemini 4 (Google) read an earlier version. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Larger trial: skin healed in 14 days on cream, 18 on dummy. Not shown to replace antiviral drugs or prevent lasting pain"
  },
  "P-1032": {
    title: "Galphimia may cause fewer, milder side effects than alprazolam, one trial suggests",
    question: "Does the herb Galphimia glauca cause fewer or milder side effects than alprazolam when taken for " +
      "anxiety?",
    howMuch: "Over 10 weeks, 57 of 84 on Galphimia extract (68 in 100) and 79 of 83 on alprazolam (95 in 100) " +
      "reported some side effect: about 27 fewer in 100 with the herb. 4 of 84 (5 in 100) stopped " +
      "because of daytime sleepiness, against 10 of 83 (12 in 100), a gap that could be chance. The " +
      "paper also reports milder daytime sleepiness, not enough to stop, in about 5 in 100 on the herb " +
      "and 22 in 100 on alprazolam.",
    howSureWhy: "One 10-week trial; side effects weren't defined in advance (patients got examples), and the " +
      "paper names only one, daytime sleepiness, so rare or long-term harms can't be judged. " +
      "Five on the extract and one on alprazolam left because of other health problems; the paper doesn't say whether treatment caused them.",
    who: "Adults over 35 with moderate or severe generalized anxiety disorder, on these doses for 10 weeks " +
      "and asked about side effects every 2 weeks. Silent on rare harms, longer use or dropouts.",
    studied: "A trial that assigned 167 Mexican outpatients at random to Galphimia extract capsules (0.374 mg " +
      "galphimine-B a day; 84 people) or alprazolam 1 mg a day (83) for 10 weeks, with neither patients " +
      "nor doctors told which; published 2019.",
    means: "In this trial, fewer people reported side effects on the herb, and they were milder: about " +
      "three-quarters of the herb's were mild and lasted a week or less, while on alprazolam just over " +
      "half were moderate (enough to interfere with daily activities) and lasted a week or more. All " +
      "who stopped for a side effect stopped for daytime sleepiness that kept them from their " +
      "activities and work. The paper calls the gap in stopping significant, but counted against " +
      "everyone who started it could be chance. It gives how long side effects lasted, but not whether " +
      "lasting ones cleared once the pills stopped, which other side effects there were, or what " +
      "happened to dropouts.",
    wouldChange: "A trial that lists the side effects to look for in advance, has them checked independently, " +
      "follows up people who drop out, and runs longer than 10 weeks.",
    numbersFrom: ["doi:10.1155/2019/1037036"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Some side effect: 68 in 100 on Galphimia, against 95 in 100 on alprazolam: about 27 fewer in 100 " +
      "with the herb",
  },
  "P-1031": {
    title: "Anxiety faded for many on Galphimia or alprazolam; one trial, no placebo",
    question: "Does the Mexican herb Galphimia glauca ease anxiety as well as the anti-anxiety drug alprazolam?",
    howMuch: "Among those who finished 10 weeks, 47 of 69 on Galphimia extract (68 in 100) and 38 of 66 on " +
      "alprazolam (58 in 100) became free of anxiety symptoms: about 10 more in 100 with the herb, but " +
      "the likely range runs from 6 fewer to 26 more, so the trial can't say either is better. 32 of " +
      "the 167 who started (15 on the herb, 17 on alprazolam) weren't counted.",
    howSureWhy: "One trial with no placebo group that counted only those who finished; both groups improved a " +
      "lot, so how much came from the pills themselves is unknown.",
    who: "Mexican adults over 35 (mostly women, average age 52) with moderate or severe generalized " +
      "anxiety disorder, taking 0.374 mg of galphimine-B a day or alprazolam 1 mg a day for 10 weeks.",
    studied: "A trial that assigned 167 outpatients at random to Galphimia extract capsules (84) or alprazolam " +
      "(83) for 10 weeks at a Mexican Social Security hospital in Morelos, with neither patients nor " +
      "doctors told which; published 2019.",
    means: "Both groups' anxiety scores fell steeply, from about 35 to about 4 on average (0 to 5 counts as " +
      "no anxiety). The gap between them is too uncertain to call the herb better, and not finding a " +
      "clear difference doesn't prove they're equal. With no placebo group, part of the improvement in " +
      "both may not be due to the pills. A month after stopping, about 2 in 3 of those checked on the " +
      "herb and just over half on alprazolam were symptom-free (a gap that could be chance). Fewer " +
      "people had side effects on the herb (a separate finding covers them). The extract was made by " +
      "the researchers; products on sale may differ.",
    wouldChange: "An independent trial that also has a placebo group, sets its analysis in advance and follows up " +
      "everyone who starts, not only those who finish.",
    numbersFrom: ["doi:10.1155/2019/1037036"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Free of anxiety symptoms: 68 in 100 on Galphimia, against 58 in 100 on alprazolam, a gap the " +
      "trial can't tell from chance",
  },
  "P-1014": {
    title: "A mineral powder cut swallowed lead's absorption by 86-90% in healthy adults",
    question: "Can a purified zeolite (clinoptilolite) powder stop the body taking in lead you swallow?",
    howMuch: "This counts lead reaching the blood, not health effects, so there are no people-out-of-100 " +
      "figures. Healthy adults drank a tiny dose of traceable lead; with 2 grams of the powder taken at " +
      "the same time, 86% less of it reached the blood over 8 days than with a dummy drink, and with " +
      "two 2-gram drinks (4 grams), 90% less. Less of it also came out in urine.",
    howSureWhy: "A small, well-run trial in which no one knew who got the powder, but it tested one product, " +
      "taken once, in fasting healthy adults, and measured a tracer in blood rather than health " +
      "effects.",
    who: "Healthy adults aged 18 to 45 who swallowed the powder with a tiny dose of lead on an empty " +
      "stomach. Not tested for lead already in the body, ongoing exposure, children or other zeolite " +
      "products.",
    studied: "A trial that assigned 42 healthy adults at random (14 per group, half men) to a dummy drink, 2 " +
      "grams of the purified powder (sold in the US as G-PUR) or two 2-gram drinks (4 grams), with 2.5 " +
      "micrograms of traceable lead in water; Vienna, Austria, 2019 to 2020.",
    means: "It shows the powder, taken at the same moment as lead, kept most of that lead out of the blood. " +
      "It doesn't show that it removes lead already stored in the body (most is in the bones), helps " +
      "people with lead poisoning or regular exposure, or that other zeolite products work the same " +
      "way: the authors say trials in patients are needed. No side effects were serious; the double " +
      "dose had more, mostly mild (17 events, against 7 on 2 grams and 9 on the dummy). The authors " +
      "warn it might also block medicines taken at the same time. The sponsor, Glock Health, employs " +
      "three of the authors and reimbursed most others for their trial work.",
    wouldChange: "Independent trials of other purified products of this mineral, in people with ongoing exposure, " +
      "that measure health effects and compare it head to head with other lead binders.",
    numbersFrom: ["pmcid:PMC8292361"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Taken with a tiny swallowed lead dose, 2 grams of the powder let 86% less reach the blood than a " +
      "dummy drink; 4 grams, 90% less",
  },
  "P-1006": {
    findingDigest: "a96b06d112209464c12bad2556783e0a3a1c69ad0f547f487ebbbbf34435eebb",
    evidenceDigest: "f83884673af08d2f715423bc3e5c1b1a0bb11452da9272f0ec86f4cf80f64931",
    held: "Pending grade decision: rating of whether the tablet itself improves erections.",
    title: "One small company-linked trial reports better erections with herb tablet",
    question: "Does an eight-herb tablet with Tribulus and ashwagandha improve men's erections?",
    howMuch: "After 90 days, about 60 in 100 men on the tablet reported no erection problems (how this was judged isn't stated), against 17 in 100 on dummy pills. On an erection score up to 30, both groups began near 13; they ended at 24.7 on the tablet and 17.5 on dummy pills. Only the 85 who finished are counted: 7 on the tablet and 6 on dummy pills dropped out, no reasons given.",
    sureOf: "this eight-herb tablet itself improves erections",
    howSureWhy: "One small trial, 13 of 98 men not counted, no repeat found. The paper contradicts itself: it thanks SAVA Healthcare for funding, then says it got none. Seven of its nine authors work there.",
    who: "Men aged 21 to 50 in a steady relationship, with mild to moderate erection problems (most moderate). Left out: severe problems, ones linked to other illness, and men on hormones or mind-acting drugs.",
    studied: "A 2018-2019 trial in India put 98 men at random on the tablet (two, twice a day) or placebo. About half its herb weight is Tribulus and ashwagandha; the rest is two asparagus roots (one is shatavari), Mucuna, Pueraria, nutmeg and Anacyclus.",
    means: "The tablet's roughly 7-point lead on the 30-point score is surprisingly large for herbs: in other trials, top doses of prescription pills beat placebo by 7 to 10 points. Ashwagandha root powder didn't clearly beat placebo in a trial of psychological erection problems; Tribulus alone has mixed results. We found no independent repeat, and the paper reports no test for hidden drugs. Nothing shows this tablet has one, but some sex supplements hid erection drugs, dangerous with nitrate heart medicines. Side effects were mild, no more common than on placebo. Ashwagandha has been linked to liver injury, a concern with advanced liver disease.",
    wouldChange: "A larger trial that counts every man who starts and has no tie to the company, and a lab test of the tablets for undeclared drugs.",
    numbersFrom: [
      "doi:10.7759/cureus.79613",
      "doi:10.1038/sj.ijir.3901395",
      "doi:10.1001/jamanetworkopen.2018.3337",
      "doi:10.4103/0974-8520.93907",
      "doi:10.3390/nu17071275",
      "doi:10.7759/cureus.109764"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's full text and five other papers' abstracts; other Claude agents checked the finding; they and Gemini 4 (Google) read earlier texts. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "No erection problems left after 90 days, among men who finished: 60 in 100 on the tablet, 17 on dummy pills; no repeat found"
  },
  "P-1008": {
    findingDigest: "badca8c25c4ffee560b33d07e84131dadecd33122257627bd4aac4ba4dfa33fe",
    evidenceDigest: "be87662d9295d6fefad60d5f043a4f4a80d6695415c063943c17627648a2510d",
    title: "The unnamed herbal erection tablet tested in India was probably SAVA's Mussk",
    question: "Which tablet did the eight-herb erection trial test, and has it been on sale?",
    howMuch: "This page checks which tablet was tested, not whether it works. Mussk's pack lists the trial paper's eight herbs, seven in the same amount; white musli root is 60 mg in the paper, 50 mg on the pack. The pack gives the tested dose, two tablets twice a day. SAVA's 2025 shop page said one or two, and sold it for sperm quality too (not tested here); that shop is now closed. No tablet on sale is known to match.",
    sureOf: "the tablet tested in India was SAVA's Mussk",
    howSureWhy: "The pack, SAVA's old shop page and the trial's register entry mostly fit together, though the shop's chart doesn't match the paper. No document we found says outright the tested tablet was Mussk.",
    who: "Anyone checking whether Mussk was the tested tablet in men aged 21–50 with erection problems. Later tablets may have another recipe.",
    studied: "Documents, not patients: the paper on a 90-day trial at four sites in India (85 men finished), its entry in India's trial register, photos of the Mussk pack and SAVA's archived shop pages.",
    means: "The paper's text gives no brand name, but a lab chart in it reads \"Musk_25\", a weak clue. India's public trial list gives only a code, SHL 1046. A 2022 SAVA shop advert set Mussk against a dummy over 90 days, in a chart with no figures that doesn't match the paper. The register names Savesta, SAVA's US company, as paying; the paper thanks SAVA for funding, yet also says it got none. Seven of its nine authors work at SAVA. Unrelated product: the research question also named Nan Bao, a Chinese capsule. In 2019 Malaysia found the Viagra drug in two Nan Bao products, and in one the Cialis drug too: risky with nitrate heart medicines. That says nothing about Mussk.",
    wouldChange: "A statement from SAVA that the tested tablet was, or wasn't, Mussk, and whether the recipe changed after the trial, since the pack shows less white musli than the paper.",
    numbersFrom: [
      "doi:10.7759/cureus.79613"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the paper, register, pack photos and shop pages; other Claude agents checked the finding and test-read an earlier text. Gemini 4 (Google) read an earlier version. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Mussk label: eight herbs match, seven amounts match; exact tested recipe not confirmed"
  },
  "P-1154": {
    findingDigest: "d2a373d6adc1ae02af4265db33de1ee9b7517a0a62b6f5aafcf97e0afa626dc0",
    evidenceDigest: "b84c4b48025dd7a041d9d4e9fc3f5fc50c959a7af415a1216a578ff460779f9f",
    title: "Maker's trials report asafoetida capsules ease indigestion; cooking spice untested",
    question: "Does asafoetida (hing) ease long-lasting indigestion?",
    howMuch: "2018: the average indigestion score (15 no trouble, 105 worst) went from about 44 to 19 in 30 days on Asafin, the maker's capsules, against 45 to 39 on dummies. That gap of about 20 points is unusually large for an herb, and doubtful: some of the paper's own figures don't fit each other. Its main text doesn't say how many on dummies felt clearly better, so the groups can't be compared on that.",
    sureOf: "the maker's asafoetida capsules ease lasting indigestion",
    howSureWhy: "Both small trials were paid for and co-written by the maker. The 2018 plan was registered after the trial; 2025 differs from its registered plan. A 2023 review rated 2018's symptom evidence low.",
    who: "Adults in India with lasting indigestion of no known cause (functional dyspepsia), judged in 2018 from symptoms alone. Not people with ulcers or other major gut disease, or pregnant women.",
    studied: "2018: 48 people got, at random, two Asafin capsules a day (180 or 210 mg of asafoetida resin, as the paper differs, in fenugreek fiber) or dummies for 30 days; 43 counted. 2025: 62 got one a day (a second if needed) or dummies for 14 days; 56 finished.",
    means: "These trials didn't test the cooking spice, or the resin and the fenugreek fiber apart, so they can't show which one helped. We found results only from the maker. Neither paper says if people could tell dummies apart, so hope may explain part of the gap. In 2025, bad early fullness, bloating, belching and heartburn, each scored 0 to 4, eased 0.7 to 2 points more on Asafin; overall, upper-belly pain, burning and nausea didn't clearly differ. No side effects were reported; small trials can miss them. At about ten times the dose, plain resin slowed a test drug's breakdown in six people: some drugs, like the transplant drug ciclosporin, might build up.",
    wouldChange: "A larger trial the maker doesn't pay for, registered before it starts, that reports whether people could tell the capsules apart and follows them afterwards. Also independent tests of how much resin the capsules hold, and a trial of the plain spice.",
    numbersFrom: [
      "doi:10.1155/2018/4813601",
      "doi:10.1097/MD.0000000000044590",
      "doi:10.1186/1477-7525-6-12",
      "doi:10.1016/j.jsps.2014.03.004",
      "doi:10.1002/14651858.CD013323.pub2"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from both trials' full texts; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "30 days, symptom score (15 best, 105 worst): 44 to 19 on capsules, 45 to 39 on dummies; real benefit unclear"
  },
  "P-1194": {
    findingDigest: "eec5b91146082747c6d57de137d92c08776dbc098ebc7cf72837a789370db37b",
    evidenceDigest: "259fc15629263cea9587d47051d1e1de0ba4208e1a136e04c6a8941b5fa9614a",
    title: "Obesity: tirzepatide left 46% with little or no sleep apnea, placebo 15%",
    question: "How well does tirzepatide (Zepbound) work for sleep apnea, and can it replace a CPAP breathing mask?",
    howMuch: "“Little or no” means no apnea, or mild without daytime sleepiness. After a year, 42 in 100 people not using CPAP had that on tirzepatide, 16 on placebo (a dummy). CPAP users, after 7 days off the mask: 50 against 14. Both trials: 46 against 15. Counting only people still on treatment, no apnea at all (fewer than 5 breathing stops or shallow breaths an hour, the mildest not counted): 24 in 100 without CPAP, 36 in 100 CPAP users, 4 in 100 on placebo.",
    sureOf: "tirzepatide eases moderate or severe sleep apnea in adults with obesity",
    howSureWhy: "Two trials agree and the gap is large. But 26 in 100 left early on placebo, 9 on the drug; missing results were estimated. The maker, Eli Lilly, paid and ran the numbers.",
    who: "Adults with obesity and moderate-to-severe sleep apnea (on average about 50 breathing stops or shallow breaths an hour), without diabetes. Not tested at normal weight or in mild sleep apnea.",
    studied: "Two trials, nine countries, 2022-2024: 469 adults assigned by chance to weekly tirzepatide (10 or 15 mg) or placebo. 234 couldn't or wouldn't use CPAP; 235 used it. All got diet and exercise advice; weight fell 18 to 20% on the drug, 2% on placebo.",
    means: "The trials didn't test whether apnea returns after stopping, or compare the drug with CPAP, so it isn't shown to replace the mask. The worse the apnea at first, the fewer got to little or none: 74 to 81 in 100 (placebo 27 to 31) from 15 to 29 stops an hour, 10 to 24 (0 to 3) from 70 up (rough: small groups, split afterwards, on treatment only). Nausea and diarrhea: 22 to 26 in 100 each (placebo 5 to 13). Inflamed pancreas: 2 of 233, on placebo 0. Serious events: 16 against 19; no deaths. US label: not if you or your family had medullary thyroid cancer (it caused such tumors in rats), nor with MEN 2 (an inherited tumor condition) or in pregnancy; it may weaken birth-control pills after starting or a dose rise.",
    wouldChange: "A finished trial of the drug against CPAP (one has begun), sleep tests after people stop the drug (not done here; in another trial much lost weight came back), results beyond a year, or a repeat by a team the maker doesn't pay.",
    numbersFrom: [
      "doi:10.1056/nejmoa2404881",
      "doi:10.1007/s44470-026-00162-z",
      "pmcid:PMC12492172",
      "doi:10.1093/sleep/zsag184",
      "doi:10.1001/jama.2023.24945"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the main paper and parts of three later ones and one abstract; other Claude agents checked the finding and test-read an earlier text. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "After a year, no apnea or mild without sleepiness: 46 in 100 on tirzepatide, 15 on placebo; not compared with CPAP"
  },
  "P-1228": {
    findingDigest: "12c87a50f143ffcf045f501df05c434aabfec9a0f9ca268e49dbdd928d50ce16",
    evidenceDigest: "50405d0aadf461e2bd03c87a2b5425d1ddf2007893247670b193f1c4df736c47",
    title: "Unverified online account blames inositol for lastingly worse depression; cause unproven",
    question: "Can the supplement inositol cause depression, anxiety or poor sleep that lasts after you stop?",
    howMuch: "Posts can't show how common harm is: people who post may differ from those who don't. In two Reddit threads, 12 people said what inositol did to them: 6 felt worse (three wrote within two weeks of taking it), 4 both better and worse, 2 better. Only one clearly described trouble lasting months: nearly 3 years after stopping 18 to 24 g a day (high: some trials gave 12 to 18 g), they apparently weren't back to how they had been.",
    sureOf: "inositol can leave depression worse long after stopping",
    howSureWhy: "It rests on one unchecked account. Years before inositol, this person had a similar crash lasting years, which they blamed on something else.",
    who: "Mainly one person with 11 years of sexual and emotional problems after stopping a common antidepressant (PSSD). One story can't show others' reactions.",
    studied: "Two Reddit threads from 2021 and 2022, apparently started by the person with the lasting trouble; the other 11 people replied. 123 of 159 comments could be read; nobody verified them.",
    means: "We found no study looking for this. The person says sleep and mood slowly worsened on inositol and anxiety began; after stopping, anxiety eased, low mood stayed. That doesn't show cause: they were somewhat depressed before and didn't say what else they took. Elsewhere on Reddit, a few describe weeks or months of trouble (one after 500 mg); some recovered, and one took 18 g for two months with only early stomach upset. In a small trial, half of those helped by inositol got depressed again soon after stopping it; none of those helped by dummy pills did. In a tiny bipolar trial, 2 of 9 got much worse, 4 much better; overall unclear.",
    wouldChange: "Checked cases that record the product, dose, earlier symptoms, other drugs and supplements, and how things went later, plus a comparison of people who did and didn't take inositol.",
    numbersFrom: [
      "pmid:16542187",
      "pmid:9169302",
      "pmid:7622343"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from both Reddit threads and two study abstracts; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "One unchecked report of lasting trouble (18–24 g a day); others tell of weeks or months; how common is unknown"
  },
  "P-1233": {
    findingDigest: "5f9977de6adafa55e48043f5ae9fafdc1cf35afdd1fa656c957da149d060ac96",
    evidenceDigest: "76f44a4aac7e6a96bb9384ada504a7f7a3182eb705248befdf1d1af5c0f72a5e",
    title: "Fibre powder \"ur gut\": no clear extra IBS benefit over psyllium",
    question: "Does ur gut fibre (psyllium seed husk plus resistant, or hard-to-digest, starch) ease irritable bowel syndrome (IBS)? Would a home-made mix?",
    howMuch: "Both groups took the same psyllium; ur gut adds a special starch, the other ordinary maize flour. On a 0 to 500 symptom score (higher is worse), the average fell 6 with ur gut, 8 with the other. Improving meant a fall over 50; the paper doesn't say how many did. In a daily diary, where the groups started apart, ur gut went from 139 to 173 (worse), the other from 186 to 181. Only 26 people: both gaps may be chance.",
    sureOf: "adding resistant starch to psyllium (ur gut) eases IBS more than psyllium alone",
    howSureWhy: "One small trial, only 10 days at full dose. Starch could still improve or worsen the score by 50 points.",
    who: "Adults whose IBS was still moderate on average after a month or more on a low FODMAP diet (low in carbohydrates that ferment in the gut); 23 of 26 were women. Not tested off that diet.",
    studied: "A trial in Perth, Australia, from July 2020. 30 people joined, 29 were assigned to groups at random, and 26 finished. The dose rose to 40 g daily. Edith Cowan University ran it, partly paid for it and owns the brand.",
    means: "No clear extra benefit from the starch. We found no trial of a home-made mix. In a review of trials, about 1.5 times as many people with IBS improved on psyllium as on a dummy powder. Both groups here got psyllium, so this trial can't show whether ur gut beats nothing. One stopped ur gut over nausea; one on the comparison felt unwell. Others on ur gut had more gas or bloating at first. One kind of gut bacteria rose with ur gut; no health benefit shown. Stool acids, a main target of the starch, didn't clearly differ. The reported relief of gut-related anxiety could be chance among many tests. The starch was a special (high-amylose) maize starch, not potato.",
    wouldChange: "A larger trial by people who don't own the brand, against a powder with nothing active in it, that counts everyone who starts and says how many improve. A home-made mix needs its own trial.",
    numbersFrom: [
      "doi:10.1007/s00394-026-04113-5",
      "doi:10.1136/bmjgast-2020-000448",
      "doi:10.1053/j.gastro.2026.07.027"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's full text, part of its plan and a review's abstract; finding checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Average IBS symptom score out of 500: down 6 with added starch, down 8 without; over 50 counts as improvement"
  },
  "P-1341": {
    findingDigest: "ab1b0a4823040760eeeebe69e6980afc2acb4d3abb591aea59539b0e3bf35f4b",
    evidenceDigest: "35548a644a0d4e1d9ce6d22e7b6cdfbec25f178e313936dd1a2f621a554f1883",
    title: "Small MDMA trial: fatigue was common even without reported jaw trouble",
    question: "If someone mentions no jaw clenching after taking MDMA (ecstasy), does that mean they have no other complaints, such as fatigue?",
    howMuch: "In the week after either of two sessions, 12 of 13 on MDMA mentioned fatigue. Only 1 didn't, so at least 4 of the 5 who never mentioned jaw trouble in those weeks mentioned fatigue. On placebo (dummy drug), 3 of 5 mentioned fatigue. Too few people to show MDMA caused it. At least 2 of 13 mentioned clenching in a session and fatigue in a week after, but no jaw trouble in those weeks (maybe another session). Fatigue alone doesn't prove nerve damage.",
    sureOf: "fatigue can follow MDMA even when no jaw trouble is mentioned",
    howSureWhy: "Fairly sure fatigue can follow without a jaw report: the trial's own counts show it. Not sure how often: the trial was tiny and noted only what people brought up.",
    who: "Adults with anxiety about a life-threatening illness, nearly all with a tumor, who took a known dose of MDMA in a clinic. It didn't study people who take ecstasy elsewhere.",
    studied: "A California trial, 2015 to 2018, gave 18 adults MDMA (13) or placebo (5) at random in two therapy sessions. Staff recorded complaints made then and in daily calls for 7 days after each. In a separate 2026 Swiss study, 25 healthy people began and 23 finished.",
    means: "A missing jaw complaint doesn't show a relaxed jaw or tell us if a relaxed jaw means less fatigue. We found no study of magnesium for MDMA jaw clenching. Two of 25 Swiss participants stopped after their first session, both with the extra dose. They had intense headache and nausea, then anxiety and other symptoms for weeks to months. Of the 23 finishers asked about symptoms, 16 reported no clenching or grinding in the first days after MDMA plus an extra dose; at least 8 were tired. Tired then: 15 of 23; on placebo 10; before MDMA 14. Another had an eye-pressure emergency during a single-dose session and recovered fully. MAPS promotes MDMA therapy. It paid for the California trial and helped analyze and write it.",
    wouldChange: "Each person's own records from the trial, if they showed these counts are wrong. Or a larger study that asks everyone about every symptom each day and finds that people without jaw trouble rarely have other complaints.",
    numbersFrom: [
      "doi:10.1038/s41598-020-75706-1",
      "doi:10.1038/s41398-026-04148-6"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from parts of both papers; two other Claude agents checked the finding, and one read the text as an untrained reader. Gemini 4 (Google) read an earlier version. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Fatigue in the week after a session: 12 of 13 on MDMA (at least 4 of the 5 with no jaw report), 3 of 5 on a dummy drug"
  },
  "P-1342": {
    findingDigest: "8d461fba083f78031b5946f6c1e59b364baf02f4e20a79685d3936be51e8c3da",
    evidenceDigest: "673a3d33d0dbdda72f6a60dfc6550aee0fb419a772fddcb4678682511bff4d1c",
    title: "No reported jaw clenching on MDMA doesn't rule out later fatigue",
    question: "If someone on MDMA (ecstasy) reports no jaw clenching, does that rule out fatigue in the week after?",
    howMuch: "In this trial, 13 of 26 people reported no jaw trouble in the sessions. In the week after, all but 3 of the 26 reported fatigue, so at least 10 of those 13 did; the trial doesn't say who had both. On 30 mg (a low dose, for comparison), none of 7 reported jaw trouble and 6 fatigue; on 75 mg, 4 of 7 jaw trouble and all 7 fatigue; on 125 mg, 9 of 12 jaw trouble and 10 fatigue.",
    sureOf: "fatigue can follow MDMA even when no jaw clenching is mentioned",
    howSureWhy: "The sums follow from the trial's own table. But it had only 26 people, and a complaint was counted only when someone brought it up.",
    who: "Veterans and a few first responders with long-lasting post-traumatic stress disorder (PTSD), given MDMA in a clinic after stopping most psychiatric drugs. Not about ecstasy taken elsewhere.",
    studied: "A South Carolina trial, from 2010, gave 26 people 30, 75 or 125 mg of MDMA at random (plus an optional half dose) in up to two day-long therapy sessions. Nobody got a placebo. Staff noted complaints people mentioned then and in daily calls for 7 days after.",
    means: "Staff recorded complaints without asking everyone about jaw clenching or tiredness. Silence doesn't prove no clenching. Fatigue isn't proof of nerve damage, which the trial didn't measure, and it gave no magnesium. It can't show MDMA caused fatigue: nobody got a placebo, and fatigue was about as common at the lowest dose. Other studies show MDMA can tire people: of 166 healthy volunteers, 49 lacked energy a day after it, against 5 after placebo. In a later session when people knew they got MDMA, one person had more abnormal heartbeats than before, possibly due to MDMA; they stayed in hospital overnight and recovered fully. MAPS promotes MDMA therapy. It paid for the trial and helped analyze and write it.",
    wouldChange: "Each person's own records from the trial, if they showed other counts. Or a larger study with a placebo group that asks everyone about jaw trouble and fatigue each day and finds that people without jaw trouble rarely have fatigue.",
    numbersFrom: [
      "doi:10.1016/s2215-0366(18)30135-4",
      "doi:10.1177/0269881117691569"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from parts of both papers and their tables; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "MDMA trial, no placebo: 13 of 26 reported no jaw trouble in sessions; at least 10 of them had fatigue the week after"
  },
  "P-1343": {
    findingDigest: "0f9dbe39f0f12bfd7852d19a5762aafaa22d2c712ad2b375ee18cc9694bf9fee",
    evidenceDigest: "69f14df87b8f8b1fbdf10eda1a46e84b576486579be10473f8abb8d950dcbe63",
    title: "MDMA trial table says 18 reported jaw clenching; dose groups total 15",
    question: "How many people in a 2018 trial of MDMA (the drug in ecstasy) for post-traumatic stress disorder (PTSD) reported jaw clenching?",
    howMuch: "Unsettled: table total says 18 of 28 (64 in 100) volunteered a jaw-clenching complaint on session days. Dose groups sum to 15 (54 in 100): 2 of 6 on 40 mg, 5 of 9 on 100 mg, 8 of 13 on 125 mg. Both can't be right: all together (64 in 100) can't exceed the highest group (62 in 100). Nothing found says which is wrong.",
    sureOf: "the table's jaw-clenching total doesn't match its dose groups",
    howSureWhy: "The mismatch is sure: anyone can redo the sum, and the journal's printed table has the same numbers. Which number is right, and why they differ, isn't known.",
    who: "The 28 adults with long-lasting PTSD in this one trial. It's about how one table adds up, not how often MDMA causes jaw clenching in others.",
    studied: "One table from a trial in Boulder, Colorado (2012 to 2017). The trial gave 28 people 40, 100 or 125 mg of MDMA at random in up to two eight-hour therapy sessions. The table counts only what people reported unasked, so more may have had jaw clenching.",
    means: "Until the table is corrected, don't quote 15 or 18 as the true total, and don't use either to work out how many also had other complaints. Four more session-day totals are higher than their groups add up to: anxiety (17 against 15), headache (13 against 11), dizziness (12 against 10) and fatigue (11 against 10). A 2025 review repeats these four and the 18: copies, not a second count. A few figures in two other tables don't match either, some of them on PTSD; this doesn't show the PTSD results are wrong. MAPS, a psychedelic research group, paid for the trial; all 12 authors declared research funds or salary from MAPS or its company. Nothing found ties this to the mismatch.",
    wouldChange: "A corrected table, or each person's trial records. No correction was found in research-paper databases (PubMed, Europe PMC, Crossref) on 24 December 2026.",
    numbersFrom: [
      "doi:10.1177/0269881118806297",
      "doi:10.5152/pcp.2025.241027"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the trial's tables and parts of both papers; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Jaw clenching reported on session days, one MDMA trial: 18 of 28 by the table's total, 15 by its dose groups; not settled"
  },
  "P-1347": {
    findingDigest: "d01eac31da7476add008e1d25529b480c66114eab44295c0c3560a9296327340",
    evidenceDigest: "f0a3f4dc2ea5c5ccf878a019cc8607bbbc0fd32e220309819b124afc4ebbdf2f",
    title: "Cramp relief with magnesium spray isn't proof magnesium got through the skin",
    question: "If a magnesium spray eases cramps, does that show the magnesium got into the body?",
    howMuch: "6 people used the spray for 6 weeks. By week 3, 5 said their cramps had eased or gone. By week 6, blood magnesium had clearly risen in 2 of those 5: by more than 0.10 mmol/L, which the study counted as a clear rise. That isn't the same as a normal level: below 0.66 counts as low. In the other 3 it changed less: up 0.08, up 0.03 and down 0.07. In the one person without relief it rose 0.05. Too few people for a rate out of 100.",
    sureOf: "a magnesium spray gets magnesium into the body through the skin",
    howSureWhy: "Six people, no dummy spray, and the paper doesn't say how cramps were recorded.",
    who: "Five women and one man, aged 41 to 61, with an ileostomy (the small bowel opens through the belly), long-term low blood magnesium and calf cramps. No one with normal magnesium was included.",
    studied: "A UK hospital study, recruiting 2016-2018. Seven people sprayed magnesium chloride twice a day; one, hospitalised at week 4 for Crohn's (bowel disease), isn't counted. Blood was tested at the start and weeks 1, 3 and 6. None of the 6 reported side effects.",
    means: "Magnesium might get in without a clear rise in blood; this study can't tell whether, how fast or how much. Nor can it show that the spray works or fails. Cramps can ease on a dummy: in another trial, 46 older adults on dummy capsules for 4 weeks went from 8.5 to 5.5 night cramps a week, and magnesium ones did no better. One of the 3 with little blood change did without a planned magnesium drip and passed more magnesium in her urine, but one case proves little. The first blood test came after a week, and there was no dummy spray. Seller BetterYou paid for tests; its founder sat in on planning.",
    wouldChange: "A trial that compares the spray with a dummy spray and records dated cramps beside blood magnesium. One was planned for people on dialysis, but its public record was never updated and shows no results.",
    numbersFrom: [
      "doi:10.1016/j.intf.2024.100018",
      "doi:10.1001/jamainternmed.2016.9261"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the whole paper and one trial's abstract; the finding was checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Low magnesium after bowel surgery, no dummy spray: 5 of 6 reported relief; blood magnesium clearly rose in 2 of the 5"
  },
  "P-1348": {
    findingDigest: "ffc30affb59f4f5f1697083dff9503d84d6082e4e71b62eaa66b392dd9508949",
    evidenceDigest: "6c4c2dc110ffa0b74761fe2863b7f115878a738d313370bcb0f13b43e8437c9f",
    title: "Small study: after a sad film, men's pulse signals recovered before women's",
    question: "After a sad film, whose pulse signals return to resting level sooner, men's or women's?",
    howMuch: "After the film, men's pulse signals (travel time and strength, not heart rate or feelings) were back in their own resting range after 31.8 seconds on average, women's after 52.6: about 21 seconds sooner, in 72 people. The gap could be 2 to 40 seconds (AskRigor's estimate). Sex explained only about 5% of the spread in times; the groups overlapped a lot. The paper doesn't say how many of each sex recovered sooner.",
    sureOf: "men's pulse signals settle sooner than women's after a sad film",
    howSureWhy: "One unplanned comparison in 72 people after one film about a mother and daughter, which may explain the gap; later tests didn't all show it. A second way of analyzing the same data agreed.",
    who: "36 men and 36 women aged 20 to 35, all white, recruited by a San Francisco survey firm. This experiment had no one under 20 or over 35, and no one who wasn't white.",
    studied: "Published in 1998. All saw a film of a mother at her daughter's funeral, then 3 minutes of blank screen. Sensors timed the pulse's trip to ear and finger and gauged its fingertip strength. Resting range: each person's usual ups and downs just before the film.",
    means: "The paper doesn't say whose sadness passed sooner. The signals time the pulse's trip and gauge its strength; they aren't heart rate, blood pressure or feelings. During the film, neither they nor reported feelings clearly differed by sex. The authors call the scene women-centred: women may have thought about it more. After preparing a speech, men were sooner again in one group of 57 students (about 22 against 35 seconds); two other groups (170), who then watched short films, showed no clear difference. Other teams' studies point both ways. It doesn't show that men recover sooner from stress in general, or handle feelings better.",
    wouldChange: "The same timing after several sad films, some centred on men, in larger and more varied groups, planned from the start to compare men and women.",
    numbersFrom: [
      "doi:10.1080/026999398379718",
      "doi:10.1023/A:1010796329158",
      "doi:10.1037/0022-3514.86.2.320"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the 1998 paper and parts of two later ones; the finding was checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Pulse signals, not feelings, settled in 31.8 seconds on average in men, 52.6 in women; one unplanned comparison"
  },
  "P-1349": {
    findingDigest: "a3c084de9b34c206fa6c280d9725d37ea18da51a11cdbc58a8cd50c5c427fbc1",
    evidenceDigest: "b4ecd377f486ac92d1562e500e863503173b7949a6bebe49852f7412559abb2d",
    held: "Pending grade decision: rating of whether one sex recovers sooner after stress.",
    title: "Two stress tests didn't show whether men or women recover sooner",
    question: "After a stressful test, who gets back to normal sooner, men or women?",
    howMuch: "On 10% carbon dioxide, pulse rose from 79 to 95 beats a minute in women, 79 to 85 in men; over the next 10 minutes it dropped by about 1.4 beats each minute in women, 0.4 in men. After a mock job interview, men's cortisol, a stress hormone, rose more and fell faster, but in blood was still further above its start than women's after half an hour (later, no clear gap). Neither study counted who recovered sooner.",
    sureOf: "one sex gets back to normal sooner than the other after stress",
    howSureWhy: "34 studies of the same interview test also show men's cortisol rising and falling more. The pulse result is one study, with readings from about 110 of its 128 people; no repeat was found.",
    who: "Gas test: ages 18 to 62, average 23; half had recent panic attacks, 45% a current psychiatric disorder. Interview test: healthy, 18 to 30; women early in their cycle, no hormonal birth control.",
    studied: "Two US lab experiments. In one (2012), 128 people breathed air with 10% carbon dioxide for 4 minutes. In the other (2016), 282 people made a speech as job applicants and did mental arithmetic in front of interviewers.",
    means: "A faster fall isn't a sooner recovery: a higher peak leaves more room to fall. Neither study timed the return to normal, and neither looked at a real argument or stressful day. Ten minutes after the gas, men's and women's heart rates were similar. Neither found a clear sex gap in anxiety changes (the mock interview raised none), though the gas gave women more physical panic signs. Other studies differ. After an interview test, only older men's heart rate got back to its start (26 people). In a test of 60, harassed men's readings settled less; women's heart readings tended to dip below the start. A study of 120 found no clear gap but can't rule one out.",
    wouldChange: "Studies that follow the same men and women until each is back at their own starting level, and that take into account how far each person's heart rate and cortisol rose.",
    numbersFrom: [
      "doi:10.1016/j.janxdis.2011.10.008",
      "doi:10.1016/j.psyneuen.2015.12.021",
      "doi:10.1016/j.psyneuen.2017.04.007",
      "doi:10.1016/j.psyneuen.2026.108027",
      "doi:10.1207/s15327558ijbm1102_8",
      "doi:10.1016/s0022-3999(98)00075-0"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from parts of four papers and two abstracts; other Claude agents checked the finding and test-read an earlier text. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Pulse fell faster in women, a stress hormone in men, but each had first risen more; neither study timed the return to normal"
  },
  "P-1350": {
    findingDigest: "e37d3da93330422fa962205da09dcbf3bce72eb591381a6774b4268728491e69",
    evidenceDigest: "bdf5b82423d7bc8ca4c47e6ff319731326ca4772b997631132e1dafd1896150f",
    title: "In speeches, women's heart rate variability was slightly below men's; studies differ",
    question: "Under the same stress, does heart rate variability differ between men and women, and who recovers sooner?",
    howMuch: "Heart rate variability is how much time between heartbeats varies, not how calm someone feels. From the review's small score gap, a randomly paired man's variability is estimated higher than a woman's in about 58 of 100 pairs during speeches (50 = even); no pairs were actually tested this way. Afterwards about 53 of 100, possibly chance. Those are levels, not speed of recovery.",
    sureOf: "women's heart rate variability is slightly below men's during a stressful speech",
    howSureWhy: "The 17 studies mostly agree, but the gap is small, 26 more suitable studies lacked usable figures and might differ, the review reports no quality check, and other studies are mixed.",
    who: "Healthy adults, 29 on average, stressed on purpose in a lab. It doesn't cover people who are ill, or long-lasting stress in daily life.",
    studied: "A 2020 review that pooled 17 lab studies, 440 men and 489 women in all. Each recorded people's heartbeat during a stress test with public speaking; most studies also did so before and after.",
    means: "Higher variability isn't proof of feeling calmer or coping better. Some studies saw women's variability fall further under stress; others no clear gap. In recovery women were higher in one (195 people), further above rest in another (258); one (77) found them higher before, during and after speeches. Review found no clear gap before. Its 58 mixes two measures: 11 studies of changes in gaps between successive heartbeats found a clear difference; 6 of breathing-linked changes didn't. Heart rate or breathing may partly explain it. Only 4 of 17 allowed for menstrual cycle.",
    wouldChange: "A new review that adds missing and newer studies, allows for heart rate and breathing, and follows the same people from rest through the speech into recovery.",
    numbersFrom: [
      "doi:10.1016/j.neubiorev.2020.04.005",
      "doi:10.1016/j.jpsychores.2018.04.011",
      "doi:10.1016/j.psyneuen.2025.107440",
      "doi:10.1016/j.ijpsycho.2021.01.015",
      "doi:10.1111/psyp.70350",
      "doi:10.1016/j.cpnec.2022.100159"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the review's full manuscript and parts of three studies; finding checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Lab speech, worked out from averages: a man's variability is higher in about 58 of 100 pairs (50 = even). Recovery: not timed"
  },
  "P-1351": {
    findingDigest: "628e0c5fca9c91ba3298afb4a93cb46508ae4ee517a9b8c9d151d9cc7188d413",
    evidenceDigest: "36c4b6c2a7aad4079d306ad3d33efdd75f73d884b701cc58dfb65d0b2df7843f",
    title: "It's unclear whether reinterpreting upsetting events helps men or women more",
    question: "Does seeing an upsetting event in a better light ease distress more in men or in women?",
    howMuch: "100 young adults rated distress from upsetting pictures (1–4). Seeing them in a better light vs just looking cut women's average 0.46 (2.35 to 1.89), men's 0.31 (2.29 to 1.98); no clear sex gap when other tasks were pooled. In a 21,644-person trial, reinterpreting helped, more in women on four of six feeling ratings. Main text doesn't give size; big trials detect tiny gaps. Neither counts people helped.",
    sureOf: "seeing upsetting events in a better light eases distress more in one sex",
    howSureWhy: "The brain-scan studies are small, the big trial compared the sexes as one of many side questions, where chance findings are likelier, and the interview task was done poorly.",
    who: "Adults, young except in the big trial (average 32), who saw upsetting pictures or had just done a mock job interview. Not shown for depression or anxiety. The big trial ran during COVID-19.",
    studied: "Four brain-scan studies (23, 33, 100 and 105 people), an online trial of 21,644 people in 87 countries shown COVID-19 news photos, and 91 people who, after a mock job interview, wrote about it in a better light, dwelt on it, or wrote about jobs.",
    means: "None of these studies tested a real argument. No clear sex gap doesn't prove equal relief: small studies can miss one and lean both ways. In one, women still felt more than men after toning feelings down; stress helped reinterpreting only in men in one study, only in women in another. Scans of 23 and 105 people found no clear gap in relief. The amygdala, an emotion-linked brain region, quieted more in men in two studies, no clear gap in a third, was busier in men in a fourth; that isn't felt relief. After a mock interview, people reinterpreted poorly and felt somewhat worse than those writing about jobs, no clear sex gap. Men who reinterpreted felt less in control but rated it less stressful than men who wrote.",
    wouldChange: "A large trial after a real stressful event that checks whether people followed instructions and shows whether one sex gets more relief, and how much.",
    numbersFrom: [
      "doi:10.1007/s10548-023-00974-9",
      "doi:10.1038/s41562-021-01173-x",
      "doi:10.1177/1368430207088035",
      "doi:10.1016/j.cpnec.2026.100351",
      "doi:10.1016/j.ynstr.2023.100544",
      "doi:10.1002/hbm.20903"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from one paper's full text, parts of four and one abstract; finding checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "100 people shown pictures: reinterpreting cut distress (1–4) by 0.46 in women, 0.31 in men, no clear gap; other studies vary"
  },
  "P-1352": {
    findingDigest: "071a4e9eeb6f14512f0ddb08ab1ca6e48fd7fd747ce3a54414dc03b8af913465",
    evidenceDigest: "7536c98310897bce7c96b42a29e14ad961a7ec886bcdcb157e0f352cf784f0d5",
    title: "Trouble managing emotions goes with suicidal thoughts, less consistently with suicide attempts",
    question: "Is trouble managing emotions linked to suicidal thoughts and attempts?",
    howMuch: "By our count of the review's table, trouble managing emotions went with suicidal thoughts in 30 of the 32 studies that give a separate result (2 mixed), and with suicide attempts in 15 of 26 (3 mixed, 8 no link); 24 of its 44 studies covered both. These are studies, not people. The review calls the link with thoughts weak to moderate, gives no strength for attempts. Some links vanished once depression was counted in.",
    sureOf: "trouble managing emotions goes with suicidal thoughts, less consistently with attempts",
    howSureWhy: "The studies show this pattern. Less sure the link with attempts is weaker: rare events can hide a link, and past attempts were often set beside current emotions. Study quality: weak to moderate.",
    who: "Adults who filled in one questionnaire, mostly psychiatric patients and university students. Most studies (26 of 44) were from the USA. No one was under 18.",
    studied: "A 2024 review of 44 studies from 2013 to 2023, with 60 to about 2,700 people each. All used one questionnaire, which asks, for example, about accepting feelings and controlling impulses. 40 looked at one point in time; only 4 followed people over time.",
    means: "This review didn't test whether learning to manage feelings lowers the risk. A link doesn't show that one causes the other: distress or depression could partly explain both. In some studies the links shrank or vanished once such things were taken into account. The review doesn't say in how many, and our counts include several whose links vanished that way. Still, it found links with attempts too. It didn't compare men with women; if one sex attempts suicide more often, that alone doesn't show which manages emotions better (our own conclusion).",
    wouldChange: "Studies that follow many men and women over time and measure hardship, distress, trouble managing emotions, and later suicidal thoughts and attempts, each separately.",
    numbersFrom: [
      "doi:10.3390/healthcare12020169"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the review's full text; other Claude agents checked the finding and test-read an earlier text. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "Linked to suicidal thoughts in 30 of 32 studies (a weak to moderate link), to suicide attempts in 15 of 26"
  },
  "P-1354": {
    findingDigest: "1bafd4d551e19a878be787c41f97b18dc027f2b6be9042a0c231a3e05c84b0f7",
    evidenceDigest: "c5e1fa73c40ee7b0317791fdc3d873c646f2295bc20b2d27cb2329d0278d8a2d",
    title: "PubMed search found no titles or summaries naming these four SCENAR devices",
    question: "Are there studies of the exact SCENAR devices (electrical pulses through the skin, used for pain) sold as Sport D, Pro Plus C, Super Pro V2 and FORCE?",
    howMuch: "0 records on 20 December 2026, and again on 24 December: the titles and summaries in PubMed, a large index of medical papers, were searched for \"SCENAR\" followed by Sport D, Pro Plus C, Super Pro V2 or FORCE. Other spellings or names could escape it. This counts papers, not patients.",
    sureOf: "no paper title or summary in PubMed names these four SCENAR models",
    howSureWhy: "Sure about the count only: the search was repeated with the same result. It doesn't rate how well they work. The maker is Russian, and Russian databases weren't searched.",
    who: "Anyone looking for studies of these four models. The trials mentioned here used other, unclear or unnamed models.",
    studied: "One search for the four exact names. Later checks also found none of them in Europe PMC, which searches many full papers, or in the trial register ClinicalTrials.gov.",
    means: "This doesn't show that these devices were never tested or don't work. A maker's document tying them to a tested device could help; we know of none. Other SCENAR trials, none known to use these: a month after treatment, 23 of 33 women with sudden-urge urine leaks had symptoms at least halved, against 16 of 33 with a switched-off device. The authors say SCENAR worked; by our sums the gap could be chance. An author heading an institute teaching SCENAR paid some costs. In 37 women with fibromyalgia, a trial led from that institute found pain 1.9 points of 10 lower than with a fake device; 3 months later, no clear gap. In 60 with back or neck pain, one session wasn't clearly better than a switched-off device.",
    wouldChange: "A study that names one of these four models, or proof that a tested device was one of them. A trial of SCENAR for lasting neck pain is under way in France, but its register entry names no model.",
    numbersFrom: [
      "pmid:36769409",
      "pmid:33371148",
      "pmid:34884273"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the search, 1 full paper, parts of 4; finding checked against its sources by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "0 papers on PubMed name these four SCENAR models in title or summary; that doesn't mean they were never tested"
  },
  "P-1355": {
    findingDigest: "231b79867f7bdef6a7cb4a25287c5018610f237b6c1902adbb0c5cf59e32526d",
    evidenceDigest: "f33e2fa261a9cadaaa41bb5b9d5ea1bf49500d6363a9e4ad00be6b3a0ce29daf",
    title: "Some studies link more sexual partners to more anxiety; cause isn't shown",
    question: "Does having more sexual partners over a lifetime go with worse mental health?",
    howMuch: "In a US survey, 11 in 100 took anxiety medicine, its measure of anxiety. Among people who first had sex at the same age, each extra lifetime partner went with about 1 more in 1,000 taking it (range 0 to 2). The study also linked gene differences tied to partner count with anxiety, depression, ADHD, bipolar disorder and PTSD (no head count). After it tried to allow for early sex, only the anxiety link stayed clear.",
    sureOf: "people with more sexual partners more often have anxiety",
    howSureWhy: "The gene differences are weak markers of partner count and can't cleanly separate it from early sex: the result isn't reliable. With 8 disorders tried, the anxiety link could be luck. One-time survey.",
    who: "Gene study: people of European ancestry, with partner counts from the UK and mental disorders from Finnish health records. Survey: people in the US.",
    studied: "A 2026 study. Its US survey compared 3,664 people's partner counts and health. Its gene part compared different groups: it took gene differences tied to partner count in 296,609 UK people and checked them against 8 disorders in Finns (21,519 with anxiety).",
    means: "This doesn't show that more partners cause anxiety, nor which comes first. The genes may act through smoking or risk-taking: such genes also went with lung cancer, which sex isn't thought to cause. Or illness may come first: other gene studies tie a leaning to depression or ADHD to more partners. The survey linked depression too. A study of 1,037 New Zealanders, counting earlier illness, found no clear link with later anxiety or depression, but one with alcohol or cannabis dependence: at 21, 47 in 100 women with over 2.5 partners a year had it, against 7 with at most one (men 53 and 18). Risk-taking may be why.",
    wouldChange: "Gene studies in other people that separate partner count from early sex, smoking and risk-taking, and test which comes first. Long-term studies so far disagree: a larger UK one (394,395 people; only summary read) linked more lifetime partners with more anxiety and depression, and argues for cause.",
    numbersFrom: [
      "doi:10.1002/cns.70861",
      "doi:10.1007/s10508-012-0053-1",
      "doi:10.1186/s12916-022-02233-3",
      "doi:10.1111/pcn.13908",
      "doi:10.1016/j.jad.2023.04.079",
      "doi:10.1093/ije/dyac128"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from the study's text and tables and parts of two others; the finding was checked by two other Claude agents. On 25 December 2026 GPT 6.2 (OpenAI) suggested changes; Claude checked each one.",
    howMuchLine: "About 1 more in 1,000 on anxiety medicine per extra partner, among people who first had sex at the same age"
  },
  "P-1353": {
    title: "Four small papers don't show that the DENAS PCM Pro itself works",
    question: "Has the DENAS PCM Pro, a handheld electric pain device, been tested on patients, and does it help?",
    howMuch: "Only one trial compared it with no device, in 56 people after jaw surgery. Average pain out of 10, with it and without: 4.6 and 6.1 on day 3, 2.2 and 3.3 after a week, 1.4 and 2.4 after a month. At three months, 3 of 27 people with it (11 in 100) and 6 of 29 without (21 in 100) still had pain, never above 2; that gap could be chance. Nobody got a dummy device, so hope may explain some or all of the difference.",
    howSureWhy: "Fairly sure what was tested: the four papers were read, but Russian journals may hold more. Much less sure that the device itself eases pain: one small trial, no dummy.",
    who: "Adults after surgery on both jaws for a bad bite, and adults with jaw-joint pain, at two Russian clinics. No study of it was found for back, knee or nerve pain.",
    studied: "Four papers, 2025–26, from two Russian clinics. Moscow: 58 people split at random after jaw surgery, 2 on the device later left out; a second paper on 32, likely some of the same. Saratov: two papers, 60 people each with jaw-joint pain, all given the device.",
    means: "After jaw surgery, people who used the device at home with usual care reported less pain in the first month, and at one month opened their mouths about 5 mm wider. They knew they had it, so the trial can't tell if the current did it. The averages here join two kinds of bad bite. In the jaw-joint papers pain fell a lot, with no group left without it. No paper says if anyone had side effects, or if its devices match those on sale. The maker says not to use it with a pacemaker, and to ask a doctor first if pregnant or with a tumour, vein clot or unexplained fever. Moscow funding isn't stated. An older DENAS model had mixed results against a dummy in a maker-paid knee trial.",
    wouldChange: "A larger trial that gives some people this exact model and others a dummy that looks the same, and measures pain or daily life. A search inside Russian journals could also turn up more papers.",
    numbersFrom: [
      "doi:10.37988/1811-153X_2025_3_100",
      "doi:10.17116/stomat202510406143",
      "doi:10.15275/ssmj2104379",
      "doi:10.19163/2658-4514-2026-23-1-26-35"
    ],
    written: "2026-12-24",
    checkedBy: "Written by Claude Opus 5.6 from parts of the four papers; the finding was checked against its sources by two other Claude agents. Gemini 4 (Google) read an earlier version.",
    howMuchLine: "One trial, 56 people after jaw surgery: less pain with it than without, but no dummy device, so hope may explain it"
  },
};

/** One hold per exact summary version, not per sentence. Domain separation leaves the research record alone.
 * A changed evidence binding alone is not a new summary. */
export function readerSummaryKey(publicationNumber: string, text: AtlasReaderText): string {
  // A rebind, date, source-check or reviewer-note edit is not new summary wording. Nor is reordering JSON keys.
  // Keep the hold until a reviewer restores it or substantive displayed text/counts actually change.
  const { findingDigest: _binding, evidenceDigest: _evidence, written: _date, checkedBy: _reviewer,
    numbersFrom: _sources, held: _hold, ...words } = text;
  const stable = (value: unknown): unknown => Array.isArray(value) ? value.map(stable)
    : value !== null && typeof value === "object" ? Object.fromEntries(
      Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([key,entry]) => [key,stable(entry)]))
      : value;
  return createHash("sha256").update(JSON.stringify(["atlas-reader-summary", publicationNumber, stable(words)])).digest("hex");
}

/** Every sentence of the visible summary, including the independent big line and question. */
export function readerSummarySentences(publicationNumber: string, text: AtlasReaderText): Array<{ key: string; text: string }> {
  if (text.held !== undefined) return [];
  const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
  const fields = [text.title, text.question, text.howMuchLine, text.howMuch, text.sureOf, text.howSureWhy,
    text.who, text.studied, text.means, ...readerMoreStrings(text), text.wouldChange, text.studies?.scale,
    ...(text.studies?.rows.flatMap(row => [row.name, row.where, ...row.results.map(result => result.group)]) ?? [])];
  const sentences = new Map<string, string>();
  for (const field of fields) {
    if (field === undefined) continue;
    for (const { segment } of segmenter.segment(field)) {
      const words = segment.trim();
      if (words === "") continue;
      const key = createHash("sha256").update(JSON.stringify([readerSummaryKey(publicationNumber, text), words.normalize("NFC")])).digest("hex");
      sentences.set(key, words);
    }
  }
  return [...sentences].map(([key, text]) => ({ key, text }));
}

/** Every number a reader text's sentences give, as the exact checks read numbers: digits only, no separators. */
export function readerTextNumbers(text: AtlasReaderText, includeFolded = true): ReadonlySet<string> {
  return new Set([text.title, text.howMuch, text.howMuchLine, text.howSureWhy, text.who, text.studied, text.means,
    ...(includeFolded || text.more === undefined ? [text.wouldChange] : []),
    ...(includeFolded ? readerMoreStrings(text, false) : [])].flatMap((value) => typeof value === "string" ? numbersIn(value) : []));
}

export type ReaderFinding = Pick<ShownFinding, "publicationNumber" | "claim" | "certainty" | "sources" | "question" | "appliesTo" | "numbers" | "research">;

/** Bind to the public projection, not the publication number or the database's pre-projection fields.
 * Source order (including the order of identifiers within a source) is not part of the finding's identity. */
export function readerFindingDigest(finding: Pick<ReaderFinding, "claim" | "certainty" | "sources">): string {
  const identifiers = finding.sources.flatMap(({ identifiers }) => identifiers.map(({ scheme, value }) =>
    `${scheme}:${value}`)).sort();
  return createHash("sha256").update(JSON.stringify([finding.claim, finding.certainty, identifiers]), "utf8").digest("hex");
}

/** Exact public projection the summary rests on; include each number's group identity, counts, follow-up,
 * direction, harm flag and source identity. Preserve row order; source identifier order alone is immaterial. */
export function readerEvidenceDigest(finding: ReaderFinding, text?: AtlasReaderText): string {
  const numbers = finding.numbers.map(n => [n.outcome, n.option, n.optionEvents, n.optionTotal,
    n.comparator, n.comparatorEvents, n.comparatorTotal, n.followUp, n.better, n.harmsNoneFound,
    n.source === null ? null : n.source.identifiers.map(i => `${i.scheme}:${i.value}`).sort()]);
  const evidence = createHash("sha256").update(JSON.stringify(["atlas-reader-evidence-v2", readerFindingDigest(finding),
    finding.appliesTo, finding.question, numbers]), "utf8").digest("hex");
  // Old readers can only validate v2, so a bound folded summary cannot silently lose a layer on rollback.
  // The summary key covers its ordered words, including both fold fields, and omits reviewer metadata.
  return text?.more === undefined ? evidence : createHash("sha256").update(JSON.stringify([
    "atlas-reader-evidence-v3-fold", evidence, readerSummaryKey(finding.publicationNumber, text), text.numbersFrom,
  ]), "utf8").digest("hex");
}

/** Check the recorded source lifecycle, including canonical sources without a retained quote or reading. */
function readerSourceStatuses(finding: ReaderFinding): Array<{ status: string; day: string | null }> {
  const statuses = finding.sources.flatMap(source => source.retraction == null ? [] :
    [{ status: source.retraction, day: source.retractionRecordedOn ?? null }]);
  return [...statuses, ...finding.research.flatMap(entry => {
    if (entry.retraction === null) return [];
    const matching = finding.sources.find(source => source.retraction === entry.retraction &&
      source.identifiers.some(i => entry.source.identifiers.some(j => i.scheme === j.scheme && i.value === j.value)));
    return matching === undefined ? [{ status: entry.retraction, day: entry.source.retractionRecordedOn ?? null }] : [];
  })];
}

export function readerSummaryNotices(finding: ReaderFinding, text: AtlasReaderText): string[] {
  const current = readerSourceStatuses(finding).filter(({ day }) => day === null || day >= text.written);
  return [
    ...(current.some(s => s.status === "corrected_or_updated") ? ["One of the papers behind this summary has been corrected or updated since. The summary hasn't been checked again."] : []),
    ...(current.some(s => s.status === "expression_of_concern") ? ["The journal has raised concerns about one of the papers behind this summary."] : []),
  ];
}

// Once per publication per server process, without the finding's or reader's text.
const reportedUnbound = new Set<string>();

/** A shown finding's checked reader text, only when its binding still matches; otherwise use the finding itself. */
export function atlasReaderText(finding: ReaderFinding): AtlasReaderText | undefined {
  const { publicationNumber } = finding;
  const text = Object.hasOwn(ATLAS_READER_TEXTS, publicationNumber) ? ATLAS_READER_TEXTS[publicationNumber] : undefined;
  if (text === undefined || text.held !== undefined) return undefined;
  if (text.findingDigest === undefined || text.findingDigest !== readerFindingDigest(finding) ||
      text.evidenceDigest === undefined || text.evidenceDigest !== readerEvidenceDigest(finding, text)) {
    if (!reportedUnbound.has(publicationNumber)) {
      reportedUnbound.add(publicationNumber);
      console.warn(`Atlas reader text unbound or changed: ${publicationNumber}`);
    }
    return undefined;
  }
  return readerTextProblems(text).length > 0 || readerSourceStatuses(finding).some(s => s.status === "retracted") ? undefined : text;
}
