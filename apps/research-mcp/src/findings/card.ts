import type { AtlasPublishedFinding } from "@askrigor/evidence-repository";
import { createHash } from "node:crypto";

import {
  ATLAS_FINDING_DIRECTIONS,
  ATLAS_FINDING_KINDS,
  ATLAS_NAMED_VIDEO_LINK,
  ATLAS_NAMED_VIDEOS_PER_FINDING,
  ATLAS_RECORD_CITATIONS_PER_FINDING,
  atlasRecordCitationTexts,
  atlasRecordCitationSchema,
  recordTextNamesYouTube,
  type CheckedAtlasRecordCitation,
  type AtlasRecordCitation,
  ATLAS_SEARCH_DATABASES,
  ATLAS_SEARCH_QUERY_MAX_CHARACTERS,
  ATLAS_SEARCHES_PER_FINDING,
  ATLAS_SUBJECT_MAX_CHARACTERS,
  ATLAS_SUBJECT_TYPES,
  withoutFormatCharacters,
  type AtlasNumberEntry,
  type HeldYouTubeFindingContent
} from "@askrigor/evidence-repository";
import { z } from "zod";

import { atlasBasisSchema, type AtlasBasis } from "../atlas/reuse.js";
import {
  BACKING_DESCRIPTION,
  BACKING_LIMITS,
  FORUM_SIGNAL_DESCRIPTION,
  findingBackingSchema,
  forumSignalSchema,
  storedForumSignalOf,
  type SourceReadingEntry,
  type StoredBacking,
  type StoredForumSignal
} from "./research-behind.js";
import { withoutSourceIdentifiers } from "./research-identifiers.js";
import { topicKeyText } from "./topic-key.js";
import {
  containsSecretLikeData,
  screenPrivateText,
  type PrivacyScreenReasonCode
} from "../lessons/privacy-screen.js";
import { contactDetailKinds } from "../atlas/contact-check.js";

/**
 * A findings card: the best findings of one checked answer, for AskRigor's
 * findings library (owner decisions Q9 to Q11, 2026-09-30). finalize_research
 * checks a card against the answer and the research it verified in the same
 * call, and signs the card's digest into its finalization receipt. For a free
 * contributor account the server then saves the card whose digest that
 * receipt signed; for a paid-private account the answer offers the save, and
 * save_research_findings saves it only after the user says yes. The owner
 * reviews every saved card. A card whose findings would help no one but the
 * person asking is neither saved nor offered (owner answer 156a, 2026-10-22).
 */

export const FINDING_CERTAINTIES = ["high", "moderate", "low", "very_low"] as const;
export const FINDING_TAGS = [
  "full_text_read",
  "community_checked",
  "contradicts_common_answer",
  "overlooked_study",
  "documented_absence"
] as const;

/**
 * Whom a card's findings would help, as the model declares it (owner answer 156a, 2026-10-22): other people, so the
 * card may go to the owner's review for the Atlas, or only the person asking, so it stays out of the library.
 */
export const PUBLIC_VALUE_SCOPES = ["public", "personal_only"] as const;
export type PublicValueScope = typeof PUBLIC_VALUE_SCOPES[number];

const cardText = (max: number) => z.string().trim().min(1).max(max);

/**
 * One figure of a finding's numbers block (Atlas phase 3, design section 1): phase 2's Atlas number entry
 * (atlasNumberEntrySchema) as the card carries it, in binary_results' flat shape without its quotes. Shape only: that
 * events never exceed the group's total, and the arithmetic, are the final check's exact checks, so a card that fails
 * them is reported and never holds back the answer.
 */
export const findingNumberEntrySchema = z.object({
  outcome: cardText(200)
    .describe("The yes-or-no outcome as the claim names it, such as tremor score halved or nausea."),
  better: z.enum(["fewer", "more"])
    .describe("Whether fewer or more people with this outcome is better: fewer for a harm or a relapse, more for a " +
      "response or a remission."),
  option: cardText(120).describe("The option the figure is about, as the claim names it."),
  option_events: z.number().int().nonnegative().describe("How many people in the option's group had the outcome."),
  option_total: z.number().int().min(1).describe("How many people were in the option's group."),
  comparator: cardText(120).describe("What the option was compared with, as the claim names it, such as placebo."),
  comparator_events: z.number().int().nonnegative()
    .describe("How many people in the comparator's group had the outcome."),
  comparator_total: z.number().int().min(1).describe("How many people were in the comparator's group."),
  follow_up: cardText(120)
    .describe("How long people were followed for this outcome, as the claim writes it, such as 12 weeks."),
  nnt: z.number().positive().optional()
    .describe("The number needed to treat the claim gives for this outcome, if it gives one: 1 divided by the " +
      "difference in the groups' rates, rounded up."),
  nnh: z.number().positive().optional()
    .describe("The number needed to harm the claim gives for this outcome, if it gives one: 1 divided by the " +
      "difference in the groups' rates, rounded up."),
  harms_none_found: z.boolean().optional()
    .describe("With nnt: true when no harms were found over the same follow-up. Otherwise each harm measured over it " +
      "is its own entry, with better set to fewer.")
}).strict();
export type FindingNumberEntry = z.output<typeof findingNumberEntrySchema>;
// The card's figure is the Atlas's figure: the same fields, so acceptance takes the card's numbers as they are.
const FINDING_NUMBERS_ARE_ATLAS_NUMBERS: (entry: FindingNumberEntry) => AtlasNumberEntry = (entry) => entry;
void FINDING_NUMBERS_ARE_ATLAS_NUMBERS;

/**
 * A search that found nothing, as a literature_search receipt of the same call names it: its database, its query
 * and, when the search was restricted to publication dates, that range (review finding 8), which the receipt signs.
 */
export const findingSearchSchema = z.object({
  database: z.enum(ATLAS_SEARCH_DATABASES)
    .describe("pubmed (search_pubmed), europepmc (search_europe_pmc) or ctgov (search_clinical_trials)."),
  query: cardText(ATLAS_SEARCH_QUERY_MAX_CHARACTERS)
    .describe("The exact query that search was made with; its research_receipt is passed in this call."),
  date_range: z.object({
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
    end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u)
  }).strict().optional()
    .describe("The search's date_range, exactly as the search took it, when it had one; leave it out otherwise.")
}).strict();
export type FindingSearch = z.output<typeof findingSearchSchema>;

/** The new fields' words for ChatGPT's app, which shows a finding's own fields only as "unknown" (Atlas phase 3). */
const FINDINGS_DESCRIPTION = "One to five findings. Each gives claim, certainty, applies_to, answer_quote, sources, " +
  "why_not_usual, tags and what_would_change_it, and for the public Atlas: kind (effect, harm, overlooked_option, " +
  "correction, nothing_found or tested_vs_sold); subject, what it is about as people know it, with subject_type " +
  "(condition, symptom, test, treatment, supplement, product, food or practice); direction (benefit, harm, no_effect, " +
  "mixed, or descriptive when it states no effect either way, as nothing_found does); for an effect, harm or " +
  "overlooked_option, numbers: each two-group yes-or-no figure the claim gives, as binary_results gives it without " +
  "its quotes (an empty list if none); and for nothing_found, searches: each search that found nothing, by its " +
  "database (pubmed, europepmc or ctgov) and exact query, with its date_range when it had one, passed here as a " +
  "literature search.";

export const findingsCardSchema = z.object({
  question: cardText(300).describe("The question in general terms, with no personal details."),
  usual_answer: cardText(400).describe("What a quick, ordinary AI answer would say."),
  findings: z.array(z.object({
    claim: cardText(500),
    certainty: z.enum(FINDING_CERTAINTIES),
    applies_to: cardText(300).describe("Who or what the finding holds for."),
    answer_quote: cardText(1_000)
      .describe("The answer's sentence that states this finding, copied exactly from answer_draft."),
    sources: z.array(cardText(300)).min(1).max(10)
      .describe("DOI, PMID or PMCID of a key source verified in this call or cited from a checked Atlas finding used here, or the ID of a video audited here. No " +
        "tool verifies a trial registration yet, so cite a trial through its published paper."),
    why_not_usual: cardText(300).describe("Why the usual answer misses this."),
    tags: z.array(z.enum(FINDING_TAGS)).max(FINDING_TAGS.length).default([])
      .describe("full_text_read needs a source read with a full-text method audit here; community_checked, a video " +
        "whose comments were audited here."),
    what_would_change_it: cardText(300),
    // Atlas phase 3 (design section 1): what the pages need, declared while the papers are open. Optional here, so a
    // call from an app whose tool list predates them still parses; the final check asks for them on a public card.
    kind: z.enum(ATLAS_FINDING_KINDS).optional()
      .describe("Which kind of finding: effect (what an option does, in absolute numbers where the studies give " +
        "them), harm (a harm, with its basis), overlooked_option (an option with real evidence that quick answers " +
        "leave out), correction (a widely repeated claim the research shows is wrong), nothing_found (something " +
        "searched for and not found) or tested_vs_sold (what was tested differs from what is sold, such as its dose " +
        "or form)."),
    subject: cardText(ATLAS_SUBJECT_MAX_CHARACTERS).optional()
      .describe("What the finding is about, as people know it, in general terms: the treatment, supplement, " +
        "product, food, practice, test, condition or symptom, such as zentarine."),
    subject_type: z.enum(ATLAS_SUBJECT_TYPES).optional().describe("The subject's type."),
    direction: z.enum(ATLAS_FINDING_DIRECTIONS).optional()
      .describe("What the finding says the subject does: benefit, harm, no_effect (studies found no difference), " +
        "mixed (it helps some outcomes or people and not others, or helps and harms), or descriptive (it states no " +
        "effect either way, as a search that found nothing or what was tested against what is sold)."),
    numbers: z.array(findingNumberEntrySchema).max(20).optional()
      .describe("For an effect, harm or overlooked_option, required: each two-group yes-or-no figure the claim " +
        "gives, an empty list if none. The claim shows each group's events and total, or its rate, and each nnt or " +
        "nnh with its follow-up; each figure is one binary_results gives for the answer; beside an nnt, a harm " +
        "(better: fewer) over the same follow-up, or harms_none_found."),
    searches: z.array(findingSearchSchema).max(ATLAS_SEARCHES_PER_FINDING).optional()
      .describe("For nothing_found only, required: each search that found nothing, made in this research with " +
        "search_pubmed, search_europe_pmc or search_clinical_trials and passed here by its research_receipt. Its " +
        "sentence is an absence_claims entry of state support_not_located, and its direction is descriptive.")
  }).strict()).min(1).max(5).describe(FINDINGS_DESCRIPTION),
  // Owner answer 156a (2026-10-22): the library feeds the Atlas, which holds what other people would benefit from, not
  // every answer better than a quick one ("why do I get tired when cooking", traced to the person's childhood, stays
  // out). The model declares, by the owner's four-part test, who else the findings would help and why, or that they
  // are personal only; the server checks only that the declaration is made, and keeps personal-only findings out of
  // the library. One object rather than two alternatives, so that ChatGPT's app shows the model its fields (as for
  // full_text_search). Optional here, so that a call from an app whose tool list predates it still parses: the final
  // check rejects a card without it, and a rejected card holds back nothing.
  public_value: z.object({
    scope: z.enum(PUBLIC_VALUE_SCOPES)
      .describe("public when all four hold: other people face it (it is about a condition, symptom, test, " +
        "treatment, supplement, product, food or practice, and holds without this person's history); it rests on what " +
        "the research checked here, not on what this person reported; it could change what someone does or believes; " +
        "and it adds something to well-known guidance. personal_only otherwise, as for a cause found only in this " +
        "person's own past or routine."),
    who_else: cardText(300).optional()
      .describe("With scope public: who else faces it, in general terms with no personal details, such as adults with " +
        "hip osteoarthritis weighing surgery."),
    what_it_changes: cardText(300).optional()
      .describe("With scope public: what it could change in what they do or believe, beyond well-known guidance, " +
        "such as an effect in absolute numbers, a harm with its basis, an overlooked option with real evidence, a " +
        "correction of a widely repeated claim or a search that found nothing.")
  }).strict().optional()
    .describe("Whether these findings would help anyone beyond this person. Findings declared personal_only are not " +
      "saved to AskRigor's findings library or offered for it. When the answer holds both kinds, put only the general " +
      "findings on the card, written without the person, and declare them public."),
  // Atlas phase 3 (design section 1): the card's topic, which the owner's acceptance takes by default and can change.
  // Optional for the same reason as the findings' new fields.
  topic: z.object({
    key: z.string().trim().regex(/^[a-z0-9][a-z0-9._-]{0,199}$/u)
      .describe("The topic as a key: lower case letters, digits and . _ -, such as velmor-syndrome."),
    label: cardText(200).describe("The topic's name in plain words, such as Velmor syndrome.")
  }).strict().optional()
    .describe("With public_value public, required: the condition or goal the findings are about, under which the " +
      "public Atlas would file them; the owner can change it at review."),
  open_leads: z.array(cardText(200)).max(6).default([])
}).strict();

/**
 * Owner answer 219b (2 November 2026): the AI declares for each finding whether it draws on YouTube comments, and
 * AskRigor holds those (findings drawn from YouTube comments are never published; owner answers 170 and 173). The
 * published card stays fixed (owner answer 189a), so the declaration is a nested field of the card's later shape: the
 * whole card goes in later_inputs.findings_card, or at the top level where the app's copy of the schema lets it through.
 * Whether a finding draws on comments is the AI's judgment, in any language; the check compares only what it declares.
 */
export const DRAWS_ON_YOUTUBE_COMMENTS_DESCRIPTION = "Whether this finding draws on YouTube comments read in this " +
  "research: true when any part of it rests on what commenters wrote (their reports, experiences, claims or " +
  "numbers), false when none does. AskRigor holds a finding that draws on them privately for its owner's review and " +
  "never publishes it; when this research read YouTube comments, a finding without this declaration is held too.";

/**
 * Owner answer 307b (15 November 2026): a saved card, and its page in the Atlas, may link a YouTube video that a person
 * named themselves (the asker, someone reporting what worked for them, or AskRigor's owner). The link is the video's
 * public address as the person gave it: nothing from YouTube's API is stored with it or shown beside it, and a video
 * AskRigor found through its own YouTube tools stays out, as before (owner answers 170 and 173). A nested field of the
 * card's later shape, so the published tool list stays as it is (owner answer 189a). The final check signs, in its
 * receipt, which of a finding's links open a video it can tie to the person (signedNamedVideos), and the save stores
 * those alone, each as its watch page (namedVideoLink). A video is never a source: the finding still rests on the
 * studies or forum threads it cites.
 */
export const NAMED_VIDEOS_PER_FINDING = ATLAS_NAMED_VIDEOS_PER_FINDING;
/** How many of the videos a person's words link a registration's receipt signs. */
export const NAMED_VIDEOS_SIGNED = 10;
export const NAMED_VIDEOS_DESCRIPTION = "Links to the YouTube videos this finding is about that the person named " +
  `themselves in this conversation, each as they gave it (a youtube.com or youtu.be address), at most ${NAMED_VIDEOS_PER_FINDING}. ` +
  "Never a video found through AskRigor's YouTube tools, and never one that would identify the person. A video is " +
  "not a source: the finding still cites its studies or forum threads. AskRigor keeps a link only for a video the " +
  "final check can tie to the person, and its page in the Atlas then shows it.";

/**
 * The ID of the video a link opens, when the link is a video's own page on YouTube (a watch, short or live page, or a
 * youtu.be address); undefined for anything else. Read from the parsed address, so no look-alike host passes.
 */
export function namedVideoIdOf(link: string): string | undefined {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return undefined;
  }
  // No sign-in and no port, a default port written out included: the parsed address drops :443 and :80, so the link
  // is read as written.
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/iu.exec(link.trim())?.[1] ?? "";
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username !== "" || url.password !== "" ||
    url.port !== "" || authority.includes(":") || authority.includes("@")) return undefined;
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  const id = host === "youtu.be" ? path.slice(1)
    : host !== "youtube.com" && host !== "www.youtube.com" && host !== "m.youtube.com" ? ""
      : path === "/watch" ? url.searchParams.get("v") ?? ""
        : /^\/(?:shorts|live)\/[^/]+$/u.test(path) ? path.split("/")[2]!
          : "";
  return YOUTUBE_VIDEO_ID.test(id) ? id : undefined;
}

/** A named video's link as AskRigor stores and shows it: the video's watch page, by its ID alone. */
export function namedVideoLink(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** A stored named video's link, exactly as namedVideoLink writes one and the Atlas publishes it. */
export const NAMED_VIDEO_LINK = ATLAS_NAMED_VIDEO_LINK;

/** The IDs of the YouTube videos a person's words link, in the order first given; a bare ID is not read as a video. */
export function namedVideoIdsIn(words: string): string[] {
  // A link's scheme in any case (HTTPS://youtu.be/...), as namedVideoIdOf reads it (Codex's review of 15 November 2026,
  // finding 5).
  const ids = (words.match(new RegExp(BARE_URL.source, "giu")) ?? []).flatMap((link) => {
    // A sentence's last mark after a bare link is not part of it.
    const id = namedVideoIdOf(link.replace(/[.,;:!?'"]+$/u, ""));
    return id === undefined ? [] : [id];
  });
  return [...new Set(ids)];
}

const SIGNED_NAMED_VIDEO = /^([1-5])\.([A-Za-z0-9_-]{11})$/u;

/**
 * What the finalization receipt signs of a card's named videos (`nv`, owner answer 307b): by the finding's place, 1 for
 * the first, the ID of each video its named_videos link that the final check tied to the person. The save stores a
 * link for those alone, so a link is never one the AI found by search and called the person's.
 */
export function signedNamedVideos(
  card: { findings: ReadonlyArray<{ named_videos?: readonly string[] | undefined }> },
  namedByPerson: (videoId: string) => boolean,
): string[] {
  return card.findings.flatMap(({ named_videos: links }, finding) =>
    [...new Set((links ?? []).slice(0, NAMED_VIDEOS_PER_FINDING).flatMap((link) => {
      const id = namedVideoIdOf(link);
      return id !== undefined && namedByPerson(id) ? [id] : [];
    }))].map((id) => `${finding + 1}.${id}`));
}

/** The named videos a receipt signed (`nv`), by the finding's place from 0; empty for a receipt that signed none. */
export function namedVideosFromReceipt(signed: unknown, findings: number): Map<number, Set<string>> {
  const named = new Map<number, Set<string>>();
  for (const entry of typeof signed === "string" ? [signed] : Array.isArray(signed) ? signed : []) {
    const match = typeof entry === "string" ? SIGNED_NAMED_VIDEO.exec(entry) : null;
    if (match === null) continue;
    const finding = Number(match[1]) - 1;
    if (finding >= findings) continue;
    named.set(finding, (named.get(finding) ?? new Set<string>()).add(match[2]!));
  }
  return named;
}

/**
 * A figure of the card's later shape: the published figure, and which of the finding's sources it comes from (owner
 * answer 252a: the page says which study each figure comes from).
 */
export const laterFindingNumberEntrySchema = findingNumberEntrySchema.extend({
  source: cardText(300).optional()
    .describe("Which of this finding's sources the figure comes from, by the same DOI, PMID or PMCID.")
}).strict();
export type LaterFindingNumberEntry = z.output<typeof laterFindingNumberEntrySchema>;

/**
 * Owner answer 252a (5 November 2026): each finding may also give the research behind it (backing, numbers' sources)
 * and what people report (forum_signal), and one resting on the forum signal alone has no source. These are nested
 * fields of the later shape too, so the published tool list stays as it is (owner answer 189a); research-behind.ts
 * holds their shapes and exact checks.
 */
const submittedRecordCitationSchema = atlasRecordCitationSchema.extend({
  url: z.string().url().max(2048).optional(),
  read_receipt: z.string().min(1).max(8192).optional(),
}).strict();
export type SubmittedRecordCitation = z.infer<typeof submittedRecordCitationSchema>;

export const laterFindingSchema = findingsCardSchema.shape.findings.element.extend({
  sources: z.array(cardText(300)).max(10)
    .describe("DOI, PMID or PMCID of a key source verified in this call or cited from a checked Atlas finding used " +
      "here, or the ID of a video audited here; empty for a finding that rests on its forum_signal alone or a " +
      "record citation, or for a descriptive nothing_found finding with complete zero-record receipts for every declared search."),
  numbers: z.array(laterFindingNumberEntrySchema).max(20).optional()
    .describe("For an effect, harm or overlooked_option, required: each two-group yes-or-no figure the claim gives, " +
      "an empty list if none, each with the source it comes from."),
  draws_on_youtube_comments: z.boolean().optional().describe(DRAWS_ON_YOUTUBE_COMMENTS_DESCRIPTION),
  backing: z.array(findingBackingSchema).max(BACKING_LIMITS.lines).optional().describe(BACKING_DESCRIPTION),
  forum_signal: forumSignalSchema.optional().describe(FORUM_SIGNAL_DESCRIPTION),
  record_citations: z.array(submittedRecordCitationSchema).min(1).max(ATLAS_RECORD_CITATIONS_PER_FINDING).optional(),
  named_videos: z.array(cardText(300)).max(NAMED_VIDEOS_PER_FINDING).optional().describe(NAMED_VIDEOS_DESCRIPTION)
}).strict();

/** The findings card with each finding's declaration of owner answer 219b, as finalize_research and the save read it. */
export const laterFindingsCardSchema = findingsCardSchema.extend({
  findings: z.array(laterFindingSchema).min(1).max(5).describe(FINDINGS_DESCRIPTION)
}).strict();

/** A card as checked: the published card's fields, and each finding's optional YouTube-comments declaration. */
export type FindingsCard = z.output<typeof laterFindingsCardSchema>;

/**
 * The 1-based places of a checked card's findings that the finalization receipt signs as held (owner answer 219b), as
 * indexes into the card: those whose declaration, or its absence after YouTube comments were read, or the meaning
 * judge, put with the findings drawn from YouTube comments. Undefined entries, or entries past the card, are ignored.
 */
export function heldFindingsFromReceipt(signed: string | string[] | undefined, findings: number): Set<number> {
  const entries = signed === undefined ? [] : Array.isArray(signed) ? signed : [signed];
  return new Set(entries.flatMap((entry) => {
    if (!/^[1-9]$/u.test(entry)) return [];
    const index = Number(entry) - 1;
    return index < findings ? [index] : [];
  }));
}

/**
 * Owner answer 490a with 2b (10 Dec 2026): the places (from 0) of the checked card's findings that the finalization
 * receipt signs as tied to a safety claim the answer declares (`sfy`, 1 for the first). Undefined for a receipt from
 * before the claim was signed, or one whose claim does not read as places on the card, so the save holds every finding
 * of that card for the quick-answer test (when in doubt, a finding waits).
 */
export function safetyClaimFindingsFromReceipt(signed: string | string[] | undefined, findings: number):
  Set<number> | undefined {
  if (signed === undefined) return undefined;
  const entries = Array.isArray(signed) ? signed : [signed];
  const places = new Set<number>();
  for (const entry of entries) {
    if (!/^[1-9]$/u.test(entry) || Number(entry) > findings) return undefined;
    places.add(Number(entry) - 1);
  }
  return places;
}

/**
 * Whether the save already holds a finding apart by what the card itself shows (owner answers 170 and 173): a YouTube
 * video among its sources, community_checked, or a comment audit among the bases its receipt signed.
 */
export function heldByCardFields(
  finding: Pick<FindingsCard["findings"][number], "sources" | "tags">,
  bases: readonly VerifiedBasis[] = [],
): boolean {
  return finding.sources.some(isYouTubeVideoId) || finding.tags.includes("community_checked") ||
    bases.includes("comment_audit");
}

/** The sentence a paid-private answer's offer ends with, as the owner worded it (139c): the save waits for a yes. */
export const FINDINGS_SAVE_OFFER =
  "If you want them saved to AskRigor's findings library for review, say yes; nothing is saved otherwise.";

/**
 * This research's map as the answer names it (owner answer 143a, 2026-10-21, in the words of question 143): the
 * RESEARCH_FRONTIER proposal of its searches, the studies they found and the leads left open, never the chat.
 */
export const RESEARCH_MAP = "this research's map (the searches, the studies found and the leads left open, never " +
  "this chat)";

/**
 * The offer's sentence when it also asks to file this research's map (owner answer 143a: "ask on paid private
 * accounts, in the same sentence as the save offer, so one yes saves the findings card and files the map").
 */
export const FINDINGS_AND_MAP_SAVE_OFFER = "If you want them saved to AskRigor's findings library for review, and " +
  `${RESEARCH_MAP} filed to AskRigor's shared research repository for review, say yes; nothing is saved or filed ` +
  "otherwise.";

/**
 * The sentence after a paid-private answer's offer, with or without the map, before the user's yes (owner answers 159,
 * 1b and 7, and 160b, 2026-10-22): what the owner accepts from saved findings may be published, as the free
 * contributor notice says.
 */
export const FINDINGS_ATLAS_SENTENCE = "Saved findings that AskRigor's owner accepts may be published in AskRigor's " +
  "public Atlas, written without you.";

/**
 * Work a quick answer cannot do, which finalize_research derives for each finding of a checked card from that call's
 * receipts and declarations (owner answer 139c, 2026-10-20): a source audited in full text, a video whose comments
 * were read, a sentence that is a checked absence claim, or a correction the research itself found; and, owner answer
 * 254a (5 November 2026), forum threads AskRigor's own reader read for the finding's forum signal, shown by their
 * forum_thread_read receipts, the same as studies AskRigor read. It shows depth, not that a finding is better;
 * why_not_usual stays the model's, for the owner's review.
 */
export const VERIFIED_BASES = [
  "full_text_audit", "comment_audit", "bounded_absence", "research_correction", "forum_read", "zero_record_search",
] as const;
export type VerifiedBasis = typeof VERIFIED_BASES[number];

/** What the bases of a card's findings rest on, counted once each across the card. */
export interface VerifiedWork {
  /** Studies audited in full text, each paper once whichever of its identifiers a finding cites. */
  studies: number;
  /** Videos whose comments were read. */
  videos: number;
  /** Absence claims a finding's sentence states. */
  absences: number;
  /** Corrections the research found that a finding's sentence states. */
  corrections: number;
  /** Forum threads AskRigor's reader read for a finding's forum signal, each once (owner answer 254a). */
  threads?: number;
}

/** The work, in the words the answer shows: "full-text audits of 2 studies and audited comments on 3 videos". */
export function verifiedWorkPhrase(work: VerifiedWork): string {
  const parts = verifiedWorkParts(work);
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** A count in words: `one` for one, otherwise `many` with the count in place of "#". */
export const countedPhrase = (count: number, one: string, many: string): string =>
  count === 1 ? one : many.replace("#", String(count));

/**
 * The work's parts, in the order verifiedWorkPhrase joins them: the studies' audits, the videos' comments, the checks of
 * what the evidence does not show, the corrections and the forum threads. Owner answer 416a's closing comparison puts the
 * studies read without an audit after the first (closing-comparison.ts).
 */
export function verifiedWorkParts(work: VerifiedWork): string[] {
  const counted = countedPhrase;
  return [
    ...(work.studies === 0 ? [] : [counted(work.studies, "a full-text audit of 1 study", "full-text audits of # studies")]),
    ...(work.videos === 0 ? [] : [counted(work.videos, "audited comments on 1 video", "audited comments on # videos")]),
    ...(work.absences === 0 ? [] : [counted(work.absences, "a check of what the evidence does not show",
      "# checks of what the evidence does not show")]),
    ...(work.corrections === 0 ? [] : [counted(work.corrections, "a correction the research made to an earlier statement",
      "# corrections the research made to earlier statements")]),
    ...((work.threads ?? 0) === 0 ? [] : [counted(work.threads!, "1 forum thread read in full",
      "# forum threads read in full")])
  ];
}

/**
 * The caveat a paid-private answer carries when a finding of its checked card rests on work a quick answer cannot do,
 * naming that work with the server's counts (the owner's example, 139c: "These findings rest on full-text audits of 2
 * studies and audited comments on 3 videos, work a quick answer does not do. If you want them saved ..."), and ending
 * with the sentence on the public Atlas (FINDINGS_ATLAS_SENTENCE).
 */
export function findingsSaveOffer(work: VerifiedWork): string {
  return `These findings rest on ${verifiedWorkPhrase(work)}, work a quick answer does not do. ${FINDINGS_SAVE_OFFER} ` +
    FINDINGS_ATLAS_SENTENCE;
}

/** The same caveat when its offer sentence also asks to file this research's map (owner answer 143a). */
export function findingsAndMapSaveOffer(work: VerifiedWork): string {
  return `These findings rest on ${verifiedWorkPhrase(work)}, work a quick answer does not do. ` +
    `${FINDINGS_AND_MAP_SAVE_OFFER} ${FINDINGS_ATLAS_SENTENCE}`;
}

const NONPUBLICATION_WORDS = {
  joined_existing: "this save joined an existing card; no new publication; visibility not confirmed",
  supervisor_review_required: "not published at this save (awaiting supervisor review)",
  notice_not_current: "not published at this save (publication notice not covered)",
  not_free_contributor: "not published at this save (not in free contributor mode)",
  set_aside: "not published at this save (card set aside)",
  not_public: "not published at this save (card not declared public)",
  youtube_comments: "left out of publication (drawn from YouTube comments)",
  rejected: "left out of publication (rejected)",
  not_publishable: "left out of publication (stored finding not publishable)",
} as const;
export type SavedNonpublicationReason = keyof typeof NONPUBLICATION_WORDS;
export type SavedFindingStatus = "omitted" | {
  review: "unknown" | "unchecked" | "checked" | "rejected";
} & ({ visibility: "unknown" | "hidden" | "waiting_for_reading" } | { visibility: "public"; url: string; kept: boolean }
  | { visibility: "not_published"; reason: SavedNonpublicationReason });

/** The card id confirms a save. Only a public page read confirms a link, independently of review. */
export function findingsSavedLine(cardId: string, statuses: readonly (SavedFindingStatus | undefined)[] = [undefined]): string {
  const details = statuses.map((item) => {
    if (item === "omitted") return "omitted";
    const visibility = item?.visibility === "public"
      ? `public at ${item.url}${item.kept ? " (omitted from Atlas lists)" : ""}`
      : item?.visibility === "not_published" ? NONPUBLICATION_WORDS[item.reason]
      : item?.visibility === "waiting_for_reading" ? "waiting for its privacy reading (will show if it passes)"
      : item?.visibility === "hidden" ? "not shown on a public page" : "visibility not confirmed";
    const review = item?.review === "unchecked" ? "not yet checked by AskRigor's reviewers"
      : item?.review === "checked" ? "checked by AskRigor's reviewers"
      : item?.review === "rejected" ? "rejected by AskRigor's reviewers" : "review status not confirmed";
    return `${visibility}, ${review}.`;
  });
  const prefix = `Saved to AskRigor's findings library as ${cardId}.`;
  if (details.length === 0) return prefix;
  if (details.every((detail) => detail === details[0])) {
    const label = details.length === 1 ? "The finding" : details.length === 2 ? "Both findings" : `All ${details.length} findings`;
    const detail = details.length === 1 ? details[0] : details[0]!.replace("its privacy reading (will show if it passes)", "their privacy readings (will show if they pass)")
      .replace("stored finding not publishable", "stored findings not publishable");
    return `${prefix} ${label}${detail === "omitted" ?
      (details.length === 1 ? " was" : " were") + " left out of this saved card." : " — " + detail}`;
  }
  return `${prefix} ${details.map((detail, index) => detail === "omitted" ?
    `Finding ${index + 1} was left out of this saved card.` : `Finding ${index + 1} — ${detail}`).join(" ")}`;
}

/** A map can be filed with or without a confirmed card save (owner answer 143a). */
export function researchMapSavedLine(cardId: string | undefined, statuses?: readonly (SavedFindingStatus | undefined)[]): string {
  const map = `${RESEARCH_MAP} was filed to AskRigor's shared research repository for review.`;
  return (cardId === undefined ? "" : `${findingsSavedLine(cardId, statuses)} `) + map.charAt(0).toUpperCase() + map.slice(1);
}

/**
 * A finding's bases as the finalization receipt signs them: the basis names joined by "." in VERIFIED_BASES order, or
 * "none". The receipt's list holds one per finding, in the card's order.
 */
export function signedFindingBases(bases: readonly VerifiedBasis[]): string {
  return bases.length === 0 ? "none" : VERIFIED_BASES.filter((basis) => bases.includes(basis)).join(".");
}

/** The bases a receipt signed for each of a card's findings, or undefined when it signed none or a different card. */
export function findingBasesFromReceipt(
  signed: string | string[] | undefined,
  findings: number
): VerifiedBasis[][] | undefined {
  if (!Array.isArray(signed) || signed.length !== findings) return undefined;
  const bases: VerifiedBasis[][] = [];
  for (const entry of signed) {
    const names = entry === "none" ? [] : entry.split(".");
    if (!names.every((name): name is VerifiedBasis => (VERIFIED_BASES as readonly string[]).includes(name)) ||
      new Set(names).size !== names.length) {
      return undefined;
    }
    bases.push(names);
  }
  return bases;
}

/**
 * JSON with each object's keys sorted and no spacing, so one card has one text
 * and one digest however its fields were ordered.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => item === undefined ? "null" : canonicalJson(item)).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).filter((key) => record[key] !== undefined).sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** The digest finalize_research signs into its receipt: sha256 of the card's canonical JSON. */
export function findingsCardDigest(card: FindingsCard): string {
  return createHash("sha256").update(canonicalJson(card), "utf8").digest("hex");
}

const INVISIBLE_CHARACTERS = /[­͏؜᠎​-‏‪-‮⁠⁦-⁩﻿]/gu;

/**
 * A card text as the library compares it: Unicode compatibility form, invisible characters, spacing and case set
 * aside. The duplicate key below and the Atlas's wording key (findings/acceptance-checks.ts) both read texts this way.
 */
export function normalizedFindingsText(text: string): string {
  return text.normalize("NFKC").replace(INVISIBLE_CHARACTERS, "").replace(/\s+/gu, " ").trim().toLowerCase();
}

/**
 * The library's duplicate key: the question and the claims, with Unicode
 * form, invisible characters, spacing, case and the claims' order set aside.
 */
export function findingsCardFingerprint(card: { question: string; findings: ReadonlyArray<{ claim: string }> }): string {
  const claims = card.findings.map(({ claim }) => normalizedFindingsText(claim)).sort();
  return createHash("sha256")
    .update(JSON.stringify(["askrigor-findings-v1", normalizedFindingsText(card.question), claims]), "utf8")
    .digest("hex");
}

export type FindingsPrivacyReason = PrivacyScreenReasonCode | "not_a_source_identifier" | "record_video_link";

/**
 * What a privacy problem is, as the final check's card problems name it (research-finalization-gate.ts) and the research
 * dossier's problems explain it (dossier.ts).
 */
export const FINDINGS_PRIVACY_PROBLEMS: Readonly<Record<FindingsPrivacyReason, string>> = {
  secret_like_data: "something shaped like a key or token",
  direct_identifier: "contact details, an address or a number shaped like a phone number",
  personal_narrative: "a first-person health story, or a personal age or date",
  raw_conversation: "lines of a chat transcript",
  unsafe_url: "a link to a page other than a study's or a video's",
  quoted_material: "a long quotation",
  control_or_markup: "markup, a link to a page other than a study's or a video's, or a line break",
  prompt_injection_like_text: "wording that reads like instructions to a tool",
  record_video_link: "a YouTube link in a record citation",
  not_a_source_identifier: "something other than a DOI, PMID, PMCID, NCT id or YouTube video id"
};

export interface FindingsPrivacyProblem {
  field: string;
  reasonCode: FindingsPrivacyReason;
}

/**
 * The lesson queue's deterministic privacy screen over each text field of a
 * card, with no model call. The screen was written for lessons, so a
 * findings field first has the forms a study summary legitimately carries
 * set aside; each is exact and structural: study and video references (DOI,
 * PMID, PMCID and NCT forms, and links to their pages), numbers shaped like
 * statistics (a decimal with at most three digits on each side, a year range),
 * apostrophes inside words, and quotation marks around the whole field. The
 * screen's other rules stand as they are, including its English-only reading
 * of first-person health words and street addresses: a numeral or abbreviation
 * can trip them (Roman numeral I or ME near a medical word), and then the
 * field is reworded. Sources are checked as identifiers, not as text.
 */
export function screenFindingsCard(card: FindingsCard): FindingsPrivacyProblem[] {
  const problems: FindingsPrivacyProblem[] = [];
  for (const [field, value] of cardTexts(card)) {
    const reasonCode = field.includes(".record_citations[") && recordTextNamesYouTube(value)
      ? "record_video_link" : screenFindingsText(value, field);
    if (reasonCode !== undefined) problems.push({ field, reasonCode });
  }
  card.findings.forEach(({ sources }, index) => {
    sources.forEach((source, at) => {
      if (!isSourceIdentifier(source)) {
        problems.push({ field: `findings[${index}].sources[${at}]`, reasonCode: "not_a_source_identifier" });
      }
    });
  });
  return problems;
}

/**
 * One findings text through the screen above: wrapping quotation marks and the forms a study summary carries set
 * aside, then the lesson queue's screen; the first rule the text breaks, or undefined. The Atlas's checks on the texts
 * the owner accepts (findings/acceptance-checks.ts) use the same screen.
 */
export function screenFindingsText(value: string, field = ""): PrivacyScreenReasonCode | undefined {
  // A record can reach an accepted page without an intervening public preview.
  if (/(?:^|\.)record_citations\[/u.test(field) && contactDetailKinds(value).length > 0) return "direct_identifier";
  return screenPrivateText(withoutStudyForms(withoutWrappingQuotes(value)));
}

/**
 * The model name the app reports is a short label: letters and digits of any
 * script, spaces and . _ : ( ) / + -, with no link and nothing shaped like a
 * key. Dated model names look like phone numbers to the text screen, so it
 * is checked by its form instead.
 */
export function isSafeReportedModel(value: string): boolean {
  return /^[\p{L}\p{N}][\p{L}\p{N} ._:()/+-]{0,79}$/u.test(value) && !value.includes("://") &&
    !containsSecretLikeData(value);
}

/**
 * A finding as the library stores it: its YouTube videos counted, not named. Its YouTube-comments declaration (owner
 * answer 219b) decided only whether it was held apart, which the finalization receipt signed, so it is not stored.
 */
export type StoredFinding = Omit<FindingsCard["findings"][number],
  "sources" | "draws_on_youtube_comments" | "backing" | "forum_signal" | "named_videos" | "record_citations"> & {
  record_citations?: CheckedAtlasRecordCitation[];
  sources: string[];
  /**
   * Owner answer 307b: the YouTube videos the person named that this finding is about, each as its watch page
   * (NAMED_VIDEO_LINK): those the final check's receipt signed as tied to the person, for an account whose consent
   * covers them. Nothing from YouTube's API is stored with a link.
   */
  named_videos?: string[];
  /**
   * A finding's declaration of whether it draws on YouTube comments, which a card saved after #398 and before its record
   * named them may still hold (the review of #417, finding 6); a save today stores none. True reads as drawn from them.
   */
  draws_on_youtube_comments?: boolean;
  /** Videos whose audited comments back this finding; their IDs are not stored. */
  youtube_videos?: number;
  /** The work a quick answer cannot do that this finding rests on, as the finalization receipt signed it. */
  verified_bases?: VerifiedBasis[];
  /**
   * Owner answer 252a: the card's backing lines as the receipt signed their lookups, with only the quotes found word for
   * word in a full text AskRigor fetched itself or a PubMed abstract (research-behind.ts).
   */
  backing?: StoredBacking[];
  /** Owner answer 252a: how each source was read, as the receipt signed it. */
  source_reading?: SourceReadingEntry[];
  funding_flag?: NonNullable<AtlasPublishedFinding["funding_flag"]>;
  /**
   * Owner answer 252a: what people report in the forum threads read for this research, as the card declared it, with the
   * communities and how many threads were read in place of the threads' links (research-behind.ts).
   */
  forum_signal?: StoredForumSignal;
};

/** A card as the library stores it. */
export type StoredFindingsCard = Omit<FindingsCard, "findings"> & {
  findings: StoredFinding[];
  /** Exact Atlas relationships checked in the final call, never automatic canonical links. */
  atlas_basis?: AtlasBasis[];
};
export function atlasBasisFromReceipt(value: string | string[] | undefined): AtlasBasis[] {
  const rows = value === undefined ? [] : Array.isArray(value) ? value : [value];
  return rows.flatMap((row) => {
    const [number, relation] = row.split(":");
    const parsed = atlasBasisSchema.safeParse({ number, relation });
    return parsed.success ? [parsed.data] : [];
  });
}

const YOUTUBE_PAGE =
  "https?://(?:(?:www\\.|m\\.)?youtube\\.com/watch\\?v=[A-Za-z0-9_-]{11}(?:&t=\\d{1,6}s?)?" +
  "|youtu\\.be/[A-Za-z0-9_-]{11}(?:\\?t=\\d{1,6}s?)?)";
const YOUTUBE_LINK = new RegExp(`\\[([^[\\]\\n]{0,500})\\]\\(${YOUTUBE_PAGE}\\)`, "gu");
const YOUTUBE_URL = new RegExp(YOUTUBE_PAGE, "gu");
// Any mention of YouTube's hosts, as the Atlas's own guards read one.
const YOUTUBE_REFERENCE = /(?:youtube(?:-nocookie)?\.com|youtu\.be)/iu;

/** A card text as the library stores it: a link to a YouTube video keeps its text, a bare one reads "(YouTube video)". */
export function withoutYouTubeLinks(value: string): string {
  return value.replace(YOUTUBE_LINK, "$1 (YouTube video)").replace(YOUTUBE_URL, "(YouTube video)");
}

/**
 * Whether a text names a YouTube host at all: a paper's quote that does is never stored (owner answers 170 and 252a).
 * The text is read as a reader sees it, without its format characters, as the Atlas pages read it (the review of #422,
 * fourth round).
 */
export function holdsYouTubeReference(value: string): boolean {
  return YOUTUBE_REFERENCE.test(withoutFormatCharacters(value));
}

/**
 * The card without YouTube video IDs or links, which AskRigor does not store
 * while its YouTube API compliance review is open: a link keeps its text. The
 * gate still checked the videos; the saved record keeps the digest it signed.
 * A finding drawn from YouTube comments (a YouTube video among its sources, or
 * community_checked, or, given as drawnFromComments, a comment audit among the bases the receipt signed for it or a
 * place the receipt signed as held: declared as drawing on comments, undeclared after comments were read, or read so
 * by the meaning judge; owner answer 219b) is left out whole: the owner told YouTube on 29 Aug 2026
 * that AskRigor stores no YouTube-derived records until YouTube clarifies
 * (owner answer 170, 24 Oct); since owner answer 173 (25 Oct) each finding left
 * out is held apart from the card, for the owner's review. `kept`
 * gives the original index of each finding kept, and `findingsLeftOut` how many
 * were left out; a card left with no finding is not saved as a card, and its
 * findings are held with its question and topic.
 */
export function withoutYouTubeData(card: FindingsCard, drawnFromComments: ReadonlySet<number> = new Set(),
  options: {
    threadLinks?: boolean;
    /** The subreddits the final check's receipt signed for the card's Reddit threads (threadCommunitiesFromReceipt). */
    threadCommunities?: ReadonlyMap<number, ReadonlyMap<number, string>>;
    /** The forum pages whose links the final check's receipt signed as read (threadLinksFromReceipt). */
    threadLinksRead?: ReadonlyMap<number, ReadonlySet<number>>;
    /**
     * Owner answer 307b: the videos the final check's receipt signed as named by the person (namedVideosFromReceipt),
     * given only for an account whose consent covers a video's link. Without it no finding keeps a named video.
     */
    namedVideos?: ReadonlyMap<number, ReadonlySet<string>>;
  } = {}): {
  card: StoredFindingsCard; omitted: boolean; kept: number[]; findingsLeftOut: number
} {
  let omitted = false;
  const text = (value: string): string => {
    const stored = value.replace(YOUTUBE_LINK, "$1 (YouTube video)").replace(YOUTUBE_URL, "(YouTube video)");
    if (stored !== value) omitted = true;
    return stored;
  };
  const kept = card.findings.flatMap((finding, index) =>
    heldByCardFields(finding) || drawnFromComments.has(index) ? [] : [index]);
  const findings = kept.map((index): StoredFinding => {
    // The backing lines are stored as the receipt signed their lookups, which the save adds (owner answer 252a).
    const { sources, draws_on_youtube_comments: _declared, backing: _backing, forum_signal: signal,
      named_videos: links, record_citations: _records, ...finding } = card.findings[index]!;
    const videos = sources.filter(isYouTubeVideoId).length;
    if (videos > 0) omitted = true;
    // Owner answer 307b: a named video is kept as its watch page, and only when the receipt signed it for this finding.
    const signedVideos = options.namedVideos?.get(index);
    const named = signedVideos === undefined ? [] : [...new Set((links ?? []).flatMap((link) => {
      const id = namedVideoIdOf(link);
      return id !== undefined && signedVideos.has(id) ? [id] : [];
    }))].map(namedVideoLink);
    // Owner answer 252a: stored with its communities and how many threads were read, and, owner answer 253a, the
    // threads' links when the saving account's notice covers them; a thread link to YouTube is never a forum thread (the
    // final check refuses one), and a signal left with no thread is not kept. Each thread is rebuilt from its verified
    // parts, a Reddit post's community from its signed subreddit (the review of 5 November, findings 1 and 2).
    const subreddits = options.threadCommunities?.get(index);
    const linksRead = options.threadLinksRead?.get(index);
    const stored = signal === undefined ? undefined
      : storedForumSignalOf(signal, text, options.threadLinks === true, (place) => subreddits?.get(place),
        (place) => linksRead?.has(place) === true);
    return {
      ...finding,
      claim: text(finding.claim),
      applies_to: text(finding.applies_to),
      answer_quote: text(finding.answer_quote),
      why_not_usual: text(finding.why_not_usual),
      what_would_change_it: text(finding.what_would_change_it),
      // Atlas phase 3: the new texts are treated as every other card text; a field the card leaves out stays out.
      ...(finding.subject === undefined ? {} : { subject: text(finding.subject) }),
      ...(finding.numbers === undefined ? {} : {
        numbers: finding.numbers.map(({ source, ...entry }) => ({
          ...entry,
          outcome: text(entry.outcome),
          option: text(entry.option),
          comparator: text(entry.comparator),
          follow_up: text(entry.follow_up),
          ...(source === undefined || isYouTubeVideoId(source) ? {} : { source })
        }))
      }),
      ...(finding.searches === undefined ? {} : {
        searches: finding.searches.map((search) => ({ ...search, query: text(search.query) }))
      }),
      sources: sources.filter((source) => !isYouTubeVideoId(source)),
      ...(videos === 0 ? {} : { youtube_videos: videos }),
      // Owner answer 252a: the forum signal's texts are treated as every other card text.
      ...(stored === undefined ? {} : { forum_signal: stored }),
      ...(named.length === 0 ? {} : { named_videos: named })
    };
  });
  const declared = card.public_value;
  return {
    card: {
      ...card,
      question: text(card.question),
      usual_answer: text(card.usual_answer),
      findings,
      ...(declared === undefined ? {} : {
        public_value: {
          ...declared,
          ...(declared.who_else === undefined ? {} : { who_else: text(declared.who_else) }),
          ...(declared.what_it_changes === undefined ? {} : { what_it_changes: text(declared.what_it_changes) })
        }
      }),
      ...(card.topic === undefined ? {} : { topic: { ...card.topic, label: text(card.topic.label) } }),
      open_leads: card.open_leads.map(text)
    },
    omitted,
    kept,
    findingsLeftOut: card.findings.length - kept.length
  };
}

/**
 * A stored card as a card saved today would store it (owner answer 173, 25 Oct): withoutYouTubeData leaves out each
 * finding drawn from YouTube comments, which a stored finding shows by the YouTube videos it counted in place of their
 * IDs, by community_checked, or by a comment audit among the bases its receipt signed; the findings kept keep their
 * signed bases. For a card stored before findings were left out (owner answer 170). `kept` gives the stored index of
 * each finding kept.
 */
export function storedCardWithoutYouTubeFindings(card: StoredFindingsCard): {
  card: StoredFindingsCard; omitted: boolean; kept: number[]; findingsLeftOut: number
} {
  const drawnFromComments = new Set(card.findings.flatMap((finding, index) =>
    (finding.youtube_videos ?? 0) > 0 || (finding.verified_bases ?? []).includes("comment_audit") ||
      finding.draws_on_youtube_comments === true ? [index] : []));
  // withoutYouTubeData reads a checked card: a stored finding's sources hold no video ID, and its tags come with it.
  const checked = {
    ...card,
    findings: card.findings.map(({
      youtube_videos: _videos, verified_bases: _bases, backing: _backing, source_reading: _reading, forum_signal: _signal,
      named_videos: _named, record_citations: _records, funding_flag: _funding, ...finding
    }) => finding),
  } as FindingsCard;
  const stored = withoutYouTubeData(checked, drawnFromComments);
  return {
    ...stored,
    card: {
      ...stored.card,
      findings: stored.card.findings.map((finding, index) => {
        // The finding as stored keeps its signed bases, its research behind it (owner answer 252a) and the videos the
        // person named (owner answer 307b), which its own save stored as the receipt signed them.
        const { verified_bases: bases, backing, source_reading: reading, forum_signal: signal, named_videos: named,
          record_citations: records, funding_flag: funding } = card.findings[stored.kept[index]!]!;
        return {
          ...finding,
          ...(bases === undefined ? {} : { verified_bases: [...bases] }),
          ...(records === undefined ? {} : { record_citations: structuredClone(records) }),
          ...(backing === undefined ? {} : { backing: backing.map((line) => ({ ...line })) }),
          ...(reading === undefined ? {} : { source_reading: reading.map((entry) => ({ ...entry })) }),
          ...(funding === undefined ? {} : { funding_flag: funding }),
          ...(signal === undefined ? {} : { forum_signal: structuredClone(signal) }),
          ...((named ?? []).some((link) => NAMED_VIDEO_LINK.test(link))
            ? { named_videos: named!.filter((link) => NAMED_VIDEO_LINK.test(link)) } : {}),
        };
      }),
    },
  };
}

/**
 * A finding left out of a stored card as the held YouTube findings keep it (owner answer 173): its claim, certainty,
 * whom it applies to, why the usual answer misses it and what would change it, its kind, subject and direction when the
 * card declared them, and its tags and verified bases. Never its sources, which are YouTube video IDs, its answer quote,
 * or any link: a link keeps its text, a link to a YouTube video reads "(YouTube video)", any other bare link "(link)",
 * and each of the card's video IDs "(video)". Each text stays within its field's length.
 */
export function heldYouTubeFindingOf(
  finding: Pick<StoredFinding, "claim" | "certainty" | "applies_to" | "why_not_usual" | "what_would_change_it" |
    "kind" | "subject" | "direction" | "tags">,
  findingNumber: number,
  bases: readonly VerifiedBasis[],
  videoIds: readonly string[] = [],
): HeldYouTubeFindingContent {
  const text = (value: string) => heldText(value, videoIds);
  return {
    findingNumber,
    claim: text(finding.claim),
    certainty: finding.certainty,
    appliesTo: text(finding.applies_to),
    whyNotUsual: text(finding.why_not_usual),
    whatWouldChangeIt: text(finding.what_would_change_it),
    ...(finding.kind === undefined ? {} : { kind: finding.kind }),
    ...(finding.subject === undefined ? {} : { subject: text(finding.subject) }),
    ...(finding.direction === undefined ? {} : { direction: finding.direction }),
    tags: FINDING_TAGS.filter((tag) => finding.tags.includes(tag)),
    verifiedBases: VERIFIED_BASES.filter((basis) => bases.includes(basis)),
  };
}

/**
 * What the held YouTube findings keep of a card whose findings all rest on YouTube comments, which is not saved as a
 * card (owner answer 173): its own general wording of the research question and its topic, when it declared one, with
 * no link or video ID, as for its findings' texts.
 */
export function heldYouTubeCardTextsOf(
  card: Pick<FindingsCard, "question" | "topic">,
  videoIds: readonly string[] = [],
): { question: string; topic?: { key: string; label: string } } {
  return {
    question: heldText(card.question, videoIds),
    ...(card.topic === undefined ? {} : { topic: { key: card.topic.key, label: heldText(card.topic.label, videoIds) } }),
  };
}

/** A text with no link and none of the given video IDs; never longer than it was, and never empty. */
function heldText(value: string, videoIds: readonly string[]): string {
  let held = value
    .replace(YOUTUBE_LINK, "$1 (YouTube video)")
    .replace(MARKDOWN_LINK, "$1")
    .replace(YOUTUBE_URL, "(YouTube video)")
    // A sentence's last mark after a bare link stays, as the privacy screen reads it.
    .replace(BARE_URL, (url) => `(link)${url.slice(url.replace(/[.,;:!?]+$/u, "").length)}`);
  for (const id of videoIds) {
    if (!YOUTUBE_VIDEO_ID.test(id)) continue;
    // An ID is 11 of A-Z, a-z, 0-9, _ and -, none of them special in a pattern outside a class.
    held = held.replace(new RegExp(`(?<![A-Za-z0-9_-])${id}(?![A-Za-z0-9_-])`, "gu"), "(video)");
  }
  return held.trim() === "" ? "(link)" : held;
}

/** A YouTube video ID, as a card's source: 11 URL-safe characters that are not a study identifier. */
export function isYouTubeVideoId(value: string): boolean {
  return YOUTUBE_VIDEO_ID.test(value) && !STUDY_IDENTIFIER.test(value);
}

/** A DOI, PMID, PMCID or NCT id (any case, with or without its usual prefix), or a YouTube video id. */
export function isSourceIdentifier(value: string): boolean {
  return STUDY_IDENTIFIER.test(value) || YOUTUBE_VIDEO_ID.test(value);
}

const STUDY_IDENTIFIER = new RegExp(
  "^(?:(?:https?://(?:dx\\.)?doi\\.org/|doi:\\s*)?10\\.\\d{4,9}/\\S+" +
    "|(?:pmid:?\\s*)?\\d{1,9}" +
    "|(?:pmcid:?\\s*)?pmc\\d{1,9}" +
    "|nct\\d{8})$",
  "iu"
);
const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;

/** A topic key as the privacy screen reads it: its own module (topic-key.ts), so the Atlas's reading shares it. */
export { topicKeyText };

// A fully labelled, hyphenated book identifier is not a telephone number. Only exempt the
// identifier field, in the same grouping as the Atlas contact check, with a valid check digit.
function labelledIsbn(value: string): boolean {
  const parts = /^ISBN (?:(97[89])-)?(\d+-\d+-\d+)-([\dX])$/u.exec(value);
  if (parts === null) return false;
  const [, prefix, grouped, check] = parts;
  const body = grouped!.replaceAll("-", "");
  // Both ISBN forms have the same nine digits between the optional prefix and check digit.
  if (body.length !== 9) return false;
  if (prefix !== undefined) {
    if (check === "X") return false;
    const digits = prefix + body + check;
    return [...digits].reduce((sum, d, i) => sum + Number(d) * (i % 2 === 0 ? 1 : 3), 0) % 10 === 0;
  }
  const sum = [...body].reduce((total, d, i) => total + Number(d) * (i + 1), 0);
  return sum % 11 === (check === "X" ? 10 : Number(check));
}

export function recordTextsForScreen(record: AtlasRecordCitation, prefix: string): Array<[string, string]> {
  return atlasRecordCitationTexts(record.kind === "book" && labelledIsbn(record.identifier)
    ? { ...record, identifier: "ISBN" } : record, prefix);
}

function cardTexts(card: FindingsCard): Array<[string, string]> {
  // The public-value declaration's words are stored with a saved card (owner answer 156a), so they are screened too,
  // whatever its scope; so are the Atlas fields' words (phase 3): the subject, each figure's labels, each search's
  // query, and the topic's label and key (the key read as words).
  const declared = card.public_value;
  return [
    ["question", card.question],
    ["usual_answer", card.usual_answer],
    ...card.findings.flatMap((finding, index): Array<[string, string]> => [
      [`findings[${index}].claim`, finding.claim],
      [`findings[${index}].applies_to`, finding.applies_to],
      [`findings[${index}].answer_quote`, finding.answer_quote],
      [`findings[${index}].why_not_usual`, finding.why_not_usual],
      [`findings[${index}].what_would_change_it`, finding.what_would_change_it],
      ...(finding.subject === undefined ? [] : [[`findings[${index}].subject`, finding.subject] as [string, string]]),
      ...(finding.numbers ?? []).flatMap((entry, at): Array<[string, string]> => [
        [`findings[${index}].numbers[${at}].outcome`, entry.outcome],
        [`findings[${index}].numbers[${at}].option`, entry.option],
        [`findings[${index}].numbers[${at}].comparator`, entry.comparator],
        [`findings[${index}].numbers[${at}].follow_up`, entry.follow_up]
      ]),
      // A search's query as the screen reads a search query, with its PubMed record numbers set aside.
      ...(finding.searches ?? []).map((search, at): [string, string] =>
        [`findings[${index}].searches[${at}].query`, withoutPubMedRecordNumbers(search.query)]),
      // Owner answer 252a: the AI's own words about the research behind a finding are screened as every card text. A
      // paper's quotes are not: one that fails the screen is left out at the save, never refusing the card.
      ...(finding.backing ?? []).map((line, at): [string, string] => [`findings[${index}].backing[${at}].against`, line.against]),
      ...(finding.record_citations ?? []).flatMap((record, at) =>
        recordTextsForScreen(record, `findings[${index}].record_citations[${at}]`)),
      ...(finding.forum_signal?.mechanism === undefined ? []
        : [[`findings[${index}].forum_signal.mechanism`, finding.forum_signal.mechanism] as [string, string]]),
      ...(finding.forum_signal?.studies_measured === undefined ? []
        : [[`findings[${index}].forum_signal.studies_measured`, finding.forum_signal.studies_measured] as [string, string]])
    ]),
    ...(declared?.who_else === undefined ? [] : [["public_value.who_else", declared.who_else] as [string, string]]),
    ...(declared?.what_it_changes === undefined ? []
      : [["public_value.what_it_changes", declared.what_it_changes] as [string, string]]),
    ...(card.topic === undefined ? [] : [
      ["topic.label", card.topic.label] as [string, string],
      ["topic.key", topicKeyText(card.topic.key)] as [string, string],
    ]),
    ...card.open_leads.map((lead, index): [string, string] => [`open_leads[${index}]`, lead])
  ];
}

// A link's destination may hold one level of parentheses, as many DOIs do.
const MARKDOWN_LINK = /\[([^[\]\n]{0,500})\]\(((?:[^\s()[\]]|\([^\s()[\]]{0,200}\)){1,2048})\)/gu;
const BARE_URL = /https?:\/\/(?:[^\s<>()[\]{}]|\([^\s<>()[\]{}]{0,200}\)){1,2048}/gu;
// A decimal on its own, not one link of a dotted chain such as 01.23.45.67.
const DECIMAL = /(?<![\d.])\d{1,3}\.\d{1,3}(?!\d|\.\d)/gu;
const YEAR_RANGE = /(?<!\d)(?:1[89]|20)\d{2} ?- ?(?:1[89]|20)\d{2}(?!\d)/gu;
const APOSTROPHE_IN_WORD = /(?<=\p{L})['’](?=\p{L})/gu;
const WRAPPING_QUOTE = /["'\p{Pi}\p{Pf}]/u;
const PLACEHOLDER = "SOURCE";
// A PubMed record number in a search query: one to nine digits written straight before the bracketed field tag that
// names a record, [uid] or [pmid] in any case, and continuing no other number (no digit before it, through the spaces,
// dots, brackets and dashes a phone number runs through).
const PUBMED_RECORD_NUMBER = /(?<!\d[ .()-]*)\d{1,9}\[(?:uid|pmid)\]/giu;

/**
 * A search query as the privacy screen reads it, in search queries only: each PubMed record number becomes "SOURCE",
 * as "PMID 40123456" does in any text, so a search for records by their numbers ("40123456[uid]") is not read as a
 * phone number, while "555 123 4567[uid]", a longer run and a number before another field's tag still are (review
 * finding 11). Exact and structural.
 */
export function withoutPubMedRecordNumbers(query: string): string {
  return query.replace(PUBMED_RECORD_NUMBER, PLACEHOLDER);
}

/**
 * A text with the forms a study summary legitimately carries set aside for the privacy screen: links to a study's or
 * a video's own page keep their text, a bare study link becomes "SOURCE", and so does a DOI, a PMID or PMCID and an NCT
 * number in its exact shape (research-identifiers.ts; not one whose number the text goes on with), a year range
 * "YEARS", a statistic-shaped decimal "N", and an apostrophe inside a word goes. Each rule is exact and structural.
 * Other trial registries' numbers are set aside by the research dossier's screen only: a card's texts are public.
 */
export function withoutStudyForms(text: string): string {
  return withoutSourceIdentifiers(text
    .replace(MARKDOWN_LINK, (link, label: string, target: string) => isStudyLink(target) ? label : link)
    .replace(BARE_URL, (url) => {
      const bare = url.replace(/[.,;:!?]+$/u, "");
      return isStudyLink(bare) ? `${PLACEHOLDER}${url.slice(bare.length)}` : url;
    }), PLACEHOLDER)
    .replace(YEAR_RANGE, "YEARS")
    .replace(DECIMAL, "N")
    .replace(APOSTROPHE_IN_WORD, "");
}

function withoutWrappingQuotes(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && WRAPPING_QUOTE.test(text.charAt(start))) start += 1;
  while (end > start && WRAPPING_QUOTE.test(text.charAt(end - 1))) end -= 1;
  return text.slice(start, end);
}

/** A link to a study's or a video's own page: a DOI, PubMed, PubMed Central, Europe PMC, a trial record or YouTube. */
function isStudyLink(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username !== "" || url.password !== "" ||
    url.port !== "" || url.hash !== "") {
    return false;
  }
  const path = url.pathname;
  const noQuery = url.search === "";
  switch (url.hostname.toLowerCase()) {
    case "doi.org":
    case "dx.doi.org":
      return noQuery && /^\/10\.\d{4,9}\/./u.test(path);
    case "pubmed.ncbi.nlm.nih.gov":
      return noQuery && /^\/\d{1,9}\/?$/u.test(path);
    case "www.ncbi.nlm.nih.gov":
      return noQuery && /^\/pmc\/articles\/PMC\d{1,9}\/?$/iu.test(path);
    case "pmc.ncbi.nlm.nih.gov":
      return noQuery && /^\/articles\/PMC\d{1,9}\/?$/iu.test(path);
    case "europepmc.org":
      return noQuery && /^\/(?:article|abstract)\/(?:MED\/\d{1,9}|PMC\/PMC\d{1,9})\/?$/iu.test(path);
    case "clinicaltrials.gov":
    case "www.clinicaltrials.gov":
      return noQuery && /^\/(?:study|ct2\/show)\/NCT\d{8}\/?$/iu.test(path);
    case "youtube.com":
    case "www.youtube.com":
    case "m.youtube.com":
      return path === "/watch" && /^\?v=[A-Za-z0-9_-]{11}(?:&t=\d{1,6}s?)?$/u.test(url.search);
    case "youtu.be":
      return /^\/[A-Za-z0-9_-]{11}$/u.test(path) && /^(?:\?t=\d{1,6}s?)?$/u.test(url.search);
    default:
      return false;
  }
}
