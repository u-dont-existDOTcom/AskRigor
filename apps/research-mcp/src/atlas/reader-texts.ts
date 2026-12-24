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
  /** Whom it applies to, in everyday words, and whom it wasn't tested in when that matters. */
  who: string;
  /** What was studied: the kind of study, how many people, who, where and when. */
  studied: string;
  /** What it shows and what it doesn't, with the rest of the picture a person needs to weigh it. */
  means: string;
  /** What evidence would change it, in everyday words. */
  wouldChange: string;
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
  howMuch: 420,
  howSureWhy: 200,
  who: 200,
  studied: 260,
  means: 720,
  wouldChange: 300,
  numbersFrom: 6,
  checkedBy: 200,
  howMuchLine: 130,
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
  const limits = ATLAS_READER_TEXT_LIMITS;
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
    text.wouldChange].flatMap((value) => typeof value === "string" ? numbersIn(value) : []));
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
    findingDigest: "c790d26314cc06a25c278571b739c84f38d083d680da933bf25ab9011bc79780",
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
    findingDigest: "9401d81c4f59885f76b957baab02dba39677c895c83068b4076d709651c7e99f",
    title: "In 89 coastal hunter-gatherer groups, inequality tracked aquatic diets, not population density",
    question: "Why did some hunter-gatherer peoples develop ranks and slavery while others stayed fairly equal?",
    howMuch: "Not about health. Inequality was scored 0 to 3 (unequal food sharing, ranks within kin groups, " +
      "slavery) in 89 groups from California to southeast Alaska; the full range occurred (counts per score aren't " +
      "in the text read). Reliance on aquatic food (mainly fish), owned fishing sites, place and language " +
      "explained 71% of the differences; in another model, population density and political-unit size showed no " +
      "clear link.",
    howSureWhy: "A careful comparison of many societies that allows for place, but not fully for related " +
      "languages; it is one study of one region, from records at one point in time, and it shows links, not causes.",
    who: "Hunter-gatherer peoples of the Pacific coast from California to southeast Alaska, around the time of " +
      "European contact. It may not hold for farmers, inland foragers or other regions.",
    studied: "A comparison of 89 Indigenous groups (34 on the Northwest Coast, 55 in California; most with several " +
      "political units), using historical records, population and environmental data to test 10 measures of 4 " +
      "theories, allowing for place and related languages.",
    means: "Societies relying more on aquatic food (mainly fish), with owned fishing sites, were more unequal. The " +
      "authors argue dense, predictable salmon and other fish runs let a few people, usually a leading kin group, " +
      "control them, while southern foods like acorns were too spread out. Crowding, political-unit size, scarce " +
      "food per person and raiding mattered little. It doesn't prove aquatic food caused inequality: the records " +
      "are one snapshot in time; in one model, living farther north mattered almost as much as aquatic food; and " +
      "groups with related languages resembled each other more than the models explain. The authors call the " +
      "population and conflict results preliminary and say evidence over time is needed.",
    wouldChange: "Independent tests in other regions and peoples, models that better account for related languages " +
      "and other hidden shared causes, and studies tracking how inequality arose over time, such as archaeology.",
    numbersFrom: ["doi:10.1073/pnas.2016134118"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the paper's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Aquatic food, owned fishing sites, place and language explained 71% of differences; density and " +
      "political-unit size: no clear link",
  },
  "P-1279": {
    findingDigest: "89bbe06b71e6d117e4dea48fbc555ad6717b379ae1d42f7936dc5d3a241a38d7",
    title: "In 1,173 archaeological sites, house sizes were more unequal in top-ranked settlements",
    question: "Were house sizes more unequal in past settlements at the top of their local size ranking than in " +
      "small ones at the bottom?",
    howMuch: "Not counted in people. It measured how unequal house sizes were at each of 1,173 sites, on a scale " +
      "from 0 (all the same) to 1. The 121 sites before or without common farming averaged 0.22. In the thousands " +
      "of years between farming becoming common and the rise of large empires, settlements at the top of their " +
      "local size ranking averaged about 0.10 higher than those at the bottom, and the gap tended to grow.",
    howSureWhy: "Sites worldwide over thousands of years show a fairly consistent pattern, but house size only " +
      "stands in for wealth, the sites are those researchers could get data for, and it shows links, not causes.",
    who: "Preindustrial societies with measurable house remains, from before farming to about AD 1 in Eurasia and " +
      "AD 1500 in the Americas. Highly mobile and tropical societies are under-represented.",
    studied: "A comparison of 47,019 house remains at 1,173 archaeological sites spanning over 10,000 years, " +
      "mostly in Asia, Europe and the Americas (14 in Africa, 24 in Oceania), each scored by its rank and the " +
      "number of tiers in its local settlement hierarchy.",
    means: "On average, house sizes were most unequal in the largest, top-ranked settlements, and the gap tended " +
      "to grow; small settlements outside such hierarchies stayed fairly equal long after farming began. A " +
      "combined score of a site's rank and hierarchy tiers predicted inequality in all 4 periods after farming " +
      "became common, but not before or without farming, so the link isn't only about when farming arrived. Where " +
      "land rather than labor limited farming, inequality was also higher, and much of the variation stays " +
      "unexplained. It doesn't show that hierarchy caused inequality or the reverse: the authors ask which came " +
      "first. House-size inequality is a rough guide to wealth inequality and probably understates it.",
    wouldChange: "Independent, more representative samples with direct measures of wealth, more sites from " +
      "under-represented mobile and tropical societies, Africa and Oceania, and studies designed to test whether " +
      "settlement hierarchy causes inequality or the reverse.",
    numbersFrom: ["doi:10.1073/pnas.2400691122"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the paper's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "From common farming to large empires, top-ranked sites averaged about 0.10 more house-size " +
      "inequality than bottom ones (0 to 1)",
  },
  "P-1276": {
    findingDigest: "306a30b0244198fa68117acfa1ec2f5e697964c0302f8f652bc46a75892eaff1",
    title: "Saying visitors were donors made senior congressional meetings far more common",
    question: "Does being known as a campaign donor make a meeting with your member of Congress or their chief of " +
      "staff more likely?",
    howMuch: "Offices were assigned at random to hear that the visitors were local campaign donors (64 offices) or " +
      "only local constituents (127). Of the 64, 8 (12.5 in 100) offered a meeting with the member of Congress or " +
      "chief of staff; of the 127, 3 (2.4 in 100) did: 10.1 more in 100 (range worked out from these counts: 2.7 " +
      "to 20.5 more). About half of all offices offered some meeting either way, mostly with less senior staff.",
    howSureWhy: "A real experiment that assigned offices at random, but small: the result rests on 11 meetings " +
      "with a member or chief of staff, from one group's requests to one party's members about one bill in 2013.",
    who: "Offices of 191 US House members of one party in 2013 who hadn't cosponsored the bill a liberal advocacy " +
      "group was backing. It measured who met the visitors, not whether votes or laws changed.",
    studied: "A randomized field experiment: in June to August 2013 a political group emailed 191 House offices " +
      "asking for meetings with its local members who had given to campaigns; at random, a third of the offices " +
      "were told the visitors were donors.",
    means: "Revealing that the visitors were donors made the most senior officials, the member of Congress or " +
      "chief of staff, far more likely to meet them, though such meetings stayed uncommon; offices offered some " +
      "meeting about as often either way. It shows access, not that donations bought votes or laws, and the " +
      "requests said only that the visitors were campaign donors, not that they had given to that member. It can't " +
      "tell why offices responded: they may have hoped for donations, or expected donors to know more, care more " +
      "or be a better guide to party activists' views. With so few top-level meetings, the true gap could be " +
      "smaller or larger.",
    wouldChange: "Repeat experiments with other groups, issues, parties and election cycles, and studies of why " +
      "offices give donors more access and whether that access changes how officials vote or which laws pass.",
    numbersFrom: ["doi:10.1111/ajps.12180"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the paper's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Offered a meeting with the member or chief of staff: 12.5 in 100 offices told visitors were " +
      "donors, against 2.4 in 100 when not",
  },
  "P-1251": {
    findingDigest: "00b7a7b9824584a1b65e75d5e6725810d8afbb62708bf8131807fb2bcae39f66",
    title: "Emotional awareness and expression therapy eased older veterans' pain more than CBT",
    question: "Does emotional awareness and expression therapy ease chronic pain more than CBT?",
    howMuch: "In the larger veteran trial, right after treatment 63 in 100 given emotional awareness and " +
      "expression therapy (EAET) got at least 30% pain relief, against 17 in 100 with cognitive behavioral therapy " +
      "(CBT, the usual talk therapy for pain); at 6 months, 41 against 14. In the smaller one, after treatment: 10 " +
      "of 24 against 1 of 23 who finished. In fibromyalgia, EAET didn't clearly beat CBT on average pain or 30% " +
      "relief.",
    howSureWhy: "Two randomized veteran trials agree, but both are small, 92% men and from one team, and a " +
      "developer of EAET worked on all three trials. In fibromyalgia it beat CBT on only some measures.",
    who: "Older veterans (average age 72-74, 92% men) with lasting muscle or joint pain, and adults with " +
      "fibromyalgia. One veteran trial excluded people whose main pain was hip or knee arthritis or nerve pain.",
    studied: "Two trials at a Los Angeles veterans' hospital assigned 53 veterans (2017 to 2019) and 126 (2019 to " +
      "2023) at random to 9 sessions of EAET or CBT; a Michigan trial assigned 230 adults with fibromyalgia at " +
      "random to 8 sessions of EAET, CBT or education.",
    means: "In older veterans, EAET, which helps people face and express emotions they avoid, cut pain more than " +
      "CBT, and more had their pain at least halved right after treatment. In fibromyalgia it didn't differ from " +
      "CBT on average pain or most other measures, nor from education classes on average pain, but more people had " +
      "their pain at least halved at 6 months (22.5 against 8.3 in 100 with CBT). The veteran trials were small " +
      "and mostly men; in the larger one, 37 in 100 had PTSD, which may have helped EAET, and the therapists' " +
      "backgrounds differed between the two therapies. A developer of EAET who worked on all three trials reported " +
      "in 2024 being paid to train health professionals in it.",
    wouldChange: "Larger trials by other teams, in younger people, women and people who aren't veterans, with " +
      "different kinds of chronic pain.",
    numbersFrom: ["doi:10.1001/jamanetworkopen.2024.15842","doi:10.1093/pm/pnaa145","doi:10.1097/j.pain.0000000000001036"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the three trials' full texts, and checked sentence by sentence " +
      "against them by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Larger veteran trial, 30%+ relief: 63 in 100 on EAET against 17 on CBT, 41 against 14 at 6 " +
      "months; fibromyalgia: no clear edge",
  },
  "P-1248": {
    findingDigest: "8b6c6372afdd3ffd0903b691d1cd9d5207c58b5d0844187cf4e99f0834e8b532",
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
    findingDigest: "92edb83cd15c5b47875bb6a7b2a981ef1b344d0e4dd125b4edcff48831f0b402",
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
    findingDigest: "3ced243ab999fe8127bacf84735be06707561431b80b56cabdb019284741130c",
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
    findingDigest: "f33dabe06c815f7fd18a430bfff21bba2dc6bc567c2c09dcbe59a826ae5d7670",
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
    findingDigest: "e942c30f555e1aa8be460dc983aa0f1904b621102d095cdb89d02f0c89e2c0c0",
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
    findingDigest: "1ced3b8f3cbc4d8677a1ec65efe74b89e746d67f4e7ec93469b8fedc0583a3cb",
    title: "Stool-test and colonoscopy invitations had similar risk of bowel cancer death",
    question: "Does inviting people to stool tests prevent as many bowel cancer deaths as inviting them to " +
      "colonoscopy?",
    howMuch: "At 10 years, the risk of dying of bowel cancer was 2.4 in 1,000 among people invited to a stool test " +
      "(FIT) every 2 years (60 deaths in 26,719 analyzed) against 2.2 in 1,000 among those invited to one " +
      "colonoscopy (55 in 26,332), whether they went or not: 0.2 more in 1,000 with the stool test (95% range 0.6 " +
      "fewer to 1.0 more), under the 1.6 more in 1,000 the trial allowed for counting it as no worse.",
    howSureWhy: "A large randomized trial, but bowel cancer deaths were rare, fewer than half of each analyzed " +
      "group took part in any screening, and 4,353 of the 57,404 assigned weren't in the main analysis.",
    who: "Healthy people aged 50 to 69 at average risk, invited to screening in Spain. Not about people with " +
      "symptoms, a strong family history, past bowel cancer or polyps, or inflammatory bowel disease.",
    studied: "A trial in 15 Spanish hospitals that assigned 57,404 people aged 50 to 69 at random, from 2009 to " +
      "2021, to an invitation to one colonoscopy or to a stool test every 2 years; the 10-year risk was worked out " +
      "for the 53,051 in the main analysis.",
    means: "Over 10 years, inviting people to a stool test every 2 years did not lead to meaningfully more bowel " +
      "cancer deaths than inviting them to one colonoscopy. In the analyzed groups, more people took part in some " +
      "form of screening when offered the stool test (about 40 against 32 in 100), and the authors say the result " +
      "rests on take-up like this: it compares screening programs as offered, not what happens if equal shares of " +
      "people take up each one. The trial didn't compare either with no screening, and this finding doesn't weigh " +
      "the harms of screening.",
    wouldChange: "Longer follow-up comparing the two, with better tracking of harms and rates worked out on the " +
      "same groups throughout.",
    numbersFrom: ["doi:10.1016/s0140-6736(25)00145-x"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's abstract, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "10-year risk of bowel cancer death: 2.4 in 1,000 invited to a stool test every 2 years; 2.2 in " +
      "1,000 invited to one colonoscopy",
  },
  "P-1238": {
    findingDigest: "09e72e33395010e2bb8a5e0df65650837a771c9fde3979c8e4df7d99ea2aa8fe",
    title: "Offering colonoscopy prevented about 3 bowel cancers per 1,000; cancer deaths unclear",
    question: "Does offering or having a screening colonoscopy lower the chance of getting or dying of bowel " +
      "cancer, and by how much?",
    howMuch: "Over 13 years, the estimated chance of getting bowel cancer was 1.46 in 100 for people invited to " +
      "one colonoscopy, against 1.80 in 100 for those not invited: about 3 fewer in 1,000 (range 1.7 to 5.4 " +
      "fewer). Bowel cancer deaths: 0.41 against 0.47 in 100, about 0.6 fewer in 1,000, but the range runs from " +
      "1.6 fewer to 0.4 more, so there may be no difference. Only 42 in 100 invited went.",
    howSureWhy: "A large trial that assigned people at random, but fewer than half of those invited had the " +
      "colonoscopy, and cancer deaths were too few to show a clear difference.",
    who: "People aged 55 to 64 drawn from population registries in Norway, Poland and Sweden, so at average risk " +
      "as a group. Not about colonoscopy for symptoms or for people at high risk.",
    studied: "A trial that assigned 84,583 people aged 55 to 64 in Norway, Poland and Sweden at random, 1 to " +
      "2, to an invitation to one colonoscopy or to no screening, followed for 13 years " +
      "in national registries.",
    means: "One invitation to colonoscopy modestly cut new bowel cancers, mostly in the lower colon and rectum, " +
      "and more clearly in men than women. Bowel cancer deaths did not clearly drop, maybe partly because, with " +
      "better treatment, they were rarer than planned for (0.47 in 100 without screening, against 0.82 in 100 " +
      "expected). If everyone invited had gone, the authors estimate bowel cancers would fall from about 1.8 to " +
      "1.0 in 100, and bowel cancer deaths from 0.47 to 0.33 in 100, but the drop in deaths is still unclear. " +
      "Deaths from any cause were about the same (16.30 against 16.34 in 100). Harms of colonoscopy were reported " +
      "in an earlier paper, not this one. (Dividing raw counts gives 1.3 and 1.6 in 100 for cancers.)",
    wouldChange: "Longer follow-up of this and similar trials, better tracking of harms from colonoscopy, and the " +
      "same people counted in each group in every report.",
    numbersFrom: ["doi:10.1016/s0140-6736(26)00508-8"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Bowel cancer over 13 years: 1.46 in 100 if invited to colonoscopy, against 1.80 in 100 if not; " +
      "deaths: no clear difference",
  },
  "P-1227": {
    findingDigest: "1f43ff5147727e21e08f3cbdf75aa3779b0482a1730d157efda454c03df888c4",
    title: "Scyllo-inositol went with more serious medical problems in one Alzheimer's trial",
    question: "Did scyllo-inositol, a form of inositol tested as an Alzheimer's drug, cause serious harm?",
    howMuch: "Over up to 78 weeks (less on the two higher doses, stopped early), serious medical problems hit " +
      "about 22 in 100 people on each dose of scyllo-inositol (21.6 to 23.1, by dose) and 13 in 100 on " +
      "dummy pills (13.3): roughly 8 to 10 more in 100. Deaths: 4 of 91 on 2,000 mg, 5 of 89 on 1,000 " +
      "mg, 1 of 88 on 250 mg, none of 83 on dummy pills.",
    howSureWhy: "People were given the drug or dummy pills at random, so the groups were alike; but it is one " +
      "trial with 83 to 91 people per group, and the gap in serious problems wasn't tested for chance.",
    who: "Adults aged 50 to 85 (average about 73) with mild to moderate Alzheimer's, given 250, 1,000 or " +
      "2,000 mg of scyllo-inositol twice a day for up to 78 weeks. Other forms of inositol weren't " +
      "tested.",
    studied: "One trial at 58 sites in North America, 2007 to 2010: 353 people assigned at random to one of " +
      "three doses or to dummy pills, for 78 weeks. The two higher doses were stopped early, after a " +
      "48-week safety review found more infections and deaths.",
    means: "It is a warning sign, not proof that the drug caused harm: the trial doctors judged 9 of the 10 " +
      "deaths unrelated to it (most who died were older, with moderate Alzheimer's), the authors say " +
      "the deaths and infections were in line with other Alzheimer's trials, and why higher doses went " +
      "with more infections is unclear. The lowest dose was judged acceptably safe and continued, " +
      "though it too had more serious problems than dummy pills. The drug didn't clearly help thinking " +
      "or daily living. The trial tested only this form of inositol, as an experimental drug.",
    wouldChange: "Independent trials that track infections and deaths, follow people after they stop the drug, and " +
      "formally judge, case by case, whether the drug caused each problem.",
    numbersFrom: ["doi:10.1212/wnl.0b013e3182309fa5"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Serious problems: about 22 in 100 on each dose against 13 on dummy pills; deaths: 4 of 91, 5 of " +
      "89 and 1 of 88, against none of 83",
  },
  "P-1224": {
    findingDigest: "778f8f43ec5953ecc0c71c2c74aefacb42f3779607448ef0c79a4aef749b3fd1",
    title: "Resveratrol-copper didn't cut severe chemotherapy side effects overall in one small study",
    question: "Does resveratrol with copper (the Mittra protocol) reduce the side effects of chemotherapy?",
    howMuch: "During chemotherapy, 23 of 30 people (77 in 100) still had a severe side effect. Against 208 " +
      "earlier patients at the same hospital, per 100 people: severe diarrhoea 10 vs 18 and hand-foot " +
      "skin reactions 13 vs 23 (moderate ones counted too in the trial group), gaps that could be " +
      "chance; a severe fall in infection-fighting white blood cells 60 vs 19, and fever with it 30 vs " +
      "8.",
    howSureWhy: "One small study with no comparison group of its own: it was compared with old hospital records, " +
      "which the authors say missed some blood problems.",
    who: "Adults with advanced stomach cancer (or where the gullet meets the stomach) on three-drug " +
      "chemotherapy with docetaxel, taking small doses of resveratrol and copper three times a day, up " +
      "to 6 months.",
    studied: "One study at Tata Memorial Centre in Mumbai, India, 2019 to 2021: all 30 adults (median age 54, " +
      "22 men) took resveratrol-copper with chemotherapy; their side effects were compared with records " +
      "of 208 earlier patients there.",
    means: "It doesn't show that resveratrol-copper protects against chemotherapy side effects: severe side " +
      "effects overall weren't reduced, and the lower diarrhoea and hand-foot numbers rest on 3 and 4 " +
      "people, with no test. The higher blood problems may partly reflect closer checking in a trial, " +
      "since the authors say the old records under-counted them. Nobody was given a dummy pill, so the " +
      "comparison is weak. The authors report no side effects from resveratrol-copper itself and call " +
      "the fall in other side effects marked. The same trial found lower blood levels of the " +
      "chemotherapy drug docetaxel than in 12 patients on chemotherapy alone.",
    wouldChange: "A trial that assigns people at random to resveratrol-copper or a dummy pill and records side " +
      "effects the same way in both groups.",
    numbersFrom: ["doi:10.1007/s12032-022-01862-1"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the study's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "77 in 100 still had a severe side effect; severe white-cell falls hit 60 in 100, against 19 in " +
      "100 of earlier patients",
  },
  "P-1223": {
    findingDigest: "285028cecf70232a7ba85259cd5be7ac048e6218c76346f40a860496a43e7db4",
    title: "One small study found less chemotherapy drug in the blood with resveratrol-copper",
    question: "Could taking resveratrol with copper weaken chemotherapy by lowering the amount of drug in the " +
      "blood?",
    howMuch: "The study gave drug levels, not counts of people helped or harmed. It measured how much of the " +
      "chemotherapy drug docetaxel, given into a vein, was in the blood over the 12 hours after a dose. " +
      "In the 30 taking resveratrol-copper it averaged 58% of the amount in 12 patients on chemotherapy " +
      "alone in the first cycle, and 65% in the second, and it left the blood faster. Whether this " +
      "weakens chemotherapy wasn't tested.",
    howSureWhy: "One small study: the 12 comparison patients weren't assigned at random, the drug-level part was " +
      "too small to compare groups reliably, and tumour control wasn't compared with those 12.",
    who: "Adults having docetaxel-based chemotherapy (here for advanced stomach cancer) who take " +
      "resveratrol 5.6 mg with a tiny dose of copper three times a day. Other chemotherapy drugs " +
      "weren't measured.",
    studied: "One study at Tata Memorial Centre in Mumbai, India, 2019 to 2021: docetaxel blood levels over 12 " +
      "hours after the dose, in the first two cycles, in all 30 people taking resveratrol-copper and in " +
      "12 others on chemotherapy alone.",
    means: "Less drug in the blood could mean the chemotherapy works less well, but no one tested that. The " +
      "authors think the dose still reached enough, because blood side effects weren't lower and " +
      "survival looked like that of earlier patients and other studies; with no random comparison, that " +
      "can't settle it. They measured it because resveratrol affects the enzymes that break down " +
      "docetaxel. AskRigor found no other trial of resveratrol-copper with chemotherapy that measured " +
      "drug levels.",
    wouldChange: "A trial that assigns people at random to chemotherapy with or without resveratrol-copper and " +
      "measures both docetaxel levels and how the tumours respond.",
    numbersFrom: ["doi:10.1007/s12032-022-01862-1"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the study's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Blood levels of the chemotherapy drug averaged 58% of those on chemotherapy alone in the first " +
      "cycle, 65% in the second",
  },
  "P-1221": {
    findingDigest: "54af6e5d57aee300e40d74396cc3a8ffe36deb8a4d680eb9460f66c93401b9e4",
    title: "Tiny trial: IP6 with inositol beat vitamin C on wellbeing during chemotherapy",
    question: "Does IP6 (phytic acid) taken with inositol help women through breast-cancer chemotherapy?",
    howMuch: "The study gave questionnaire scores out of 100, not counts of people helped; all 7 women per " +
      "group answered once, at the end. Overall quality of life scored 78 with IP6 plus inositol and 48 " +
      "with vitamin C; daily functioning 88 against 56; symptom scores 14 against 34, which the authors " +
      "read as fewer side effects. White blood cells and platelets held steady with IP6 plus inositol " +
      "and fell with vitamin C.",
    howSureWhy: "Only 7 women per group, compared with vitamin C rather than a dummy powder, wellbeing asked only " +
      "once at the end, and no cancer or infection outcomes.",
    who: "Women with invasive breast cancer, after surgery, during six months of FEC chemotherapy. It " +
      "tested IP6 and inositol together, not IP6 alone.",
    studied: "One trial at a hospital in Zadar, Croatia, 2005 to 2007: 14 women assigned at random to 6 g a " +
      "day of IP6 plus inositol or 6 g a day of vitamin C (called placebo) through 6 months of " +
      "chemotherapy.",
    means: "It hints that the women felt better, but can't show IP6 helps against cancer: whether the cancer " +
      "came back, survival and infections weren't measured, tumour markers didn't change in either " +
      "group, and wellbeing was asked once, at the end, of 7 women per group. Vitamin C at 6 g a day " +
      "isn't a dummy powder, and the product mixed IP6 with inositol, so neither part was tested alone. " +
      "The authors call it a pilot and ask for larger trials.",
    wouldChange: "Larger independent trials that compare IP6, inositol and a powder with nothing active in it, " +
      "measure side effects objectively, and decide in advance which health outcomes count, such as the " +
      "cancer coming back.",
    numbersFrom: ["doi:10.1186/1756-9966-29-12"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Quality-of-life score 78 out of 100 with IP6 plus inositol, against 48 with vitamin C, in 7 " +
      "women per group",
  },
  "P-1220": {
    findingDigest: "8d476b9e0284dbedadf5131d47c34e36cd49bbaa5852ec7c3de5bf3ff11c6c25",
    title: "In one small diabetes trial, IP6 capsules lowered two blood sugar markers",
    question: "Does taking IP6 (phytate) improve blood sugar control in type 2 diabetes?",
    howMuch: "The study gave averages, not counts of people helped. In 33 adults, after 12 weeks on IP6, HbA1c " +
      "(a measure of average blood sugar) went from 7.8% to 7.5%, and AGEs, sugar-damaged proteins in " +
      "the blood, fell about a quarter; neither changed clearly on the same diet without IP6. Fasting " +
      "blood sugar and insulin didn't change. Both markers rose again in the 12 weeks after stopping.",
    howSureWhy: "One small trial at one hospital; patients and the staff giving IP6 knew who was taking it. It " +
      "measured blood markers, not the diabetes complications that matter.",
    who: "Adults with stable, treated type 2 diabetes on a diet low in IP6-rich foods, taking 380 mg of " +
      "calcium-magnesium IP6 with each of three meals for 12 weeks. Longer use wasn't tested.",
    studied: "One trial at a hospital in Mallorca, Spain, published 2018: 33 adults (median age 64, 20 women) " +
      "each spent 12 weeks on the diet with IP6 and 12 weeks without, in random order, with 12 weeks " +
      "between.",
    means: "It suggests IP6 may lower these blood markers, not that it prevents the eye, kidney or nerve " +
      "damage of diabetes, which wasn't measured. The fall in HbA1c was small, and both markers went " +
      "back up after IP6 stopped. The authors ask for a large blinded trial at several centres. No " +
      "serious side effects from IP6 were reported, and iron levels didn't fall.",
    wouldChange: "Larger independent trials in which nobody knows who takes IP6, measuring eye damage, kidney " +
      "function, dangerously low blood sugar and long-term harms.",
    numbersFrom: ["doi:10.1038/s41598-018-27853-9"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "HbA1c went from 7.8% to 7.5% over 12 weeks on IP6; it didn't clearly change without it",
  },
  "P-1219": {
    title: "Phytate-rich foods cut iron or zinc absorption in most short feeding studies",
    question: "Does phytate (IP6), found in grains and beans, reduce how much iron and zinc the body absorbs?",
    howMuch: "The review counted studies, not people. In its table, 13 of 17 phytate feeding studies found " +
      "less of some mineral absorbed (iron, zinc, calcium or manganese). Of the 14 that measured iron " +
      "or zinc, 10 found less absorbed, 3 found no change and 1 is marked as an increase. It doesn't " +
      "say how much less, or how many people ran short.",
    howSureWhy: "A narrative review that didn't rate the quality of the studies it counted; most were small and " +
      "lasted only days.",
    who: "People eating phytate-rich foods such as whole grains and beans. It doesn't directly cover IP6 " +
      "supplements taken on an empty stomach, or whether people become deficient over time.",
    studied: "A 2024 narrative review (a summary without formal quality scoring) of 42 human studies from one " +
      "database, 1990 to 2024. In the 17 phytate feeding studies, most lasted a few days; most had 5 to " +
      "55 adults, two had 60 and 267 children.",
    means: "In most of these studies phytate made the body take up less iron and zinc from food, which " +
      "matters most for people who rely on grains and beans and are already short of these minerals. It " +
      "doesn't show that phytate or IP6 capsules cause deficiency in people with a varied diet: the two " +
      "studies in children, the largest and among the longest, found no effect. The review didn't judge " +
      "how good each study was, and its text and its table don't always give the same counts.",
    wouldChange: "An independent review that searches systematically and rates study quality, plus longer studies " +
      "of IP6 supplements that check whether people actually run short of iron or zinc, and whether " +
      "taking it with or between meals matters.",
    numbersFrom: ["doi:10.3390/nu16234069"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the review's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "13 of 17 feeding studies found less of some mineral absorbed; how much less isn't given",
  },
  "P-1218": {
    findingDigest: "49c0095f802a56d19f8d04af8a096b64feb7c0d89d3c3ded15a27c2a27347864",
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
    title: "Testosterone rose about a fifth on D-chiro-inositol in two tiny uncontrolled studies",
    question: "Does D-chiro-inositol raise testosterone in men?",
    howMuch: "Each study measured hormone levels before and after, with no comparison group. In 10 men aged 30 " +
      "to 55 with normal testosterone, it rose 23% in a month (in 9 of the 10). In 10 men aged 65 to 75 " +
      "with low testosterone, it rose 18%, from 223 to 263 ng/dL on average, still just under the " +
      "normal range that study used (from 270).",
    howSureWhy: "Two tiny studies with no comparison group and nobody assigned at random, each one month long, so " +
      "the rises can't be pinned on the supplement.",
    who: "Men on 1 to 1.2 g a day for a month: mostly overweight men aged 30 to 55 with normal " +
      "testosterone, and overweight men aged 65 to 75 with low testosterone, poor insulin response and " +
      "sexual problems.",
    studied: "Two pilot studies published in 2021, each in 10 men, measuring blood hormones before and after " +
      "30 days of D-chiro-inositol. Neither had a comparison group or a dummy pill.",
    means: "The rises fit the idea that D-chiro-inositol shifts hormones toward testosterone, but without a " +
      "comparison group a before-and-after rise can't be credited to the supplement. The older men also " +
      "lost a little weight, gripped a little harder and reported better erections, again with nothing " +
      "to compare against. No side effects were reported in a month. Longer use wasn't studied, and the " +
      "first study's authors warn that long use could push testosterone too high.",
    wouldChange: "Larger independent trials that assign men at random to D-chiro-inositol or a dummy pill.",
    numbersFrom: ["doi:10.1186/s12610-021-00131-x","doi:10.1186/s12610-021-00146-4"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from both studies' full texts, and checked sentence by sentence " +
      "against them by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Testosterone rose 23% in a month in one study of 10 men and 18% in another, with no comparison " +
      "group",
  },
  "P-1185": {
    findingDigest: "ad4e41a1912f7f27b2f458592dde288d50f95031c2dda04bd0c1b2313c9eaa2d",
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
    findingDigest: "3c55a77b83e10b2df2079c0c36fbf99c3585eea1c605431c3cdf3121c0449d91",
    title: "In epileptic rats, injected THC doubled seizure activity; injected CBD cut it",
    question: "Do the THC and CBD in cannabis make absence seizures worse or better?",
    howMuch: "Rats, not people. In 11 rats, higher doses of injected THC more than doubled the time spent in " +
      "the brain-wave bursts that mark absence seizures (brief blank spells). In 8 rats, injected CBD " +
      "cut that time by a quarter to a half, without clearly changing how many bursts there were. In 6 " +
      "rats, smoke from high-THC cannabis raised the time in bursts; smoke from high-CBD cannabis made " +
      "no clear difference.",
    howSureWhy: "Small lab experiments (6 to 11 rats each) in a rat strain bred for absence seizures; the authors " +
      "say injections may overstate effects, and people weren't tested.",
    who: "People with absence epilepsy (brief blank spells) only by analogy: this was tested in rats bred " +
      "to have such seizures, not in people.",
    studied: "Lab experiments in Canada (2021) on rats bred for absence seizures: brain waves recorded for 2 " +
      "hours after injected THC (11 rats), injected CBD (8) or cannabis smoke (6, two reused from the " +
      "THC tests), against dummy injections or pre-smoke recordings.",
    means: "In these rats, THC worsened the brain-wave bursts of absence seizures and injected CBD eased " +
      "them, so cannabis products may push such seizures in opposite directions depending on their THC " +
      "and CBD content. It does not show what happens in people, and it tested only short-term " +
      "exposures, not daily use; the CBD and smoke tests used male rats only. High-CBD smoke did not " +
      "help, possibly because it put far less CBD in the blood: an injection gave over 175 times as " +
      "much. The authors call this initial evidence and note that most lab studies use injections, " +
      "which may overstate effects compared with smoking.",
    wouldChange: "Studies in people with absence epilepsy that measure what THC exposure does to their seizures.",
    numbersFrom: ["pmid:33370468"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the study's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "In rats, higher injected THC doses more than doubled time in seizure-marking brain bursts; " +
      "injected CBD cut it a quarter to a half",
  },
  "P-1181": {
    title: "One trial: probiotic with fiber eased long COVID fatigue; sold doses untested",
    question: "Does SIM01, a probiotic with added fiber, ease long COVID fatigue, and do the versions on sale " +
      "match the dose that was tested?",
    howMuch: "Of people with fatigue at the start, 63 in 100 on SIM01 (123 of 196) had their fatigue ease enough " +
      "to help daily life by 6 months, against 43 in 100 on dummy sachets (86 of 202): 20 more in 100. The trial " +
      "gave 10 billion live bacteria twice a day (20 billion daily). SIM01 is sold as G-NiiB: Immunity+ lists 2 " +
      "billion and Immunity Pro 10 billion per sachet, each one sachet a day; Elite lists 6 billion per sachet.",
    howSureWhy: "One trial at one hospital that assigned people at random; fatigue was self-reported on a " +
      "questionnaire validated only locally, two authors co-founded the seller, and doses on sale weren't tested.",
    who: "Hong Kong Chinese adults whose symptoms limited daily life at least 4 weeks after mostly mild or " +
      "symptom-free COVID. Not tested in pregnancy, breastfeeding, weak immunity or chronic fatigue syndrome.",
    studied: "A Hong Kong hospital trial enrolled 463 adults with long COVID from June 2021 to August 2022 and " +
      "gave them SIM01 or a look-alike dummy at random for 6 months (403 finished); 398 had fatigue at the start. " +
      "SIM01 mixes 3 gut bacteria with 3 fibers that feed them.",
    means: "In this trial, the tested dose eased fatigue in more people than a dummy; it doesn't show sold " +
      "versions, at their own doses, do the same. Memory loss, trouble focusing, gut upset and feeling unwell also " +
      "eased in more people. Nine other symptoms, like exercise, breathing and sleep problems, leaned the same " +
      "way, not clearly; quality of life and physical activity didn't clearly differ. Health problems were about " +
      "as common as on the dummy (10 against 11 in 100), all judged unlikely to be from the sachets. Two authors " +
      "co-founded and own shares in GenieBiome, G-NiiB's seller, get patent royalties from it and are named on a " +
      "SIM01 patent application licensed to it. They designed the study; GenieBiome did not fund it.",
    wouldChange: "An independent trial of the versions actually sold, checking they hold the exact strains tested " +
      "and measuring how many live bacteria they deliver, with delayed crashes after exertion tracked and daily " +
      "function measured objectively.",
    numbersFrom: ["doi:10.1016/s1473-3099(23)00685-0"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text and two retailer listings, and checked " +
      "sentence by sentence by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "Of those with fatigue at the start, 63 in 100 on SIM01 had it ease enough to help daily life, " +
      "against 43 in 100 on dummy: 20 more",
  },
  "P-1177": {
    findingDigest: "9eae330baf6fd40d507fc5a886042cd88fc0bae7b3c927268df426d0d245e6c2",
    title: "Maker-funded trial: 24% on Urox cut night trips to one or none",
    question: "Does the Urox herbal blend cut how often people get up at night to urinate?",
    howMuch: "Among people who had been getting up at least twice a night, 24 in 100 on Urox (17 of 70) were down " +
      "to once a night or less after 8 weeks, against under 2 in 100 on dummy capsules (1 of 60): about 23 more in " +
      "100 (range worked out from these counts: 11.5 to 33.9). Night trips fell from an average of 4.0 to 2.2 a " +
      "night with Urox, and from 3.4 to 3.1 with dummy capsules.",
    howSureWhy: "One 8-week trial paid for by the maker, which employs the formula's inventor, an author; " +
      "registered only after its data were collected; the groups differed at the start; results were self-reported.",
    who: "Adults with bladder symptoms for at least 6 months, up at least twice a night, untreated; pregnancy, " +
      "enlarged prostate, heart, kidney and other conditions excluded. Untested after failed treatment.",
    studied: "A trial at two clinics in Brisbane, Australia, assigned 150 adults (average age 63.5, 59 in 100 " +
      "women; 130 got up at least twice a night) at random to Urox or dummy capsules for 8 weeks. Urox: two 420 mg " +
      "capsules a day of three plant extracts.",
    means: "More people on Urox got down to one night trip or none, but the Urox group started with more night " +
      "trips (4.0 against 3.4), so the groups weren't fully alike. All results were self-reported, mainly in " +
      "bladder diaries, with no objective tests. The maker, Seipel Group, paid for the trial and employs the " +
      "formula's inventor, an author who advised on its methods; the authors say the company had no role in " +
      "collecting or analyzing data. Short-lived complaints were few (5 with Urox, 8 with dummy capsules), and " +
      "none made anyone quit. Effects beyond 8 weeks, long-term safety, comparison with bladder medicines and use " +
      "after failed treatment are untested. Urox contains extracts of Crataeva bark, horsetail and Lindera root.",
    wouldChange: "A trial by researchers independent of the maker, registered before it starts, comparing Urox " +
      "with dummy capsules for at least six months with objective measures, and showing who should avoid it and " +
      "who benefits most.",
    numbersFrom: ["doi:10.1186/s12906-018-2101-4"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "24 in 100 on Urox got down to once a night or less, against under 2 in 100 on dummy capsules",
  },
  "P-1176": {
    findingDigest: "46db8cd8449aa48aa69b04fdc362506cd9745e6a1199b45e433de215dbf395a8",
    title: "Half had fewer epileptic spikes while smelling; a third had more afterwards",
    question: "Does smelling a scent calm or trigger epileptic brain activity in temporal lobe epilepsy?",
    howMuch: "Of 55 people with temporal lobe epilepsy, 28 (about half) had clearly fewer spikes per minute during " +
      "a first 3-minute smell of ylang-ylang oil than in the 30 minutes before, and 7 had more. In the next 15 " +
      "minutes, 18 (about a third) had more than before and 9 fewer. During a second smell, 26 had fewer and 14 " +
      "more; one had a seizure, possibly set off by it. Spikes are brief abnormal brain-wave bursts between " +
      "seizures.",
    howSureWhy: "Brain recordings in 55 patients at seven centers, each judged against their own range in a " +
      "30-minute resting recording; but there was no fake-smell comparison, and all were on seizure medicines.",
    who: "Non-smoking adults with temporal lobe epilepsy and scarring deep in the brain (hippocampus), on seizure " +
      "drugs, without smell problems or seizures that begin with a smell. Not tested during seizures.",
    studied: "A study at seven centers in Brazil, Lithuania, Denmark, Uruguay and Turkey, 2009 to 2015, recorded " +
      "brain waves in 55 people with this epilepsy, 53 with generalized epilepsy and 26 healthy people before, " +
      "during and after two 3-minute smells of ylang-ylang oil.",
    means: "In the temporal epilepsy group, spike counts moved both ways: they often fell while people smelled the " +
      "oil but rose afterwards in some, so the study does not show that a scent can reliably calm epilepsy; only " +
      "ylang-ylang was tested. The authors say the fall while smelling could simply come from being alerted by the " +
      "test, and that a fake-smell comparison was missing. Averaged over the whole group, counts after smelling " +
      "were not clearly different from before. The study did not test whether a scent stops a seizure once it has " +
      "started, and the authors found seizures set off by smells rare. In the generalized epilepsy group, spikes " +
      "also fell while smelling in about half, and afterwards fell more often than rose.",
    wouldChange: "A study comparing a real scent with a fake one, given during actual seizures, that measures " +
      "whether it stops them.",
    numbersFrom: ["doi:10.1016/j.yebeh.2016.05.022"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the study's full text, and checked sentence by sentence against it " +
      "by Gemini 4 (Google), twice, before and after rewording; its corrections are in.",
    howMuchLine: "28 of 55 had fewer epileptic spikes while smelling ylang-ylang and 7 had more; afterwards 18 had " +
      "more than before and 9 fewer",
  },
  "P-1169": {
    findingDigest: "d1ed92b44d731407e6efaff057b98b089fbc203778fc010658d040f5fdc2c2c3",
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
    findingDigest: "915188f05371ac43a0da0d8b8cd676755ec751caf2b85c1e900e748fb5839caa",
    title: "Yoga done lying down modestly eased ME/CFS in one small trial",
    question: "Can yoga done lying down help people with ME/CFS, including those mostly in bed?",
    howMuch: "On a doctor-rated 0-to-9 scale of daily functioning (9 means bedbound and needing constant " +
      "help), the yoga group improved by 1.1 points on average against 0.3 with usual care alone. Those " +
      "rated severe fell from 14 to 9 of 24 with yoga, and from 13 to 12 of 24 without. On a 0-to-33 " +
      "fatigue questionnaire, scores improved by 5.1 points against 1.8.",
    howSureWhy: "One small trial with no fake-yoga comparison; patients knew they did yoga, function was rated by " +
      "their own doctors, and results ran only 12 weeks.",
    who: "Adults aged 20 to 70 with ME/CFS (disabling fatigue with crashes after effort) still struggling " +
      "after 3 months or more of usual care, from mild to mostly in bed; not those needing constant " +
      "help.",
    studied: "A trial at two Japanese hospitals, 2016 to 2019, assigning 48 adults with ME/CFS at random to " +
      "yoga plus usual care or usual care alone for 12 weeks: 25-minute one-to-one sessions at clinic " +
      "visits, mostly every 4 weeks, and home practice about 4 times a week.",
    means: "It suggests adding yoga done lying down, adapted to each person, can improve daily functioning " +
      "and fatigue over 12 weeks, though among the most severe and those with fibromyalgia (widespread " +
      "body pain) only fatigue clearly beat usual care. It doesn't show lasting benefit, effects on " +
      "crashes tracked over the days after activity, or effects in people needing constant help, as " +
      "none took part. One patient felt worse when practising while unwell early on; no serious harms " +
      "were reported. The program uses five slow poses that tense muscles at 30% to 50% of full " +
      "strength without moving, then deep rest, and can be done in bed.",
    wouldChange: "A study where the people rating results don't know who did yoga, with daily function measured by " +
      "devices, crashes tracked for up to a week after activity, follow-up of a year or more, and " +
      "separate tests in people who are fully bedbound.",
    numbersFrom: ["doi:10.1186/s13030-025-00339-7"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Daily functioning improved 1.1 points on a 0-to-9 scale with yoga, against 0.3 with usual care " +
      "alone",
  },
  "P-1157": {
    findingDigest: "31c12c78ea600741b91473856cf00d10f85f3e5e6eee554b34e20b21475025d1",
    title: "Facial eczema improved fast with tea compresses and cream; tea's role untested",
    question: "Do black tea compresses help eczema on the face?",
    howMuch: "There was no comparison group, so the study can't say how many improved because of the " +
      "treatment. In 22 adults (21 by day 6), the typical itch score fell from 4.25 out of 10 to 0 by " +
      "day 6, and doctors' typical severity rating from 4 (severe) to 0.5 out of 5 (nearly clear). In 8 " +
      "of the 22, every score was below a quarter of its starting value by day 3.",
    howSureWhy: "One small study with no comparison group, lasting 6 days; it combined tea, wet compresses and " +
      "cream, so it can't show the tea itself helped.",
    who: "Adults with active eczema on the face (18 with atopic eczema, the usual long-term kind; 4 with " +
      "contact eczema), given compresses up to five times a day under supervision.",
    studied: "A before-and-after study of 22 adults aged 19 to 79 at a skin clinic in Lübeck, Germany, 2016 to " +
      "2017. Gauze soaked in cooled, twice-brewed black tea went on the face for 20 minutes, 3 to 5 " +
      "times a day for 6 days, each time followed by moisturising cream.",
    means: "It shows facial eczema improved quickly during this routine, not that the tea caused it: the " +
      "authors say the wet compress and the cream may each calm eczema on their own, and nothing was " +
      "compared. They call it a small, uncontrolled pilot and want trials against standard steroid and " +
      "other prescription creams. No side effects were linked to the tea; one patient developed a " +
      "herpes infection of the eczema on day 5, which the authors put down to severe eczema, and one " +
      "left after day 3. Whether the eczema came back after stopping wasn't measured.",
    wouldChange: "A trial that assigns people at random to tea compresses, plain-water compresses or cream alone, " +
      "and follows them long enough to see whether eczema comes back.",
    numbersFrom: ["doi:10.1080/09546634.2019.1573306"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the study's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "The typical itch score fell from 4.25 out of 10 to 0 by day 6 (22 adults, 21 by day 6), with no " +
      "comparison group",
  },
  "P-1153": {
    findingDigest: "9a91672348572e41560c9eb7de7a3436d496cacbbc8920c262632dff50ffdf08",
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
    findingDigest: "28ddb4609f85bf30c901b8bf5fcde9611ddeba36c55b5cd61cb439c1bfbeecec",
    title: "Guar fiber slightly eased IBS bloating and gas in one trial",
    question: "Does partially hydrolyzed guar gum fiber (Sunfiber) help IBS symptoms such as bloating?",
    howMuch: "The study gave average score changes, not how many people improved. On a one-week diary score " +
      "for bloating that runs from 0 to 70, people taking the fiber improved by 4.1 points over 12 " +
      "weeks, against 1.2 with a dummy powder: about 3 points more. A combined bloating-and-gas score " +
      "moved similarly. 22 in 100 on the fiber dropped out, against 49 in 100 on the dummy.",
    howSureWhy: "One trial; dropping out was twice as common in the dummy group as the fiber group, the fiber " +
      "group started with worse symptoms, and the bloating gain was small.",
    who: "Adults aged 18 to 77 with irritable bowel syndrome (IBS) of any type, most with mixed " +
      "constipation and diarrhea, over 12 weeks. It tested one product, Sunfiber, against a dummy " +
      "powder (maltodextrin).",
    studied: "A trial at two Israeli hospitals that assigned 121 adults with IBS at random to " +
      "Sunfiber (3 g a day for a week, then 6 g) or a dummy powder for 12 weeks, then 4 weeks off; 108 " +
      "started treatment and were analysed. People kept a symptom diary.",
    means: "It shows a small easing of bloating and gas with this fiber, but no clear gain in belly pain, stool " +
      "frequency, overall IBS severity or quality of life, where the dummy group improved about as " +
      "much. Only 68 of the 108 finished the 12-week treatment and 41 the 4-week follow-up, so the " +
      "remaining groups may not be comparable. The authors say the bloating benefit held 4 weeks after " +
      "stopping, though scores had started to rise. In each group, 9 people reported mild side effects. " +
      "Two companies funded the trial; the authors say they ran it independently.",
    wouldChange: "A larger independent trial against a dummy, with fewer dropouts, that sets in advance how much " +
      "less bloating or better quality of life counts as meaningful, and shows the benefit lasts.",
    numbersFrom: ["doi:10.1186/s12986-016-0070-5"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Bloating score improved 4.1 points on the fiber against 1.2 on a dummy powder (0 to 70 scale); " +
      "22 against 49 in 100 dropped out",
  },
  "P-1145": {
    findingDigest: "92fe5d6dc3f7bf1a24a8aa4808ed145d0eb0be931b9b4f804f88a20871881466",
    title: "In one trial, biofeedback eased constipation much more than ankle nerve stimulation",
    question: "For women with both hard-to-empty bowels and urine leaks when they cough or strain, does " +
      "biofeedback training or electrical stimulation at the ankle help more?",
    howMuch: "Women's score on a constipation questionnaire (lower is better) fell on average from about 17 to " +
      "about 6 after 15 sessions of biofeedback, and to about 7 with biofeedback plus ankle " +
      "stimulation, but only to about 16 with ankle stimulation alone. The study gave averages, not how " +
      "many women improved, so it can't be put as people out of 100.",
    howSureWhy: "One small trial, measured only during the 5 weeks of treatment; the women knew their treatment " +
      "and rated their own symptoms, and the bowel problem was judged from symptoms, not tests.",
    who: "Women aged 18 to 60 with long-standing constipation and straining plus urine leaks on coughing " +
      "or effort, whom drugs and diet changes hadn't helped. Not tested in men or in either problem " +
      "alone.",
    studied: "A trial that assigned 87 women at random to 3 groups of 29 at a university rehabilitation centre " +
      "in Ahvaz, Iran, recruited from May 2023 to August 2024: 15 sessions over 5 weeks of biofeedback, " +
      "ankle nerve stimulation, or both.",
    means: "Women who trained with biofeedback (a probe in the anus shows on a screen how the pelvic floor " +
      "muscles tighten and relax, so they learn to relax them when pushing) improved far more than " +
      "those given only electrical stimulation through the skin near the ankle, which changed little. " +
      "Adding ankle stimulation to biofeedback gave no clear extra benefit. Urine leaks fell the same " +
      "way: from about 4 in 3 days to under 1 with biofeedback, but stayed near 4 with ankle " +
      "stimulation alone. It doesn't show how long the benefit lasts, since nothing was measured after " +
      "the last session, and only the biofeedback groups were taught exercises. Side effects weren't " +
      "reported.",
    wouldChange: "An independent trial in people who have only this bowel problem, confirmed by tests of how they " +
      "push, with the same therapist time in every group and results checked months after treatment " +
      "ends.",
    numbersFrom: ["doi:10.1590/s0004-2803.24612025-123"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Women's constipation score fell from about 17 to about 6 with biofeedback, but only to about 16 " +
      "with ankle stimulation alone",
  },
  "P-1093": {
    findingDigest: "32b196b1787fca05f514998fec30aa1a44b141c442947357e0d911809a2ac750",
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
    title: "One trial: diet advice cut young children's cold days by a third",
    question: "Can eating green vegetables, beef, whole milk and butter help young children who keep catching " +
      "colds?",
    howMuch: "Children whose parents were advised to give green vegetables, beef, whole milk and butter had " +
      "two or more cold symptoms on a typical 4.8 days a month in the last 3 months, against 7.7 days " +
      "for the others: about 3 fewer days a month, over a third fewer. They had slightly fewer colds " +
      "(5.7 against 6.8 in 6 months), but that gap could be chance. 17 in 100 got antibiotics, against " +
      "45 in 100.",
    howSureWhy: "One small trial; parents knew which group they were in and kept the symptom diaries themselves, " +
      "which can tilt the results.",
    who: "Dutch children aged 1 to 4 who had at least 3 colds in 3 months and no immune problem, over 6 " +
      "months. Not tested in older children or adults, or with any one of the foods alone.",
    studied: "A trial that assigned 125 children at random at two Dutch hospitals (2015 to 2017; 118 analysed) " +
      "to usual care alone, or usual care plus advice to eat green vegetables 5 times a week, beef 3 " +
      "times, 300 mL whole milk a day and butter on bread, for 6 months.",
    means: "It suggests the diet advice shortened colds more than it prevented them: children had fewer days " +
      "with cough, fever and a blocked nose. Fewer got antibiotics, but the authors note that parents " +
      "who knew they were in the diet group may have asked for them less. The trial can't say which " +
      "food mattered, and 6 months can't show long-term effects. Children followed the advice well " +
      "(88%); the cholesterol balance and weight didn't differ between the groups, and no harms were " +
      "noted. Children in the other group already ate about a third of the advised foods.",
    wouldChange: "Another independent trial, registered in advance, in which the people judging the children's " +
      "symptoms don't know which group each child is in.",
    numbersFrom: ["doi:10.3390/nu12010272"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the trial's full text, and checked sentence by sentence against " +
      "it by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Days with two or more cold symptoms: a typical 4.8 a month with the diet advice, against 7.7 " +
      "without it",
  },
  "P-1041": {
    findingDigest: "05e1c3be5db1fbfe3757aa5d837c2f9192bd82b4331014a9983476bf60d729a8",
    title: "No cream for sale is confirmed as the 1995 shingles trial's cream",
    question: "Can I buy the same Clinacanthus nutans (bi phaya yaw) cream that was tested on shingles?",
    howMuch: "This isn't about health effects, so there are no people-out-of-100 figures. What the sources " +
      "give: the 1995 trial's summary calls its cream a formulation of the plant's extract; the 1996 " +
      "trial calls its cream only '5% Clinacanthus nutans cream'; a 2011 review lists all 4 trials of " +
      "the cream as 5%, and says what that meant for just 1: 5 grams of a diluted alcohol extract of " +
      "the plant in 100 grams of cream.",
    howSureWhy: "Kept as a lead: no checked source backs it yet. The 1995 summary and the 1996 report don't say " +
      "how their creams were made, and the full 1995 report wasn't available to check.",
    who: "Anyone buying a Clinacanthus nutans cream today hoping to get the one tested on shingles. " +
      "Matching it would need the trial cream's full recipe and how it was made.",
    studied: "Two Thai trials of the cream against a dummy cream for shingles, from 1995 (51 people; summary " +
      "only) and 1996 (120 people), and a 2011 review of all 4 trials of the cream, read for how the " +
      "creams were made.",
    means: "It doesn't say creams on sale are useless or unsafe, only that none has been confirmed to match " +
      "the cream tested in 1995. The trial texts read so far don't give the full recipe or how the " +
      "extract was made, and the research behind this lead notes that the amounts products list differ. " +
      "A '5%' label alone can't show a cream matches: 5% says how much extract is in the cream, not how " +
      "strong the extract is or how it was made. Any benefit seen in the trials may not carry over to a " +
      "different preparation.",
    wouldChange: "The original maker's specification for the trial cream, and a current maker's documents showing " +
      "its cream is made the same way.",
    numbersFrom: ["doi:10.1111/j.1365-4362.1996.tb03699.x","pmid:8576675","doi:10.1016/j.ctim.2010.12.003"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the 1995 trial's summary, the 1996 trial and a 2011 review, and " +
      "checked sentence by sentence against them by Gemini 4 (Google); its corrections are in.",
  },
  "P-1040": {
    title: "Herb cream unproven for lasting shingles pain or for clearing the virus",
    question: "Does Clinacanthus nutans cream prevent lasting nerve pain after shingles, clear the virus, or " +
      "help when used with antiviral medicine?",
    howMuch: "There are no figures for using the cream with antiviral medicine or for clearing the virus: no " +
      "study found tested either. On lasting pain, a 1996 trial counted pain still there 2 months " +
      "later: 3 of 40 people on the cream (about 8 in 100) against 7 of 33 on a dummy cream (about 21 " +
      "in 100), a gap that could be chance.",
    howSureWhy: "Rests on searches and two small 1990s trials, one read only as a summary; the one count of " +
      "lasting pain is small, and 45 of that trial's 120 patients dropped out.",
    who: "People with shingles thinking of using Clinacanthus nutans cream instead of, or alongside, " +
      "antiviral medicine. It is not a finding that the cream does nothing.",
    studied: "Searches of PubMed and ClinicalTrials.gov (the US trial register) for trials of the cream in " +
      "shingles or lasting nerve pain, re-run on 1 Dec 2026: they find 2 small Thai trials, from 1995 " +
      "(51 people) and 1996 (120 people), and no trial with antiviral medicine.",
    means: "It means claims for this cream beyond faster skin healing haven't been properly tested, not that " +
      "they're false. The 1996 trial, where neither patients nor doctors knew who got the real cream, " +
      "saw lasting pain less often with it, but the gap could be chance, and over a third of its " +
      "patients dropped out. It left out people who needed antiviral medicine, so it says nothing about " +
      "using both. Neither the 1996 trial nor the 1995 summary reports whether the cream clears the " +
      "virus.",
    wouldChange: "A trial that adds the cream to antiviral medicine and compares it with antiviral medicine alone, " +
      "set up in advance to count lasting nerve pain months later.",
    numbersFrom: ["pmid:8576675","doi:10.1111/j.1365-4362.1996.tb03699.x"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the 1995 trial's summary, the 1996 trial and a re-run of the " +
      "searches, and checked sentence by sentence against them by Gemini 4 (Google); its corrections " +
      "are in.",
    howMuchLine: "Pain still there 2 months later: about 8 in 100 on the cream, against 21 in 100 on a dummy " +
      "cream, a gap that could be chance",
  },
  "P-1039": {
    title: "Herb cream may heal shingles days sooner, two small old trials suggest",
    question: "Does Clinacanthus nutans (bi phaya yaw) cream help shingles blisters heal faster?",
    howMuch: "In 1995 (per a 2011 review), 25 of 28 people on the cream (89 in 100) had all blisters crusted " +
      "within 3 days, against 0 of 23 on a dummy cream, and 22 of 28 (79 in 100) healed within 7 days, " +
      "against none. A larger 1996 trial found less: 11 of 40 (about 28 in 100) crusted within 3 days " +
      "against 3 of 35 (9 in 100), and healing took 14 days on average against 18, but time to crusting " +
      "didn't clearly differ.",
    howSureWhy: "Two small 1990s Thai trials. The 1995 one's full report wasn't read; the larger 1996 one, where " +
      "no one knew who got the real cream, found a much smaller effect and lost over a third of " +
      "patients.",
    who: "People with a new shingles rash using the cream 3 to 5 times a day until healed (7 to 14 days in " +
      "the 1995 trial). Not tested as pills, for other skin problems, or alongside antiviral medicine.",
    studied: "Two Thai trials comparing the cream with a dummy cream: 51 people in 1995 (summary read; counts " +
      "from a 2011 review) and 120 people in 1996, of whom 75 were followed until their blisters " +
      "crusted.",
    means: "Both trials suggest more people's blisters crust within 3 days and heal sooner with the cream, " +
      "and in 1995 pain eased faster. But in 1996 the average time to crusting wasn't clearly shorter, " +
      "and the 1995 result (no one on the dummy cream crusted within 3 days or healed within 7) is " +
      "unusual: a 2011 review says earlier, more frequent use or a less strict design may explain it, " +
      "and didn't combine the trials because their results differed too much. In 1996, pain lasting 2 " +
      "months was not clearly less common, and side effects such as itching and burning were as common " +
      "with the dummy cream. No shingles trial tested the cream against or alongside antiviral " +
      "medicine, and creams sold today may not match it.",
    wouldChange: "Reading the 1995 trial's full report, and a new independent trial of a cream made the same way " +
      "as the tested one.",
    numbersFrom: ["pmid:8576675","doi:10.1016/j.ctim.2010.12.003","doi:10.1111/j.1365-4362.1996.tb03699.x"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from the 1995 trial's summary, the 1996 trial and a 2011 review, and " +
      "checked sentence by sentence against them by Gemini 4 (Google); its corrections are in.",
    howMuchLine: "Crusted in 3 days: 89 in 100 on the cream, none on dummy; larger trial: 28 against 9, though " +
      "crusting time didn't clearly differ",
  },
  "P-1032": {
    findingDigest: "2a86a03f1976cb26a5693caa5b0647d0655ff2bfce832f528226bd5f9108ea78",
    title: "Galphimia may cause fewer, milder side effects than alprazolam, one trial suggests",
    question: "Does the herb Galphimia glauca cause fewer or milder side effects than alprazolam when taken for " +
      "anxiety?",
    howMuch: "Over 10 weeks, 57 of 84 on Galphimia extract (68 in 100) and 79 of 83 on alprazolam (95 in 100) " +
      "reported some side effect: about 27 fewer in 100 with the herb. 4 of 84 (5 in 100) stopped " +
      "because of daytime sleepiness, against 10 of 83 (12 in 100), a gap that could be chance. The " +
      "paper also reports milder daytime sleepiness, not enough to stop, in about 5 in 100 on the herb " +
      "and 22 in 100 on alprazolam.",
    howSureWhy: "One 10-week trial; side effects weren't defined in advance (patients got examples), and the " +
      "paper names only one, daytime sleepiness, so rare or long-term harms can't be judged.",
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
    findingDigest: "4e87a2e0232aa82edb87e20a8e3bef3e15e5fb66486cf048a25ca9421a36ab24",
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
    findingDigest: "cfd6093af80cff0393654b5e9f711f7e759a188a1d56bae1426b2f7d7f2b8812",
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
};

/** Every number a reader text's sentences give, as the exact checks read numbers: digits only, no separators. */
export function readerTextNumbers(text: AtlasReaderText): ReadonlySet<string> {
  return new Set([text.title, text.howMuch, text.howMuchLine, text.howSureWhy, text.who, text.studied, text.means,
    text.wouldChange].flatMap((value) => typeof value === "string" ? numbersIn(value) : []));
}

type ReaderFinding = Pick<ShownFinding, "publicationNumber" | "claim" | "certainty" | "sources">;

/** Bind to the public projection, not the publication number or the database's pre-projection fields.
 * Source order (including the order of identifiers within a source) is not part of the finding's identity. */
export function readerFindingDigest(finding: Pick<ReaderFinding, "claim" | "certainty" | "sources">): string {
  const identifiers = finding.sources.flatMap(({ identifiers }) => identifiers.map(({ scheme, value }) =>
    `${scheme}:${value}`)).sort();
  return createHash("sha256").update(JSON.stringify([finding.claim, finding.certainty, identifiers]), "utf8").digest("hex");
}

// Once per publication per server process, without the finding's or reader's text.
const reportedUnbound = new Set<string>();

/** A shown finding's checked reader text, only when its binding still matches; otherwise use the finding itself. */
export function atlasReaderText(finding: ReaderFinding): AtlasReaderText | undefined {
  const { publicationNumber } = finding;
  const text = Object.hasOwn(ATLAS_READER_TEXTS, publicationNumber) ? ATLAS_READER_TEXTS[publicationNumber] : undefined;
  if (text === undefined) return undefined;
  if (text.findingDigest === undefined || text.findingDigest !== readerFindingDigest(finding)) {
    if (!reportedUnbound.has(publicationNumber)) {
      reportedUnbound.add(publicationNumber);
      console.warn(`Atlas reader text unbound or changed: ${publicationNumber}`);
    }
    return undefined;
  }
  return readerTextProblems(text).length > 0 ? undefined : text;
}
