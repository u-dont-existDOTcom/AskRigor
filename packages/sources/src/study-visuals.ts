import { createHash } from "node:crypto";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { AuditableDocumentIndex } from "./auditable-document-index.js";
import { declaredArticleDoi } from "./full-text-admission.js";
import { doiUrl } from "./doi.js";
import { fetchDiscoveredDocument } from "./http.js";

type Source = AuditableDocumentIndex["source"];
type Element = DefaultTreeAdapterMap["element"];
type Node = DefaultTreeAdapterMap["node"];
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
function* nodes(root: Node): Generator<Node> {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop()!;
    yield node;
    if ("childNodes" in node) for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!);
  }
}
function* elements(root: Node): Generator<Element> {
  for (const node of nodes(root)) if ("tagName" in node) yield node;
}
function attr(element: Element, key: string) {
  return element.attrs.find(a => a.name === key)?.value;
}
function label(root: Element) {
  let text = "";
  for (const node of nodes(root)) {
    if ("value" in node && node.nodeName === "#text") text += " " + node.value;
    if (text.length > 200) break;
  }
  return text.trim();
}

// Only structural labels, never the meaning or relevance of a graph.
function matches(text: string, figure: string, panels: string[]) {
  const m = text.trim().match(/^fig(?:ure)?\.?\s*(s?\d+)([a-z])?(?=[.:)|\s\-]|$)/iu);
  if (m?.[1]?.toLowerCase() !== figure.toLowerCase()) return false;
  // A page specifically labeled 1A cannot back 1B. An unsuffixed label
  // identifies the whole figure. Whether all panels are visible is a reader check.
  return !m[2] || (panels.length === 1 && panels[0]!.toLowerCase() === m[2].toLowerCase());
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
  const {createCanvas,loadImage} = await import("@napi-rs/canvas");
  const image = await loadImage(b);
  const scale = Math.min(1, 2000 / Math.max(width,height));
  const canvas = createCanvas(Math.ceil(width*scale), Math.ceil(height*scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return jpeg(canvas);
}
async function pdfPage(bytes: Uint8Array, source: Source, figure: string, exact: boolean, panels:string[]) {
  const task = getDocument({data: new Uint8Array(bytes), stopAtErrors: true, useSystemFonts: false,
    useWasm: false, maxImageSize: 16_000_000, verbosity: 0});
  try {
    const pdf = await task.promise;
    let best = 0;
    let selected: number | undefined;
    for (let n = 1; n <= Math.min(80, pdf.numPages); n++) {
      const page = await pdf.getPage(n);
      const lines: string[] = [];
      let line = "";
      let lastY: number | undefined;
      for (const item of (await page.getTextContent()).items) {
        if (!("str" in item)) continue;
        const y = item.transform[5] as number;
        if (lastY !== undefined && Math.abs(y-lastY) > Math.max(item.height, 8)) {
          lines.push(line);
          line = "";
        }
        line += item.str;
        if (item.hasEOL) { lines.push(line); line = ""; }
        lastY = y;
      }
      lines.push(line);
      if (n === 1 && !exact && (!source.doi ||
          declaredArticleDoi(lines.join("\n"),{pdf:true})?.toLowerCase() !== source.doi.toLowerCase())) return;
      // Prefer a standalone plate heading to an inline caption. A sentence
      // beginning "Figure 1 shows ..." is a reference, even on an illustrated page.
      let score = 0;
      for (const line of lines) {
        if (!matches(line,figure,panels)) continue;
        const rest = line.trim().replace(/^fig(?:ure)?\.?\s*s?\d+[a-z]?/iu,"").trim();
        score = Math.max(score,!rest ? 3 : /^[.:)|–-]/u.test(rest) ? 2 : /^\p{Lu}/u.test(rest) ? 1 : 0);
      }
      if (!score || score < best) continue;
      // Text, rules, highlights, clipping and form boundaries are not a graph.
      const ops = await page.getOperatorList();
      const painted = ops.fnArray.some((op:number,i:number) => {
        const args = ops.argsArray[i];
        if (op === OPS.paintImageXObject) return args[1] >= 100 && args[2] >= 80;
        if (op === OPS.paintInlineImageXObject || op === OPS.paintImageMaskXObject)
          return args[0]?.width >= 100 && args[0]?.height >= 80;
        if (op !== OPS.constructPath || args[0] === OPS.endPath) return false;
        const box = args[2];
        return box && box[2]-box[0] >= 24 && box[3]-box[1] >= 24;
      });
      if (!painted) continue;
      selected = score === best ? undefined : n;
      best = score;
    }
    if (selected !== undefined) {
      const page = await pdf.getPage(selected);
      const size = page.getViewport({scale:1});
      const viewport = page.getViewport({scale: 2000 / Math.max(size.width,size.height)});
      const {createCanvas} = await import("@napi-rs/canvas");
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({canvas: canvas as unknown as HTMLCanvasElement, viewport}).promise;
      return {bytes:jpeg(canvas), page:selected};
    }
  } finally { await task.destroy(); }
}

export async function acquireStudyVisual(source: Source, figure: string, candidates: string[] = [],
  fetcher = fetchDiscoveredDocument, heldPdf?: () => Promise<Uint8Array>, panels:string[] = []) {
  const routes = new Set<string>();
  const attempts: string[] = [];
  if (heldPdf && source.provider === "owner_library") {
    try {
      const bytes = await heldPdf();
      if (bytes.length <= 64*1024*1024 && sha(bytes) === source.content_sha256) {
        const page = await pdfPage(bytes,source,figure,true,panels);
        if (page) return {attempts:["held_pdf_page"], image:page.bytes, page:page.page, document:source.content_sha256};
      }
      attempts.push("held_identity_or_label_missing");
    } catch { attempts.push("held_fetch_or_render_failed"); }
  }
  if (source.provider !== "client_supplied") routes.add(source.canonical_url);
  if (source.pmcid) routes.add("https://pmc.ncbi.nlm.nih.gov/articles/" + source.pmcid + "/");
  if (source.doi) routes.add(doiUrl(source.doi));
  for (const url of candidates) routes.add(url);
  for (const url of routes) {
    try {
      const doc = await fetcher(url, {timeoutMs:6000, maximumBytes:30*1024*1024});
      const hash = sha(doc.bytes);
      const exact = hash === source.content_sha256 && source.provider !== "client_supplied";
      if (Buffer.from(doc.bytes.subarray(0,5)).toString() === "%PDF-") {
        const page = await pdfPage(doc.bytes,source,figure,exact,panels);
        if (page) return {attempts:[...attempts,"pdf_page"], image:page.bytes, page:page.page, document:hash};
        attempts.push("pdf_identity_or_label_missing");
        continue;
      }
      if (doc.bytes.length > 8_000_000) { attempts.push("markup_limit"); continue; }
      const tree = parse(new TextDecoder().decode(doc.bytes));
      const pmc = source.pmcid && doc.finalUrl === "https://pmc.ncbi.nlm.nih.gov/articles/"+source.pmcid+"/";
      const dois = Array.from(elements(tree)).filter(el=>el.tagName === "meta" &&
        attr(el,"name")?.toLowerCase() === "citation_doi").map(el=>attr(el,"content")?.toLowerCase());
      const doi = source.doi && dois.length === 1 && dois[0] === source.doi.toLowerCase();
      if (source.doi && dois.length && !doi) { attempts.push("identity_conflict"); continue; }
      if (!exact && !pmc && !doi) { attempts.push("identity_missing"); continue; }
      const figures = Array.from(elements(tree)).filter(el => el.tagName === "figure" &&
        Array.from(elements(el)).some(c => (c.tagName === "figcaption" || /^h[1-6]$/u.test(c.tagName)) &&
          matches(label(c),figure,panels)));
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
