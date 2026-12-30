import { atlasTraditionsContext } from "./traditions-data.js";
import { traditionsPath, traditionSectionOf } from "./traditions-tree.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

import {
  ATLAS_CALLER_READINGS_SENTENCE,
  atlasRecordEvidenceLabel,
  atlasRecordLocatorLabel,
  type CheckedAtlasRecordCitation,
  type AtlasClaimSourceLink,
  type AtlasForumSignalStudies,
  type AtlasLabel,
  type AtlasPublishedRetraction,
  type AtlasQuoteText,
  type AtlasSourceFigures,
  type AtlasSourceReading,
} from "@askrigor/evidence-repository";

import { binaryContrast, binaryGroups, differenceRange, differenceWords, outOf100, zeroInclusiveRangeReason, withoutEndPunctuation } from "../binary-results.js";
import { shownCommunity } from "../forum-thread-links.js";
import type { AtlasAccountFeatures } from "./account-features.js";
import { SOCIETY_AND_HISTORY, SOCIETY_AND_HISTORY_PATH, atlasPlaceOf } from "./health-tree.js";
import { escapeHtml, namedVideoAnchor } from "./page-guard.js";
import {
  ATLAS_FINDINGS_PER_PAGE,
  ATLAS_MAP_NEW_DAYS,
  ATLAS_SEARCH_MAX_PAGE,
  NOT_CHECKED_LABEL,
  SOURCE_SCHEME_WORDS,
  canonicalIdentifier,
  strengthOf,
  type AtlasChallengesModel,
  type AtlasChangeEntry,
  type AtlasChangesModel,
  type AtlasContestedPair,
  type AtlasFindingModel,
  type AtlasFindingParticipationView,
  type AtlasFindingsModel,
  type AtlasHomeModel,
  type AtlasMapFinding,
  type AtlasMapModel,
  type AtlasMapTopic,
  type AtlasOwnerPick,
  type AtlasSearchModel,
  type AtlasSitemapEntry,
  type AtlasTopicModel,
  type AtlasTopicsModel,
  type ShownChallenge,
  type ShownFinding,
  type ShownForumSignal,
  type ShownNumber,
  type ShownQuoteLine,
  type ShownRelated,
  type ShownResearchSource,
  type ShownSearch,
  type ShownSource,
} from "./page-data.js";
import { checkedSourceEnding, checkedSourceGroups, checkedSourceSeparator, PERSON_DISPUTE_LINK, personKeptOutOfSearch, type PersonSegment } from "./person-claims.js";
import { ATLAS_SEARCH_MAX_LENGTH, type AtlasSearchField } from "./search.js";
import { atlasSearchFamily, atlasTopicFamily } from "./topic-families.js";
import { INOSITOL_DOSSIER, type DossierForm, type DossierEvidence } from "./inositol-dossier.js";
import { STRENGTH_RULE, STRONG_CLAIM } from "./strength.js";
import { trackersForTopic } from "./trackers.js";
import { readerSummaryNotices, readerTextNumbers, type AtlasReaderStudy, type AtlasReaderStudyResult, type AtlasReaderText } from "./reader-texts.js";

/**
 * The public Atlas pages' HTML (decision 171, section 4C): plain, semantic, server-rendered pages with no script and no
 * inline style, under a content policy that allows only the same-origin stylesheet. Every text a page shows goes
 * through html``, which escapes it; only markup this module and the Atlas's fixed-text pages (comment-maps-page.ts)
 * write is ever raw. Links to sources are built here from identifiers in canonical form, never taken from a card's text.
 */

// Escaping ------------------------------------------------------------------------------------------------------------

class SafeHtml {
  constructor(readonly value: string) {}
}

type HtmlValue = SafeHtml | string | number | null | undefined | false | readonly HtmlValue[];

// The escaping and the last check live in page-guard.ts, which the forms' checks share.
export { atlasPageProblems, escapeHtml } from "./page-guard.js";

function part(value: HtmlValue): string {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(part).join("");
  if (value === null || value === undefined || value === false) return "";
  return escapeHtml(String(value));
}

/** Markup with every interpolated value escaped, unless it is markup this module made. */
/** The type only: markup is made by html`` alone, never by constructing it elsewhere. */
export type { SafeHtml };

export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): SafeHtml {
  let out = strings[0]!;
  values.forEach((value, index) => {
    out += part(value) + strings[index + 1]!;
  });
  return new SafeHtml(out);
}

const joined = (items: readonly SafeHtml[], separator: string) =>
  new SafeHtml(items.map(({ value }) => value).join(escapeHtml(separator)));

// Words ---------------------------------------------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CERTAINTY_WORDS = { high: "High", moderate: "Moderate", low: "Low", very_low: "Very low" } as const;
/**
 * The fixed word beside a result said in a few words, by how sure it is, as Cochrane's plain-language summaries fix
 * theirs (the Atlas's next design, 1 Dec 2026, section 4): no word when high, "probably" when moderate, "possibly" when
 * low and "unclear" when very low.
 */
const CERTAINTY_CUES = { high: null, moderate: "Probably", low: "Possibly", very_low: "Unclear" } as const;

/** A result's fixed word for how sure, as a label before it; nothing when it is high or has no grade. */
function certaintyCue(certainty: ShownFinding["certainty"]): SafeHtml | "" {
  const word = certainty === null ? null : CERTAINTY_CUES[certainty];
  return word === null || certainty === null ? "" : html`<span class="cue cue-${certainty.replace("_", "-")}">${word}</span> `;
}
const KIND_WORDS = {
  effect: "An effect",
  harm: "A harm",
  overlooked_option: "An option quick answers leave out",
  correction: "A correction of a common claim",
  nothing_found: "Searched for, nothing found",
  tested_vs_sold: "What was tested and what is sold",
} as const;
const DIRECTION_WORDS = {
  benefit: "Benefit",
  harm: "Harm",
  no_effect: "No effect",
  mixed: "Mixed",
  descriptive: "Descriptive, with no effect either way",
} as const;
const BASIS_WORDS = {
  full_text_audit: "a full-text audit of a study",
  bounded_absence: "nothing supporting it was found in the searches shown",
  zero_record_search: "all declared searches returned zero records",
  research_correction: "research correcting a common claim",
  // Owner answer 254a: forum threads AskRigor's own reader read.
  forum_read: "forum threads read in full by AskRigor",
} as const;
const READER_BASIS_WORDS = {
  ...BASIS_WORDS,
  bounded_absence: "the searches shown found no records of what the finding says is missing",
  forum_read: "forum threads read by AskRigor",
} as const;
const DATABASE_WORDS = { pubmed: "PubMed", europepmc: "Europe PMC", ctgov: "ClinicalTrials.gov" } as const;
// Owner answer 252a: how AskRigor read a source, whether its printed figures match its own data, its retraction status,
// where a quote was found, and how studies relate to what people report (HRP FormalAbsenceCannotEraseCommunitySignal's
// four relationships, in plain words).
const READ_WORDS: Readonly<Record<AtlasSourceReading, string>> = {
  full_text_audited: "Full text, with its methods audited by AskRigor",
  search_copy_audited: "Full text, with its methods audited by AskRigor in a copy the AI found, which AskRigor didn’t fetch itself",
  full_text_read: "Full text read; its methods weren’t audited",
  search_copy_read: "Full text read in a copy the AI found, which AskRigor didn’t fetch itself; its methods weren’t audited",
  partial_text: "Part of the full text read; its methods weren’t audited",
  abstract_only: "Abstract only",
  atlas_checked: "Read for an earlier finding checked in the Atlas",
  secondary_only: "Known only through other papers’ accounts of it",
  not_read: "Not read here; its public record only",
};
const FIGURES_WORDS: Readonly<Record<AtlasSourceFigures, string>> = {
  consistent: "Its printed figures match its own data.",
  internally_inconsistent: "Some of its printed figures don’t match its own data.",
};
const RETRACTION_WORDS: Readonly<Partial<Record<AtlasPublishedRetraction, string>>> = {
  retracted: "This paper has been retracted.",
  expression_of_concern: "This paper carries an expression of concern from its journal.",
  corrected_or_updated: "This paper has been corrected or updated since it was published.",
};
const QUOTE_TEXT_WORDS: Readonly<Record<AtlasQuoteText, string>> = {
  full_text: "the full text AskRigor fetched",
  abstract: "its PubMed abstract",
};
const DISAGREEMENT_WORDS: Record<string, string> = {
  dose: "the dose",
  population: "who was studied",
  outcome: "the outcome",
  follow_up: "the follow-up",
  study_quality: "the quality of the studies",
  analysis: "the analysis",
};
const LABEL_WORDS: Record<AtlasLabel, string> = {
  checked: "checked",
  lead: "lead",
  contested: "contested",
  superseded: "superseded",
  withdrawn: "withdrawn",
};
const STATUS_WORDS = {
  unreviewed: NOT_CHECKED_LABEL,
  checked: "Checked by supervisors",
  contested: "Contested",
  lead: "Lead",
  superseded: "Superseded",
} as const;

function statusWords(kind: ShownFinding["status"]["kind"], readerLayout = atlasReaderLayout.getStore() === true): string {
  return readerLayout && kind === "checked" ? "Finding checked" : STATUS_WORDS[kind];
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})/u;

/** A day as "4 Nov 2026", in a time element; an instant is read as its UTC day. */
function day(value: string): SafeHtml {
  const match = DAY.exec(value);
  if (match === null) return html`${value}`;
  const month = MONTHS[Number(match[2]) - 1];
  if (month === undefined) return html`${value}`;
  return html`<time datetime="${match[0]}">${Number(match[3])} ${month} ${match[1]}</time>`;
}

/** A rate as a percentage with at most one decimal. */
export function percent(events: number, total: number): string {
  return `${outOf100(events / total)}%`;
}

export { outOf100 };

const disagreementWords = (disagreement: string | null) =>
  disagreement === null ? "what they found" : DISAGREEMENT_WORDS[disagreement] ?? "how the studies were done";

// Links ---------------------------------------------------------------------------------------------------------------

/** Where a source identifier links, and how it reads: built from the identifier in canonical form only. */
export function sourceLink(identifier: { scheme: string; value: string }): { href: string; text: string } | undefined {
  if (!canonicalIdentifier(identifier)) return undefined;
  switch (identifier.scheme) {
    case "doi":
      return {
        href: `https://doi.org/${identifier.value.split("/").map(encodeURIComponent).join("/")}`,
        text: `${SOURCE_SCHEME_WORDS.doi} ${identifier.value}`,
      };
    case "pmid":
      return { href: `https://pubmed.ncbi.nlm.nih.gov/${identifier.value}/`, text: `${SOURCE_SCHEME_WORDS.pmid} ${identifier.value}` };
    case "pmcid":
      return { href: `https://pmc.ncbi.nlm.nih.gov/articles/${identifier.value}/`, text: `${SOURCE_SCHEME_WORDS.pmcid} ${identifier.value}` };
    case "nct":
      return { href: `https://clinicaltrials.gov/study/${identifier.value}`, text: `${SOURCE_SCHEME_WORDS.nct} ${identifier.value}` };
    default:
      return undefined;
  }
}

export const findingPath = (publicationNumber: string) => `/atlas/findings/${publicationNumber}`;
/** What a finding kept for AskRigor's research says at its top (owner answers 229a and 231a). */
export const KEPT_FOR_RESEARCH_LINE = "Kept for AskRigor’s research: AskRigor draws on this finding when it researches, " +
  "but it isn’t one of the Atlas’s picks, so no list, topic or search on the Atlas shows it.";
export const topicPath = (topicKey: string) => `/atlas/topics/${topicKey}`;
export const MAP_PATH = "/atlas/map";
/** The findings that challenge the usual view (the owner, 6 Nov 2026). */
export const CHALLENGES_PATH = "/atlas/challenges";
export const CHALLENGES_TITLE = "Findings that challenge the usual view";
/**
 * What an unreviewed finding's status says of the quick-answer test: a pass, or a finding shown only because it
 * challenges the usual view, whose stored verdict (headline or fail) means a quick AI answer may already give it.
 */
export const QUICK_ANSWER_MISSES_IT = "A separate AI found that a quick AI answer misses it.";
/**
 * How findings reach the pages, as the home page says it (Codex's re-review of 17 Nov 2026, finding 4, and its third
 * review, finding 2): true whichever way a finding came, and when that isn't recorded, as for findings shown before
 * AskRigor recorded it, or shown again by an earlier image.
 */
export const ATLAS_HOME_ROUTES = "Findings reach these pages in three ways: AskRigor’s owner publishes or shows them, a " +
  "separate AI’s quick-answer test shows them, or they show automatically once they have passed AskRigor’s checks. Not " +
  "every finding records which of these it was, older ones in particular, and a finding’s page says what that test " +
  "found only when the test is recorded for it.";
export const SHOWN_AS_A_CHALLENGE = "A quick AI answer may already give it; it’s shown because it challenges the usual view.";
/** How AskRigor's comment maps work (comment-maps-page.ts); the maps themselves are not shown (owner answer 208b). */
export const COMMENT_MAPS_PATH = "/atlas/comment-maps";
const CANONICAL_ORIGIN = "https://askrigor.com";
const CRISIS_HELPLINE_URL = "https://www.iasp.info/crisis-centres-helplines/";

/** The label on every finding no person has reviewed yet (owner answer 224a, 2 Nov 2026). */
export const AI_LABEL = "Written by an AI, not yet reviewed by a person";

/** The mark on an unreviewed finding whose claim is strong (the owner, 2 Nov 2026: "the more it needs checking"). */
export const NEEDS_CHECKING_LABEL = "A strong claim: it needs checking";
const needsChecking = (finding: ShownFinding) =>
  finding.status.kind === "unreviewed" && strengthOf(finding).total >= STRONG_CLAIM;

/** Whether every finding a page lists is unreviewed, so the page is kept out of search engines (owner answer 224a). */
/**
 * Kept out of search engines (owner answer 224a): every finding unreviewed; or, while Atlas Release B's mark is on, any
 * finding shows an unverified claim about a named person or isn't yet read (design 4.4).
 */
export const unreviewedOnly = (findings: readonly ShownFinding[]) =>
  findings.every(({ status }) => status.kind === "unreviewed") || personKeptOutOfSearch(findings);

function relatedLink(related: ShownRelated): SafeHtml {
  return related.publicationNumber === null ? html`${related.atlasNumber}`
    : html`<a href="${findingPath(related.publicationNumber)}">${related.publicationNumber}</a>`;
}

// The layout ----------------------------------------------------------------------------------------------------------

export const ACCOUNT_PATH = "/atlas/account";
export const RESEARCH_REQUESTS_PATH = "/atlas/research-requests";
// Each HTTP handler supplies its own setting to the shared layout, including error
// pages and pages rendered after an asynchronous read. Direct renders default to off.
export const atlasResearchRequests = new AsyncLocalStorage<boolean>();
// Shared by every HTML response, including errors, private pages and person disputes.
export const atlasReaderLayout = new AsyncLocalStorage<boolean>();
/** The owner's private page (owner-pages.ts): only the signed-in owner can open it, and only the owner is shown a link. */
export const PRIVATE_PAGES_PATH = "/atlas/account/private";

/**
 * Reader state is supplied only while votes and comments are on; its name is untrusted text. `owner` is set only for
 * the signed-in owner, whose pages are never cached, so the link to the private page is never shown to anyone else.
 */
export interface AtlasPageReader {
  signInHref: string;
  viewer: null | { displayName: string | null; owner?: boolean };
  notice?: string | null;
  tenantSignOutHref?: string | null;
}

export interface PageFrame {
  /** The page's own path, for its canonical link; null for a page that answers an error, which has none. */
  path: string | null;
  /**
   * Kept out of search engines (owner answer 224a): a page whose findings are all unreviewed, or not a content page; or
   * a finding kept for AskRigor's research only (owner answers 229a and 231a).
   */
  noindex?: boolean;
  title: string;
  description: string;
  current?: "home" | "changes" | "account" | "private" | "findings" | "health" | "topics" | "map" | "search" | "research-requests" | "traditions";
  reader?: AtlasPageReader;
  readerLayout?: boolean;
  readerFinding?: boolean;
  omitMedicalAdvice?: boolean;
  noReferrer?: boolean;
  referrerPolicy?: "same-origin" | "no-referrer";
  body: SafeHtml;
}

export function page(frame: PageFrame): string {
  const current = (name: PageFrame["current"]) => frame.current === name ? html` aria-current="page"` : "";
  const reader = frame.reader;
  const referrer = frame.noReferrer ? "no-referrer" : frame.referrerPolicy;
  const readerHeader = frame.readerLayout === true || atlasReaderLayout.getStore() === true;
  const navigation = (includeHelp: boolean) => html`<nav aria-label="Atlas navigation"><ul class="nav-list">
<li><a href="/atlas"${current("home")}>Atlas home</a></li>
<li><a href="${CANONICAL_ORIGIN}/add">Add AskRigor to your AI</a></li>
<li><a href="/atlas/findings"${current("findings")}>All findings</a></li>
<li><a href="/atlas/health"${current("health")}>Health</a></li>
${atlasTraditionsContext.getStore()?.catalog?.sections.length ? html`<li><a href="${traditionsPath()}"${current("traditions")}>Traditions</a></li>
` : ""}<li><a href="/atlas/topics"${current("topics")}>Topics</a></li>
<li><a href="${MAP_PATH}"${current("map")}>Findings map</a></li>
<li><a href="/atlas/changes"${current("changes")}>What changed</a></li>
${atlasResearchRequests.getStore() ? html`<li><a href="${RESEARCH_REQUESTS_PATH}"${current("research-requests")}>Proposed new studies</a></li>
` : ""}${reader === undefined ? "" : reader.viewer === null
    ? html`<li><a href="${reader.signInHref}">Sign in</a></li>
` : html`<li><a href="${ACCOUNT_PATH}"${current("account")}>Your account${reader.viewer.displayName
      ? html` (<bdi>${reader.viewer.displayName}</bdi>)` : ""}</a></li>
${reader.viewer.owner === true ? html`<li><a href="${PRIVATE_PAGES_PATH}"${current("private")}>Your private pages</a></li>
` : ""}`}<li><a href="${CANONICAL_ORIGIN}/">AskRigor home</a></li>
${includeHelp ? html`<li><a href="#help">Crisis help</a></li>
` : ""}</ul></nav>`;
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${frame.description}">
${referrer ? html`<meta name="referrer" content="${referrer}">` : ""}
${frame.noindex ? html`<meta name="robots" content="noindex">` : ""}
<title>${frame.title}</title>
${frame.path === null ? "" : html`<link rel="canonical" href="${CANONICAL_ORIGIN}${frame.path}">
`}<link rel="stylesheet" href="${atlasStylesheetPath(readerHeader)}">
</head>
<body>
<a class="skip-link" href="#content">Skip to content</a>
<header class="site-header${readerHeader ? " reader-header" : ""}"><div class="shell masthead">
<a class="brand" href="/atlas">AskRigor Atlas</a>
${navigation(true)}
${searchForm("atlas-header-query")}${readerHeader && frame.current !== "search" ? "" : html`
${frame.current === "search" ? "" : html`<p>This searches findings already in the Atlas. To research a new question, <a href="${CANONICAL_ORIGIN}/add">add AskRigor to your AI</a>.</p>`}`}
</div>${readerHeader ? html`<div class="shell phone-header">
<a class="brand" href="/atlas">AskRigor Atlas</a>
<a class="crisis" href="#help">Crisis help</a>
<details class="phone-menu"><summary>Menu</summary>
${navigation(false)}
${searchForm("atlas-phone-query")}
</details></div>` : ""}</header>
<main id="content" class="shell${frame.readerFinding ? " reader-finding" : ""}">
${reader?.notice ? html`<p class="notice-line" role="status">${reader.notice}</p>
` : ""}${reader?.tenantSignOutHref ? tenantSignOutLine(reader.tenantSignOutHref) : ""}
${frame.body}
</main>
<aside id="help" class="shell" tabindex="-1" aria-label="Crisis help"><p class="notice">If you are thinking about suicide or hurting yourself, you don’t have to face it alone: <a href="${CRISIS_HELPLINE_URL}" rel="noreferrer">look for a helpline in your country</a>. If you are in immediate danger, call your local emergency number or go to the nearest hospital.</p></aside>
<footer class="site-footer"><div class="shell footer-row">
<p>${readerHeader && frame.omitMedicalAdvice === true ? "" : "The Atlas is not medical advice. "}Its findings are written without the people whose research produced them.</p>
<nav aria-label="Footer navigation"><ul class="nav-list">
<li><a href="${CANONICAL_ORIGIN}/privacy">Privacy</a></li>
<li><a href="${CANONICAL_ORIGIN}/terms">Terms</a></li>
<li><a href="${CANONICAL_ORIGIN}/support">Support AskRigor</a></li>
</ul></nav>
</div></footer>
</body>
</html>
`.value;
}

function tenantSignOutLine(href: string): SafeHtml {
  return html`<p class="aside">The AskRigor login itself may still remember you in this browser: <a href="${href}">sign out of it too</a>, so that the next sign-in asks for your password.</p>
`;
}

const shortened = (text: string, length: number) =>
  text.length <= length ? text : `${text.slice(0, length - 1).trimEnd()}…`;

/** Queries may themselves name a forbidden card or host. Numeric entities show the exact escaped text without
 * confusing the stored-content guard with user input. No input ever becomes markup, a source URL or a log entry. */
export const queryText = (text: string) => new SafeHtml(Array.from(text,
  (character) => `&#${character.codePointAt(0)!};`).join(""));
const queryParameter = (text: string) => Array.from(new TextEncoder().encode(text),
  (byte) => `%${byte.toString(16).padStart(2, "0")}`).join("");

function searchForm(id: string, query = ""): SafeHtml {
  return html`<form class="atlas-search" role="search" method="get" action="/atlas/search">
<label for="${id}">Search existing findings</label>
<input id="${id}" name="q" type="search" maxlength="${ATLAS_SEARCH_MAX_LENGTH}" value="${queryText(query)}">
<button type="submit">Search</button>
</form>`;
}

const FILTER_WORDS = { all: "All", checked: "Checked", unreviewed: NOT_CHECKED_LABEL, contested: "Contested" } as const;

export function renderAtlasFindings(model: AtlasFindingsModel, reader?: AtlasPageReader): string {
  const filters = Object.entries(FILTER_WORDS).map(([filter, label]) => html`<li><a
href="/atlas/findings?filter=${filter}"${filter === model.filter ? html` aria-current="page"` : ""}>${label}</a></li>`);
  if (model.tag !== undefined) {
    const {from,name} = model.tag;
    const href = `/atlas/findings?from=${encodeURIComponent(from)}&tag=${encodeURIComponent(name)}`;
    return page({path:"/atlas/findings",title:"Shared tags | AskRigor Atlas",current:"findings",reader,noindex:true,
      description:"Other findings sharing a topic tag.",
      body:html`<h1>${name ? `Other findings tagged ${name}` : "Other findings"}</h1>
<p><a href="/atlas/findings">See all findings</a></p>
${model.findings.length===0 ? html`<p>No other shown finding shares this tag.</p>` : findingList(model.findings)}
${model.before===null ? "" : html`<p><a rel="next" href="${href}&amp;before=${model.before}">Older findings</a></p>`}`});
  }
  return page({ path: "/atlas/findings", title: "All findings | AskRigor Atlas", current: "findings", reader,
    noindex: unreviewedOnly(model.findings),
    description: "Every finding published in the AskRigor Atlas, newest first.",
    body: html`<h1>All findings</h1><p>Every publication on the Atlas, newest first. <a href="${CHALLENGES_PATH}">See the findings that challenge the usual view</a>.</p>
<nav aria-label="Filter findings"><ul class="nav-list">${filters}</ul></nav>
${model.findings.length === 0 ? html`<p>No findings in this list yet.</p>` : findingList(model.findings)}
${model.before === null ? "" : html`<p><a rel="next" href="/atlas/findings?filter=${model.filter}&amp;before=${model.before}">Older findings</a></p>`}` });
}

/**
 * The findings that challenge the usual view (the owner, 6 Nov 2026), each with the usual view and its source beside it,
 * and its limits: how sure it is and whom it applies to (in its facts line) and what would change it. Kept out of search
 * engines, like the finding pages.
 */
export function renderAtlasChallenges(model: AtlasChallengesModel, reader?: AtlasPageReader): string {
  const item = (finding: ShownFinding) => findingItem(finding, html`<p class="usual-view">${usualViewLine(finding.challenge!)}</p>
${finding.whatWouldChangeIt === null ? "" : html`<p class="meta">What would change it: ${finding.whatWouldChangeIt}</p>`}`);
  return page({ path: CHALLENGES_PATH, title: `${CHALLENGES_TITLE} | AskRigor Atlas`, reader, noindex: true,
    description: "Findings in the AskRigor Atlas that go against what most doctors and major guidelines advise.",
    body: html`<h1>${CHALLENGES_TITLE}</h1>
<p>Each of these findings goes against the usual view: what most doctors and major guidelines currently advise for the problem, as a separate AI found it, with its source beside it. A quick AI answer may already give some of them; they are here because they challenge the usual view. Each keeps its limits: how sure it is, whom it applies to and what would change it.</p>
${model.findings.length === 0 ? html`<p>No finding on these pages challenges the usual view yet.</p>` : html`<ul class="finding-list">
${model.findings.filter((finding) => finding.challenge !== null).map(item)}</ul>`}
${model.before === null ? "" : html`<p><a rel="next" href="${CHALLENGES_PATH}?before=${model.before}">Older findings</a></p>`}
<p><a href="/atlas/findings">See all findings</a></p>` });
}

/**
 * The topics list. pages (AskRigor#477 stage 2, while dossiers show): this page's topics follow the place given, and a
 * link leads to the topics after its last, by its label and key; without it the list is as it always was.
 */
export function renderAtlasTopics(model: AtlasTopicsModel, reader?: AtlasPageReader,
  pages?: { after?: { label: string; key: string }; next?: { label: string; key: string } }): string {
  return page({ path: "/atlas/topics", title: "Topics | AskRigor Atlas", current: "topics", reader,
    description: "Topics with published findings in the AskRigor Atlas.",
    body: html`<h1>Topics</h1>
${model.topics.length === 0 ? html`<p>No topics have findings yet.</p>` : html`<ul>${model.topics.map((topic) =>
      html`<li><a href="${topicPath(topic.key)}">${topic.label}</a> — ${topic.count} ${topic.count === 1 ? "finding" : "findings"}</li>`)}</ul>`}${
  pages === undefined || (pages.after === undefined && pages.next === undefined) ? "" : html`
<p class="dossier-pages">${pages.after === undefined ? "" : html`<a href="/atlas/topics">First topics</a>`}${
    pages.after !== undefined && pages.next !== undefined ? " · " : ""}${pages.next === undefined ? ""
    : html`<a rel="next" href="/atlas/topics?after=${encodeURIComponent(pages.next.key)}&amp;after_label=${
      encodeURIComponent(pages.next.label)}">More topics</a>`}</p>`}
<p>${model.withoutTopic} ${model.withoutTopic === 1 ? "finding has" : "findings have"} no topic (older cards). <a href="/atlas/findings">Browse all findings</a>.</p>
<p><a href="${MAP_PATH}">See the topics on the findings map</a></p>` });
}

const FOUND_IN_WORDS: Record<AtlasSearchField, string> = {
  wording: "the wording",
  question: "the question",
  usual_answer: "the usual answer",
  applies_to: "whom it applies to",
  subject: "the subject",
  topic: "the topic",
  why_not_usual: "why it isn’t the usual answer",
  what_would_change_it: "what would change it",
  numbers: "the numbers",
  research: "the research behind it",
  people: "what people report",
  searches: "what was searched",
  sources: "the sources",
  number: "its number",
};

/** How many matches a search lists across its pages. */
const LISTED_RESULTS = ATLAS_SEARCH_MAX_PAGE * ATLAS_FINDINGS_PER_PAGE;
const count = (value: number) => value.toLocaleString("en-US");

const searchPageHref = (text: string, page: number) =>
  `/atlas/search?q=${queryParameter(text)}${page === 1 ? "" : `&amp;page=${page}`}`;

export function renderAtlasSearch(model: { text: string; message: string | null; results: AtlasSearchModel | null; readerLayout?: boolean },
  reader?: AtlasPageReader): string {
  const results = model.results;
  const family = atlasSearchFamily(model.text);
  const pager: SafeHtml[] = [];
  if (results !== null && results.page > 1) {
    pager.push(html`<a rel="prev" href="${new SafeHtml(searchPageHref(model.text, Math.min(results.page - 1, results.pages)))}">Previous results</a>`);
  }
  if (results !== null && results.page < results.pages) {
    pager.push(html`<a rel="next" href="${new SafeHtml(searchPageHref(model.text, results.page + 1))}">Next results</a>`);
  }
  // Search never carries account state, a canonical query URL, form tokens or a personalized header.
  return page({ path: null, title: "Search existing findings | AskRigor Atlas", current: "search", reader, noReferrer: true,
    noindex: true,
    description: "Search the public findings in the AskRigor Atlas.",
    body: html`<h1>Search existing findings</h1>
 <p>This searches findings already in the Atlas. To research a new question, <a href="${CANONICAL_ORIGIN}/add">add AskRigor to your AI</a>.</p>
 ${searchForm("atlas-query", model.text)}
${family === undefined ? "" : html`<p><strong>Related forms are included:</strong> this search also finds IP6 / phytate research. <a href="${topicPath(family.key)}">See the consolidated inositol overview</a>.</p>`}
<p>Search reads each finding’s whole text: its wording, question, whom it applies to, subject, topic, numbers, searches, why it isn’t the usual answer, what would change it, its sources${model.readerLayout === true ? ", its number and the other names an AI gave its topic" : " and its number"}.</p>
<ul>
<li>Every word you type must be there. Case and accents don’t matter.</li>
<li>A word can be part of a longer one (for example, vitamin also finds vitamins). A word of one or two letters of an alphabet with capitals or digits (for example, the D in vitamin D, MS or D3) counts only where it stands on its own, and a number never counts inside a longer number (for example, 50 doesn’t find 500).</li>
<li>Findings whose wording holds all your words come first. Then whole words come before parts of words, your words as you typed them (for example a number such as P-1003, or a phrase) before the same words apart, stronger claims before weaker ones, and newer findings before older ones.</li>${model.readerLayout === true ? html`
<li>Other names count only as whole words, and findings found only by them come last.</li>` : ""}
</ul>
${model.message === null ? "" : html`<p role="status">${model.message}</p>`}
${results === null ? "" : html`<h2>Results for “${queryText(model.text)}”</h2>
<p role="status">${results.total === 0 ? "No findings match these words."
    : results.total > LISTED_RESULTS ? html`${count(results.total)} findings match; the first ${count(LISTED_RESULTS)} are listed, page ${results.page} of ${results.pages}. Add words to narrow the search.`
      : html`${count(results.total)} ${results.total === 1 ? "finding matches" : "findings match"}${results.pages === 1 ? "" : html`, page ${results.page} of ${results.pages}`}.`}</p>
${results.results.length === 0 ? (results.total === 0 ? "" : html`<p>There are no results on this page. <a href="${new SafeHtml(searchPageHref(model.text, 1))}">Go to the first page of results</a>.</p>`)
    : html`<ul class="finding-list">
${results.results.map(({ finding, foundIn, relatedForm, alsoCalled }) => findingItem(finding,
    alsoCalled?.length ? html`<p class="meta">also called: ${joined(alsoCalled.map(name=>html`${name}`), ", ")}</p>` : html`<p class="meta">${relatedForm === true ? "Related inositol family form; " : ""}Found in ${joined(foundIn.map((field) => html`${FOUND_IN_WORDS[field]}`), ", ")}.</p>`))}</ul>`}
${pager.length === 0 ? "" : html`<nav aria-label="Search result pages"><p>${joined(pager, " · ")}</p></nav>`}`}` });
}

// A finding in a list ---------------------------------------------------------------------------------------------------

function badge(finding: ShownFinding): SafeHtml {
  const badgeKind = finding.status.kind === "checked" && atlasReaderLayout.getStore() === true ? "page-checked" : finding.status.kind;
  return html`<p class="badge badge-${badgeKind}">${statusWords(finding.status.kind)}</p>${needsChecking(finding)
    ? html` <p class="badge badge-needs-checking">${NEEDS_CHECKING_LABEL}</p>` : ""}${finding.status.kind === "unreviewed"
    ? html`<p class="ai-label">${AI_LABEL}</p>` : ""}`;
}

const FUNDING_LABELS: Record<NonNullable<ShownFinding["fundingFlag"]>, string> = {
  interested_party_only: "Only studies from interested parties, by the AI's own count",
  funding_not_checked: "Who paid wasn't checked",
  funding_not_reported: "No statement of who paid found in some papers",
  independence_unconfirmed: "No study shown to be independent",
};

function listCertainty(finding: ShownFinding): SafeHtml | "" {
  if (finding.certainty === null) return "";
  return finding.reader?.sureOf === undefined ? html`How sure: ${CERTAINTY_WORDS[finding.certainty]}`
    : html`How sure that ${finding.reader.sureOf}: ${CERTAINTY_WORDS[finding.certainty]}`;
}

export function findingItem(finding: ShownFinding, extra: SafeHtml | "" = "", tradition?: {tradition:string;harm:boolean}): SafeHtml {
  const facts: SafeHtml[] = [];
  if (finding.fundingFlag !== undefined) facts.push(html`${FUNDING_LABELS[finding.fundingFlag]}`);
  const rating = listCertainty(finding);
  if (rating !== "") facts.push(rating);
  if (finding.appliesTo !== null) facts.push(html`For: ${finding.appliesTo}`);
  if (finding.topic !== null) facts.push(html`<a href="${topicPath(finding.topic.key)}">${finding.topic.label}</a>`);
  if (finding.status.kind === "unreviewed") {
    if (finding.savedOn !== null) facts.push(html`Saved ${day(finding.savedOn)}`);
  } else {
    facts.push(html`${finding.status.kind === "lead" ? "Reviewed" : "Checked"} ${day(finding.status.checkedOn)}`);
  }
  // ASKRIGOR_ATLAS_READER_PAGES: a finding with a reader text is listed by its takeaway (the owner's direction 350a), with
  // its how-much line and the fixed word for how sure beside it.
  const howMuchLine = finding.reader?.howMuchLine ?? (tradition === undefined ? undefined : finding.reader?.howMuch);
  return html`<li class="finding${tradition?.harm ? " error-line" : ""}">
${badge(finding)}
${questionLine(finding)}
<p class="finding-claim"><a href="${findingPath(finding.publicationNumber)}">${finding.reader?.title ?? finding.claim}</a></p>
${tradition===undefined ? "" : html`<p>${tradition.tradition}</p>
`}${howMuchLine === undefined ? "" : html`<p class="finding-howmuch">${finding.reader?.sureOf === undefined ? certaintyCue(finding.certainty) : ""}${howMuchLine}</p>
`}${finding.personClaims?.banner ? html`<p class="aside person-banner">${finding.personClaims.banner}</p>
` : ""}<p class="meta">${joined(facts, " · ")}</p>
${extra === "" ? "" : html`${extra}
`}</li>
`;
}

/**
 * The question a listed finding's research answered, so a finding is never listed as a bare sentence; one published
 * without it says so (its topic follows in the facts line).
 */
function questionLine(finding: ShownFinding): SafeHtml {
  if (finding.reader !== undefined) return html`<p class="finding-question">Question: ${finding.reader.question}</p>`;
  return finding.question === null
    ? html`<p class="finding-question">Published without its question${finding.topic === null ? " or a topic" : ""}</p>`
    : html`<p class="finding-question">Question: ${finding.question}</p>`;
}

export function findingList(findings: readonly ShownFinding[]): SafeHtml {
  return html`<ul class="finding-list">
${findings.map((finding) => findingItem(finding))}</ul>`;
}

// The home page ---------------------------------------------------------------------------------------------------------

/**
 * The owner's "most important now" picks with their reasons (decision 2a). The owner action that sets them comes later;
 * until it does, the home model has none and this renders nothing.
 */
function ownerPicks(picks: readonly AtlasOwnerPick[]): SafeHtml | "" {
  if (picks.length === 0) return "";
  return html`<section aria-labelledby="most-important">
<h2 id="most-important">Most important now</h2>
<ul class="finding-list">
${picks.map(({ finding, reason }) => findingItem(finding, html`<p class="reason">Why it is here: ${reason}</p>`))}</ul>
</section>
`;
}

function contestedItem(pair: AtlasContestedPair): SafeHtml {
  const [first, second] = pair.findings;
  const words = disagreementWords(pair.disagreement);
  const summary = second === undefined
    ? html`Another checked finding disagrees with it on ${words}.`
    : html`These two checked findings disagree on ${words}.`;
  return html`<li class="contested-pair">
<p class="meta">${summary}</p>
<ul class="finding-list">
${findingItem(first!)}${second === undefined ? "" : findingItem(second)}</ul>
</li>
`;
}

export function renderAtlasHome(model: AtlasHomeModel, reader?: AtlasPageReader): string {
  const body = html`<p class="eyebrow">Public research findings</p>
<h1>AskRigor Atlas</h1>
<p class="lede">Findings from research done with AskRigor, written without the people who asked.</p>
<div class="notice">
<p>${ATLAS_HOME_ROUTES} ${atlasReaderLayout.getStore() === true ? html`A finding is marked “${NOT_CHECKED_LABEL}” until it has been reviewed. A reviewed finding shows its accepted wording, its Atlas number and the day it was reviewed; a rejected one leaves these pages.` : html`A finding is marked “${NOT_CHECKED_LABEL}” until AskRigor’s owner has reviewed it. A reviewed finding shows the wording the owner accepted, its Atlas number and the day it was checked; a rejected one leaves these pages.`}</p>
<p>How sure each finding is shows AskRigor’s rating, not a formal GRADE assessment. Rates and the numbers needed to treat or harm are worked out from each group’s counts. Nothing here is medical advice.</p>
</div>
${ownerPicks(model.picks)}<section aria-labelledby="strongest-checked">
<h2 id="strongest-checked">Strongest checked findings</h2>
<p>${STRENGTH_RULE} ${atlasReaderLayout.getStore() === true ? "Only checked findings are listed here;" : "Only findings checked by supervisors are listed here;"} an unreviewed strong claim is marked “${NEEDS_CHECKING_LABEL}”.</p>
${model.strongestChecked.length === 0 ? html`<p>${atlasReaderLayout.getStore() === true ? "No finding has been checked yet." : "No finding has been checked by supervisors yet."}</p>`
    : findingList(model.strongestChecked)}
</section>
<section aria-labelledby="recently-published">
<h2 id="recently-published">Recently published</h2>
${model.recentlyPublished.length === 0 ? html`<p>Nothing is published yet.</p>` : findingList(model.recentlyPublished)}
</section>
<section aria-labelledby="recently-checked">
<h2 id="recently-checked">Recently checked</h2>
${model.recentlyChecked.length === 0 ? html`<p>${atlasReaderLayout.getStore() === true ? "No finding has been checked yet." : "No finding has been checked by supervisors yet."}</p>`
    : findingList(model.recentlyChecked)}
</section>
${model.contested.length === 0 ? "" : html`<section aria-labelledby="contested">
<h2 id="contested">Contested</h2>
<p>Checked findings that another checked finding disagrees with.</p>
<ul class="pair-list">
${model.contested.map(contestedItem)}</ul>
</section>
`}<section aria-labelledby="comment-maps">
<h2 id="comment-maps">Comment maps</h2>
<p>AskRigor maps what the people who commented under a health video say happened when they tried its method. The maps are kept privately for now, so none is shown here. <a href="${COMMENT_MAPS_PATH}">How comment maps work, what they can’t show, and why they aren’t here</a></p>
</section>
<p><a href="${MAP_PATH}">See every finding on the findings map</a> · <a href="${CHALLENGES_PATH}">See the findings that challenge the usual view</a> · <a href="/atlas/changes">See what changed in the Atlas</a>${model.readerLayout === true
    ? html` · <a href="${SOCIETY_AND_HISTORY_PATH}">See the findings about society and history</a>` : ""}</p>`;
  return page({
    path: "/atlas",
    noindex: unreviewedOnly([...model.picks.map(({ finding }) => finding), ...model.strongestChecked, ...model.recentlyPublished,
      ...model.recentlyChecked, ...model.contested.flatMap(({ findings }) => findings)]),
    title: "AskRigor Atlas",
    description: "Findings from research done with AskRigor, written without the people who asked.",
    current: "home",
    reader,
    body,
  });
}

// A topic page ----------------------------------------------------------------------------------------------------------

const SECTION_NOTES: Partial<Record<AtlasTopicModel["sections"][number]["id"], string>> = {
  leads: "AskRigor’s owner kept these as leads: no full-text audit, documented search, research correction or forum reading backs them yet.",
  earlier: "Newer findings replace these.",
};

const MAP_PANEL_SIZE = 12;
const MAP_COLUMNS = ["High", "Moderate", "Low", "Very low", "Not checked yet", "Open leads", "Unrated"];
const RELATION_WORDS = { same_as: "same as", narrows: "narrows", contradicts: "contradicts", replaces: "replaces" } as const;
const mapColumn = (finding: ShownFinding) => finding.status.kind === "unreviewed" ? 4
  : finding.status.kind === "lead" ? 5 : finding.certainty === null ? 6
    : ["high", "moderate", "low", "very_low"].indexOf(finding.certainty);
const WORDS = new Intl.Segmenter(undefined, { granularity: "word" });
// A wide character (Chinese, Japanese and Korean scripts, full-width forms) takes two columns of a label.
const WIDE = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]/u;
const columns = (text: string) => Array.from(text).reduce((sum, character) => sum + (WIDE.test(character) ? 2 : 1), 0);
// Closing punctuation never starts a line: it stays with the word before it.
const CLOSING = /^[\p{Pe}\p{Pf}\p{Po}]+$/u;

/**
 * A text in at most `lines` lines of at most `width` columns, broken between words as Unicode's word boundaries find
 * them in any script (Chinese, Japanese and Thai included); only a word longer than a line is cut. When text is left
 * over, the last line ends with "…", by whole words where it can.
 */
export function wrapWords(text: string, width: number, lines: number): string[] {
  const out: string[] = [];
  let line = "";
  let space = false;
  let leftOver = false;
  /** Starts a line with a segment, cutting a word longer than a line; false when no line is left. */
  const start = (segment: string): boolean => {
    let rest = segment;
    while (columns(rest) > width) {
      if (out.length === lines) return false;
      let head = "";
      for (const character of Array.from(rest)) {
        if (columns(head + character) > width) break;
        head += character;
      }
      out.push(head);
      rest = rest.slice(head.length);
    }
    if (out.length === lines) return false;
    line = rest;
    return true;
  };
  for (const { segment } of WORDS.segment(text.replace(/\s+/gu, " ").trim())) {
    if (segment === " ") {
      space = line !== "";
      continue;
    }
    const joined = `${line}${space ? " " : ""}${segment}`;
    space = false;
    if (line !== "" && (columns(joined) <= width || CLOSING.test(segment) && !joined.endsWith(` ${segment}`))) {
      line = joined;
      continue;
    }
    if (line !== "") {
      out.push(line);
      line = "";
    }
    if (!start(segment)) {
      leftOver = true;
      break;
    }
  }
  if (line !== "") {
    if (out.length < lines) out.push(line);
    else leftOver = true;
  }
  if (leftOver && out.length > 0) {
    let last = out.at(-1)!;
    while (columns(last) + 1 > width) {
      const words = [...WORDS.segment(last)].map(({ segment }) => segment);
      last = words.length > 1 ? words.slice(0, -1).join("").trimEnd()
        : Array.from(last).slice(0, -1).join("");
    }
    out[out.length - 1] = `${last}…`;
  }
  return out;
}

const chunks = <T,>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

/** Small diagrams keep labels and edges legible without a script or a giant dense graph. Finding panels place
 * nodes by certainty; relationship panels draw each directed link separately, including cross-topic links. */
function topicMap(model: AtlasTopicModel): SafeHtml {
  const findings = model.sections.flatMap(({ findings }) => findings);
  const questions = [...new Set(findings.flatMap(({ question }) => question === null ? [] : [question]))];
  // A finding published without its question is placed by its topic instead (the plan of 2 November 2026).
  const topicWords = (finding: ShownFinding) => `Topic: ${finding.topic?.label ?? model.topic.label}`;
  const questionNumber = (finding: ShownFinding) => finding.question === null ? topicWords(finding)
    : `Q${questions.indexOf(finding.question) + 1}`;
  const questionPanels = chunks(questions, MAP_PANEL_SIZE).map((panel, index) => html`<div class="map-scroll">
<svg class="topic-map" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 ${panel.length * 48 + 40}"
width="1120" height="${panel.length * 48 + 40}" role="img" aria-labelledby="questions-title-${index}">
<title id="questions-title-${index}">${model.topic.label}: questions, part ${index + 1}</title>
${panel.map((question, row) => {
    const finding = findings.find((finding) => finding.question === question)!;
    const y = row * 48 + 36;
    return html`<a href="${findingPath(finding.publicationNumber)}"><title>${question}</title>
<rect class="map-node" x="8" y="${y - 22}" width="1100" height="36" rx="5"/>
<text x="18" y="${y}">${questionNumber(finding)}: ${wrapWords(question, 125, 1)[0] ?? ""}</text></a>`;
  })}</svg></div>`);
  const panels = chunks(findings, MAP_PANEL_SIZE).map((panel, index) => {
    const rows = MAP_COLUMNS.map((_, column) => panel.filter((finding) => mapColumn(finding) === column));
    const height = 65 + Math.max(1, ...rows.map(({ length }) => length)) * 88;
    return html`<div class="map-scroll"><svg class="topic-map" xmlns="http://www.w3.org/2000/svg"
viewBox="0 0 1120 ${height}" width="1120" height="${height}" role="img" aria-labelledby="map-title-${index} map-desc-${index}">
<title id="map-title-${index}">${model.topic.label}: findings, part ${index + 1}</title>
<desc id="map-desc-${index}">Columns group checked findings by certainty, with unreviewed findings and open leads apart. Q numbers refer to the questions in the text alternative below. Each node links to its finding.</desc>
${rows.map((column, col) => html`<text class="map-heading" x="${col * 160 + 8}" y="25">${MAP_COLUMNS[col]}</text>
${column.map((finding, row) => {
      const x = col * 160 + 8;
      const y = 45 + row * 88;
      const [first = "", second = ""] = wrapWords(finding.claim, 19, 2);
      return html`<a href="${findingPath(finding.publicationNumber)}">
<title>${finding.publicationNumber}: ${finding.question ?? topicWords(finding)}. ${finding.claim}. ${statusWords(finding.status.kind)}.</title>
<rect class="map-node" x="${x}" y="${y}" width="144" height="78" rx="5"/>
<text x="${x + 6}" y="${y + 17}">${finding.question === null ? finding.publicationNumber
        : `${finding.publicationNumber} · ${questionNumber(finding)}`}</text>
<text x="${x + 6}" y="${y + 36}">${first}</text>
<text x="${x + 6}" y="${y + 54}">${second}</text>
</a>`;
    })}`)}
</svg></div>`;
  });
  const edges = chunks(model.connections, MAP_PANEL_SIZE).map((panel, index) => html`<div class="map-scroll">
<svg class="topic-map map-links" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 ${panel.length * 60 + 40}"
width="760" height="${panel.length * 60 + 40}" role="img" aria-labelledby="links-title-${index}">
<title id="links-title-${index}">${model.topic.label}: connections, part ${index + 1}</title>
${panel.map((link, row) => {
    const y = row * 60 + 36;
    return html`<a href="${findingPath(link.from.publicationNumber!)}"><rect class="map-node" x="10" y="${y - 20}" width="180" height="35" rx="5"/>
<text x="24" y="${y + 2}">${link.from.publicationNumber}</text></a>
<path class="map-edge" d="M 195 ${y} H 540 l -8 -5 m 8 5 l -8 5"/>
<text x="310" y="${y - 7}">${RELATION_WORDS[link.relation]}</text>
<a href="${findingPath(link.to.publicationNumber!)}"><rect class="map-node" x="550" y="${y - 20}" width="180" height="35" rx="5"/>
<text x="564" y="${y + 2}">${link.to.publicationNumber}</text></a>`;
  })}</svg></div>`);
  return html`<section aria-labelledby="topic-map"><h2 id="topic-map">Topic map</h2>
<p>Findings by certainty, with open leads and findings not checked yet apart. Q numbers identify the questions below. Connections point from the first finding to the second.</p>
${questionPanels}
${findings.length === 0 ? html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 60" role="img" aria-label="No findings yet"><text x="10" y="35">No findings yet</text></svg>` : panels}
${edges}
<section aria-labelledby="map-text"><h3 id="map-text">Topic map: text alternative</h3>
${questions.length === 0 ? html`<p>No public questions recorded yet.</p>` : html`<ul>${questions.map((question, index) =>
    html`<li>Q${index + 1}: ${question}</li>`)}</ul>`}
${findings.length === 0 ? html`<p>No findings yet.</p>` : html`<ul>${findings.map((finding) => html`<li>
<a href="${findingPath(finding.publicationNumber)}">${finding.publicationNumber}: ${finding.claim}</a>.
${questionNumber(finding)}. ${statusWords(finding.status.kind)}.
${finding.certainty === null ? "Certainty not recorded" : html`Certainty: ${CERTAINTY_WORDS[finding.certainty]}`}.
${finding.status.kind === "lead" ? html`Open lead: ${finding.whatWouldChangeIt ?? "Further evidence needed"}.` : ""}
</li>`)}</ul>`}
${model.connections.length === 0 ? html`<p>No connections recorded between public findings.</p>` : html`<ul>${model.connections.map((link) =>
    html`<li>${relatedLink(link.from)} ${RELATION_WORDS[link.relation]} ${relatedLink(link.to)}.</li>`)}</ul>`}
</section></section>`;
}

/** The authored evidence table is public, deidentified, cited, and distinct from supervisor-accepted findings. */
function inositolEvidenceList(form: DossierForm | undefined): SafeHtml | "" {
  if (form === undefined) return "";
  return html`<p class="lede">${form.bottomLine}</p>
<h3>Primary studies and evidence boundaries</h3>
<ol class="dossier-studies">${form.evidence.map((entry: DossierEvidence) => html`<li>
<h4>${entry.title}</h4>
<p class="meta"><strong>Evidence tier: ${entry.certainty}.</strong> ${entry.context}</p>
<p><strong>Measured outcome:</strong> ${entry.quantified}</p>
<p><strong>Interpretation and limitations:</strong> ${entry.interpretation}</p>
<p class="meta">Sources: ${joined(entry.sources.map((source) =>
  html`<a href="${source.url}" rel="noreferrer">${source.label}</a>`), " · ")}</p>
</li>`)}</ol>
<h3>Safety and applicability</h3>
<ul>${form.safety.map((item) => html`<li>${item}</li>`)}</ul>`;
}

function inositolDossierOverview(): SafeHtml {
  return html`<section aria-labelledby="inositol-quick-comparison">
<h2 id="inositol-quick-comparison">Which form has the best evidence for which outcome?</h2>
<p>Evidence is ranked by <strong>how directly it answers the clinical question</strong>, not by chemical similarity. An experiment in rats or a change in a blood test does not establish a cure in humans.</p>
<div class="atlas-dossier-table"><table><thead><tr><th scope="col">Form</th><th scope="col">Most studied / promising</th>
<th scope="col">Evidence</th><th scope="col">Safety: what can be said</th></tr></thead><tbody>
${INOSITOL_DOSSIER.comparisons.map((row) => html`<tr><th scope="row">${row.form}</th><td>${row.promisingFor}</td>
<td>${row.evidence}</td><td>${row.safety}</td></tr>`)}</tbody></table></div>
<p class="meta">Research synthesis updated ${INOSITOL_DOSSIER.date}. Preliminary AI-prepared synthesis; the linked Atlas findings remain independently marked with their supervisor-review status.</p>
</section>
<section aria-labelledby="inositol-critical-discoveries">
<h2 id="inositol-critical-discoveries">Important discoveries and corrections</h2>
<ul>
<li><strong>Animal epilepsy signal:</strong> D-chiro-inositol injections were associated with approximately 90% fewer observed convulsions in one rat experiment, and none observed in a short post-treatment interval. This is not human epilepsy efficacy. <a href="https://pubmed.ncbi.nlm.nih.gov/39632506/">Rat study</a>.</li>
<li><strong>Major clinical null result:</strong> in 2025, a 464-person randomized pregnancy trial found 25.0% versus 26.8% developing a composite complication on myo-inositol versus control, an uncertain 1.8-per-100 difference. <a href="https://pubmed.ncbi.nlm.nih.gov/40920401/">Pregnancy trial</a>.</li>
<li><strong>Scyllo safety:</strong> serious adverse events were reported in about 22–23 of 100 patients on ELND005 versus 13 of 100 on placebo; the two higher doses were stopped after an infection/death imbalance without established causality. <a href="https://pubmed.ncbi.nlm.nih.gov/21917766/">Alzheimer trial</a>.</li>
<li><strong>Unverified prolonged adverse reports:</strong> individual PSSD forum posters described both improvement and deterioration after inositol. These do not establish a treatment effect, a new syndrome, or an event rate. <a href="/atlas/findings/P-1228">Atlas signal</a>.</li>
<li><strong>Supplement identity:</strong> myo-inositol and D-chiro-inositol are both water-soluble, and a small chromatography application-note sample found DCI label inaccuracies. Solubility cannot authenticate DCI. <a href="https://www.waters.com/nextgen/nl/en/library/application-notes/2026/analysis-of-free-inositol-stereoisomers-in-dietary-supplements-by-hilic-cad-detection-optimization-and-analytical-performance-evaluation.html">2026 chemistry analysis</a>.</li>
</ul>
</section>`;
}

/**
 * A topic page. dossiers (AskRigor#477 stage 2, dossier-pages.ts) is its research dossiers' part, which leads the page
 * when the topic has shown dossiers; the page is kept out of search engines only when nothing on it is checked.
 */
export function renderAtlasTopic(model: AtlasTopicModel, reader?: AtlasPageReader,
  dossiers?: { section: SafeHtml; anyChecked: boolean }): string {
  // Substance-family dossiers collect source-bound claims previously filed under separate condition/topic names.
  // Unreviewed and research-only claims retain their original labels and never become accepted by being grouped.
  if (model.family !== undefined) {
    const findings = model.family.groups.flatMap((group) => group.findings);
    const body = html`<p class="breadcrumbs"><a href="/atlas">Atlas</a> › <a href="/atlas/topics">Topics</a></p>
<h1>${model.topic.label}</h1>
<p class="lede">${model.family.intro}</p>
<p class="notice-line">A cross-topic, AI-prepared research synthesis, not a medical treatment guideline or supervisor-accepted systematic review. Each underlying finding retains its source, certainty and review status.</p>${dossiers === undefined ? "" : html`
${dossiers.section}`}
${model.topic.key === "inositol" ? inositolDossierOverview() : ""}
<nav aria-label="Inositol forms"><p>${joined(model.family.groups.map((group) =>
  html`<a href="#family-${group.key}">${group.heading}</a>`), " · ")}</p></nav>
${model.family.groups.map((group) => html`<section aria-labelledby="family-${group.key}">
<h2 id="family-${group.key}">${group.heading}</h2>
<p>${group.summary}</p>
${model.topic.key === "inositol" ? inositolEvidenceList(INOSITOL_DOSSIER.forms.find((form) => form.key === group.key)) : ""}
<h3>Related individual Atlas findings</h3>
${group.findings.length === 0 ? html`<p class="meta">No separate Atlas finding is filed yet for this form; the source-linked dossier above gives the existing research.</p>`
  : findingList(group.findings)}
</section>`)}
<section aria-labelledby="family-gaps"><h2 id="family-gaps">Safety and evidence limitations across forms</h2>
<ul>${model.topic.key === "inositol" ? INOSITOL_DOSSIER.generalNotes.map((note) => html`<li>${note}</li>`) : []}</ul>
<h3>Research still to consolidate</h3>
<p>${model.family.unfinishedResearch}</p></section>`;
    return page({ path: topicPath(model.topic.key), noindex: unreviewedOnly(findings) && dossiers?.anyChecked !== true, reader,
      title: `${model.topic.label} | AskRigor Atlas`,
      description: "A joined index of inositol forms, benefits, harms, and unfinished research.",
      body });
  }
  const body = html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p>
<h1>${model.topic.label}</h1>
<p class="lede">Findings about ${model.topic.label}. Within each part, ${atlasReaderLayout.getStore() === true ? "checked findings" : "findings checked by supervisors"} come first.</p>${dossiers === undefined ? "" : html`
${dossiers.section}`}
${topicMap(model)}
${model.sections.map((section) => html`<section aria-labelledby="part-${section.id}">
<h2 id="part-${section.id}">${section.heading}</h2>
${SECTION_NOTES[section.id] === undefined ? "" : html`<p>${atlasReaderLayout.getStore() === true && section.id === "leads" ? "These findings were kept as leads." : SECTION_NOTES[section.id]!}</p>`}
${findingList(section.findings)}
</section>
`)}${model.readerLayout === true ? trackersSection(model.topic.key) : ""}`;
  return page({
    path: topicPath(model.topic.key),
    noindex: unreviewedOnly(model.sections.flatMap(({ findings }) => findings)) && dossiers?.anyChecked !== true,
    reader,
    title: `${model.topic.label} | AskRigor Atlas`,
    description: `Findings about ${model.topic.label} in the AskRigor Atlas.`,
    body,
  });
}

// The findings map ------------------------------------------------------------------------------------------------------

/** A circle's radius for its points: its area grows with the points, so 0 points still draws a circle. */
export const mapRadius = (points: number) => Math.round(80 * Math.sqrt(points + 1)) / 10;
const MAP_GAP = 4;
const MAP_ISLAND_MARGIN = 8;
const MAP_PADDING = 6;
const MAP_MIN_WIDTH = 280;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const round = (value: number) => Math.round(value * 10) / 10;

/**
 * A topic's cluster, packed around its centre in the topic's order: the first circle in the middle, and each next one
 * on its own ray of a sunflower spiral (turning by the golden angle), as close to the middle as it fits beside the
 * circles already placed. Deterministic; rounded to a tenth, which the gap absorbs.
 */
export function clusterLayout(radii: readonly number[]): { centres: Array<{ x: number; y: number }>; extent: number } {
  const centres: Array<{ x: number; y: number }> = [];
  radii.forEach((radius, index) => {
    const angle = index * GOLDEN_ANGLE;
    for (let distance = 0; ; distance += 1) {
      const centre = { x: round(distance * Math.cos(angle)), y: round(distance * Math.sin(angle)) };
      if (centres.every((other, before) => Math.hypot(centre.x - other.x, centre.y - other.y) >= radius + radii[before]! + MAP_GAP)) {
        centres.push(centre);
        return;
      }
    }
  });
  return { centres, extent: Math.max(0, ...centres.map(({ x, y }, index) => Math.hypot(x, y) + radii[index]!)) };
}

/** Where a finding's points come from, in the rule's order. */
const pointWords = ({ finding, points }: AtlasMapFinding): string[] => [
  points.checked === 0 ? "" : atlasReaderLayout.getStore() === true ? "finding checked +2" : "checked by supervisors +2",
  points.certainty === 0 ? "" : finding.certainty === "high" ? "high certainty +2" : "moderate certainty +1",
  points.numbers === 0 ? "" : "counted results +1",
  points.sources === 0 ? "" : "two or more sources +1",
  points.recent === 0 ? "" : `new in the last ${ATLAS_MAP_NEW_DAYS} days +1`,
].filter((words) => words !== "");
const pointsText = (total: number) => `${total} ${total === 1 ? "point" : "points"}`;

/** The marks a status draws: a solid disc, a ring, or a light disc with a dashed outline. */
function statusMarks(kind: ShownFinding["status"]["kind"], x: number, y: number, radius: number): SafeHtml {
  if (kind === "contested") {
    return html`<circle class="map-mark map-contested" cx="${x}" cy="${y}" r="${radius}"/><circle class="map-hole" cx="${x}" cy="${y}" r="${round(radius * 0.45)}"/>`;
  }
  const style = kind === "unreviewed" ? "map-unreviewed" : "map-checked";
  return html`<circle class="map-mark ${style}" cx="${x}" cy="${y}" r="${radius}"/>`;
}

function cluster(topic: AtlasMapTopic, headingId: string): SafeHtml {
  const radii = topic.findings.map(({ points }) => mapRadius(points.total));
  const { centres, extent } = clusterLayout(radii);
  const island = round(extent + MAP_ISLAND_MARGIN);
  const width = Math.ceil(Math.max(MAP_MIN_WIDTH, 2 * (island + MAP_PADDING)));
  const height = Math.ceil(2 * (island + MAP_PADDING));
  const cx = width / 2;
  const cy = height / 2;
  return html`<svg class="map-cluster" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-labelledby="${headingId}">
<circle class="map-island" cx="${cx}" cy="${cy}" r="${island}"/>
${topic.findings.map((entry, index) => {
    const { finding, points } = entry;
    return html`<a href="${findingPath(finding.publicationNumber)}"><title>${finding.publicationNumber}: ${finding.claim} (${statusWords(finding.status.kind)}; ${pointsText(points.total)})</title>
${statusMarks(finding.status.kind, round(cx + centres[index]!.x), round(cy + centres[index]!.y), radii[index]!)}</a>
`;
  })}</svg>`;
}

function topicCounts(topic: AtlasMapTopic): SafeHtml {
  const kinds = topic.findings.map(({ finding }) => finding.status.kind);
  const checked = kinds.filter((kind) => kind === "checked").length;
  const contested = kinds.filter((kind) => kind === "contested").length;
  const unreviewed = kinds.filter((kind) => kind === "unreviewed").length;
  const parts = [
    checked === 0 ? "" : `${checked} ${atlasReaderLayout.getStore() === true ? "checked" : "checked by supervisors"}`,
    contested === 0 ? "" : `${contested} contested`,
    unreviewed === 0 ? "" : `${unreviewed} not checked by supervisors yet`,
  ].filter((part) => part !== "");
  const shown = topic.findings.length;
  return html`${topic.count} ${topic.count === 1 ? "finding" : "findings"}${shown < topic.count ? html`, ${shown} on the map` : ""}: ${parts.join(", ")}.`;
}

const topicName = (topic: AtlasMapTopic) => topic.topic?.label ?? "No topic (older cards)";
const topicHref = (topic: AtlasMapTopic) => topic.topic === null ? "/atlas/findings" : topicPath(topic.topic.key);

function legendSwatch(kind: "checked" | "contested" | "unreviewed"): SafeHtml {
  return html`<svg class="map-swatch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${statusMarks(kind, 12, 12, 9)}</svg>`;
}

export function renderAtlasMap(model: AtlasMapModel, reader?: AtlasPageReader): string {
  const sizes = [0, 3, 7];
  const sizeWidth = sizes.reduce((sum, points) => sum + 2 * mapRadius(points) + 8, 0);
  const sizeHeight = Math.ceil(2 * mapRadius(sizes.at(-1)!) + 4);
  let sizeX = 0;
  const sizeLegend = html`<svg class="map-swatch map-sizes" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(sizeWidth)} ${sizeHeight}" width="${Math.ceil(sizeWidth)}" height="${sizeHeight}" aria-hidden="true">${sizes.map((points) => {
    const radius = mapRadius(points);
    const x = round(sizeX + radius + 4);
    sizeX += 2 * radius + 8;
    return html`<circle class="map-mark map-size" cx="${x}" cy="${sizeHeight / 2}" r="${radius}"/>`;
  })}</svg>`;
  const rule = html`<section class="notice" aria-labelledby="map-rule">
<h2 id="map-rule">How the map is drawn</h2>
<p>Each finding gets points for what the Atlas holds about it, and more points draw a bigger circle:</p>
<ul>
<li>${atlasReaderLayout.getStore() === true ? "2 if the finding was checked;" : "2 if supervisors checked it;"}</li>
<li>2 if AskRigor rated it high certainty, 1 if moderate;</li>
<li>1 if its page shows counted results for each group;</li>
<li>1 if its page links to two or more sources;</li>
<li>1 if it was published or checked in the last ${ATLAS_MAP_NEW_DAYS} days.</li>
</ul>
<p>In each topic, the stronger claims come first, in the middle of its cluster, then findings with more points, then the newest. ${STRENGTH_RULE} Topics with more findings come first. Leads, and findings a newer one replaced, are on each topic’s page instead.</p>
<p><strong>The map is not a ranking of treatments and not a recommendation.</strong> Nothing in the rule depends on what a finding says: a big circle can be a harm, a treatment that did nothing, or a search that found nothing. AskRigor’s certainty is its own rating, not a formal GRADE assessment, and nothing here is medical advice.</p>
</section>`;
  const body = html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p>
<h1>Findings map</h1>
<p class="lede">Published findings as circles, one cluster per topic. A bigger circle is a finding the Atlas holds more about, not a treatment that works better. Open a circle to read its finding.</p>
<ul class="map-legend" aria-label="Map key">
<li>${legendSwatch("checked")} ${statusWords("checked")}</li>
<li>${legendSwatch("contested")} Contested: another checked finding disagrees</li>
<li>${legendSwatch("unreviewed")} ${NOT_CHECKED_LABEL}</li>
<li>${sizeLegend} 0, 3 and 7 points</li>
</ul>
${model.topics.length === 0 ? html`<p>Nothing is published yet.</p>
${rule}` : html`<p><a href="#map-rule">How the map is drawn</a> · <a href="#map-list">Skip the map and read it as a list</a></p>
<section aria-labelledby="map-topics">
<h2 id="map-topics">Topics</h2>
<div class="map-grid">
${model.topics.map((topic, index) => html`<section class="map-topic" aria-labelledby="map-topic-${index + 1}">
<h3 id="map-topic-${index + 1}"><a href="${topicHref(topic)}">${topicName(topic)}</a></h3>
<p class="meta">${topicCounts(topic)}</p>
${cluster(topic, `map-topic-${index + 1}`)}
${topic.findings.length < topic.count ? html`<p class="meta"><a href="${topicHref(topic)}">See all ${topic.count} on ${topic.topic === null ? "the list of all findings" : "the topic’s page"}</a></p>
` : ""}</section>
`)}</div>
</section>
${rule}
<section aria-labelledby="map-list">
<h2 id="map-list">The map as a list</h2>
<p>The same findings, topic by topic, in the map’s order, each with its points.</p>
${model.topics.map((topic) => html`<h3>${topicName(topic)}</h3>
<ul class="finding-list">
${topic.findings.map((entry) => {
    const reasons = pointWords(entry);
    return findingItem(entry.finding, html`<p class="meta">On the map: ${pointsText(entry.points.total)}${reasons.length === 0 ? "" : ` (${reasons.join(", ")})`}.</p>`);
  })}</ul>
`)}</section>`}`;
  return page({
    path: MAP_PATH,
    noindex: unreviewedOnly(model.topics.flatMap(({ findings }) => findings.map(({ finding }) => finding))),
    title: "Findings map | AskRigor Atlas",
    description: "Published findings in the AskRigor Atlas as circles, one cluster per topic, sized by a stated rule.",
    current: "map",
    reader,
    body,
  });
}

// A finding page --------------------------------------------------------------------------------------------------------

/**
 * What an unreviewed shown finding's status says of the quick-answer test (owner answer 240a): a finding shown because it
 * passed says a quick AI answer misses it; one shown because it challenges the usual view says so from its stored verdict
 * (the owner, 6 Nov 2026), and a headline or a fail means a quick AI answer may already give it. A finding kept for
 * research hasn't passed the test, so it says neither. Without a mark, it says the test found a quick AI answer misses
 * it only when its publication records that the test's own showing showed it with the verdict pass (shown_by
 * quick_answer_test and shown_test_verdict pass, migration 0041): one the owner published or showed, one the save showed
 * at once, one the test showed with another verdict, and one whose route isn't recorded say nothing of the test,
 * whatever the settings are now (Codex's review of 17 Nov 2026, finding 4, its re-review and its third review).
 */
export function quickAnswerMisses(finding: ShownFinding): boolean {
  return !finding.kept && (finding.challenge!==null ? finding.challenge.verdict==="pass" :
    finding.shownBy==="quick_answer_test" && finding.shownTestVerdict==="pass");
}
function quickAnswerWords(finding: ShownFinding): string {
  if (finding.kept) return "";
  if (quickAnswerMisses(finding)) return `${QUICK_ANSWER_MISSES_IT} `;
  return finding.challenge !== null ? `${SHOWN_AS_A_CHALLENGE} ` : "";
}

/** The usual view a finding challenges, with its source's link, as a sentence. */
function usualViewLine(challenge: ShownChallenge): SafeHtml {
  return html`The usual view: ${withoutEndPunctuation(challenge.usualView)} (<a href="${challenge.sourceUrl}" rel="nofollow noopener noreferrer">${challenge.sourceLabel}</a>).`;
}

/**
 * The box on a finding's page that says it challenges the usual view (the owner, 6 Nov 2026). A finding kept for research
 * hasn't been shown on the quick-answer test, so its box says nothing of it (the review of #422), as its status doesn't.
 */
function challengeBox(finding: ShownFinding): SafeHtml | "" {
  const challenge = finding.challenge;
  if (challenge === null) return "";
  const quickAnswer = finding.kept ? "" : challenge.verdict === "pass" ? `${QUICK_ANSWER_MISSES_IT} `
    : `${SHOWN_AS_A_CHALLENGE} `;
  return html`<section class="notice challenge" aria-labelledby="challenge">
<h2 id="challenge">It challenges the usual view</h2>
<p>${usualViewLine(challenge)}</p>
<p>This finding goes against it. ${quickAnswer}Its limits stay as this page gives them: how sure it is, whom it applies to and what would change it.</p>
<p><a href="${CHALLENGES_PATH}">See the findings that challenge the usual view</a></p>
</section>
`;
}

/** The date is the finding's recorded acceptance/review date, not the reader summary's date. */
function findingReviewLine(status: Exclude<ShownFinding["status"], { kind: "unreviewed" }>): SafeHtml {
  return status.kind === "lead"
    ? html`AskRigor kept this finding as a lead on ${day(status.checkedOn)}. Its review process uses AI.`
    : html`AskRigor accepted this finding on ${day(status.checkedOn)}. Its review process uses AI.`;
}

function readerReviewLine(status: Exclude<ShownFinding["status"], { kind: "unreviewed" }>): SafeHtml {
  const accepted = findingReviewLine(status);
  switch (status.kind) {
    case "checked": return html`${accepted} That doesn’t make the result certain.`;
    case "lead": return accepted;
    case "superseded": return html`${accepted} A newer finding replaces it.`;
    case "contested": return html`${accepted} Another accepted finding disagrees.`;
  }
}

function statusBlock(finding: ShownFinding, readerLayout = false): SafeHtml {
  const status = finding.status;
  if (status.kind === "unreviewed") {
    return html`<div class="status status-unreviewed">
<p class="status-label">${NOT_CHECKED_LABEL}</p>
<p class="ai-label">${AI_LABEL}.</p>
${needsChecking(finding) ? html`<p class="badge badge-needs-checking">${NEEDS_CHECKING_LABEL}</p>
` : ""}<p>${quickAnswerWords(finding)}AskRigor’s owner has not reviewed it yet.${needsChecking(finding)
    ? " Its claim is strong, so it needs checking before anyone relies on it." : ""}</p>
</div>`;
  }
  const checked = readerLayout ? readerReviewLine(status) : findingReviewLine(status);
  let detail: SafeHtml;
  let label = statusWords(status.kind, readerLayout);
  switch (status.kind) {
    case "checked":
      detail = checked;
      break;
    case "contested": {
      const partners = finding.contested;
      detail = partners.length === 0
        ? readerLayout ? checked : html`${checked} Another checked finding disagrees with it.`
        : html`${checked} ${partners.map((partner, index) => html`${index === 0 ? "" : " "}${relatedLink(partner)} disagrees with it on ${disagreementWords(partner.disagreement)}.`)}`;
      break;
    }
    case "lead":
      if (!readerLayout) {
        detail = html`${checked} No verified basis backs it yet.`;
      } else {
        const missing = finding.verifiedBases.length === 0;
        label = missing ? "Lead: finding reviewed, no AskRigor research check on record" : "Lead: finding reviewed";
        detail = html`${checked}${missing
          ? " None of AskRigor’s own checks of the research behind it is on record yet."
          : ""}${finding.research.some(({ retraction }) => retraction === "corrected_or_updated")
          ? " A paper was corrected or updated." : ""}`;
      }
      break;
    case "superseded":
      detail = readerLayout
        ? finding.replacedBy.length === 0 ? checked : html`${checked} Replacement: ${joined(finding.replacedBy.map(relatedLink), ", ")}.`
        : finding.replacedBy.length === 0 ? html`${checked} A newer finding replaces it.`
          : html`${checked} A newer finding replaces it: ${joined(finding.replacedBy.map(relatedLink), ", ")}.`;
      break;
  }
  return html`<div class="status status-${status.kind}">
<p class="status-label">${label}</p>
<p>${detail}</p>
</div>`;
}

const DEFAULT_COUNTED = { singular: "person", plural: "people" };
type Counted = NonNullable<AtlasReaderText["counted"]>;

function figure(entry: ShownNumber, firm = true, counted: Counted = DEFAULT_COUNTED, showDifference = true): SafeHtml {
  const counts = {
    option: entry.option,
    option_events: entry.optionEvents,
    option_total: entry.optionTotal,
    comparator: entry.comparator,
    comparator_events: entry.comparatorEvents,
    comparator_total: entry.comparatorTotal,
  };
  // The two groups and the difference between their rates, by the helpers finalize_research and the owner's
  // acceptance check figures with.
  const [option, comparator] = binaryGroups(counts);
  const contrast = binaryContrast(counts);
  // Owner answer 225a: the difference out of 100 with its 95% range, and a number needed only when the range leaves
  // out no difference.
  const range = differenceRange(counts);
  const difference = html`<p>Estimated difference: ${differenceWords(range.difference)} out of 100 with ${option.name} than with ${comparator.name} (95% range: ${differenceWords(range.lower, "0")} to ${differenceWords(range.upper, "0")}).</p>
`;
  let needed: SafeHtml;
  if (contrast === undefined) {
    needed = html`The two groups’ rates are the same, so there is no number needed to treat or harm.`;
  } else if (!range.clear) {
    needed = html`No number needed to treat or harm is shown, because ${zeroInclusiveRangeReason(range.lower, range.upper, counted.plural === "people" ? "" : counted.plural)}.`;
  } else {
    // The option did better when a larger share had an outcome more people should have, or a smaller share one fewer
    // should (atlasNumbersProblems reads it the same way).
    const optionBetter = contrast.optionHigher === (entry.better === "more");
    needed = html`${firm ? html`<strong>Number needed to ${optionBetter ? "treat" : "harm"}: ${contrast.roundedUp}</strong>. ` : ""}About 1 in ${contrast.roundedUp} ${contrast.optionHigher ? "more" : "fewer"} ${counted.plural} had this outcome with ${option.name} than with ${comparator.name}.`;
  }
  return html`<figure class="figure">
<figcaption><strong>${withoutEndPunctuation(entry.outcome)}</strong>, over ${withoutEndPunctuation(entry.followUp)} (${entry.better === "more" ? "more" : "fewer"} is better)</figcaption>
<table>
<thead><tr><th scope="col">Group</th><th scope="col">${counted.plural[0]!.toUpperCase() + counted.plural.slice(1)} with the outcome</th><th scope="col">Out of 100</th></tr></thead>
<tbody>
${[option, comparator].map(({ name, events, total }) => html`<tr><th scope="row">${name}</th><td>${events} of ${total}</td><td>${outOf100(events / total)}</td></tr>
`)}</tbody>
</table>
${showDifference ? difference : ""}<p>${needed}</p>
${entry.harmsNoneFound ? html`<p>No harms were found over the same follow-up.</p>` : ""}${entry.source === null ? ""
    : html`<p class="meta">From ${sourceName(entry.source)}.</p>
`}</figure>
`;
}

/** A source by its title and year, or its first identifier when no public record gave a title. */
function sourceName(entry: ShownSource): SafeHtml {
  if (entry.title !== null) return html`<cite>${entry.title}</cite>${entry.year === null ? "" : html` (${entry.year})`}`;
  const link = entry.identifiers.map(sourceLink).find((found) => found !== undefined);
  return html`${link?.text ?? "a study"}`;
}

/**
 * Owner answer 307b: the YouTube videos that the person whose question the research answered named, each as a plain
 * link to its watch page under fixed words (namedVideoAnchor, the one YouTube link the last check lets a page hold).
 * The Atlas holds nothing else of a video: no title, channel, count or comment.
 */
function namedVideosSection(links: readonly string[]): SafeHtml | "" {
  const anchors = links.flatMap((link) => {
    const anchor = namedVideoAnchor(link);
    return anchor === undefined ? [] : [new SafeHtml(anchor)];
  });
  if (anchors.length === 0) return "";
  const one = anchors.length === 1;
  return html`<section aria-labelledby="videos">
<h2 id="videos">${one ? "The video this is about" : "The videos this is about"}</h2>
<p>${one ? "It was" : "They were"} named by the person whose question this research answered. AskRigor links ${one ? "it" : "them"} as given and holds nothing else about ${one ? "it" : "them"}; the finding rests on the sources below, not on the video.</p>
<ul class="video-list">
${anchors.map((anchor, index) => html`<li>${one ? "" : `Video ${index + 1}: `}${anchor}</li>
`)}</ul>
</section>
`;
}

/**
 * The research behind a finding (owner answer 252a), source by source: its title and links, a retraction or concern
 * notice, how AskRigor read it and whether its printed figures match its own data, the paper's own sentence and
 * conclusion found word for word, and the strongest thing against the finding, in AskRigor's words.
 */
// Owner answer 598a: this is AskRigor's own published fourth edition, not a caller's submitted/read address.
// Only the exact accepted finding and one matched, unmarked citation can display this companion link.
const WITHDRAWAL_REPORT = {
  question: "In the medicine withdrawals we traced, who took the first recorded step to remove the medicine?",
  claim: "In 41 cases of a medicine leaving the market, we looked for the earliest decision, advice or request on record to withdraw it. It came from the authority that oversees medicines in 13 of 19 EU safety withdrawals from 2002–2011, and from the maker in 5. In a second list of 22 later EU or US cases, some withdrawn for too little benefit, it was 13 and 7. The rest were unclear. AIs did the sorting; no person has checked it. This can't show how many harmful medicines stay on sale.",
  identifier: "In the withdrawals we traced, regulators acted first more often than the makers",
  edition: "Fourth edition, 29 December 2026",
  href: "https://github.com/u-dont-existDOTcom/AskRigor/blob/dc903a4e80c48c9020b682d303aab85424904ddd/docs/research/medicine-withdrawals-who-acted-first/report.md",
} as const;

function withdrawalReportIndex(finding: ShownFinding): number | undefined {
  if (finding.status.kind !== "checked" || finding.question !== WITHDRAWAL_REPORT.question ||
      finding.claim !== WITHDRAWAL_REPORT.claim) return undefined;
  const records = finding.recordCitations ?? [];
  const matches = records.flatMap((record, index) =>
    record.identifier === WITHDRAWAL_REPORT.identifier && record.edition_or_version === WITHDRAWAL_REPORT.edition
      ? [index] : []);
  if (matches.length !== 1) return undefined;
  const index = matches[0]!;
  if (records[index]!.evidence.passage !== "found" || finding.recordCitationsMarked?.includes(index)) return undefined;
  const person = finding.personClaims;
  if (person !== undefined && (person.state !== "read" || person.banner !== null ||
    Object.entries(person.segments).some(([path, segments]) =>
      (path === "claim" || path.startsWith(`recordCitations.${index}.`)) && segments.some(segment => segment.type !== "text")) ||
    Object.keys(person.machine).some(path => path === "claim" || path.startsWith(`recordCitations.${index}.`)))) return undefined;
  return index;
}

function recordCitationsSection(finding: ShownFinding): SafeHtml | "" {
  const records = finding.recordCitations;
  const marked = finding.recordCitationsMarked ?? [];
  const companion = withdrawalReportIndex(finding);
  if (!records?.length) return "";
  return html`<section aria-labelledby="record-citations">
<h2 id="record-citations">Reports, books and archival records</h2>
${records.map((record, index) => html`<article><h3>${record.identifier}</h3>
<p>${record.edition_or_version} · ${record.locator}</p>
${marked.includes(index) ? html`<p>Some text in this citation has been marked or left out by the person-claim check. The match refers to the original passage.</p>
<p>${record.passage}</p>` : html`<blockquote>${record.passage}</blockquote>`}
<p>Cited for: ${record.claim}</p>
<p>${atlasRecordEvidenceLabel(record)} ${atlasRecordLocatorLabel(record)} Issuer and record identity unverified.</p>
${record.issuer === undefined ? "" : html`<p>Issuer supplied by the researcher: ${record.issuer}</p>`}
${companion === index ? html`<p><a href="${WITHDRAWAL_REPORT.href}" rel="noreferrer noopener">Open AskRigor's report: fourth edition, 29 December 2026</a></p>
<p>AIs did the sorting; no person has checked it.</p>
` : ""}${record.evidence.passage === "unread" ? "" : html`<details><summary>Fingerprints of the text that was read</summary>
<dl><dt>Receipt SHA-256</dt><dd><code>${record.evidence.receipt.receipt_sha256}</code></dd>
<dt>Page digest</dt><dd><code>${record.evidence.receipt.page_digest}</code></dd>
<dt>Text digest</dt><dd><code>${record.evidence.receipt.text_digest}</code></dd></dl></details>`}</article>`)}
</section>`;
}

function researchSection(research: readonly ShownResearchSource[]): SafeHtml | "" {
  if (research.length === 0) return "";
  return html`<section aria-labelledby="research">
<h2 id="research">The research behind it</h2>
<p>Each source this finding rests on, with how AskRigor read it. Words in quotation blocks are the paper’s own, which AskRigor found word for word in a text it fetched itself; the strongest thing against the finding is in AskRigor’s words.</p>
${research.map(researchSource)}</section>
`;
}

function researchSource(entry: ShownResearchSource): SafeHtml {
  const links = entry.source.identifiers.flatMap((identifier) => {
    const link = sourceLink(identifier);
    return link === undefined ? [] : [html`<a href="${link.href}">${link.text}</a>`];
  });
  const retraction = entry.retraction === null ? undefined : RETRACTION_WORDS[entry.retraction];
  return html`<article class="research-source">
<h3>${sourceName(entry.source)}</h3>
${links.length === 0 ? "" : html`<p class="meta">${joined(links, " · ")}</p>
`}${retraction === undefined ? "" : html`<p class="error-line" role="note">${retraction}</p>
`}${entry.read === null ? "" : html`<p><strong>How AskRigor read it:</strong> ${READ_WORDS[entry.read]}.${entry.figures === null ? ""
    : html` ${FIGURES_WORDS[entry.figures]}`}</p>
`}${entry.lines.map(quoteLine)}</article>
`;
}

function quoteLine(line: ShownQuoteLine): SafeHtml {
  const found = (section: string | null) =>
    html`Found word for word in ${QUOTE_TEXT_WORDS[line.text]}${section === null ? "" : html`, in ${section}`}.`;
  return html`${line.sentence === null ? "" : html`<blockquote class="quote"><p>${line.sentence}</p>
<footer>The paper’s sentence behind this finding. ${found(line.sentenceSection)}</footer></blockquote>
`}${line.conclusion === null ? "" : html`<blockquote class="quote"><p>${line.conclusion}</p>
<footer>The paper’s own conclusion. ${found(line.conclusionSection)}</footer></blockquote>
`}<p><strong>The strongest thing against it</strong> (AskRigor’s words): ${line.against}</p>
`;
}

const STUDIES_WORDS: Readonly<Record<AtlasForumSignalStudies, string>> = {
  corroborated: "Studies agree with these reports.",
  contradicted: "Studies that measured it the way these reports did found otherwise.",
  support_not_located: "No studies on this were found in the searches made for this research. That doesn’t count against these reports.",
  outcome_mismatch: "",
};

const people = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

/** The forum a published thread link is on, as a reader knows it: its host in Unicode, as its community shows. */
function threadSite(link: string): string {
  try {
    const host = new URL(link).hostname.toLowerCase().replace(/^www\./u, "");
    return host === "reddit.com" || host.endsWith(".reddit.com") ? "Reddit" : shownCommunity(host);
  } catch {
    return "a forum";
  }
}

/**
 * What people report (owner answer 252a): AskRigor's counts of people by outcome and how good their reports are, a way it
 * could work, labelled as a mechanism, how studies relate to the reports in plain words, and the threads read, as links
 * with their communities. Never a username or anything a person wrote.
 */
function peopleSection(signal: ShownForumSignal | null): SafeHtml | "" {
  if (signal === null) return "";
  const { better, noChange, worse, mixed } = signal.people;
  const total = better + noChange + worse + mixed;
  const studies = signal.studies === "outcome_mismatch"
    ? html`The studies found measured something else: ${signal.studiesMeasured ?? "not the outcome these reports describe"}. They don’t count against these reports.`
    : html`${STUDIES_WORDS[signal.studies]}`;
  return html`<section aria-labelledby="people">
<h2 id="people">What people report</h2>
<p>From ${signal.threadsRead} forum ${signal.threadsRead === 1 ? "thread" : "threads"} AskRigor’s own reader read${signal.communities.length === 0 ? ""
    : html`, in ${joined(signal.communities.map((community) => html`${community}`), ", ")}`}. AskRigor counts people, not comments, and quotes no one.</p>
<dl class="facts">
<dt>Better</dt><dd>${people(better)}</dd>
<dt>No change</dt><dd>${people(noChange)}</dd>
<dt>Worse</dt><dd>${people(worse)}</dd>
<dt>Mixed</dt><dd>${people(mixed)}</dd>
</dl>
<p><strong>How good the reports are:</strong> of ${people(total)}, ${signal.quality.detailed} gave the details (what, how much, how long, and what else changed at the same time), ${signal.quality.measured} measured the change, and ${signal.quality.bare} wrote a bare one-liner.</p>
${signal.mechanism === null ? "" : html`<p><strong>A way it could work</strong> (a mechanism, in AskRigor’s words: it makes the reports plausible, but it isn’t a result): ${signal.mechanism}</p>
`}<p><strong>Studies:</strong> ${studies}</p>
${signal.threads.length === 0 ? "" : html`<ul class="thread-list">
${signal.threads.map((link, index) => html`<li><a href="${link}" rel="nofollow noopener noreferrer">Thread ${index + 1}</a> on ${threadSite(link)}</li>
`)}</ul>
`}</section>
`;
}

function search(entry: ShownSearch): SafeHtml {
  return html`<li><strong>${DATABASE_WORDS[entry.database]}</strong>: <code>${entry.query}</code>${entry.dateRange === null ? ""
    : html` (published ${day(entry.dateRange.start)} to ${day(entry.dateRange.end)})`}</li>
`;
}

function source(entry: ShownSource): SafeHtml | "" {
  const links = entry.identifiers.flatMap((identifier) => {
    const link = sourceLink(identifier);
    return link === undefined ? [] : [html`<a href="${link.href}">${link.text}</a>`];
  });
  if (links.length === 0) return "";
  const named = entry.title === null ? ""
    : html`<cite>${entry.title}</cite>${entry.year === null ? "" : html` (${entry.year})`}. `;
  return html`<li>${named}${joined(links, " · ")}</li>
`;
}

/** What the card's research found: every finding the pages show from it, this one marked and the others linked. */
function cardFindings(finding: ShownFinding, siblings: readonly ShownFinding[]): SafeHtml | "" {
  if (siblings.length === 0) return "";
  const all = [finding, ...siblings].sort((left, right) =>
    Number(left.publicationNumber.slice(2)) - Number(right.publicationNumber.slice(2)));
  return html`<section aria-labelledby="card-findings">
<h2 id="card-findings">What this research found</h2>
<p>${all.length} findings from the same research are published here. Each has its own page.</p>
<ol class="card-findings">
${all.map((entry) => html`<li${entry === finding ? html` aria-current="page"` : ""}>${badge(entry)}
<p class="finding-claim">${entry === finding ? html`<strong>This finding:</strong> ${entry.reader?.title ?? entry.claim}`
    : html`<a href="${findingPath(entry.publicationNumber)}">${entry.reader?.title ?? entry.claim}</a>`}</p>
${entry.certainty === null ? "" : html`<p class="meta">${listCertainty(entry)}</p>
`}</li>
`)}</ol>
</section>
`;
}

// The terms' approved words for comments (decision 171, section 1), shown by the comment form.
const COMMENT_RULES = "Comments in the Atlas must be about the finding. Your own experiences are welcome, and comments " +
  "are not medical advice. Don't post contact details, personal information about anyone else, advertising or harassment.";

export function hiddenFields(token: string, returnPath: string): SafeHtml {
  return html`<input type="hidden" name="csrf" value="${token}"><input type="hidden" name="return" value="${returnPath}">`;
}

/**
 * Votes and comments (decision 171, section 4E): the totals and the comments that show, a report button on each, and,
 * for a signed-in reader, the vote, comment and delete forms and an account link; for anyone
 * else, the sign-in link. Every form posts to this origin with its token. Nothing renders while votes and comments are
 * switched off.
 */
function participation(publicationNumber: string, view: AtlasFindingParticipationView | undefined): SafeHtml | "" {
  if (view === undefined) return "";
  const path = findingPath(publicationNumber);
  const viewer = view.viewer;
  const votes = html`<section aria-labelledby="votes">
<h2 id="votes">Votes</h2>
<p class="totals">Agree: <strong>${view.totals.agree}</strong> · Disagree: <strong>${view.totals.disagree}</strong></p>
${viewer === null ? html`<p><a href="${view.signInHref}">Sign in with your AskRigor account</a> to vote or comment.</p>`
    : html`<form method="post" action="${path}/vote" class="vote-form">
${hiddenFields(viewer.tokens.vote, path)}
<button type="submit" name="vote" value="agree">Agree</button>
<button type="submit" name="vote" value="disagree">Disagree</button>
${viewer.vote === null ? "" : html`<button type="submit" name="vote" value="clear" class="quiet">Withdraw my vote</button>
`}</form>
<p class="meta">${viewer.vote === null ? "You have not voted on this finding." : html`Your vote: ${viewer.vote}.`}</p>`}
</section>
`;
  const comments = html`<section aria-labelledby="comments">
<h2 id="comments">Comments</h2>
${view.comments.length === 0 ? html`<p>No comments yet.</p>` : html`<ol class="comment-list">
${view.comments.map((comment) => html`<li class="comment" id="${comment.publicId}">
<p class="meta"><strong><bdi>${comment.displayName}</bdi></strong> <span class="marker" title="The same mark on one commenter's comments under this name">#${comment.marker}</span> · ${day(comment.postedAt)}</p>
<p class="comment-body" dir="auto">${comment.body}</p>
<div class="comment-actions">
${comment.deleteToken === null ? "" : html`<form method="post" action="/atlas/comments/${comment.publicId}/delete">
${hiddenFields(comment.deleteToken, path)}
<button type="submit" class="quiet">Delete my comment</button>
</form>
`}<form method="post" action="/atlas/comments/${comment.publicId}/report">
${hiddenFields(comment.reportToken, path)}
<button type="submit" class="quiet">Report</button>
</form>
</div>
</li>
`)}</ol>`}
${view.olderHref === null ? "" : html`<p><a href="${view.olderHref}">Older comments</a></p>
`}${viewer === null ? "" : viewer.stopped ? html`<p class="error-line">Your account can't comment in the Atlas.</p>`
    : html`<form method="post" action="${path}/comments" class="comment-form">
${hiddenFields(viewer.tokens.comment, path)}
${viewer.displayName !== null ? "" : html`<p><label for="display-name">Your display name, shown with your comments</label>
<input id="display-name" name="displayName" maxlength="40" required autocomplete="nickname" value="${view.draft?.displayName ?? ""}"></p>
`}<p><label for="comment-body">Your comment</label>
<textarea id="comment-body" name="body" rows="5" maxlength="2000" required>${view.draft?.body ?? ""}</textarea></p>
<p class="aside">${COMMENT_RULES} See the <a href="${CANONICAL_ORIGIN}/terms">terms</a>.</p>
<button type="submit">Post comment</button>
</form>`}
${viewer === null ? "" : html`<p><a href="${ACCOUNT_PATH}">Your account</a>, to find your votes and comments and manage your account</p>`}
</section>
`;
  return html`<div class="participation">
${view.notice === null ? "" : html`<p class="notice-line" role="status">${view.notice}</p>
`}${view.tenantSignOutHref === null ? "" : tenantSignOutLine(view.tenantSignOutHref)}${view.error === null ? "" : html`<p class="error-line" role="alert">${view.error}</p>
`}${votes}${comments}</div>
`;
}

function checkedSourceLinks(sources: readonly AtlasClaimSourceLink[]): SafeHtml {
  const groups = checkedSourceGroups(sources);
  const link = (href: string, label: string | number) =>
    html`<a href="${href}" rel="nofollow noopener noreferrer">${label}</a>`;
  return joined(groups.map(({ name, links }, index) =>
    html`${checkedSourceSeparator(index, groups.length)}${links.length === 1 ? link(links[0]!, name)
      : html`${name} (${joined(links.map((href, i) => link(href, i + 1)), ", ")})`}`), "");
}

/**
 * Atlas Release B: a finding's own text with each mark styled apart, before its sentence (design 4.4; the owner's
 * wording): "Unverified claim of [kind]" in bold, then where it came from and "It might be false.", then the claim.
 * The plain form (the finding's field) carries the same words in brackets, for every other format.
 */
function personText(finding: ShownFinding, path: "claim" | "question" | "usualAnswer" | "appliesTo" | "subject" |
  "whyNotUsual" | "whatWouldChangeIt"): SafeHtml | string {
  return personSegmentsText(finding, path, finding[path] ?? "");
}
function personSegmentsText(finding: ShownFinding, path: string, fallback: string): SafeHtml | string {
  const segments: PersonSegment[] | undefined = finding.personClaims?.segments[path];
  if (segments === undefined) return fallback;
  return joined(segments.map((segment) => segment.type === "text" ? html`${segment.text}`
    : segment.type === "note" ? html`<span class="person-note">${segment.text}</span>`
      : segment.type === "checked" ? html`<span class="person-note">Checked against ${checkedSourceLinks(segment.sources)}${checkedSourceEnding(segment.date)}</span>`
      : html`<span class="person-mark"><strong>${segment.head}</strong> · ${segment.line}${segment.href === null ? ""
        : html` <a href="${segment.href}" rel="nofollow ugc">(${segment.hrefText ?? "the thread"})</a>`}</span> ${segment.text}`),
  " ");
}

function personBanner(finding: ShownFinding): SafeHtml | "" {
  const banner = finding.personClaims?.banner;
  return banner === null || banner === undefined ? "" : html`<p class="notice-line person-banner" role="note">${banner}</p>
`;
}

/** Every finding carries the correction link while the mark is on (design 4.6). */
function personDisputeLine(finding: ShownFinding): SafeHtml | "" {
  return finding.personClaims === undefined ? "" : html`<p class="person-dispute"><a href="${findingPath(finding.publicationNumber)}/person" rel="nofollow">${PERSON_DISPUTE_LINK}</a></p>
`;
}

/** Shared section, independent of the reader layout. */
export function renderOfficialWarningsSection(finding: ShownFinding): SafeHtml | "" {
  if (finding.officialWarnings === undefined && !finding.officialWarningsWithheld) return "";
  return html`<section class="official-warnings" aria-labelledby="official-warnings">
<h2 id="official-warnings">Official warnings</h2>
${finding.officialWarningsWithheld ? html`<p>Official warnings are on record for this page. They are not shown until their text has been checked for statements about people.</p>` : ""}
${(finding.officialWarnings ?? []).map((block, bi) => html`<div class="warning-source">
${block.withheld ? html`<p>Official warnings are on record for this page. They are not shown until their text has been checked for statements about people.</p>` : ""}
${block.lines.map((line, li) => html`<p>${personSegmentsText(finding, `officialWarnings.${bi}.lines.${li}`, line)}</p>`)}
${block.link === null ? "" : html`<p><a href="${block.link}" rel="noopener nofollow">${block.linkText}</a></p>`}
</div>`)}
</section>
`;
}

export function renderAtlasFinding(model: AtlasFindingModel, participationView?: AtlasFindingParticipationView,
  reader?: AtlasPageReader): string {
  if (model.readerLayout === true && model.finding.readerSummaryTakenOff) {
    return atlasReaderLayout.run(false, () => renderAtlasFinding({ ...model, readerLayout: false }, participationView, reader));
  }
  if (model.readerLayout === true) return atlasReaderLayout.run(true, () => renderReaderFinding(model, participationView, reader));
  const finding = model.finding;
  const status = finding.status;
  const facts: SafeHtml[] = [];
  if (finding.certainty !== null) {
    facts.push(html`<dt>How sure</dt><dd>${CERTAINTY_WORDS[finding.certainty]} <span class="aside">(AskRigor’s rating, not formal GRADE)</span></dd>`);
  }
  if (finding.fundingFlag !== undefined) facts.push(html`<dt>Study funding</dt><dd>${FUNDING_LABELS[finding.fundingFlag]}</dd>`);
  if (finding.appliesTo !== null) facts.push(html`<dt>Whom it applies to</dt><dd>${personText(finding, "appliesTo")}</dd>`);
  if (finding.kind !== null) facts.push(html`<dt>Kind</dt><dd>${KIND_WORDS[finding.kind]}</dd>`);
  if (finding.subject !== null) {
    facts.push(html`<dt>Subject</dt><dd>${personText(finding, "subject")}${finding.subjectType === null ? "" : html` (${finding.subjectType})`}</dd>`);
  }
  if (finding.direction !== null) facts.push(html`<dt>Direction</dt><dd>${DIRECTION_WORDS[finding.direction]}</dd>`);
  if (finding.verifiedBases.length > 0) {
    facts.push(html`<dt>What the research verified</dt><dd>${joined(finding.verifiedBases.map((basis) => html`${BASIS_WORDS[basis]}`), "; ")}</dd>`);
  }
  // Owner answer 311a: who did what, when the app that ran the research made the final check's AI readings.
  if (finding.aiReadings === "caller") facts.push(html`<dt>Who checked it</dt><dd>${ATLAS_CALLER_READINGS_SENTENCE}</dd>`);
  const dates: SafeHtml[] = [html`${finding.publicationNumber}`];
  if (status.kind !== "unreviewed") dates.push(html`Atlas number ${status.atlasNumber}`);
  if (finding.savedOn !== null) dates.push(html`Saved ${day(finding.savedOn)}`);
  if (status.kind !== "unreviewed") {
    dates.push(html`${status.kind === "lead" ? "Reviewed" : "Checked"} by supervisors ${day(status.checkedOn)}`);
  }
  if (finding.researchCheckedOn !== null) dates.push(html`Research last checked ${day(finding.researchCheckedOn)}`);
  if (finding.askrigorVersion !== null) dates.push(html`AskRigor ${finding.askrigorVersion}`);
  const sources = finding.sources.map(source).filter((item): item is SafeHtml => item !== "");
  // The question its research answered opens the page, or a plain note when it was published without one.
  const question = finding.question !== null ? html`<p class="question"><span class="eyebrow">The question</span> ${personText(finding, "question")}</p>`
    : html`<p class="question question-missing">This finding was published without the question its research answered${finding.topic === null
      ? ", and without a topic." : html`. Its topic: <a href="${topicPath(finding.topic.key)}">${finding.topic.label}</a>.`}</p>`;
  // The usual answer, then why this finding isn't it; without the usual answer, the why alone, as before.
  const usual = finding.usualAnswer !== null ? html`<section aria-labelledby="usual">
<h2 id="usual">The usual answer</h2>
<p>What a quick, ordinary answer would say: ${personText(finding, "usualAnswer")}</p>
${finding.whyNotUsual === null ? "" : html`<p><strong>Why this finding isn’t it:</strong> ${personText(finding, "whyNotUsual")}</p>
`}</section>
` : finding.whyNotUsual === null ? "" : html`<section aria-labelledby="usual">
<h2 id="usual">Why this isn’t the usual answer</h2>
<p>${personText(finding, "whyNotUsual")}</p>
</section>
`;

  const body = html`<p class="breadcrumbs"><a href="/atlas">Atlas</a>${finding.topic === null ? ""
    : html` › <a href="${topicPath(finding.topic.key)}">${finding.topic.label}</a>`}</p>
 ${atlasTopicFamily("inositol") !== undefined &&
  /inositol|phytate|phytic acid|\bip6\b|pinitol/iu.test(`${finding.claim} ${finding.topic?.label ?? ""}`)
    ? html`<p><a href="${topicPath("inositol")}">Inositol: all forms, benefits, and risks</a></p>`
    : ""}
${finding.kept ? html`<p class="notice-line" role="note">${KEPT_FOR_RESEARCH_LINE}</p>
` : ""}${personBanner(finding)}${statusBlock(finding)}
${challengeBox(finding)}${question}
<h1 class="claim">${personText(finding, "claim")}</h1>
<p class="meta">${joined(dates, " · ")}</p>
${facts.length === 0 ? "" : html`<dl class="facts">
${joined(facts, "\n")}
</dl>`}
${usual}${cardFindings(finding, model.siblings)}${finding.numbers.length === 0 ? "" : html`<section aria-labelledby="numbers">
<h2 id="numbers">The numbers</h2>
<p>Each group is shown as how many out of 100 had the outcome. The 95% range of the difference is worked out from the two groups’ counts by Newcombe’s method; it treats the groups as independent, so it does not allow for a crossover or clustered design. A number needed to treat or harm, 1 divided by the difference rounded up, is shown only when that range leaves out no difference. AskRigor works all of them out from the counts.</p>
${finding.numbers.map(entry => figure(entry))}</section>
`}${renderOfficialWarningsSection(finding)}${namedVideosSection(finding.namedVideos)}${researchSection(finding.research)}${recordCitationsSection(finding)}${peopleSection(finding.forumSignal)}${finding.searches.length === 0 ? "" : html`<section aria-labelledby="searches">
<h2 id="searches">What was searched${finding.verifiedBases.includes("zero_record_search") ? ", and found nothing" : ""}</h2>
<ul class="search-list">
${finding.searches.map(search)}</ul>
</section>
`}${finding.whatWouldChangeIt === null ? "" : html`<section aria-labelledby="change">
<h2 id="change">What would change it</h2>
<p>${personText(finding, "whatWouldChangeIt")}</p>
</section>
`}${sources.length === 0 ? "" : html`<section aria-labelledby="sources">
<h2 id="sources">Sources</h2>
<ul class="source-list">
${sources}</ul>
</section>
`}${personDisputeLine(finding)}${participation(finding.publicationNumber, participationView)}`;
  return page({
    path: findingPath(finding.publicationNumber),
    // Kept for research only: out of search engines, like every page no list links to (owner answers 229a and 231a).
    noindex: finding.status.kind === "unreviewed" || finding.kept || finding.personClaims?.noindex === true ||
      model.siblings.some(({ personClaims }) => personClaims?.noindex === true),
    reader,
    // Atlas Release B: an unverified claim about a person is never a title or a description (design 4.4).
    title: `${finding.publicationNumber}: ${finding.personClaims?.neutralTitle ?? shortened(finding.personClaims?.metadataClaim ?? finding.claim, 70)} | AskRigor Atlas`,
    description: finding.personClaims?.neutralDescription ?? shortened(finding.personClaims?.metadataClaim ?? finding.claim, 160),
    body,
  });
}

// The reader layout -----------------------------------------------------------------------------------------------------

/** How sure, as filled steps out of four: very low, low, moderate, high. */
const SURE_STEPS = { very_low: 1, low: 2, moderate: 3, high: 4 } as const;

function sureSteps(certainty: NonNullable<ShownFinding["certainty"]>): SafeHtml {
  const filled = SURE_STEPS[certainty];
  return html`<span class="sure-steps" aria-hidden="true">${[1, 2, 3, 4].map((step) =>
    html`<span class="sure-step${step <= filled ? " sure-on" : ""}"></span>`)}</span>`;
}

/**
 * Who has checked it, in one line under the title (owner answer 224a: every finding no person has reviewed is labelled).
 * A contested, lead or superseded finding keeps the whole status block, whose links say what disagrees or replaces it.
 * The day of the research is at the top of "At a glance" (researchDayLine).
 */
function labelLine(finding: ShownFinding): SafeHtml {
  const status = finding.status;
  if (status.kind === "unreviewed") {
    return html`<p class="label-line"><span class="badge badge-unreviewed">${AI_LABEL}</span>${needsChecking(finding)
      ? html` <span class="badge badge-needs-checking">${NEEDS_CHECKING_LABEL}</span>` : ""}</p>
`;
  }
  if (status.kind === "checked") {
    return html`<p class="label-line"><span class="badge badge-page-checked">${statusWords("checked", true)}</span> <span class="aside">${readerReviewLine(status)}</span></p>
`;
  }
  return statusBlock(finding, true);
}

/**
 * When the research was done, or last checked once reviewed, at the top of the page beside what it found rather than at
 * the bottom (the Atlas's next design, 1 Dec 2026, section 4; Cochrane's "how up to date" near the top).
 */
function researchDayLine(finding: ShownFinding): SafeHtml | "" {
  if (finding.status.kind !== "unreviewed") {
    return finding.researchCheckedOn === null ? ""
      : html`<p class="research-day">Research last checked ${day(finding.researchCheckedOn)}</p>
`;
  }
  return finding.savedOn === null ? "" : html`<p class="research-day">Research done ${day(finding.savedOn)}</p>
`;
}

/**
 * How much, when the finding has no reader text: each group out of 100 from its first figure's counts, worked out as
 * "The numbers" works them out; otherwise a plain note that it gives no counts.
 */
function countsLine(finding: ShownFinding): SafeHtml {
  const entry = finding.numbers[0];
  if (entry === undefined) {
    return html`This finding gives no counts for each group; what was measured is in the research below.`;
  }
  const [option, comparator] = binaryGroups({
    option: entry.option, option_events: entry.optionEvents, option_total: entry.optionTotal,
    comparator: entry.comparator, comparator_events: entry.comparatorEvents, comparator_total: entry.comparatorTotal,
  });
  return html`${withoutEndPunctuation(entry.outcome)}: ${outOf100(option.events / option.total)} in 100 with ${option.name}, ${outOf100(comparator.events / comparator.total)} in 100 with ${comparator.name}, over ${withoutEndPunctuation(entry.followUp)}.`;
}

type ReaderSourceLink = { href: string; text: string };
interface ReaderSourceGroup {
  links: ReaderSourceLink[];
  numberLinks: ReaderSourceLink[];
  title: string | null;
  year: number | null;
  summaryOnly: boolean;
}

function readerSourceLink(identifier: { scheme: string; value: string }): ReaderSourceLink | undefined {
  const names = { doi: "DOI record", pmid: "PubMed record", pmcid: "PubMed Central record", nct: "ClinicalTrials.gov record" };
  if (!Object.hasOwn(names, identifier.scheme)) return undefined;
  const link = sourceLink(identifier);
  return link === undefined ? undefined : { href: link.href,
    text: `${names[identifier.scheme as keyof typeof names]} ${identifier.value}` };
}

/** Join only exact canonical links, including source families the public record already groups together. */
function readerSources(finding: ShownFinding): ReaderSourceGroup[] {
  const groups: ReaderSourceGroup[] = [];
  const distinct = (links: ReaderSourceLink[]) => [...new Map(links.map(link => [link.href, link])).values()];
  for (const entry of finding.sources) {
    const links = distinct(entry.identifiers.flatMap(id => readerSourceLink(id) ?? []));
    if (links.length === 0) continue;
    const matches = groups.filter(group => group.links.some(link => links.some(other => other.href === link.href)));
    const group: ReaderSourceGroup = {
      links: distinct([...matches.flatMap(match => match.links), ...links]),
      numberLinks: [], title: matches.find(match => match.title !== null)?.title ?? (entry.title?.trim() || null),
      year: matches.find(match => match.year !== null)?.year ?? entry.year,
      summaryOnly: false,
    };
    if (matches.length === 0) groups.push(group);
    else {
      const first = groups.indexOf(matches[0]!);
      for (const match of matches) groups.splice(groups.indexOf(match), 1);
      groups.splice(first, 0, group);
    }
  }
  for (const identifier of finding.reader?.numbersFrom ?? []) {
    const at = identifier.indexOf(":");
    const link = at < 0 ? undefined : readerSourceLink({ scheme: identifier.slice(0, at), value: identifier.slice(at + 1) });
    if (link === undefined) continue;
    let group = groups.find(candidate => candidate.links.some(other => other.href === link.href));
    if (group === undefined) {
      group = { links: [link], numberLinks: [], title: null, year: null, summaryOnly: true };
      groups.push(group);
    }
    if (!group.numberLinks.some(other => other.href === link.href)) group.numberLinks.push(link);
  }
  return groups;
}

function namedReaderLinks(group: ReaderSourceGroup, links: ReaderSourceLink[]): SafeHtml {
  return joined(links.map((link, index) => html`<a href="${link.href}">${index === 0
    ? `${group.title ?? link.text}${group.year === null ? "" : ` (${group.year})`}` : link.text}</a>`), " · ");
}

/** Only the named sources of the summary's figures, with a link for each supplied identifier. */
function numbersFromLine(groups: ReaderSourceGroup[]): SafeHtml | "" {
  const links = groups.filter(group => group.numberLinks.length !== 0)
    .map(group => namedReaderLinks(group, group.numberLinks));
  return links.length === 0 ? "" : html`<p class="meta">Numbers from: ${joined(links, " · ")}</p>
`;
}

/**
 * Pictures of people (the owner's answer 453, part 2a, 2 Dec 2026): each group of a finding's first figure as 100
 * squares, one per person, filled for those who had the outcome, rounded to whole people. Only when how sure is moderate
 * or high, since a picture is remembered longer than its caption; only when the figure's counts are ones the reader text
 * also gives (countsAgreeWithText); and not when both groups round to nobody.
 */
const firmGrade = (certainty: ShownFinding["certainty"]) => certainty === "moderate" || certainty === "high";

function peoplePicture(finding: ShownFinding): SafeHtml | "" {
  const entry = finding.numbers[0];
  if (entry === undefined || !firmGrade(finding.certainty)) return "";
  if (finding.reader !== undefined && !countsAgreeWithText([entry], finding.reader, false)) return "";
  const [option, comparator] = binaryGroups({
    option: entry.option, option_events: entry.optionEvents, option_total: entry.optionTotal,
    comparator: entry.comparator, comparator_events: entry.comparatorEvents, comparator_total: entry.comparatorTotal,
  });
  const groups = [option, comparator].map(({ name, events, total }) => ({ name, filled: Math.round((100 * events) / total),
    exact: outOf100(events / total) }));
  if (groups.every(({ filled }) => filled === 0)) return "";
  const rounded = groups.some(({ filled, exact }) => String(filled) !== exact);
  const counted = finding.reader?.counted ?? DEFAULT_COUNTED;
  const grid = (filled: number) => html`<svg class="people-grid" viewBox="0 0 109 109" aria-hidden="true" focusable="false">${Array.from({ length: 100 }, (_, index) =>
    html`<rect class="${index < filled ? "person person-had" : "person"}" x="${(index % 10) * 11}" y="${Math.floor(index / 10) * 11}" width="9" height="9" rx="1.5"/>`)}</svg>`;
  return html`<figure class="people-picture">
<div class="people-groups">${groups.map(({ name, filled }) => html`<div class="people-group">${grid(filled)}<p><strong>${filled} in 100</strong> with ${name}</p></div>`)}</div>
<figcaption>Each square is one ${counted.singular} out of 100; filled squares had ${withoutEndPunctuation(entry.outcome)}, over ${withoutEndPunctuation(entry.followUp)}${rounded ? `, rounded to whole ${counted.plural}` : ""}.</figcaption>
</figure>`;
}

/**
 * At a glance (the owner's 340c card, top to bottom, and HRP's CountsOutOf100WithEvidenceGrade): when the research was
 * done; how much, as one big line with the fixed word for how sure beside it, then the detail; how sure, as a grade with
 * its reason; whom it applies to; and what was studied.
 */
function glanceSection(finding: ShownFinding, sources: ReaderSourceGroup[]): SafeHtml {
  const text = finding.reader;
  // A grade with an explicit object is one rating of that proposition, not a second hedge on the big result.
  const scopedRating = text?.sureOf !== undefined && finding.certainty !== null
    ? html`<p class="certainty-scope">How sure are we that ${text.sureOf}? <strong>${CERTAINTY_WORDS[finding.certainty]}</strong> <span class="aside">AskRigor’s rating</span></p>
` : "";
  let howMuch: SafeHtml;
  if (text?.howMuchLine !== undefined) {
    howMuch = html`<p class="big-line">${scopedRating === "" ? certaintyCue(finding.certainty) : ""}${text.howMuchLine}</p>
${scopedRating}<p>${text.howMuch}</p>`;
  } else if (text !== undefined) {
    howMuch = scopedRating === "" ? html`${text.howMuch}` : html`<p>${text.howMuch}</p>${scopedRating}`;
  } else if (finding.numbers.length > 0) {
    howMuch = html`<p class="big-line">${certaintyCue(finding.certainty)}${countsLine(finding)}</p>`;
  } else {
    howMuch = countsLine(finding);
  }
  const rows: SafeHtml[] = [html`<dt>How much</dt><dd>${howMuch}${peoplePicture(finding)}</dd>`];
  if (scopedRating !== "") {
    rows.push(html`<dt>Why this rating</dt><dd>${text?.howSureWhy ?? ""}</dd>`);
  } else if (finding.certainty !== null) {
    rows.push(html`<dt>How sure</dt><dd>${sureSteps(finding.certainty)} <strong>${CERTAINTY_WORDS[finding.certainty]}</strong>${text === undefined ? ""
      : html`: ${text.howSureWhy}`} <span class="aside">(AskRigor’s rating)</span></dd>`);
  }
  if (finding.fundingFlag !== undefined) rows.push(html`<dt>Study funding</dt><dd>${FUNDING_LABELS[finding.fundingFlag]}</dd>`);
  if (text !== undefined) rows.push(html`<dt>Who it applies to</dt><dd>${text.who}</dd>`);
  else if (finding.appliesTo !== null) rows.push(html`<dt>Who it applies to</dt><dd>${personText(finding, "appliesTo")}</dd>`);
  if (text !== undefined) rows.push(html`<dt>What was studied</dt><dd>${text.studied}</dd>`);
  return html`<section class="glance" aria-labelledby="glance">
<h2 id="glance">At a glance</h2>
${researchDayLine(finding)}<dl class="glance-facts">
${joined(rows, "\n")}
</dl>
${text === undefined ? "" : numbersFromLine(sources)}</section>
`;
}

/**
 * Links to each part of a finding's page, under its title (the Atlas's next design, section 4, after Examine.com's jump
 * buttons): plain anchors, no script.
 */
function jumpLinks(parts: ReadonlyArray<readonly [string, string]>): SafeHtml {
  return html`<nav class="jump-links" aria-label="On this page"><ul>
${parts.map(([id, label]) => html`<li><a href="#${id}">${label}</a></li>
`)}</ul></nav>
`;
}

/**
 * A part of the page that opens on a tap (the details element, no script), its heading what is tapped; the research
 * record and the page's own notes are folded this way, so the page reads short and keeps everything (the Atlas's next
 * design, section 4). A jump link lands on its heading.
 */
function folded(id: string, heading: string, body: SafeHtml, level: 2 | 3 = 2, extraClass = ""): SafeHtml {
  const summary = level === 2 ? html`<summary><h2>${heading}</h2></summary>` : html`<summary><h3>${heading}</h3></summary>`;
  return html`<details class="fold${extraClass === "" ? "" : ` ${extraClass}`}" id="${id}">
${summary}
${body}</details>
`;
}

/** The sites that already track the research on a finding's or topic's subject (atlas/trackers.ts). */
function trackersSection(topicKey: string | null | undefined): SafeHtml | "" {
  const trackers = trackersForTopic(topicKey);
  if (trackers.length === 0) return "";
  return html`<section aria-labelledby="trackers">
<h2 id="trackers">Others who track this research</h2>
<p>These sites keep their own lists of the studies on this subject. Use them to find studies; their verdicts are their own, not AskRigor’s.</p>
<ul class="tracker-list">
${trackers.map((tracker) => html`<li><a href="${tracker.url}" rel="noopener noreferrer">${tracker.name}</a>. ${tracker.what} <span class="aside">${tracker.use}</span></li>
`)}</ul>
</section>
`;
}

// The studies, side by side (route A of the Atlas's next design, 1 Dec 2026, section 3) -----------------------------------

const STUDY_DESIGN_WORDS = {
  randomized: "Randomized trial: people were put in groups by chance",
  observational: "Observational: people weren’t put in groups by chance",
  other: "Another kind of study",
} as const;

/** A percentage change in words: "12% higher", "5% lower". */
function percentWords(value: number): string {
  return value > 0 ? `${value}% higher` : value < 0 ? `${-value}% lower` : "no difference";
}

/** A range in words: "range 1% to 24% higher", "range 9% to 2% lower", "range 8% lower to 14% higher". */
function rangeWords(low: number, high: number): string {
  if (low > 0) return `range ${low}% to ${high}% higher`;
  if (high < 0) return `range ${-low}% to ${-high}% lower`;
  return `range ${percentWords(low)} to ${percentWords(high)}`;
}

/** Explain the reported directions, not whether an effect matters or is certain. */
function studyRangeMeaning(low: number, high: number): string {
  if (low > 0) return "The range spans increases only; their size is uncertain.";
  if (high < 0) return "The range spans decreases only; their size is uncertain.";
  if (low < 0 && high > 0) return "The range includes a decrease, no change, and an increase.";
  if (low < 0) return "The range includes a decrease and no change.";
  if (high > 0) return "The range includes no change and an increase.";
  return "Both reported endpoints show no change.";
}

/** A study's result in words, as the row gives it; a row without its number says so. */
function resultWords(result: AtlasReaderStudyResult): string {
  if (result.percent === undefined) {
    return result.finding === "no_difference"
      ? "the study reported no clear difference; its estimate isn’t on this page"
      : "its result isn’t given as a number on this page";
  }
  const estimate = `estimated ${percentWords(result.percent)}`;
  const { low, high } = result;
  if (low === undefined || high === undefined) return `${estimate} (its range isn’t on this page)`;
  return `${estimate}, reported ${rangeWords(low, high)}. ${studyRangeMeaning(low, high)}`;
}

/** The study chart's drawing area, in its pictures' own units. */
const STUDY_CHART = { left: 12, width: 296, height: 24 } as const;
/** Where the scale's labels may go, nearest to no difference first. */
const STUDY_TICKS = [0, 10, -10, 25, -25, 5, -5, 50, -50, 100, -75, 200, -90, 400, 900] as const;

interface StudyScale {
  /** Where a percentage change sits across the drawing. */
  at: (percent: number) => number;
  ticks: number[];
}

/**
 * The shared scale of a study chart: ratios on a log scale, so 50% lower and twice as high sit as far from no difference,
 * spanning every number the rows hold and no difference itself; labelled at round changes far enough apart to read.
 */
function studyScale(rows: readonly AtlasReaderStudy[]): StudyScale {
  const values = rows.flatMap((row) => row.results.flatMap((result) => [result.percent, result.low, result.high]))
    .filter((value): value is number => value !== undefined);
  const logs = [0, ...values.map((value) => Math.log1p(value / 100))];
  let low = Math.min(...logs);
  let high = Math.max(...logs);
  const pad = Math.max((high - low) * 0.12, 0.03);
  low -= pad;
  high += pad;
  const at = (percent: number) => STUDY_CHART.left + ((Math.log1p(percent / 100) - low) / (high - low)) * STUDY_CHART.width;
  const ticks: number[] = [];
  for (const tick of STUDY_TICKS) {
    const log = Math.log1p(tick / 100);
    if (log < low || log > high) continue;
    if (ticks.every((kept) => Math.abs(at(kept) - at(tick)) >= 34)) ticks.push(tick);
  }
  return { at, ticks: ticks.sort((left, right) => left - right) };
}

/** A number for a picture's coordinates, to a tenth. */
const coordinate = (value: number) => (Math.round(value * 10) / 10).toString();

/** One result's mark on the shared scale: a filled circle for a randomized trial, a square for other studies. */
function resultMark(result: AtlasReaderStudyResult, design: AtlasReaderStudy["design"], scale: StudyScale): SafeHtml | "" {
  if (result.percent === undefined) return "";
  const middle = STUDY_CHART.height / 2;
  const x = scale.at(result.percent);
  const zero = coordinate(scale.at(0));
  const range = result.low === undefined || result.high === undefined ? ""
    : html`<line class="mark-range" x1="${coordinate(scale.at(result.low))}" y1="${middle}" x2="${coordinate(scale.at(result.high))}" y2="${middle}"/>`;
  const mark = design === "randomized"
    ? html`<circle class="mark mark-randomized" cx="${coordinate(x)}" cy="${middle}" r="5"/>`
    : html`<rect class="mark mark-${design}" x="${coordinate(x - 4.5)}" y="${middle - 4.5}" width="9" height="9"/>`;
  return html`<svg class="study-mark" viewBox="0 0 320 ${STUDY_CHART.height}" aria-hidden="true" focusable="false"><line class="mark-zero" x1="${zero}" y1="0" x2="${zero}" y2="${STUDY_CHART.height}"/>${range}${mark}</svg>`;
}

/** The shared scale under a study chart, labelled in percentage changes. */
function studyAxis(scale: StudyScale): SafeHtml {
  const label = (tick: number) => tick === 0 ? "0" : tick > 0 ? `+${tick}%` : `−${-tick}%`;
  return html`<svg class="study-axis" viewBox="0 0 320 28" aria-hidden="true" focusable="false"><line class="axis-line" x1="${STUDY_CHART.left}" y1="4" x2="${STUDY_CHART.left + STUDY_CHART.width}" y2="4"/>${scale.ticks.map((tick) =>
    html`<line class="axis-tick" x1="${coordinate(scale.at(tick))}" y1="1" x2="${coordinate(scale.at(tick))}" y2="8"/><text class="axis-label" x="${coordinate(scale.at(tick))}" y="22" text-anchor="middle">${label(tick)}</text>`)}</svg>
<p class="axis-words"><span>← lower</span> <span>higher →</span></p>
`;
}

/** A study's size against the largest on the page, as a bar. */
function sizeBar(people: number, largest: number): SafeHtml {
  return html`<svg class="size-bar" viewBox="0 0 300 6" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="size-track" x="0" y="0" width="300" height="6"/><rect class="size-fill" x="0" y="0" width="${coordinate(Math.max(1, (people / largest) * 300))}" height="6"/></svg>
`;
}

/**
 * The studies a reader text names, one per row (c19early's study rows, without its pooled number): each with how it was
 * done, its size and its results in words, and, when every study has a number, each result as a mark on one shared scale.
 * A study whose number this page doesn't hold is never drawn as a blank beside one that has a mark, which would make it
 * look absent: then no study is drawn, and all are in words. The rows' numbers are checked against the text's sentences
 * (readerTextProblems); the studies are never added up into one number.
 */
function studiesSection(text: AtlasReaderText): SafeHtml | "" {
  const studies = text.studies;
  if (studies === undefined) return "";
  const drawn = studies.rows.every((row) => row.results.some((result) => result.percent !== undefined));
  const sized = studies.rows.every((row) => row.people !== undefined);
  const largest = Math.max(...studies.rows.map((row) => row.people ?? 0));
  const scale = drawn ? studyScale(studies.rows) : undefined;
  const intro = drawn
    ? html`Each study the summary names, with its results drawn on one scale. The results are ${studies.scale}. The mark is the study’s estimate; the line shows the range of effect sizes that fit the data, allowing for chance and assuming the study’s statistical method is right. A wider range leaves more uncertainty about the size of the effect. The line cannot tell you whether the study was biased. Right of the dashed line means higher. A filled circle is a randomized trial, a square an observational study.`
    : html`Each study the summary names, with its results in words. The results are ${studies.scale}. They aren’t drawn on a scale, because this page doesn’t hold a number for every one of them, and marks for only some would make the others look absent.`;
  return html`<section class="studies" aria-labelledby="studies">
<h2 id="studies">The studies, side by side</h2>
<p>${intro} The studies are not added up into one number.${sized ? " The bar under each name shows its size against the largest." : ""}</p>
${studies.rows.map((row) => html`<article class="study">
<h3>${row.name}</h3>
<p class="meta">${STUDY_DESIGN_WORDS[row.design]}${row.where === undefined ? "" : html` · ${row.where}`}${row.people === undefined ? ""
    : html` · ${row.peopleApprox === true ? "about " : ""}${row.people.toLocaleString("en-US")} people`}</p>
${sized ? sizeBar(row.people!, largest) : ""}<ul class="study-results">
${row.results.map((result) => html`<li><span class="result-words">${result.group}: ${resultWords(result)}</span>${scale === undefined ? "" : resultMark(result, row.design, scale)}</li>
`)}</ul>
</article>
`)}${scale === undefined ? "" : studyAxis(scale)}</section>
`;
}

// The numbers, drawn ------------------------------------------------------------------------------------------------------

/**
 * TheNNT's line, under a figure's chart: "1 in N" more or fewer people had the outcome with the option, as "The numbers"
 * works it out, and only when the range leaves out no difference (owner answer 225a); whether that is a benefit or a
 * harm follows from which way is better.
 */
function nntLine(entry: ShownNumber, option: string, comparator: string, clear: boolean, firm: boolean, counted: Counted): SafeHtml | "" {
  const contrast = binaryContrast({
    option: entry.option, option_events: entry.optionEvents, option_total: entry.optionTotal,
    comparator: entry.comparator, comparator_events: entry.comparatorEvents, comparator_total: entry.comparatorTotal,
  });
  if (!clear || contrast === undefined) return "";
  const better = contrast.optionHigher === (entry.better === "more");
  return html`<p class="nnt-line">${firm ? html`<span class="nnt-kind nnt-${better ? "benefit" : "harm"}">${better ? "Benefit" : "Harm"}</span> ` : ""}<strong>1 in ${contrast.roundedUp}</strong> ${contrast.optionHigher ? "more" : "fewer"} ${counted.plural} had ${withoutEndPunctuation(entry.outcome)} with ${option} than with ${comparator}.</p>
`;
}

/** A round end for a shared scale of differences out of 100. */
function differenceReach(largest: number): number {
  return [1, 2, 5, 10, 20, 25, 50, 100].find((step) => step >= largest) ?? 100;
}

/** A difference out of 100 with the group it is for: "7 more in 100 with zentarine", or "No difference". */
function differenceInWords(share: number, option: string): string {
  const words = differenceWords(share);
  return words === "no difference" ? "No difference" : `${words} in 100 with ${option}`;
}

/** A share out of 100 as a bar on a track of 100. */
function shareBar(share: number): SafeHtml {
  const width = share <= 0 ? 0 : Math.max(0.6, share * 100);
  return html`<svg class="share-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="bar-track" x="0" y="0" width="100" height="8"/><rect class="bar-fill" x="0" y="0" width="${coordinate(width)}" height="8"/></svg>`;
}

/**
 * Each figure a finding holds, drawn from its counts (the Atlas's next design, section 3: "two groups out of 100"): each
 * group as a bar out of 100, and the difference as a dot with its 95% range on one scale shared by the finding's figures,
 * with the dashed line at no difference. Words beside each give the numbers; the counts and the method follow, folded.
 */
function countsCharts(numbers: readonly ShownNumber[], certainty: ShownFinding["certainty"], counted: Counted): SafeHtml | "" {
  if (numbers.length === 0) return "";
  const drawn = numbers.map((entry) => {
    const counts = {
      option: entry.option, option_events: entry.optionEvents, option_total: entry.optionTotal,
      comparator: entry.comparator, comparator_events: entry.comparatorEvents, comparator_total: entry.comparatorTotal,
    };
    const [option, comparator] = binaryGroups(counts);
    return { entry, option, comparator, range: differenceRange(counts) };
  });
  const reach = differenceReach(Math.max(...drawn.flatMap(({ range }) => [Math.abs(range.lower), Math.abs(range.upper)])) * 100);
  const at = (share: number) => 160 + (share * 100 / reach) * 140;
  return html`${drawn.map(({ entry, option, comparator, range }) => html`<figure class="counts-chart">
<figcaption><strong>${withoutEndPunctuation(entry.outcome)}</strong>, over ${withoutEndPunctuation(entry.followUp)}: ${counted.plural} out of 100 in each group</figcaption>
${[option, comparator].map(({ name, events, total }) => html`<div class="bar-row"><span class="bar-name">${name}</span>${shareBar(events / total)}<span class="bar-value">${outOf100(events / total)} in 100</span></div>
`)}<div class="bar-row diff-row"><span class="bar-name">Estimated difference</span><svg class="diff-mark" viewBox="0 0 320 16" aria-hidden="true" focusable="false"><line class="mark-zero" x1="160" y1="0" x2="160" y2="16"/><line class="mark-range" x1="${coordinate(at(range.lower))}" y1="8" x2="${coordinate(at(range.upper))}" y2="8"/><circle class="mark mark-randomized" cx="${coordinate(at(range.difference))}" cy="8" r="4.5"/></svg><span class="bar-value">${differenceInWords(range.difference, option.name)} (range ${differenceWords(range.lower, "0")} to ${differenceWords(range.upper, "0")})</span></div>
${range.difference === 0 ? html`<p>The two groups’ rates are the same, so there is no number needed to treat or harm.</p>` :
  !range.clear ? html`<p>No number needed to treat or harm is shown, because ${zeroInclusiveRangeReason(range.lower, range.upper, counted.plural === "people" ? "" : counted.plural)}.</p>` :
  nntLine(entry, option.name, comparator.name, range.clear, firmGrade(certainty), counted)}<p class="meta">The difference’s scale runs from ${reach} fewer to ${reach} more out of 100.</p>
</figure>
`)}`;
}

/**
 * Whether a finding's recorded counts are ones its reader text also gives: for each figure, both groups' counts, or both
 * groups' people out of 100 (as "The numbers" works them out, or rounded to whole people). A reader text is written from
 * the papers and checked; the recorded counts can be a different reading of them (raw counts where the paper gives risks
 * over a set time), so they are drawn up front only when the words agree, and otherwise shown folded, said to be the
 * record's.
 */
function countsAgreeWithText(numbers: readonly ShownNumber[], text: AtlasReaderText, includeFolded = true): boolean {
  const given = readerTextNumbers(text, includeFolded);
  const has = (value: number) => given.has(String(value));
  const share = (events: number, total: number) =>
    given.has(outOf100(events / total)) || has(Math.round((100 * events) / total));
  return numbers.every((entry) =>
    (has(entry.optionEvents) && has(entry.optionTotal) && has(entry.comparatorEvents) && has(entry.comparatorTotal)) ||
    (share(entry.optionEvents, entry.optionTotal) && share(entry.comparatorEvents, entry.comparatorTotal)));
}

/**
 * A finding's page in the reader layout (ASKRIGOR_ATLAS_READER_PAGES; the owner's direction 350a of 18 Nov 2026, his note
 * of 1 Dec 2026 that the pages "aren't readable or useful", and the Atlas's next design of 1 Dec 2026, section 4): the
 * question in everyday words; the takeaway as the title; who has checked it, in one line; links to each part; at a glance,
 * when the research was done, how much in one big line with the fixed word for how sure, how sure and why, whom it applies
 * to and what was studied; the studies side by side; what it shows and what it doesn't; what would change it; the usual
 * view it goes against and the rest of its research's findings; the numbers, drawn; and, folded, the finding as the
 * research recorded it, the research behind it, what was searched, the sources and how the page was made. What people
 * report and the sites that track the subject stay open. A finding without a reader text keeps its own claim as the title
 * and its counts, if any, as "how much".
 */
function renderReaderFinding(model: AtlasFindingModel, participationView?: AtlasFindingParticipationView,
  reader?: AtlasPageReader): string {
  const finding = model.finding;
  const text = finding.reader;
  const status = finding.status;
  const recorded: SafeHtml[] = [];
  // With a reader text, the research's own words for whom it holds and what would change it stay in the record.
  if (text !== undefined && finding.appliesTo !== null) {
    recorded.push(html`<dt>Whom it applies to</dt><dd>${personText(finding, "appliesTo")}</dd>`);
  }
  if (text !== undefined && finding.whatWouldChangeIt !== null) {
    recorded.push(html`<dt>What would change it</dt><dd>${personText(finding, "whatWouldChangeIt")}</dd>`);
  }
  if (finding.kind !== null) recorded.push(html`<dt>Kind</dt><dd>${KIND_WORDS[finding.kind]}</dd>`);
  if (finding.subject !== null) {
    recorded.push(html`<dt>Subject</dt><dd>${personText(finding, "subject")}${finding.subjectType === null ? "" : html` (${finding.subjectType})`}</dd>`);
  }
  if (finding.direction !== null) recorded.push(html`<dt>Direction</dt><dd>${DIRECTION_WORDS[finding.direction]}</dd>`);
  if (finding.verifiedBases.length > 0) {
    recorded.push(html`<dt>What the research verified</dt><dd>${joined(finding.verifiedBases.map((basis) => html`${READER_BASIS_WORDS[basis]}`), "; ")}</dd>`);
  }
  if (finding.aiReadings === "caller") recorded.push(html`<dt>Who checked it</dt><dd>${ATLAS_CALLER_READINGS_SENTENCE}</dd>`);
  const dates: SafeHtml[] = [html`${finding.publicationNumber}`];
  if (status.kind !== "unreviewed") dates.push(html`Atlas number ${status.atlasNumber}`);
  if (finding.savedOn !== null) dates.push(html`Saved ${day(finding.savedOn)}`);
  if (status.kind !== "unreviewed") {
    dates.push(html`${status.kind === "lead" ? "Finding reviewed" : "Finding checked"} ${day(status.checkedOn)}`);
  }
  if (finding.researchCheckedOn !== null) dates.push(html`Research last checked ${day(finding.researchCheckedOn)}`);
  if (finding.askrigorVersion !== null) dates.push(html`AskRigor ${finding.askrigorVersion}`);
  const sourceGroups = readerSources(finding);
  const sources = sourceGroups.map(group => html`<li>${namedReaderLinks(group, group.links)}${group.summaryOnly
    ? " — used for the summary above" : ""}</li>`);
  const question = text !== undefined ? html`<p class="question"><span class="eyebrow">The question</span> ${text.question}</p>`
    : finding.question !== null ? html`<p class="question"><span class="eyebrow">The question</span> ${personText(finding, "question")}</p>`
      : "";
  const usual = finding.usualAnswer === null && finding.whyNotUsual === null ? "" : html`<dl class="facts">
${finding.usualAnswer === null ? "" : html`<dt>Example of a quick answer that misses something (not AskRigor’s advice)</dt><dd>${personText(finding, "usualAnswer")}</dd>
`}${finding.whyNotUsual === null ? "" : html`<dt>Why this finding isn’t it</dt><dd>${personText(finding, "whyNotUsual")}</dd>
`}</dl>
`;
  const made = status.kind === "unreviewed"
    ? html`An AI wrote this finding from the research below. ${quickAnswerWords(finding)}AskRigor’s owner has not reviewed it yet.${needsChecking(finding)
      ? " Its claim is strong, so it needs checking before anyone relies on it." : ""}`
    : status.kind === "lead" && finding.verifiedBases.length === 0
      ? html`${readerReviewLine(status)} AskRigor has none of its qualifying research checks on record. That does not mean no study supports the finding. The five kinds of check are a full text with its methods checked, a check of a claim that something is absent, a correction the research found, ${READER_BASIS_WORDS.forum_read}, or a recorded search that found no records.`
      : readerReviewLine(status);
  const more = text?.more === undefined ? "" : folded("more", "More from the studies", html`${text.more.map(entry =>
    html`<p><strong>${entry.under}</strong> ${entry.text}</p>`)}<p><strong>What would change this</strong> ${text.wouldChange}</p>`, 2, "reader-more");
  const changes = more === "" && (text !== undefined || finding.whatWouldChangeIt !== null);
  const parts: Array<readonly [string, string]> = [["glance", "At a glance"]];
  if (more !== "") parts.push(["more", "More from the studies"]);
  if (text?.studies !== undefined) parts.push(["studies", "The studies"]);
  if (text !== undefined) parts.push(["means", "What it shows"]);
  if (changes) parts.push(["change", "What would change it"]);
  if (finding.numbers.length > 0) parts.push(["numbers", "The numbers"]);
  if (sources.length > 0) parts.push(["sources", "Sources"]);
  const counted = text?.counted ?? DEFAULT_COUNTED;
  const method = html`<p>Each group is shown as how many out of 100 had the outcome. The 95% range of the difference is worked out from the two groups’ counts by Newcombe’s method; it treats the groups as independent, so it does not allow for a crossover or clustered design. A number needed to treat or harm, 1 divided by the difference rounded up, is shown only when that range leaves out no difference and the finding is rated moderate or high. AskRigor works all of them out from the counts.</p>
${finding.numbers.map(entry => figure(entry, firmGrade(finding.certainty), counted, false))}`;
  const numbersPart = finding.numbers.length === 0 ? ""
    : text === undefined || countsAgreeWithText(finding.numbers, text) ? html`<section aria-labelledby="numbers">
<h2 id="numbers">The numbers</h2>
${countsCharts(finding.numbers, finding.certainty, counted)}${folded("numbers-detail", "The counts, and how the range is worked out", method, 3)}</section>
`
      : folded("numbers", "The counts the research recorded", html`<p>These are worked out from the counts the research recorded, which the summary at the top doesn’t give. Where they differ, the summary’s figures are the paper’s own (for example, risks over a set time), checked against it.</p>
${countsCharts(finding.numbers, finding.certainty, counted)}${method}`);
  const research = finding.research.length === 0 ? "" : folded("research", "The research behind it", html`<p>Each source this finding rests on, with how AskRigor read it. Words in quotation blocks are the paper’s own, which AskRigor found word for word in a text it fetched itself; the strongest thing against the finding is in AskRigor’s words.</p>
${finding.research.map(researchSource)}`);

  const home = model.placement?.home;
  const alsoIn = model.placement?.alsoIn ?? [];
  const breadcrumbs = html`<p class="breadcrumbs"><a href="/atlas">Atlas</a>${home === undefined ? "" : html`${home.key === home.categoryKey ? "" : html` › <a href="/atlas/${home.categoryKey}">${home.categoryLabel}</a>`} › <a href="${home.path}">${home.label}</a>`}${finding.topic === null ? ""
    : html` › <a href="${topicPath(finding.topic.key)}">${finding.topic.label}</a>`}</p>
${alsoIn.length === 0 ? "" : html`<p class="meta">Also in: ${joined(alsoIn.map(({ path, label }) => html`<a href="${path}">${label}</a>`), " · ")}</p>
`}`;
  const tags = model.topicTagLinks?.length ? html`<p class="meta">Tags: ${joined(model.topicTagLinks.map(name=>html`<a href="/atlas/findings?from=${finding.publicationNumber}&amp;tag=${encodeURIComponent(name)}">${name}</a>`)," · ")}</p>` : "";
  const jumps = jumpLinks(parts);
  // Only a finding with a vetted plain text may move its context. A marked finding keeps the original layout and
  // each mark/note/link exactly once. Mutually exclusive context copies retain visual AND keyboard/reading order at
  // each width; never duplicate the substantive finding, its status, or the glance. Safety notices stay first.
  const wideContext = (content: SafeHtml | "") => text === undefined || content === "" ? content
    : html`<div class="wide-context">${content}</div>`;
  const phoneContext = text === undefined ? "" : html`<div class="phone-context">${breadcrumbs}${question}${tags}${jumps}</div>`;
  const body = html`${wideContext(breadcrumbs)}${finding.kept ? html`<p class="notice-line" role="note">${KEPT_FOR_RESEARCH_LINE}</p>
` : ""}${personBanner(finding)}${wideContext(question)}
<h1 class="${text === undefined ? "claim" : "takeaway"}">${text?.title ?? personText(finding, "claim")}</h1>
${text === undefined ? "" : readerSummaryNotices(finding, text).map(notice => html`<p class="error-line" role="note">${notice}</p>`)}${wideContext(tags)}
${labelLine(finding)}${text === undefined ? "" : (model.traditionLabels ?? []).map(label=>html`<p><a href="${traditionsPath(label.section)}">${traditionSectionOf(label.section)?.label ?? label.section}</a>: ${label.tradition}</p>`)}${wideContext(jumps)}${glanceSection(finding, sourceGroups)}${phoneContext}${renderOfficialWarningsSection(finding)}${more}${text === undefined ? "" : studiesSection(text)}${text === undefined ? "" : html`<section aria-labelledby="means">
<h2 id="means">What it shows, and what it doesn’t</h2>
<p>${text.means}</p>
</section>
`}${!changes ? "" : html`<section aria-labelledby="change">
<h2 id="change">What would change it</h2>
<p>${text?.wouldChange ?? personText(finding, "whatWouldChangeIt")}</p>
</section>
`}${challengeBox(finding)}${cardFindings(finding, model.siblings)}${numbersPart}${folded("recorded", "Research record — for checking the finding", html`${text === undefined ? ""
    : html`<p class="recorded-claim">${personText(finding, "claim")}</p>
`}${recorded.length === 0 ? "" : html`<dl class="facts">
${joined(recorded, "\n")}
</dl>
`}${usual}`)}${namedVideosSection(finding.namedVideos)}${research}${recordCitationsSection(finding)}${peopleSection(finding.forumSignal)}${finding.searches.length === 0 ? ""
    : folded("searches", finding.verifiedBases.includes("zero_record_search")
      ? "What was searched, and found nothing" : "What was searched", html`<ul class="search-list">
${finding.searches.map(search)}</ul>
`)}${trackersSection(finding.topic?.key)}${sources.length === 0 ? "" : folded("sources", `Sources (${sources.length})`, html`<ul class="source-list">
${sources}</ul>
`)}${folded("made", "How this page was made", html`<p>${made}</p>
${text === undefined ? "" : html`<p>The plain-words summary at the top was written on ${day(text.written)} from the sources it names. ${text.checkedBy}</p>
`}<p class="meta">${joined(dates, " · ")}</p>
`, 2, "made")}${personDisputeLine(finding)}${participation(finding.publicationNumber, participationView)}`;
  const title = text?.title ?? finding.personClaims?.neutralTitle ?? shortened(finding.claim, 70);
  const grade = text === undefined || finding.certainty === null ? "" :
    `${CERTAINTY_WORDS[finding.certainty]} certainty${text.sureOf === undefined ? "" : ` that ${text.sureOf}`}. `;
  return page({
    path: findingPath(finding.publicationNumber),
    readerLayout: true,
    readerFinding: true,
    omitMedicalAdvice: home !== undefined && model.placement?.hasUnknownPlace !== true &&
      [home, ...alsoIn].every(place => place.categoryKey === SOCIETY_AND_HISTORY.key &&
        atlasPlaceOf(place.categoryKey, place.key, true) !== undefined),
    noindex: finding.status.kind === "unreviewed" || finding.kept || finding.personClaims?.noindex === true ||
      model.siblings.some(({ personClaims }) => personClaims?.noindex === true),
    reader,
    title: `${shortened(title, 90)} | AskRigor Atlas`,
    description: finding.personClaims?.neutralDescription ?? shortened(text === undefined ? finding.claim
      : `${grade}${text.title}. ${text.howMuchLine ?? text.howMuch}`, 160),
    body,
  });
}

// What changed ----------------------------------------------------------------------------------------------------------

function changeWords(entry: AtlasChangeEntry): SafeHtml {
  switch (entry.kind) {
    case "published":
      return html`Published`;
    case "accepted":
      return entry.labelAfter === "lead"
        ? html`${atlasReaderLayout.getStore() === true ? "Finding reviewed and kept as a lead" : "Reviewed by supervisors and kept as a lead"}`
        : html`${statusWords("checked")}`;
    case "edited":
      return atlasReaderLayout.getStore() === true ? html`Finding wording edited` : html`Wording edited by supervisors`;
    case "corrected":
      return html`Corrected`;
    case "rechecked":
      return html`Research checked again`;
    case "relabeled":
      return entry.labelBefore === null || entry.labelAfter === null ? html`Label changed`
        : html`Label changed from ${LABEL_WORDS[entry.labelBefore]} to ${LABEL_WORDS[entry.labelAfter]}`;
    case "withdrawn":
      return html`Withdrawn`;
    // Atlas Release B (design 4.6): fixed words only; the finding's own page says what is there now.
    case "person_taken_off":
      return html`A claim about a named person was taken off after it was disputed`;
    case "person_disputed":
      return html`A claim about a named person was disputed; AskRigor is rechecking it`;
    case "person_restored":
      return html`A claim about a named person was put back`;
  }
}

function changeItem(entry: AtlasChangeEntry): SafeHtml {
  const what = entry.finding === null
    ? html`<p>${entry.atlasNumber ?? ""} was withdrawn after it was checked, and left these pages.</p>`
    : html`${badge(entry.finding)}
<p class="finding-claim"><a href="${findingPath(entry.finding.publicationNumber)}">${entry.finding.claim}</a></p>`;
  return html`<li class="change">
<p class="meta">${day(entry.at)} · ${changeWords(entry)}</p>
${what}
${entry.note === null ? "" : html`<p class="note">${entry.note}</p>`}
</li>
`;
}

export function renderAtlasChanges(model: AtlasChangesModel, reader?: AtlasPageReader): string {
  const body = html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p>
<h1>What changed</h1>
<p class="lede">Findings published, checked, corrected and withdrawn, the newest first.</p>
${model.entries.length === 0 ? html`<p>Nothing has changed yet.</p>` : html`<ol class="change-list">
${model.entries.map(changeItem)}</ol>`}`;
  return page({
    path: "/atlas/changes",
    // Atlas Release B: out of search engines while it lists an unverified claim about a person (design 4.4).
    noindex: personKeptOutOfSearch(model.entries.flatMap(({ finding }) => finding === null ? [] : [finding])),
    title: "What changed | AskRigor Atlas",
    description: "What changed in the AskRigor Atlas: findings published, checked, corrected and withdrawn.",
    current: "changes",
    reader,
    body,
  });
}

// The sitemap -----------------------------------------------------------------------------------------------------------

/** The sitemap's XML (sitemaps.org 0.9) on the public origin: reviewed findings and the pages that hold them. */
export function renderAtlasSitemap(entries: readonly AtlasSitemapEntry[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(({ path, lastModified }) => `<url><loc>${escapeHtml(`${CANONICAL_ORIGIN}${path}`)}</loc>${lastModified === null ? ""
    : `<lastmod>${escapeHtml(lastModified)}</lastmod>`}</url>
`).join("")}</urlset>
`;
}

// Pages without a model -------------------------------------------------------------------------------------------------

export function renderAtlasNotFound(reader?: AtlasPageReader): string {
  return page({
    reader,
    path: null,
    noindex: true,
    title: "Not found | AskRigor Atlas",
    description: "There is no Atlas page at this address.",
    body: html`<h1>Not found</h1>
<p>There is no Atlas page at this address. The finding may have left the Atlas, or the address may be mistyped.</p>
<p><a href="/atlas">Go to the Atlas home</a></p>`,
  });
}

export function renderAtlasFindingUpdating(): string {
  const sentence = "This finding isn't up yet. Please check back in a few minutes.";
  return page({
    path: null,
    noindex: true,
    title: "Finding not up yet | AskRigor Atlas",
    description: sentence,
    body: html`<h1>${sentence}</h1>`,
  });
}

export function renderAtlasUnavailable(reader?: AtlasPageReader): string {
  return page({
    reader,
    path: null,
    noindex: true,
    title: "Unavailable | AskRigor Atlas",
    description: "The Atlas is unavailable right now.",
    body: html`<h1>The Atlas is unavailable right now</h1>
<p>Please try again in a few minutes.</p>`,
  });
}

export const FULL_CALL_LOG_DELETION_NOTICE = "Deleting a step also deletes its matching copy in the full call log. " +
  "If “Keep my full call log” is on, a copy AskRigor cannot match to a saved step can stay in that log for up to 30 days after the call. " +
  "Turning off the full call log deletes that log.";

export interface AtlasAccountView {
  researchRequests?: boolean;
  reader: AtlasPageReader;
  tokens: null | { name: string; signOut: string; signOutEverywhere: string; forget: string };
  /** The signed-in reader's AskRigor features, or why they are not shown; null or absent shows no section. */
  features?: AtlasAccountFeatures | null;
  failedSearches?: { enabled: boolean; csrf: string };
  fullCallLog?: { enabled: boolean; csrf: string };
  preferences?: SafeHtml;
  readings?: SafeHtml;
  researchPrivacy?: SafeHtml;
  conversationLearning?: { enabled: boolean; csrf: string; revision?: string };
  learningNotice?: boolean;
  researchRecord?: SafeHtml;
  forgetRecord?: { summary: string; snapshot: string; csrf: string };
}

/**
 * The signed-in reader's AskRigor features (owner, 5 Nov 2026): each feature with whether it is on for them, who pays
 * for it and its limit, as account-features.ts words them; or a line saying why they are not shown.
 */
function featuresSection(features: AtlasAccountFeatures, signInHref: string): SafeHtml {
  return html`<h2 id="features">Your AskRigor features</h2>
${features.state === "sign-in-again" ? html`<p>To see your AskRigor features here, sign in again.</p>
<p><a href="${signInHref}">Sign in again</a></p>` : features.state === "unavailable"
    ? html`<p>AskRigor couldn't read your features just now. Reload the page to try again.</p>`
    : html`<p>How AskRigor stands for the account you signed in with: whether each feature is on for you, who pays
for it and its limit. Your AI app uses this same account when you connect it to AskRigor with the same sign-in.
AskRigor reads these each time you open this page and keeps no copy.</p>
${features.rows.some(row => row.id.startsWith("credit-")) ? html`<p><strong>Provider balances are not visible here.</strong> The numbers below show AskRigor’s own limits, not whether you need to buy more credit from a provider. Low means at least 80% of an AskRigor limit is used.</p>` : ""}
<ul class="finding-list">
${features.rows.map((row) => html`<li class="finding feature" id="feature-${row.id}">
<h3>${row.name}</h3>
${row.on === null ? "" : html`<p class="badge ${row.on ? "badge-on" : "badge-off"}">${row.on ? "On" : "Off"}</p>`}
<dl class="facts">
<dt>For you</dt><dd>${row.forYou}${row.items === undefined ? "" : html`
<ul>
${row.items.map((item) => html`<li>${item}</li>
`)}</ul>`}</dd>
<dt>Who pays</dt><dd>${row.whoPays}</dd>
<dt>Limit</dt><dd>${row.limit}</dd>
</dl>
</li>
`)}</ul>`}`;
}

/** Account controls have one home, even before any finding has been published. */
export function renderAtlasAccount(view: AtlasAccountView): string {
  const viewer = view.reader.viewer;
  const tokens = view.tokens;
  return page({
    path: null,
    noindex: true,
    current: "account",
    reader: view.reader,
    title: "Your account | AskRigor Atlas",
    description: "Your AskRigor account in the Atlas.",
    body: html`<h1>Your account</h1>
${viewer === null || tokens === null ? html`<p>Sign in with your AskRigor account to manage your votes and comments.</p>
<p><a href="${view.reader.signInHref}">Sign in with your AskRigor account</a></p>` : html`<p>You are signed in with your AskRigor account.</p>
${view.preferences?html`<p><a href="#preferences">Preferences</a></p>`:""}
${viewer.displayName === null ? html`<p>You choose a display name with your first comment.</p>`
    : html`${viewer.displayName === "" ? html`<p>Your display name cannot be shown here. You can change it below.</p>`
      : html`<p>Your display name is <strong><bdi>${viewer.displayName}</bdi></strong>.</p>`}
<form method="post" action="/atlas/account/name" class="name-form">
${hiddenFields(tokens.name, ACCOUNT_PATH)}
<label for="new-name">Your display name</label>
<input id="new-name" name="displayName" maxlength="40" required autocomplete="nickname" value="${viewer.displayName}">
<button type="submit" class="quiet">Save name</button>
</form>`}
<p><a href="${OWN_COMMENTS_PATH}">Your votes and comments</a>, to find and delete any of them</p>
<p><a href="/atlas/account/reports">Your reports</a>, to see where each stands and take any of them down · <a href="/atlas/share">Share what worked for you</a></p>
${viewer.owner === true ? html`<p><a href="${PRIVATE_PAGES_PATH}">Your private pages</a>: your comment maps, and your pages on GitHub. Only you see this link.</p>
` : ""}
${view.preferences}
<h2>What the Atlas keeps</h2>
<p>The Atlas keeps your votes, your comments with the display name you choose, and your reports, under a key derived
from your account, never your email address. Votes are shown only as totals; comments are public. It keeps no record
of which pages you read. See the <a href="${CANONICAL_ORIGIN}/privacy">privacy page</a>.</p>
<p>You can withdraw votes and delete comments on your votes and comments page, or delete them all, with your reports,
using the form below.</p>${view.researchRequests?html`<p>The same form deletes your research proposals and their discussions, your priority votes, comments and research updates. Your private research record is a separate choice.</p>`:""}
${view.researchPrivacy}
${view.conversationLearning === undefined ? "" : html`<section aria-labelledby="conversation-learning">
<h2 id="conversation-learning">Learning from conversations</h2>
<p>On full AskRigor checks in ChatGPT and Claude, your AI can send a category for what a follow-up changed, for example a missed comparison. At Balanced or Personalized it can also send the name of an existing protocol rule (or no rule) and why the rule did not prevent the gap: no rule, not selected, selected but not received, received but not followed, or unknown. The contribution uses fixed choices only, not words from your chat. The totals do not say which account contributed and have no set expiry, so AskRigor cannot subtract your contributions when you delete your own votes, comments or reports. A new general lesson is separate: your AI shows you the exact words and asks before sending them for private review. Nothing changes a rule automatically. You can ask your AI not to contribute for one turn.</p>
<form method="post" action="/atlas/account/conversation-learning">${hiddenFields(view.conversationLearning.csrf, ACCOUNT_PATH)}
<input type="hidden" name="previous" value="${view.conversationLearning.enabled ? "on" : "off"}">
${view.conversationLearning.revision === undefined ? "" : html`<input type="hidden" name="revision" value="${view.conversationLearning.revision}">`}
<p>Saved choice: <strong>${view.conversationLearning.enabled ? "On" : "Off"}</strong></p>
<button type="submit" name="keep" value="${view.conversationLearning.enabled ? "off" : "on"}">${view.conversationLearning.enabled ? "Turn off conversation learning" : "Turn on conversation learning"}</button>
</form></section>`}
${view.failedSearches === undefined ? "" : html`<form method="post" action="/atlas/account/keep-failed-searches">
${hiddenFields(view.failedSearches.csrf, ACCOUNT_PATH)}
<h2 id="keep-failed-searches">${view.researchPrivacy ? "Failed searches" : "Research privacy"}</h2>
<p>Allow AskRigor to keep search words from failed calls for up to 30 days to diagnose faults. Search words can include health details.</p>
<label for="keep-failed-searches-choice">Keep my failed searches</label>
<select name="keep" id="keep-failed-searches-choice">
${view.failedSearches.enabled ? html`<option value="on" selected>On</option><option value="off">Off</option>`
    : html`<option value="on">On</option><option value="off" selected>Off</option>`}
</select>
<button type="submit" class="quiet">Save preference</button>
</form>`}
${view.fullCallLog === undefined ? "" : html`<form method="post" action="/atlas/account/keep-full-call-log">
${hiddenFields(view.fullCallLog.csrf, ACCOUNT_PATH)}
<h2 id="keep-full-call-log">Full call log</h2>
<p>AskRigor keeps what your app sends to each research tool and what the tool returns, including private details, for up to 30 days, so that AskRigor's maintainer can find faults. Results of YouTube tools are not kept. The full call log treats YouTube videos, channels, pages of results and tool receipts the same way as My research record. Search words stay. Turning this off deletes it.</p>
${view.learningNotice ? html`<p>If you let AskRigor learn from what you say later in a chat, those words are left out of this log. This covers the separate follow-up contribution, not ordinary questions or answers sent to other tool fields.</p>` : ""}
<label for="keep-full-call-log-choice">Keep my full call log</label>
<select name="keep" id="keep-full-call-log-choice">
${view.fullCallLog.enabled ? html`<option value="on" selected>On</option><option value="off">Off</option>`
    : html`<option value="on">On</option><option value="off" selected>Off</option>`}
</select>
<button type="submit" class="quiet">Save preference</button>
</form>`}
${view.readings}
${view.researchRecord}
<div class="account">
<form method="post" action="/atlas/auth/logout">
${hiddenFields(tokens.signOut, ACCOUNT_PATH)}
<button type="submit" class="quiet">Sign out</button>
</form>
<form method="post" action="/atlas/auth/logout-everywhere">
${hiddenFields(tokens.signOutEverywhere, ACCOUNT_PATH)}
<button type="submit" class="quiet">Sign out everywhere</button>
</form>
<form method="post" action="/atlas/account/delete" class="forget-form">
${hiddenFields(tokens.forget, ACCOUNT_PATH)}
<p><input type="checkbox" id="forget-confirm" name="confirm" value="yes" required>
<label for="forget-confirm">${view.researchRequests?"Delete my votes, comments, reports and research requests, and everyone's comments and progress reports on those requests":"Delete my votes, my comments and my reports"}</label></p>
${view.forgetRecord ? html`<input type="hidden" name="recordSnapshot" value="${view.forgetRecord.snapshot}">
<input type="hidden" name="recordCsrf" value="${view.forgetRecord.csrf}">
<p><input type="checkbox" id="forget-record" name="includeResearchRecord" value="yes">
<label for="forget-record">Also delete my private research record (${view.forgetRecord.summary}) and any incomplete-step notices. ${FULL_CALL_LOG_DELETION_NOTICE}</label></p>` : ""}
<button type="submit" class="quiet">Delete them all</button>
</form>
</div>
${view.features ? featuresSection(view.features, view.reader.signInHref) : ""}`}`,
  });
}

/** Where a signed-in reader finds every comment of theirs. */
export const OWN_COMMENTS_PATH = "/atlas/account/comments";

/** A signed-in reader's own votes and comments, each with its withdraw or delete form, and the page's notice. */
export interface AtlasOwnCommentsView {
  votes: Array<{
    publicationNumber: string;
    vote: "agree" | "disagree";
    votedAt: string;
    publicationListed: boolean;
    withdrawToken: string;
  }>;
  olderVotesHref: string | null;
  comments: Array<{
    publicId: string;
    publicationNumber: string;
    /** Null when the text cannot be written on a page (the pages' last check would refuse it). */
    body: string | null;
    state: "shown" | "hidden";
    postedAt: string;
    publicationListed: boolean;
    deleteToken: string;
  }>;
  olderHref: string | null;
  notice: string | null;
}

export function renderAtlasOwnComments(view: AtlasOwnCommentsView, reader?: AtlasPageReader): string {
  return page({
    reader,
    path: null,
    noindex: true,
    title: "Your votes and comments | AskRigor Atlas",
    description: "The votes you gave and the comments you posted in the AskRigor Atlas.",
    body: html`<h1>Your votes and comments</h1>
${view.notice === null ? "" : html`<p class="notice-line" role="status">${view.notice}</p>
`}<h2 id="votes">Your votes</h2>
<p>Every vote you gave, the newest finding first, wherever the finding is now. Withdrawing one deletes it outright.</p>
${view.votes.length === 0 ? html`<p>You have no votes in the Atlas.</p>` : html`<ol class="comment-list">
${view.votes.map((vote) => html`<li class="comment" id="vote-${vote.publicationNumber}">
<p class="meta">${vote.publicationListed
    ? html`<a href="${findingPath(vote.publicationNumber)}">${vote.publicationNumber}</a>`
    : html`${vote.publicationNumber}, no longer on the pages`} · ${vote.vote} · ${day(vote.votedAt)}</p>
<form method="post" action="${findingPath(vote.publicationNumber)}/vote">
${hiddenFields(vote.withdrawToken, OWN_COMMENTS_PATH)}
<button type="submit" name="vote" value="clear" class="quiet">Withdraw my vote</button>
</form>
</li>
`)}</ol>`}
${view.olderVotesHref === null ? "" : html`<p><a href="${view.olderVotesHref}">Older votes</a></p>
`}<h2 id="comments">Your comments</h2>
<p>Every comment you posted in the Atlas, newest first, wherever it is: shown, hidden by AskRigor&#39;s owner, or on a
finding that is no longer on the pages. Deleting one deletes it outright, with its reports.</p>
${view.comments.length === 0 ? html`<p>You have no comments in the Atlas.</p>` : html`<ol class="comment-list">
${view.comments.map((comment) => html`<li class="comment" id="${comment.publicId}">
<p class="meta">${comment.publicId} · ${comment.publicationListed
    ? html`on <a href="${findingPath(comment.publicationNumber)}">${comment.publicationNumber}</a>`
    : html`on ${comment.publicationNumber}, no longer on the pages`} · ${day(comment.postedAt)}${comment.state === "hidden"
    ? html` · <strong>hidden by AskRigor&#39;s owner</strong>: only you see it here` : ""}</p>
${comment.body === null ? html`<p class="aside">Its text cannot be shown on the pages.</p>`
    : html`<p class="comment-body" dir="auto">${comment.body}</p>`}
<div class="comment-actions">
<form method="post" action="/atlas/comments/${comment.publicId}/delete">
${hiddenFields(comment.deleteToken, OWN_COMMENTS_PATH)}
<button type="submit" class="quiet">Delete this comment</button>
</form>
</div>
</li>
`)}</ol>`}
${view.olderHref === null ? "" : html`<p><a href="${view.olderHref}">Older comments</a></p>
`}<p><a href="/atlas">Atlas home</a></p>`,
  });
}

export function renderAtlasMessage(title: string, message: string, back: { href: string; text: string },
  reader?: AtlasPageReader): string {
  return page({
    reader,
    path: null,
    noindex: true,
    title: `${title} | AskRigor Atlas`,
    description: title,
    body: html`<h1>${title}</h1>
<p>${message}</p>
<p><a href="${back.href}">${back.text}</a></p>`,
  });
}

export const ATLAS_FORM_NOT_SENT = "Nothing was sent. Go back in your browser; your text is usually still there.";

export function renderAtlasTooManyRequests(reader?: AtlasPageReader, message = "Please wait a minute before loading more Atlas pages.",
  afterForm = false): string {
  return page({
    reader,
    path: null,
    noindex: true,
    title: "Too many requests | AskRigor Atlas",
    description: "Too many requests for Atlas pages.",
    body: html`<h1>Too many requests</h1>
<p>${message}${afterForm ? " " + ATLAS_FORM_NOT_SENT : ""}</p>`,
  });
}

// The stylesheet --------------------------------------------------------------------------------------------------------

/** /atlas/atlas.css: the site's palette and type, calm and readable, one column on a phone. */
const ATLAS_BASE_CSS = `:root {
  color-scheme: light dark;
  --page: #f7f4ec;
  --surface: #fffdf8;
  --text: #1f2933;
  --muted: #52606d;
  --line: #d7d2c6;
  --accent: #145a8d;
  --accent-hover: #083e66;
  --focus: #ad5a00;
  --unreviewed: #8a5a00;
  --unreviewed-surface: #fff4dc;
  --checked: #1f6f43;
  --checked-surface: #e7f4ec;
  --contested: #a33a1f;
  --contested-surface: #fbe9e3;
  --quiet: #52606d;
  --quiet-surface: #eef0f2;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--page);
  color: var(--text);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 1rem;
  line-height: 1.6;
  overflow-wrap: break-word;
}

a {
  color: var(--accent);
  font-weight: 600;
  text-decoration-thickness: 0.1em;
  text-underline-offset: 0.16em;
}

a:hover, a:focus-visible { color: var(--accent-hover); }

:focus-visible {
  outline: 0.2rem solid var(--focus);
  outline-offset: 0.2rem;
}

.skip-link {
  position: fixed;
  top: 0.75rem;
  left: 0.75rem;
  z-index: 2;
  padding: 0.65rem 0.85rem;
  background: var(--text);
  color: var(--surface);
  transform: translateY(-160%);
}

.skip-link:focus { transform: translateY(0); }

.shell { width: min(100% - 2rem, 72ch); margin-inline: auto; }

.site-header, .site-footer { border-color: var(--line); border-style: solid; }
.site-header { border-width: 0 0 1px; background: var(--surface); }
.site-footer { border-width: 1px 0 0; margin-top: 3rem; padding: 1.25rem 0; color: var(--muted); }

.masthead, .footer-row, .nav-list { display: flex; align-items: center; gap: 1rem; }
.masthead, .footer-row { justify-content: space-between; padding: 0.9rem 0; }
.masthead, .nav-list { flex-wrap: wrap; }
.atlas-search { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.atlas-search input { max-width: 18rem; min-width: 8rem; }
.map-scroll { max-width: 100%; overflow-x: auto; margin: 1rem 0; }
.topic-map { display: block; font-size: 12px; }
.topic-map text { fill: currentColor; }
.topic-map .map-heading { font-weight: bold; }
.map-node { fill: var(--surface); stroke: currentColor; }
.map-edge { fill: none; stroke: currentColor; }
.topic-map a:focus .map-node { stroke-width: 3; }
.notice h2:first-child { margin-top: 0; }
.notice ul { margin: 0.5rem 0; padding-left: 1.25rem; }
.map-legend { display: flex; flex-wrap: wrap; gap: 0.5rem 1.25rem; margin: 1rem 0; padding: 0; list-style: none; }
.map-legend li { display: flex; align-items: center; gap: 0.45rem; }
.map-swatch { display: block; flex: none; width: 1.5rem; height: 1.5rem; }
.map-swatch.map-sizes { width: auto; height: 2.75rem; }
.map-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: 1rem; margin: 1rem 0; }
.map-topic { min-width: 0; padding: 0.85rem 1rem; background: var(--surface); border: 1px solid var(--line); border-radius: 0.5rem; }
.map-topic h3 { margin: 0; font-size: 1.1rem; }
.map-topic .meta { margin: 0.3rem 0 0.6rem; }
.map-cluster { display: block; width: 100%; height: auto; }
.map-island { fill: var(--page); stroke: var(--line); }
.map-mark { stroke-width: 2; }
.map-checked { fill: var(--checked); stroke: var(--checked); }
.map-contested { fill: var(--contested); stroke: var(--contested); }
.map-hole { fill: var(--surface); }
.map-unreviewed { fill: var(--unreviewed-surface); stroke: var(--unreviewed); stroke-dasharray: 4 3; }
.map-size { fill: none; stroke: var(--muted); stroke-width: 1.5; }
.map-cluster a:hover .map-mark { stroke: var(--accent-hover); stroke-dasharray: none; }
.map-cluster a:focus-visible { outline: none; }
/* The text colour stands apart from every status colour, in both themes. */
.map-cluster a:focus-visible .map-mark { stroke: var(--text); stroke-width: 5; stroke-dasharray: none; }
.brand { color: var(--text); font-size: 1.15rem; font-weight: 800; text-decoration: none; }
.nav-list { flex-wrap: wrap; margin: 0; padding: 0; list-style: none; }
.nav-list a[aria-current="page"] { color: var(--text); text-decoration: none; }

main { padding: 2.5rem 0 1rem; }
h1, h2, h3 { line-height: 1.2; }
h1 { font-size: clamp(1.9rem, 6vw, 3rem); margin: 0 0 1rem; }
h1.claim { font-size: clamp(1.25rem, 4vw, 1.75rem); font-weight: 650; line-height: 1.3; }
h2 { margin-top: 2.4rem; font-size: clamp(1.25rem, 3.5vw, 1.6rem); }
p, li, dd { max-width: 72ch; }

.eyebrow, .meta, .breadcrumbs, .aside { color: var(--muted); }
.lede { font-size: 1.15rem; color: var(--muted); }
.notice {
  margin: 1.5rem 0;
  padding: 1rem 1.25rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 0.5rem;
}
.notice p:first-child, .figure p:first-child { margin-top: 0; }
.notice p:last-child, .figure p:last-child { margin-bottom: 0; }

.finding-list, .pair-list, .change-list, .source-list, .search-list { margin: 0; padding: 0; list-style: none; }
.finding, .change, .contested-pair {
  margin: 1rem 0;
  padding: 1rem 1.25rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 0.5rem;
}
.contested-pair .finding { margin: 0.75rem 0 0; }
.finding-claim { margin: 0.35rem 0; font-size: 1.05rem; }
.finding-claim a { font-weight: 600; }
.finding-question { margin: 0.45rem 0 0; color: var(--muted); font-size: 0.95rem; }
.question { margin: 0 0 0.75rem; font-size: 1.1rem; }
.question .eyebrow { display: block; font-size: 0.85rem; font-weight: 700; letter-spacing: 0.02em; }
.question-missing { color: var(--muted); font-size: 1rem; }
.card-findings { margin: 0; padding-left: 1.5rem; }
.card-findings li { margin: 0.9rem 0; }
.card-findings li[aria-current] .finding-claim { font-weight: 600; }
.meta { margin: 0.35rem 0 0; font-size: 0.95rem; }
.reason, .note { margin: 0.5rem 0 0; }

.badge {
  display: inline-block;
  margin: 0;
  padding: 0.1rem 0.55rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 700;
}
.badge-unreviewed { background: var(--unreviewed-surface); color: var(--unreviewed); }
.badge-needs-checking { background: var(--contested-surface); color: var(--contested); }
.ai-label { margin: 0.3rem 0 0; color: var(--muted); font-size: 0.9rem; font-style: italic; }
.status .ai-label { color: inherit; font-size: 1rem; }
.badge-checked { background: var(--checked-surface); color: var(--checked); }
.badge-contested { background: var(--contested-surface); color: var(--contested); }
.badge-lead, .badge-superseded { background: var(--quiet-surface); color: var(--quiet); }
.badge-on { background: var(--checked-surface); color: var(--checked); }
.badge-off { background: var(--quiet-surface); color: var(--quiet); }
.feature h3 { margin: 0 0 0.35rem; font-size: 1.1rem; }
.feature .facts { margin: 0.75rem 0 0; }

.status {
  margin: 0 0 1.25rem;
  padding: 0.85rem 1.1rem;
  border-left: 0.35rem solid var(--quiet);
  border-radius: 0.35rem;
  background: var(--quiet-surface);
}
.status p { margin: 0.25rem 0; }
.status-label { font-weight: 800; }
.status-unreviewed { border-color: var(--unreviewed); background: var(--unreviewed-surface); }
.status-unreviewed .status-label { color: var(--unreviewed); }
.status-checked { border-color: var(--checked); background: var(--checked-surface); }
.status-checked .status-label { color: var(--checked); }
.status-contested { border-color: var(--contested); background: var(--contested-surface); }
.status-contested .status-label { color: var(--contested); }

.facts {
  display: grid;
  grid-template-columns: minmax(8rem, max-content) 1fr;
  gap: 0.4rem 1.25rem;
  margin: 1.5rem 0;
}
.facts dt { font-weight: 700; }
.facts dd { margin: 0; }
.official-warnings { overflow-wrap: anywhere; }
.official-warnings .warning-source + .warning-source { margin-top: 1rem; }
.official-warnings p { margin: 0.6rem 0; }

.figure {
  margin: 1.25rem 0;
  padding: 1rem 1.25rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 0.5rem;
}
.figure figcaption { margin-bottom: 0.5rem; }
table { width: 100%; border-collapse: collapse; }
.atlas-dossier-table { max-width: 100%; overflow-x: auto; }
.atlas-dossier-table table { min-width: 680px; margin: 0.75rem 0 1.2rem; }
.atlas-dossier-table th, .atlas-dossier-table td { padding: 0.65rem; vertical-align: top; border-bottom: 1px solid var(--border, #d1d5db); }
.atlas-dossier-table th { text-align: left; }
.dossier-studies { padding-left: 1.6rem; }
.dossier-studies li { margin-bottom: 1.4rem; }
.dossier-studies h4 { margin: 0 0 0.3rem; }
.dossier-studies p { margin: 0.35rem 0; }
/* AskRigor#477 stage 2: research dossiers, main points at a glance, each a line that opens (dossier-pages.ts). */
.dossier-section { margin: 1.5rem 0; padding: 1rem; border: 1px solid var(--line); border-radius: 0.5rem; background: var(--surface); }
.dossier-glance { margin: 0.75rem 0; padding-left: 1.4rem; }
.dossier-finding { margin: 0 0 0.6rem; }
.dossier-finding summary { cursor: pointer; }
.dossier-importance, .dossier-hard { display: inline-block; padding: 0 0.4rem; border-radius: 0.3rem; font-size: 0.85rem; font-weight: 700; background: var(--quiet-surface); color: var(--quiet); }
.dossier-decision_changing .dossier-importance { background: var(--contested-surface); color: var(--contested); }
.dossier-important .dossier-importance { background: var(--unreviewed-surface); color: var(--unreviewed); }
.dossier-hard { background: var(--checked-surface); color: var(--checked); }
.dossier-claim { font-weight: 600; }
.dossier-evidence { display: block; font-size: 0.95rem; color: var(--muted); }
.dossier-detail { margin: 0.5rem 0 0.75rem; padding: 0.5rem 0.75rem; border-left: 0.2rem solid var(--line); }
.dossier-detail h4 { margin: 0.6rem 0 0.2rem; font-size: 1rem; }
.dossier-detail ul, .dossier-studies-list { padding-left: 1.2rem; }
.dossier-figure { margin: 0.2rem 0; font-variant-numeric: tabular-nums; }
.dossier-more { margin: 0.75rem 0; }
.dossier-more > summary { cursor: pointer; font-weight: 700; }
.dossier-checked, .dossier-value { margin: 1.25rem 0; }
th, td { padding: 0.4rem 0.5rem; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
thead th { font-size: 0.9rem; color: var(--muted); }
td:last-child, th:last-child { text-align: right; }

.search-list li, .source-list li { margin: 0.5rem 0; }
.research-source { margin: 1.25rem 0; padding-top: 0.75rem; border-top: 1px solid var(--line); }
.research-source h3 { margin: 0 0 0.25rem; font-size: 1.05rem; }
.quote {
  margin: 0.9rem 0;
  padding: 0.6rem 1rem;
  border-left: 0.3rem solid var(--line);
  background: var(--surface);
}
.quote p { margin: 0 0 0.35rem; }
.quote footer { color: var(--muted); font-size: 0.9rem; }
.thread-list { margin: 0.5rem 0; padding-left: 1.25rem; }
code {
  padding: 0.1em 0.3em;
  background: color-mix(in srgb, var(--line) 45%, transparent);
  border-radius: 0.2rem;
  overflow-wrap: anywhere;
}

.participation { margin-top: 2.5rem; border-top: 1px solid var(--line); }
.totals { font-size: 1.05rem; }
.notice-line, .error-line {
  margin: 1.25rem 0 0;
  padding: 0.6rem 0.9rem;
  border-radius: 0.35rem;
  border-left: 0.3rem solid var(--checked);
  background: var(--checked-surface);
}
.error-line { border-color: var(--contested); background: var(--contested-surface); }
.comment-list { margin: 0; padding: 0; list-style: none; }
.comment {
  margin: 0.9rem 0;
  padding: 0.85rem 1.1rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 0.5rem;
}
pre.record-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.comment-body { white-space: pre-wrap; margin: 0.4rem 0; }
.marker { color: var(--muted); font-size: 0.85rem; font-variant-numeric: tabular-nums; }
.comment-actions, .vote-form, .account { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.comment-actions form, .account form { margin: 0; }
.comment-form, .account { margin-top: 1.25rem; }
.name-form { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
label { display: block; font-weight: 700; margin-bottom: 0.25rem; }
.name-form label { display: inline; margin: 0; }
input[type="text"], input:not([type]), textarea {
  width: 100%;
  max-width: 72ch;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--line);
  border-radius: 0.35rem;
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
#privacy-level { width: 100%; min-height: 2.75rem; margin: 0; accent-color: var(--accent); cursor: pointer; }
#privacy-labels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.25rem; font-size: 0.9rem; }
#privacy-labels span:nth-child(2) { text-align: center; }
#privacy-labels span:last-child { text-align: right; }
.name-form input { width: auto; flex: 1 1 12rem; }
.account .forget-form { flex-basis: 100%; margin-top: 0.75rem; }
.account .account-link { flex-basis: 100%; margin: 0; }
.forget-form p { margin: 0 0 0.4rem; }
.forget-form label { display: inline; font-weight: 400; }
.preferences { max-width: 72ch; }
.preferences fieldset { border: 1px solid var(--line); border-radius: .45rem; margin: .8rem 0; padding: .65rem 1rem; min-width: 0; }
.preferences legend { font-weight: 700; padding: 0 .2rem; }
.preference-choice { display: flex; align-items: baseline; gap: .65rem; font-weight: 400; padding: .4rem 0; cursor: pointer; }
.preference-choice input, .preference-subject { flex: 0 0 auto; accent-color: var(--accent); }
.preference-choice small { display: block; color: var(--muted); font-size: .9em; }
.preference-subject-row { padding: .4rem 0; }
.preference-subject-row > label { display: inline; cursor: pointer; }
.preference-subject-row > .preference-subject:not(:checked) ~ .preference-terms { display: none; }
.preferences input[type="number"] { max-width: 6rem; font: inherit; background: var(--surface); color: var(--text); border: 1px solid var(--line); padding: .35rem .5rem; border-radius: .35rem; }
.preferences input:focus-visible, .preferences a:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
button {
  padding: 0.5rem 0.95rem;
  border: 1px solid var(--accent);
  border-radius: 0.35rem;
  background: var(--accent);
  color: var(--surface);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
button.quiet { background: transparent; color: var(--accent); }
button:hover, button:focus-visible { background: var(--accent-hover); border-color: var(--accent-hover); color: var(--surface); }

@media (max-width: 40rem) {
  .masthead, .footer-row { align-items: flex-start; flex-direction: column; gap: 0.5rem; }
  .facts { grid-template-columns: 1fr; gap: 0.1rem; }
  .facts dd { margin-bottom: 0.6rem; }
  .finding, .change, .contested-pair, .figure { padding: 0.85rem 1rem; }
  th, td { padding: 0.35rem 0.3rem; }
  main { padding-top: 1.75rem; }
}

@media (prefers-color-scheme: dark) {
  :root {
    --page: #13191f;
    --surface: #1d2730;
    --text: #f4f1e8;
    --muted: #c4d0d9;
    --line: #40515d;
    --accent: #72c2ed;
    --accent-hover: #c0e9ff;
    --focus: #ffbf69;
    --unreviewed: #ffcf70;
    --unreviewed-surface: #3a2e14;
    --checked: #8fdcae;
    --checked-surface: #173326;
    --contested: #ffad94;
    --contested-surface: #3d2019;
    --quiet: #c4d0d9;
    --quiet-surface: #26313b;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto; transition: none; }
}
`;
const ATLAS_PERSON_CSS = `.person-mark { display: inline; border-left: 3px solid #b45309; padding-left: 0.35em; font-weight: normal; }
.person-mark strong { color: #92400e; }
.person-note { font-style: italic; }
.person-banner { border-left: 3px solid #b45309; padding-left: 0.5em; }
.person-dispute { margin-top: 1.5em; font-size: 0.95em; }
.person-dispute-form { min-width: 0; max-width: 100%; }
.person-dispute-form input[type="url"], .person-dispute-form input[type="email"] { max-width: 100%; }
.person-dispute-form fieldset { min-width: 0; max-width: 100%; margin: 1rem 0; padding: 0.6rem; border: 1px solid var(--line); }
.person-dispute-form legend { font-weight: 700; }
.sentence-choices { max-height: min(50vh, 24rem); overflow: auto; }
.sentence-choices p { margin: 0.5rem 0; font-weight: 700; }
.sentence-choice { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 0.5rem; padding: 0.5rem; margin: 0; font-weight: 400; cursor: pointer; }
.sentence-choice span { overflow-wrap: anywhere; }
.sentence-choice + .sentence-choice { border-top: 1px solid var(--line); }
`;
const ATLAS_READER_LAYOUT_CSS = `/* The reader layout (ASKRIGOR_ATLAS_READER_PAGES): the takeaway, who checked it, and the finding at a glance. */
.badge-page-checked { background: var(--quiet-surface); color: var(--quiet); }
/* W71: the same navigation and search, in a native disclosure only on phones. The help link never folds. */
.phone-header { display: none; }
.wide-context { display: contents; }
.phone-context { display: none; }
@media (max-width: 40rem) {
  .reader-header > .masthead { display: none; }
  .phone-header { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 0 0.5rem; padding: 0.2rem 0; }
  .phone-header a, .phone-menu summary { min-height: 44px; display: flex; align-items: center; }
  .phone-header .brand { font-size: 1rem; }
  .phone-header .crisis { font-size: 0.95rem; font-weight: 700; }
  .phone-menu summary { cursor: pointer; display: list-item; line-height: 44px; white-space: nowrap; font-weight: 700; }
  .phone-menu[open] { grid-column: 1 / -1; }
  .phone-menu[open] summary { width: fit-content; margin-left: auto; }
  .phone-menu .nav-list { display: grid; gap: 0; }
  .phone-menu .atlas-search { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem; padding-bottom: 0.5rem; }
  .phone-menu .atlas-search label { grid-column: 1 / -1; }
  .phone-menu .atlas-search input { min-width: 0; max-width: none; width: 100%; min-height: 44px; }
  .phone-menu button { min-height: 44px; }
  .reader-finding { padding-top: 0.7rem; }
  .wide-context { display: none; }
  .phone-context { display: block; }
  .phone-context .jump-links a { display: inline-flex; align-items: center; min-height: 44px; }
}
h1.takeaway { font-size: clamp(1.6rem, 5vw, 2.4rem); font-weight: 800; line-height: 1.2; margin: 0 0 0.6rem; }
.label-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; margin: 0 0 1.25rem; }
.label-line .badge { font-size: 0.85rem; }
.glance {
  margin: 1.25rem 0 1.75rem;
  padding: 1rem 1.25rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-left: 0.35rem solid var(--accent);
  border-radius: 0.5rem;
}
.glance h2 { margin: 0 0 0.6rem; font-size: 0.95rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.glance-facts { display: grid; grid-template-columns: minmax(8.5rem, max-content) 1fr; gap: 0.55rem 1.25rem; margin: 0; }
.glance-facts dt { font-weight: 800; }
.glance-facts dd { margin: 0; }
.glance .meta { margin-top: 0.75rem; }
.sure-steps { display: inline-flex; gap: 0.2rem; vertical-align: middle; margin-right: 0.25rem; }
.sure-step { display: inline-block; width: 0.9rem; height: 0.55rem; border: 1px solid var(--muted); border-radius: 0.15rem; }
.sure-step.sure-on { background: var(--text); border-color: var(--text); }
.recorded-claim { padding: 0.6rem 1rem; border-left: 0.3rem solid var(--line); background: var(--surface); }
.tracker-list { padding-left: 1.25rem; }
.tracker-list li { margin: 0.6rem 0; }
.tracker-list .aside { display: block; font-size: 0.95rem; }
.made { margin-top: 2.5rem; padding-top: 0.5rem; border-top: 1px solid var(--line); color: var(--muted); }
.made h2 { font-size: 1.1rem; }
/* The Atlas's next design (1 Dec 2026, section 4): the big how-much line and its fixed word for how sure, links to each
   part, the day of the research at the top, folded parts, the studies side by side and the numbers drawn. */
.research-day { margin: 0 0 0.6rem; font-size: 0.9rem; color: var(--muted); }
.big-line { margin: 0 0 0.45rem; font-size: 1.3rem; font-weight: 800; line-height: 1.3; }
.big-line + p { margin: 0; }
.glance .certainty-scope { margin: 0 0 0.55rem; overflow-wrap: anywhere; }
.cue {
  display: inline-block;
  margin-right: 0.35rem;
  padding: 0.05rem 0.45rem;
  border: 1px solid currentColor;
  border-radius: 0.3rem;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  vertical-align: 0.2em;
}
.cue-moderate { color: var(--checked); }
.cue-low { color: var(--unreviewed); }
.cue-very-low { color: var(--contested); }
.finding-howmuch { margin: 0.15rem 0 0.35rem; font-weight: 600; }
.jump-links ul { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; margin: 0 0 1rem; padding: 0; list-style: none; font-size: 0.95rem; }
details.fold { margin: 1.25rem 0; border-top: 1px solid var(--line); }
details.fold > summary { cursor: pointer; padding: 0.6rem 0 0.2rem; }
details.fold > summary h2, details.fold > summary h3 { display: inline; margin: 0; }
details.fold[open] > summary { margin-bottom: 0.5rem; }
.reader-more > summary { min-height: 44px; }
.reader-more p { overflow-wrap: anywhere; }
@media print {
  /* The print copy includes every study detail, even if the reader never opened the fold. */
  details.reader-more::details-content { content-visibility: visible; display: block; }
  details.reader-more > :not(summary) { display: block; }
}
.studies .study { margin: 1rem 0; padding-top: 0.6rem; border-top: 1px solid var(--line); }
.studies .study h3 { margin: 0 0 0.2rem; }
.study-results { margin: 0.4rem 0 0; padding: 0; list-style: none; }
.study-results li { margin: 0.5rem 0; }
.result-words { display: block; }
svg.study-mark, svg.study-axis, svg.diff-mark { display: block; width: 100%; max-width: 32rem; height: auto; }
.mark-zero { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 3 3; }
.mark-range { stroke: var(--text); stroke-width: 2; }
.mark { fill: var(--accent); stroke: var(--accent); stroke-width: 2; }
.mark-observational, .mark-other { fill: var(--surface); }
.axis-line, .axis-tick { stroke: var(--muted); stroke-width: 1; }
.axis-label { fill: var(--muted); font-size: 11px; }
.axis-words { display: flex; justify-content: space-between; max-width: 32rem; margin: 0; font-size: 0.85rem; color: var(--muted); }
svg.size-bar { display: block; width: 100%; max-width: 20rem; height: 0.4rem; margin: 0.3rem 0 0.4rem; }
.size-track, .bar-track { fill: var(--quiet-surface); }
.size-fill { fill: var(--muted); }
.bar-fill { fill: var(--accent); }
.counts-chart { margin: 1rem 0 1.5rem; }
.counts-chart figcaption { margin-bottom: 0.4rem; }
.bar-row { display: grid; grid-template-columns: minmax(6rem, 11rem) minmax(8rem, 1fr) 6.5rem; gap: 0.3rem 0.75rem; align-items: center; margin: 0.35rem 0; }
.diff-row .bar-value { grid-column: 2 / 4; }
.bar-name { font-weight: 700; overflow-wrap: anywhere; }
svg.share-bar { display: block; width: 100%; height: 0.75rem; }
.people-picture { margin: 0.75rem 0 0; }
.people-groups { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; }
.people-group p { margin: 0.3rem 0 0; }
svg.people-grid { display: block; width: 7.5rem; height: 7.5rem; }
.person { fill: var(--quiet-surface); stroke: var(--line); stroke-width: 0.5; }
.person-had { fill: var(--accent); stroke: var(--accent); }
.people-picture figcaption { margin-top: 0.4rem; font-size: 0.9rem; color: var(--muted); }
.nnt-line { margin: 0.5rem 0 0.2rem; }
.nnt-kind { display: inline-block; margin-right: 0.3rem; padding: 0 0.4rem; border: 1px solid currentColor; border-radius: 0.3rem; font-size: 0.75rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; }
.nnt-benefit { color: var(--checked); }
.nnt-harm { color: var(--contested); }
.bar-value { font-variant-numeric: tabular-nums; }
@media (max-width: 40rem) {
  .bar-row { grid-template-columns: 1fr; gap: 0.15rem; }
  .diff-row .bar-value { grid-column: auto; }
  .big-line { font-size: 1.15rem; }
}
@media (max-width: 40rem) {
  .glance-facts { grid-template-columns: 1fr; gap: 0.1rem; }
  .glance-facts dd { margin-bottom: 0.6rem; }
  .glance { padding: 0.85rem 1rem; }
  /* Keep the existing type and full status; use the former whitespace to show the big line. */
  .reader-finding h1.takeaway { margin-bottom: 0.5rem; }
  .reader-finding .label-line { margin-bottom: 0.6rem; }
  .reader-finding .status { padding: 0.35rem 0.65rem; margin: 0 0 0.25rem; }
  .reader-finding .glance { margin: 0.3rem 0 1rem; padding: 0.55rem 0.75rem; }
  .reader-finding .glance h2, .reader-finding .research-day { margin-bottom: 0.25rem; }
}
`;

export const ATLAS_CSS = ATLAS_BASE_CSS + ATLAS_PERSON_CSS;
export const ATLAS_READER_CSS = ATLAS_BASE_CSS + ATLAS_READER_LAYOUT_CSS + ATLAS_PERSON_CSS;

// Private account page only. No credential, candidate, raw verdict or excerpt in this view.
export function readerSection(data: Record<string, unknown>, enabled: boolean, csrf: (purpose: string) => string,
  now: Date): SafeHtml | undefined {
  const jobs = Array.isArray(data.jobs) ? data.jobs as Record<string, unknown>[] : [];
  const pending = Array.isArray(data.pendingComparisons) ? data.pendingComparisons as Record<string, unknown>[] : [];
  if (!enabled && !data.paired && !data.confirming && !jobs.length && !pending.length) return;
  const time = (value: unknown) => new Date(String(value)).toUTCString();
  const dayAgo = now.getTime() - 86_400_000;
  const asleep = enabled && jobs.some(j => j.status === "waiting" && Date.parse(String(j.written)) <= dayAgo) &&
    (!data.lastSeen || Date.parse(String(data.lastSeen)) <= dayAgo);
  const outcome = (job: Record<string, unknown>) => {
    switch (job.status) {
      case "waiting": return !enabled ? "Reader service switched off. This waiting copy is due for deletion."
        : (job.triedAt ? `Your reader tried this on ${time(job.triedAt)} and gave no answer. ` : "") +
        `Waiting for your reader until ${time(job.expires)}.`;
      case "stored": return `Your reader reported a pass. Stored privately as ${job.number}, version ${job.version}.`;
      case "duplicate": return `Already stored as ${job.number}, version ${job.version}.`;
      case "refused": {
        const why = `${String(job.reason).replaceAll("_", " ")} in ${job.path}`;
        return Date.parse(String(job.correctUntil)) > now.getTime()
          ? `Not stored as a dossier. Until ${time(job.correctUntil)}, tell the chat that wrote it: the dossier was refused for ${why}. Correct it and send it again. Never disguise personal details.`
          : `Not stored as a dossier. Refused for ${why}. The receipts expired on ${time(job.correctUntil)}. That research can no longer be resubmitted.`;
      }
      case "expired": return "Expired before your reader finished. Not stored as a dossier.";
      case "superseded": return "Replaced by a newer dossier from the same research.";
      case "revoked": return "Access revoked. Not stored as a dossier.";
      case "saving_off": return "Saving stopped or your agreement changed. Not stored as a dossier.";
      case "switched_off": return "Reader service switched off. Not stored as a dossier.";
      default: return "Reader unavailable.";
    }
  };
  return html`<h2 id="readings">Readings</h2>
<p>Your reader checks dossiers for personal details. AskRigor can verify the connection you paired.
It cannot verify which AI read a dossier or whether the reading happened. Dossiers stay private unless the designated owner
explicitly approves a public copy of that exact version of their own dossier.</p>
${pending.map(copy => html`<p>${String(copy.number)}, version ${String(copy.version)} is not public. It is waiting for comparison with published dossiers.</p>`)}
${!enabled ? html`<p>Reader service switched off. No paid reading will replace your reader while paired.</p>` : ""}
${enabled ? html`<p>With saving on, run this command in a built AskRigor checkout on your laptop with Claude signed in.</p>
<pre>node --import tsx scripts/own-dossier-reader.mts check once</pre>
<p>After pairing, run the command whenever you want a check. To check every 15 minutes, adapt
this cron line to your checkout and Node path.</p>
<pre>*/15 * * * * cd /path/to/AskRigor &amp;&amp; /path/to/node --import tsx scripts/own-dossier-reader.mts check once</pre>
` : ""}
${data.paired || data.confirming ? html`<p>${data.paired
    ? `Your reader key was issued on ${time(data.pairedAt)}. Last used ${data.lastSeen ? time(data.lastSeen) : "never"}.`
    : "Code confirmed. Leave the helper running to finish pairing."}</p>
${asleep ? html`<p>Your reader has not checked for a day while a dossier waits. Run the helper on your laptop.</p>` : ""}
<p>If your laptop says it isn't paired, revoke access here and pair again.</p>
<p>Revoking access erases waiting copies and restores AskRigor’s usual reading service for future dossiers.</p>
<form method="post" action="/atlas/account/reader-revoke">${hiddenFields(csrf("reader-revoke"), ACCOUNT_PATH)}
<button type="submit" class="quiet">Revoke reader access</button></form>` : enabled ? html`
<p>Enter only a code you just requested on your own laptop. It works once for ten minutes. The helper receives a key
that can fetch waiting dossier text for this account and return verdicts. It sends the text to Claude, whose retention
rules apply. We cannot tell whether your plan bills extra use. Check before pairing.</p>
<p>AskRigor will hold each complete dossier for up to seven days, up to ten at once. No paid API reading replaces
your reader while paired.</p>
<form method="post" action="/atlas/account/reader-pair">${hiddenFields(csrf("reader-pair"), ACCOUNT_PATH)}
<label for="reader-code">Pairing code</label>
<input id="reader-code" name="code" autocomplete="off" required maxlength="10">
<label><input type="checkbox" name="confirm" value="yes" required> Allow this reader to fetch my dossier text and return verdicts</label>
<button type="submit" class="quiet">Pair my reader</button></form>` : ""}
${jobs.length ? html`<p>Your full call log or research record still holds what was sent if you keep it, including
when a dossier was refused or expired. Results stay here for seven days.</p>
<ul>${jobs.map(job => html`<li>${time(job.written)} — ${outcome(job)}</li>`)}</ul>` : ""}`;
}

/** Content-address both layouts; a cached page can fetch its own stylesheet even after a switch change. */
const stylesheetPath = (css: string) => `/atlas/atlas.${createHash("sha256").update(css).digest("hex").slice(0, 16)}.css`;
const BASE_STYLESHEET = stylesheetPath(ATLAS_CSS);
const READER_STYLESHEET = stylesheetPath(ATLAS_READER_CSS);
export const atlasStylesheetPath = (readerLayout: boolean) => readerLayout ? READER_STYLESHEET : BASE_STYLESHEET;
export function atlasStylesheetAt(path: string): string | undefined {
  return path === BASE_STYLESHEET ? ATLAS_CSS : path === READER_STYLESHEET ? ATLAS_READER_CSS : undefined;
}
