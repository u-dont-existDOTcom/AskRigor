import { createHash } from "node:crypto";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { AuditableDocumentIndex } from "./auditable-document-index.js";
import { fetchDiscoveredDocument } from "./http.js";

type Source = AuditableDocumentIndex["source"];
type Element = DefaultTreeAdapterMap["element"];
type Node = DefaultTreeAdapterMap["node"];
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const normalize = (s: string) => s.toLowerCase().replace(/\s+/gu, "");
function* elements(root: Node): Generator<Element> {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    if ("tagName" in node) yield node;
    if ("childNodes" in node) for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
  }
}
function attr(element: Element, key: string) {
  return element.attrs.find(a => a.name === key)?.value;
}
function label(root: Element) {
  let text = "";
  for (const el of elements(root)) {
    for (const node of el.childNodes) if ("value" in node && node.nodeName === "#text") text += node.value;
    if (text.length > 200) break;
  }
  return text.trim();
}

// Only structural labels, never the meaning or relevance of a graph.
function matches(text: string, figure: string) {
  return normalize(text).match(/^(?:fig(?:ure)?\.?)(s?\d+[a-z]?)(?=[.:)|\-]|$)/u)?.[1] === figure.toLowerCase();
}
function jpeg(canvas: { toBuffer(mime: "image/jpeg", quality: number): Buffer }) {
  const bytes = canvas.toBuffer("image/jpeg", 91);
  if (bytes.length > 1_500_000) throw Error("Visual too large");
  return bytes;
}
async function decode(bytes: Uint8Array) {
  const b = Buffer.from(bytes);
  // No active content, SVG or external references. Bound decoded size before loading.
  let width = 0, height = 0;
  if (b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && b.toString("ascii",12,16) === "IHDR") {
    width = b.readUInt32BE(16); height = b.readUInt32BE(20);
  } else if (b.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 < b.length && b[i] === 255;) {
      const segment = b.readUInt16BE(i + 2);
      if (segment < 2) break;
      if ([192,193,194].includes(b[i+1]!)) {
        width = b.readUInt16BE(i+7); height = b.readUInt16BE(i+5); break;
      }
      i += 2 + segment;
    }
  }
  if (width < 160 || height < 100 || width * height > 16_000_000) throw Error("Invalid image");
  const image = await loadImage(b);
  const scale = Math.min(1, 2000 / Math.max(width,height));
  const canvas = createCanvas(Math.ceil(width*scale), Math.ceil(height*scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return jpeg(canvas);
}
async function pdfPage(bytes: Uint8Array, source: Source, figure: string, exact: boolean) {
  const task = getDocument({data: new Uint8Array(bytes), stopAtErrors: true, useSystemFonts: false,
    useWasm: false, maxImageSize: 16_000_000, verbosity: 0});
  try {
    const pdf = await task.promise;
    for (let n = 1; n <= Math.min(80, pdf.numPages); n++) {
      const page = await pdf.getPage(n);
      const lines = (await page.getTextContent()).items.flatMap(i => "str" in i ? [i.str + (i.hasEOL ? "\n" : "")] : []).join("");
      if (n === 1 && !exact && (!source.doi || !lines.toLowerCase().split(/[\s<>"]+/u)
          .some(s => s.replace(/^https?:\/\/(?:dx\.)?doi\.org\/|^doi:/u,"") === source.doi!.toLowerCase()))) return;
      if (!lines.split("\n").some(line => matches(line,figure))) continue;
      const size = page.getViewport({scale:1});
      const viewport = page.getViewport({scale: 2000 / Math.max(size.width,size.height)});
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({canvas: canvas as unknown as HTMLCanvasElement, viewport}).promise;
      return {bytes:jpeg(canvas), page:n};
    }
  } finally { await task.destroy(); }
}

export async function acquireStudyVisual(source: Source, figure: string, candidates: string[] = [],
  fetcher = fetchDiscoveredDocument) {
  const routes = new Set<string>();
  if (source.provider !== "owner_library" && source.provider !== "client_supplied") routes.add(source.canonical_url);
  if (source.pmcid) routes.add("https://pmc.ncbi.nlm.nih.gov/articles/" + source.pmcid + "/");
  if (source.doi) routes.add("https://doi.org/" + source.doi);
  for (const url of candidates) routes.add(url);
  const attempts: string[] = [];
  for (const url of routes) {
    try {
      const doc = await fetcher(url, {timeoutMs:6000, maximumBytes:30*1024*1024});
      const hash = sha(doc.bytes);
      const exact = hash === source.content_sha256 && source.provider !== "client_supplied";
      if (Buffer.from(doc.bytes.subarray(0,5)).toString() === "%PDF-") {
        const page = await pdfPage(doc.bytes,source,figure,exact);
        if (page) return {attempts:[...attempts,"pdf_page"], image:page.bytes, page:page.page, document:hash};
        attempts.push("pdf_identity_or_label_missing");
        continue;
      }
      if (doc.bytes.length > 8_000_000) { attempts.push("markup_limit"); continue; }
      const tree = parse(new TextDecoder().decode(doc.bytes));
      const pmc = source.pmcid && doc.finalUrl === "https://pmc.ncbi.nlm.nih.gov/articles/"+source.pmcid+"/";
      const doi = source.doi && Array.from(elements(tree)).some(el => el.tagName === "meta" &&
        attr(el,"name")?.toLowerCase() === "citation_doi" && attr(el,"content")?.toLowerCase() === source.doi!.toLowerCase());
      if (!exact && !pmc && !doi) { attempts.push("identity_missing"); continue; }
      const figures = Array.from(elements(tree)).filter(el => el.tagName === "figure" &&
        Array.from(elements(el)).some(c => (c.tagName === "figcaption" || c.tagName === "h3" || c.tagName === "h2") &&
          matches(label(c),figure)));
      if (figures.length !== 1) { attempts.push("label_missing_or_ambiguous"); continue; }
      const images = Array.from(elements(figures[0]!)).filter(el => el.tagName === "img");
      if (images.length !== 1) { attempts.push("asset_missing_or_ambiguous"); continue; }
      const src = attr(images[0]!,"data-src") ?? attr(images[0]!,"src");
      if (!src) { attempts.push("asset_missing"); continue; }
      const asset = await fetcher(new URL(src,doc.finalUrl).href,{timeoutMs:6000,maximumBytes:8_000_000});
      const image = await decode(asset.bytes);
      return {attempts:[...attempts,"image_asset"], image, document:hash, asset:sha(asset.bytes)};
    } catch { attempts.push("fetch_or_render_failed"); }
  }
  return {attempts};
}
