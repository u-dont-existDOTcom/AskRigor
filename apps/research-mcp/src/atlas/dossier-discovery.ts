import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { PUBLIC_DOSSIERS_MAX_OFFSET, type PublicDossierPageSource } from "@askrigor/evidence-repository";
import { dossierPagePath, type PublicDossier } from "../findings/dossier-publication.js";
import { shownOf } from "./dossier-pages.js";
import { NOT_CHECKED_LABEL } from "./page-data.js";
import { topicPath } from "./pages.js";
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
}

type Readback = { status: "verified"; url: string } | { status: "isolated" | "unavailable" | "mismatch" | "missing" };
type Element = DefaultTreeAdapterTypes.Element;

function elements(root: DefaultTreeAdapterTypes.ParentNode): Element[] {
  const entries: Element[] = [];
  const stack: DefaultTreeAdapterTypes.ChildNode[] = [...root.childNodes];
  while (stack.length) {
    const node = stack.pop()!;
    if (!("tagName" in node) || ["script", "style", "template"].includes(node.tagName) ||
        node.attrs.some(({ name }) => name === "hidden")) continue;
    entries.push(node);
    for (const child of node.childNodes) stack.push(child);
  }
  return entries;
}
const attr = (element: Element, key: string) => element.attrs.find(({ name }) => name === key)?.value;
const text = (element: Element) => element.childNodes.flatMap((n) => "value" in n ? [n.value] : []).join("").trim();
const linkTo = (nodes: Element[], path: string) => nodes.some((n) => n.tagName === "a" && attr(n, "href") === path);
const MAX_HTML = 2_100_000;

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
  const origin = input.origin ?? process.env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN ?? "https://askrigor.com";
  if (!/^https:\/\/askrigor\.com\/?$/u.test(origin) || !NUMBER.test(number) || !TOPIC.test(topicKey) ||
      !Number.isSafeInteger(version) || version < 1 || typeof accepted !== "boolean") return { status: "mismatch" };
  const base = new URL(origin).origin;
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
        !page.some((n) => n.tagName === "ul" && attr(n, "class") === "dossier-studies-list")) return { status: "mismatch" };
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
