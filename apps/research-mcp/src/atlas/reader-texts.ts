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
} as const;

/** An identifier a reader text cites for its numbers, in the form the pages link (sourceLink in pages.ts). */
export const READER_SOURCE_IDENTIFIER = /^(?:doi:10\.\d{4,9}\/[^\s]{1,200}|pmid:[1-9][0-9]{0,8}|pmcid:PMC[1-9][0-9]{0,9})$/u;

// A control character or a format character other than the zero-width non-joiner and joiner, as challenge marks refuse.
const FORMAT_OR_CONTROL = /(?![‌‍])[\p{Cc}\p{Cf}]/u;
const NUMBER = /\d+(?:[.,]\d+)*/gu;

const words = (text: string) => text.trim().split(/\s+/u).filter((word) => word !== "").length;
const numbersIn = (text: string) => [...text.matchAll(NUMBER)].map((match) => match[0].replace(/,/gu, ""));

/** What is wrong with a reader text, by the exact rules above; empty when nothing is. */
export function readerTextProblems(text: AtlasReaderText): string[] {
  const problems: string[] = [];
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
  for (const [field, value, limit] of texts) {
    if (typeof value !== "string" || value.trim() !== value || value.length === 0) problems.push(`${field}: empty or untrimmed`);
    else if (value.length > limit) problems.push(`${field}: longer than ${limit} characters`);
    if (typeof value === "string" && FORMAT_OR_CONTROL.test(value)) problems.push(`${field}: a control or format character`);
    if (typeof value === "string" && pageGuardProblems(value).length > 0) problems.push(`${field}: the page guard refuses it`);
    // Contact details, as every published text is screened (publication.ts, textHoldReasons), read as a reader sees it.
    if (typeof value === "string" && contactDetailKinds(withoutFormatCharacters(value)).length > 0) {
      problems.push(`${field}: contact details`);
    }
  }
  if (words(text.title) > limits.titleWords) problems.push(`title: more than ${limits.titleWords} words`);
  const howMuchNumbers = new Set(numbersIn(text.howMuch));
  for (const number of numbersIn(text.title)) {
    if (!howMuchNumbers.has(number)) problems.push(`title: the number ${number} is not in the "how much" line`);
  }
  if (!Array.isArray(text.numbersFrom) || text.numbersFrom.length === 0 || text.numbersFrom.length > limits.numbersFrom) {
    problems.push(`numbersFrom: 1 to ${limits.numbersFrom} identifiers`);
  } else {
    for (const identifier of text.numbersFrom) {
      if (!READER_SOURCE_IDENTIFIER.test(identifier)) problems.push(`numbersFrom: ${identifier} is not doi:, pmid: or pmcid:`);
    }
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
    howMuch: "About 2 in 100 US children without eczema had lasting asthma between ages 2 and 5 (children with eczema, " +
      "who get it more, were counted apart). Each extra milligram of vaccine aluminum went with a 19% higher rate, and " +
      "12% (range 1% to 24%) in children vaccinated on time. If aluminum were the cause, that 12% is roughly 1 more " +
      "child in 400 per extra milligram.",
    howSureWhy: "One observational study: children who got more aluminum may differ in ways the records miss, and a " +
      "nearly four times larger Danish study found no link.",
    who: "US children aged 2 to 5, by how much vaccine aluminum they got before age 2. The US study says nothing about " +
      "older children or adults.",
    studied: "Medical records of about 327,000 children at seven US health systems; asthma counted between ages 2 " +
      "and 5, up to the end of 2017. The 12% is from the 188,593 without eczema vaccinated on time. Most got about 4 " +
      "milligrams by age 2.",
    means: "It shows a link, not that aluminum causes asthma: the authors call the effect small and note that other " +
      "differences between children may explain it. The link was weaker, but still there, in children vaccinated on " +
      "time. In children with eczema (6 in 100 had asthma) the rate was 26% higher per milligram overall, but not " +
      "clearly higher in those vaccinated on time. A check on injuries, which aluminum can't cause, found no link; the " +
      "authors say such checks are hard to read. A Danish study of 1,224,176 children found no rise in asthma, or in " +
      "49 other chronic conditions, with more vaccine aluminum.",
    wouldChange: "Another study with independent records that measures each child's aluminum dose, diagnoses asthma " +
      "the same way everywhere and accounts for differences between families and homes.",
    numbersFrom: ["doi:10.1016/j.acap.2022.08.006", "doi:10.7326/ANNALS-25-00997"],
    written: "2026-12-01",
    checkedBy: "Written by Claude Opus 5.5 from both papers' abstracts and the US study's full text, and checked " +
      "sentence by sentence against them by Gemini 4 (Google); its corrections are in.",
  },
};

/** A shown finding's reader text, when it has one that passes the exact checks; undefined otherwise. */
export function atlasReaderText(publicationNumber: string): AtlasReaderText | undefined {
  const text = Object.hasOwn(ATLAS_READER_TEXTS, publicationNumber) ? ATLAS_READER_TEXTS[publicationNumber] : undefined;
  return text === undefined || readerTextProblems(text).length > 0 ? undefined : text;
}
