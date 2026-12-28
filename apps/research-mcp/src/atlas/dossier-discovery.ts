import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { PUBLIC_DOSSIERS_MAX_OFFSET, stableJson, atlasMortalityDatasetLinks, atlasMortalityDatasetSchema, ATLAS_CALLER_DATASET_NOTICE, type AtlasPublicationView, type PublicDossierPageSource } from "@askrigor/evidence-repository";
import { dossierPagePath, type PublicDossier } from "../findings/dossier-publication.js";
import { shownOf } from "./dossier-pages.js";
import { NOT_CHECKED_LABEL, sourceIdentifierOf } from "./page-data.js";
import { findingPath, KEPT_FOR_RESEARCH_LINE, sourceLink, topicPath } from "./pages.js";
import { atlasSearchMatch, type AtlasSearchQuery, type AtlasSearchText } from "./search.js";

export interface DossierHit {
  number: string;
  version: number;
  accepted: boolean;
  question: string;
  topic: { key: string; name: string };
  sources: Array<{ scheme: string; value: string }>;
}

export interface DossierMatches {
  hits: DossierHit[];
  total: number;
  partial: boolean;
}

const NUMBER = /^D-[1-9][0-9]{3,11}$/u;
const TOPIC = /^[a-z0-9][a-z0-9._-]{0,199}$/u;
const BATCH = 32;

function fields(number: string, d: PublicDossier): AtlasSearchText[] {
  return [
    { field: "number", text: number },
    { field: "wording", text: d.question },
    { field: "topic", text: [d.topic.name, d.topic.key, ...d.topic.other_names].join(" ") },
    { field: "subject", text: d.forms.join(" ") },
    ...(d.research_report ? [{field:"research" as const,text:[d.research_report.executive_summary,d.research_report.interpretation,...d.research_report.methods,...d.research_report.limitations].join(" ")}, ...d.research_report.source_refs.map(ref=>({field:"sources" as const,text:[ref.label,ref.value,ref.locator].join(" ")}))] : []),
    ...d.findings.map((f) => ({ field: "research" as const, text: [f.claim, f.applies_to, f.form].join(" ") })),
    ...d.studies.map((s) => ({ field: "sources" as const, text: [s.population, s.form, s.comparator,
      ...s.identifiers.map(({ scheme, value }) => `${scheme} ${value}`)].join(" ") })),
    ...d.results.map((r) => ({ field: "numbers" as const, text: [r.outcome, r.comparator, r.follow_up].join(" ") })),
  ];
}

/**
 * Only the reader's shown-copy view, never the owner's archive or version history. Page through it without
 * retaining the full payloads. A changing generation invalidates even the first page. No query or results cache.
 */
export async function searchPublicDossiers(source: PublicDossierPageSource, options: {
  query?: AtlasSearchQuery; topicKey?: string; offset?: number; limit: number; blind?: boolean;
}): Promise<DossierMatches> {
  if (options.blind) return { hits: [], total: 0, partial: false };
  const offset = options.offset ?? 0;
  const end = offset + options.limit;
  if ((!options.query && !options.topicKey) || !Number.isSafeInteger(end) || offset < 0 || options.limit < 1 || end > 2000)
    throw new Error("INVALID_DOSSIER_SEARCH");
  const generation = await source.generation();
  const number = options.query?.text.toUpperCase();
  const exact = number !== undefined && NUMBER.test(number) ? number : undefined;
  const groups: DossierHit[][] = Array.from({ length: 8 }, () => []);
  let total = 0;
  let partial = false;
  for (let start = 0; ; start += BATCH) {
    if (start > PUBLIC_DOSSIERS_MAX_OFFSET) { partial = true; break; }
    const copies = await source.listShown({ offset: start, limit: BATCH,
      ...(exact ? { publicNumbers: [exact] } : {}),
      ...(options.topicKey ? { topicKeys: [options.topicKey] } : {}) });
    for (const copy of copies) {
      if (copy.excludeFromSearch !== false || !NUMBER.test(copy.publicNumber) || (exact && copy.publicNumber !== exact) ||
        (options.topicKey && copy.topicKey !== options.topicKey)) continue;
      const d = shownOf(copy)?.dossier;
      if (d === undefined) continue;
      const match = options.query === undefined || exact ? { rank: 0, asTyped: true }
        : atlasSearchMatch(options.query, fields(copy.publicNumber, d));
      if (match === undefined) continue;
      total += 1;
      const group = groups[2 * match.rank + (match.asTyped ? 0 : 1)]!;
      if (group.length < end) group.push({
        number: copy.publicNumber, version: copy.versionNumber, accepted: copy.accepted, question: d.question,
        topic: { key: copy.topicKey, name: d.topic.name },
        sources: d.studies.filter((s) => s.decision === "used").flatMap((s) => s.identifiers).slice(0, 12),
      });
    }
    if (copies.length < BATCH || exact) break;
  }
  if (await source.generation() !== generation) throw new Error("PUBLIC_DOSSIERS_CHANGED");
  return { hits: groups.flat().slice(offset, end), total, partial };
}

export interface VerifyDossierOptions {
  publicNumber: string;
  versionNumber: number;
  topicKey: string;
  accepted: boolean;
  origin?: string;
  fetch?: typeof fetch;
  blind?: boolean;
  /** The checked version's complete public-report fields, independently of the readback HTML. */
  report?: { research_report?: unknown; dataset_reports?: unknown };
}

type Readback = { status: "verified"; url: string } | { status: "isolated" | "unavailable" | "mismatch" | "missing" };
type Element = DefaultTreeAdapterTypes.Element;

function elements(root: DefaultTreeAdapterTypes.ParentNode): Element[] {
  const entries: Element[] = [];
  const stack: DefaultTreeAdapterTypes.ChildNode[] = [...root.childNodes];
  while (stack.length) {
    const node = stack.pop()!;
    if (!("tagName" in node) || ["script", "style", "template"].includes(node.tagName) ||
        node.attrs.some(({ name, value }) => name === "hidden" || (name === "aria-hidden" && value === "true"))) continue;
    entries.push(node);
    for (const child of node.childNodes) stack.push(child);
  }
  return entries;
}
const attr = (element: Element, key: string) => element.attrs.find(({ name }) => name === key)?.value;
const text = (element: Element) => element.childNodes.flatMap((n) => "value" in n ? [n.value] : []).join("").trim();
const linkTo = (nodes: Element[], path: string) => nodes.some((n) => n.tagName === "a" && attr(n, "href") === path);
// Read visible text recursively, without treating an invisible lookalike as evidence of publication.
function visibleText(node: Element): string {
  return node.childNodes.map(child => "value" in child ? child.value :
    "tagName" in child && !["script", "style", "template"].includes(child.tagName) &&
    !child.attrs.some(({ name, value }) => name === "hidden" || (name === "aria-hidden" && value === "true")) ? visibleText(child) : "").join("");
}
function unique(nodes: Element[], id: string): Element | undefined {
  const matches = nodes.filter(node => attr(node, "id") === id);
  return matches.length === 1 ? matches[0] : undefined;
}
function exactText(node: Element | undefined, value: unknown): boolean {
  if (!node || typeof value !== "string") return false;
  // The report renderer may wrap the value in a paragraph and put its id on the containing block.
  return visibleText(node).trim() === value.trim() ||
    elements(node).filter(n => n.tagName === "p" && visibleText(n).trim() === value.trim()).length === 1;
}
function exactList(node: Element | undefined, values: unknown): boolean {
  if (!node || !Array.isArray(values) || !values.every(v => typeof v === "string")) return false;
  const items = elements(node).filter(n => n.tagName === "li").reverse();
  return items.length === values.length && items.every((item, i) => visibleText(item).trim() === values[i].trim());
}
function canonicalReportSource(kind: unknown, value: unknown): string | undefined {
  if (typeof value !== "string" || /[\s"<>]/u.test(value)) return undefined;
  switch (kind) {
    case "doi": return /^10\.\d{4,9}\/[^\s]+$/u.test(value) ? "https://doi.org/" + value : undefined;
    case "cdc_stacks": return /^[0-9]+$/u.test(value) ? "https://stacks.cdc.gov/view/cdc/" + value : undefined;
    case "cdc_mmwr": {
      const m = /^(\d{2})\/([A-Za-z0-9]+)$/u.exec(value);
      return m && "https://www.cdc.gov/mmwr/volumes/" + m[1] + "/wr/" + m[2] + ".htm" || undefined;
    }
  }
}
function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
function matchesReport(page: Element[], expected: NonNullable<VerifyDossierOptions["report"]>): boolean {
  const report = record(expected.research_report);
  const datasets = expected.dataset_reports ?? [];
  if (!report || !Array.isArray(datasets)) return false;
  const section = unique(page, "research-report");
  if (!section || section.tagName !== "section") return false;
  const nodes = elements(section);
  const find = (id: string) => unique(nodes, id);
  if (!exactText(find("report-executive-summary"), report.executive_summary) ||
      !exactText(find("report-interpretation"), report.interpretation) ||
      !exactList(find("report-methods"), report.methods) || !exactList(find("report-checks"), report.checks) ||
      !exactList(find("report-limitations"), report.limitations) ||
      (report.next_steps !== undefined && !exactList(find("report-next-steps"), report.next_steps))) return false;
  const sources = find("report-sources");
  if (!sources || !Array.isArray(report.source_refs)) return false;
  const sourceItems = elements(sources).filter(n => n.tagName === "li").reverse();
  if (sourceItems.length !== report.source_refs.length) return false;
  for (const [i, value] of report.source_refs.entries()) {
    const ref = record(value);
    if (!ref || typeof ref.label !== "string") return false;
    const href = canonicalReportSource(ref.kind, ref.value);
    const contents = elements(sourceItems[i]!);
    const links = contents.filter(n => n.tagName === "a");
    if (!href || links.length !== 1 || attr(links[0]!, "href") !== href ||
        visibleText(links[0]!).trim() !== ref.label.trim() ||
        (ref.locator !== undefined && (typeof ref.locator !== "string" ||
          !contents.some(n => n.tagName === "span" && visibleText(n).trim() === ref.locator)))) return false;
  }
  const ids = new Set<string>();
  for (const value of datasets) {
    const dataset = record(value);
    if (!dataset || typeof dataset.id !== "string" || !dataset.id || ids.has(dataset.id)) return false;
    const id = dataset.id;
    ids.add(id);
    const block = find("dataset-" + id);
    if (!block) return false;
    const contents = elements(block);
    const declared = atlasMortalityDatasetSchema.safeParse(dataset.evidence);
    if (!declared.success) return false;
    const links = Object.values(atlasMortalityDatasetLinks(declared.data));
    if (!links.every(href => contents.some(node => node.tagName === "a" && attr(node,"href") === href)) ||
        !contents.some(node => node.tagName === "p" && visibleText(node).trim() === ATLAS_CALLER_DATASET_NOTICE)) return false;
    const json = unique(contents, "dataset-json-" + id);
    const steps = unique(contents, "dataset-steps-" + id);
    if (!json || json.tagName !== "pre" || !steps || steps.tagName !== "ol" ||
        !exactList(steps, dataset.reproduction_steps)) return false;
    const displayed = visibleText(json);
    try {
      const parsed: unknown = JSON.parse(displayed);
      if (JSON.stringify(parsed, null, 2) !== displayed || stableJson(parsed) !== stableJson(dataset.evidence)) return false;
    } catch { return false; }
    if (dataset.original_script !== undefined) {
      const script = record(dataset.original_script);
      const pre = unique(contents, "dataset-script-" + id);
      if (!script || script.language !== "python" || typeof script.source !== "string" ||
          !exactText(unique(contents, "dataset-filename-" + id), script.filename) ||
          !pre || pre.tagName !== "pre" || visibleText(pre) !== script.source) return false;
    }
  }
  return true;
}
const MAX_HTML = 2_100_000;

function publicOrigin(input?: string): string | undefined {
  const origin = input ?? process.env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN ?? "https://askrigor.com";
  return /^https:\/\/askrigor\.com\/?$/u.test(origin) ? new URL(origin).origin : undefined;
}

async function anonymousPage(fetcher: typeof fetch, path: string, signal: AbortSignal): Promise<Element[] | undefined> {
  const reply = await fetcher(path, { method: "GET", signal, redirect: "error", credentials: "omit",
    cache: "no-store", referrerPolicy: "no-referrer", headers: { accept: "text/html" } });
  if (reply.status === 404 || reply.status === 410) { await reply.body?.cancel(); return undefined; }
  if (reply.status !== 200 || reply.redirected || (reply.url && reply.url !== path) ||
      !/^text\/html(?:;|$)/iu.test(reply.headers.get("content-type") ?? "") || !reply.body ||
      Number(reply.headers.get("content-length")) > MAX_HTML) {
    await reply.body?.cancel();
    throw new Error("READBACK_UNAVAILABLE");
  }
  const reader = reply.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > MAX_HTML) { await reader.cancel(); throw new Error("READBACK_TOO_LARGE"); }
    chunks.push(chunk.value);
  }
  return elements(parse(Buffer.concat(chunks).toString("utf8")));
}

/**
 * Read the same HTML a signed-out reader sees. Use only the public number for the search, never the research
 * question. Return no URL unless all three independent pages agree on the public version and its actual label.
 */
export async function verifyPublicDossier(input: VerifyDossierOptions): Promise<Readback> {
  if (input.blind) return { status: "isolated" };
  const { publicNumber: number, versionNumber: version, topicKey, accepted } = input;
  const base = publicOrigin(input.origin);
  if (!base || !NUMBER.test(number) || !TOPIC.test(topicKey) ||
      !Number.isSafeInteger(version) || version < 1 || typeof accepted !== "boolean") return { status: "mismatch" };
  const route = dossierPagePath(number);
  const topic = topicPath(topicKey);
  const label = accepted ? "Checked by supervisors" : NOT_CHECKED_LABEL;
  const listed = (nodes: Element[]) => nodes.some((n) => n.tagName === "li" &&
    linkTo(elements(n), route) && elements(n).some((s) => s.tagName === "span" &&
      text(s).startsWith(`${label} · version ${version},`)));
  try {
    const signal = AbortSignal.timeout(10_000);
    const read = (path: string) => anonymousPage(input.fetch ?? fetch, base + path, signal);
    const page = await read(route);
    if (!page) return { status: "missing" };
    if (!page.some((n) => n.tagName === "p" && attr(n, "class") === "lede" &&
        text(n).startsWith(`Research dossier ${number}, version ${version}, shown `)) ||
        !page.some((n) => n.tagName === "p" && attr(n, "class") ===
          (accepted ? "badge badge-checked" : "badge badge-unreviewed") && text(n) === label) ||
        !page.some((n) => n.tagName === "p" && attr(n, "class") === "breadcrumbs" && linkTo(elements(n), topic)) ||
        (!page.some((n) => n.tagName === "ul" && attr(n, "class") === "dossier-studies-list") &&
          !(Array.isArray(input.report?.dataset_reports) && input.report.dataset_reports.length > 0)) ||
        (input.report !== undefined && !matchesReport(page, input.report))) return { status: "mismatch" };
    const results = await read(`/atlas/search?q=${number}`);
    if (!results || !listed(results)) return { status: "missing" };
    let topicPage = await read(topic);
    for (let p = 2; topicPage && !listed(topicPage) && p <= 5 && topicPage.some((n) => n.tagName === "a" &&
        attr(n, "rel") === "next" && attr(n, "href") === `${topic}?page=${p}`); p++) {
      topicPage = await read(`${topic}?page=${p}`);
    }
    if (!topicPage || !listed(topicPage)) return { status: "missing" };
    return { status: "verified", url: base + route };
  } catch { return { status: "unavailable" }; }
}

export interface VerifyFindingOptions extends Pick<VerifyDossierOptions, "origin" | "fetch" | "blind"> {
  row: AtlasPublicationView;
  /** The worker supplies these independently of the row returned by the publisher. */
  cardNumber: number;
  cardSha256: string;
  findingNumber: number;
}

const hasClass = (node: Element, name: string) => attr(node, "class") === name;

function matchesSources(page: Element[], sources: string[]): boolean {
  const list = page.find((n) => hasClass(n, "source-list"));
  const links = list ? elements(list).filter((n) => n.tagName === "a") : [];
  // Use the page's own allowlist. A source URL never becomes a readback request.
  const expected = sources.flatMap((source) => {
    const identifier = sourceIdentifierOf(source);
    const link = identifier && sourceLink(identifier);
    return link ? [link] : [];
  });
  return links.length === expected.length && expected.every(({ href, text: title }) =>
    links.some((link) => attr(link, "href") === href && text(link) === title));
}

/**
 * Prove each released finding is readable by number, independently of its dossier's review status. The worker
 * binds the dossier version when it releases the card. A finding page displays the stamped AskRigor version,
 * never the private card number or digest. Those stay local even on failure.
 */
export async function verifyPublicFinding(input: VerifyFindingOptions): Promise<Readback | { status: "held" }> {
  if (input.blind) return { status: "isolated" };
  const { row, cardNumber, cardSha256, findingNumber } = input;
  const { published, publicationNumber: number } = row;
  const base = publicOrigin(input.origin);
  if (!base || !/^P-[1-9][0-9]{3,11}$/u.test(number) ||
      !Number.isSafeInteger(cardNumber) || cardNumber <= 0 || row.cardNumber !== cardNumber ||
      !Number.isSafeInteger(findingNumber) || findingNumber <= 0 || row.findingNumber !== findingNumber ||
      !/^[a-f0-9]{64}$/u.test(cardSha256) || row.cardSha256 !== cardSha256 ||
      !published || row.textsErasedAt || row.cardForgottenAt || row.withdrawnBecause ||
      (published.topic && !TOPIC.test(published.topic.key))) return { status: "mismatch" };
  if (row.state === "held") return { status: "held" };
  const checked = row.state === "accepted" || row.state === "edited";
  if (checked ? !/^F-[1-9][0-9]{3,11}$/u.test(row.atlasNumber ?? "")
    : row.state !== "unreviewed" || row.atlasNumber !== null) return { status: "mismatch" };
  const route = findingPath(number);
  const kind = checked ? "checked" : "unreviewed";
  const label = checked ? "Checked by supervisors" : NOT_CHECKED_LABEL;
  const topic = published.topic && topicPath(published.topic.key);
  const question = published.question;
  try {
    const signal = AbortSignal.timeout(10_000);
    const read = (path: string) => anonymousPage(input.fetch ?? fetch, base + path, signal);
    const page = await read(route);
    if (!page) return { status: "missing" };
    if (page.some((n) => hasClass(n, "notice-line") && text(n) === KEPT_FOR_RESEARCH_LINE)) return { status: "held" };
    const metadata = page.find((n) => hasClass(n, "meta") && text(n).split(" · ")[0] === number);
    const fields = metadata ? text(metadata).split(" · ") : [];
    const version = fields.find((field) => field.startsWith("AskRigor "));
    if (!metadata || version !== (published.askrigor_version === "unknown" ? undefined : `AskRigor ${published.askrigor_version}`) ||
        (checked ? !fields.includes(`Atlas number ${row.atlasNumber}`) :
          !elements(metadata).some((n) => n.tagName === "time" && attr(n, "datetime") === published.saved_on)) ||
        !page.some((n) => hasClass(n, `status status-${kind}`) &&
          elements(n).some((s) => hasClass(s, "status-label") && text(s) === label)) ||
        !page.some((n) => n.tagName === "h1" && hasClass(n, "claim") && text(n) === published.claim) ||
        !page.some((n) => question === undefined ? hasClass(n, "question question-missing")
          : hasClass(n, "question") && text(n) === question) ||
        (topic && !page.some((n) => hasClass(n, "breadcrumbs") && linkTo(elements(n), topic))) ||
        !matchesSources(page, published.sources)) return { status: "mismatch" };
    const results = await read(`/atlas/search?q=${number}`);
    const item = results?.find((n) => n.tagName === "li" && hasClass(n, "finding") && linkTo(elements(n), route));
    if (!item) return { status: "missing" };
    const nodes = elements(item);
    if (!nodes.some((n) => hasClass(n, `badge badge-${kind}`) && text(n) === label) ||
        !nodes.some((n) => hasClass(n, "finding-claim") && elements(n).some((a) =>
          a.tagName === "a" && attr(a, "href") === route && text(a) === published.claim)) ||
        (question !== undefined && !nodes.some((n) => hasClass(n, "finding-question") &&
          text(n) === `Question: ${question}`)) || (topic && !linkTo(nodes, topic))) return { status: "mismatch" };
    return { status: "verified", url: base + route };
  } catch { return { status: "unavailable" }; }
}
