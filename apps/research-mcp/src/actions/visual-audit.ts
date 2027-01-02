import { createHash, createHmac, randomBytes } from "node:crypto";
import type { AuditableDocumentIndex, acquireStudyVisual } from "@askrigor/sources";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { guidanceText } from "../tool-result.js";

// Use explicit caption labels as structural evidence only. The caller still has
// to inventory unlabeled graphics and decide which panels affect the question.
function labelInventory(doc:AuditableDocumentIndex) {
  const ids = new Map<string,Set<string>>();
  function add(id:string, panel?:string) {
    const normalized = id.toLowerCase();
    const panels = ids.get(normalized) ?? new Set<string>();
    if (panel) panels.add(panel.toLowerCase());
    ids.set(normalized,panels);
  }
  const owners = new Map<string,string>();
  const referenceOwners = new Map<string,string>();
  const known = doc.unread_visual_components;
  const references = [
    ...(known?.figures ?? []).map((reference,i)=>({reference,label:known?.figure_labels?.[i] ?? null})),
    ...(known?.additional_figure_references ?? [])
  ];
  // XML ids are opaque. Only the article's explicit label can identify a numbered figure.
  const explicitLabel = (value:string | null | undefined) =>
    value && /^(?:fig(?:ure)?\.?\s*)?(s?\d+)([a-z])?\.?$/iu.exec(value.trim());
  for (const {reference,label} of references) {
    const match = explicitLabel(label);
    if (!match) continue;
    const id = match[1]!.toLowerCase();
    add(id,match[2]);
    referenceOwners.set(reference,id);
  }
  for (const block of doc.blocks) {
    if (block.kind === "abstract" || block.kind === "table") continue;
    const label = block.kind === "figure_caption" && explicitLabel(block.figure_label);
    if (label) {
      const id = label[1]!.toLowerCase();
      owners.set(block.block_id,id);
      add(id,label[2]);
    }
    for (const line of block.text.split(/\r?\n/u)) {
      const m = /^\s*fig(?:ure)?\.?\s*(s?\d+)([a-z])?(?=[.:|)]|\s|$)/iu.exec(line);
      if (!m) continue;
      const rest = line.slice(m[0].length).trim();
      if (block.kind !== "figure_caption" && rest && !/^[.:|)]/u.test(rest) &&
          !(m[2] && /^\p{Lu}/u.test(rest))) continue;
      const id = m[1]!.toLowerCase();
      if (block.kind === "figure_caption" && !owners.has(block.block_id)) owners.set(block.block_id,id);
      add(id,m[2]);
    }
  }
  return { ids, owners, references, referenceOwners };
}

const explanation = z.string().trim().min(8).max(500);
const observation = z.object({
  axes_units: explanation, scale: explanation, legend: explanation,
  denominator: explanation, uncertainty: explanation, missing: explanation,
  display: z.discriminatedUnion("kind", [
    z.object({ kind:z.literal("individual"), variation:explanation, outliers:explanation, overlap:explanation }).strict(),
    z.object({ kind:z.literal("aggregate_only") }).strict(),
    z.object({ kind:z.literal("other"), description:explanation }).strict()
  ]),
  finding: explanation, comparison: z.enum(["consistent","discrepant","unclear"]),
  synthesis: explanation
}).strict().superRefine((value,ctx) => {
  if (new Set([value.finding,value.synthesis,value.axes_units,value.legend]).size < 3)
    ctx.addIssue({code:"custom",message:"Give separate observations and their effect on the conclusion."});
});
const panel = z.object({
  id: z.string().trim().regex(/^[\p{L}\p{N}._-]{1,20}$/u),
  exclude: explanation.optional(), claim: explanation.optional(), observation: observation.optional()
}).strict().superRefine((p,ctx) => {
  if (!!p.exclude === !!p.claim || (p.exclude && p.observation))
    ctx.addIssue({code:"custom",message:"Give the affected claim or the reason this panel cannot affect it."});
});
const imageReference = z.string().min(1).max(80);
const figure = z.object({
  id:z.string().trim().regex(/^[Ss]?\d{1,4}$/u),
  caption_block:z.string().min(1).max(80).optional(), caption_blocks:z.array(z.string().min(1).max(80)).min(1).max(40).optional(),
  image_references:z.array(imageReference).min(1).max(4000).optional(),
  extracted_numbers:z.boolean(),
  panels:z.array(panel).min(1).max(40), receipt:z.string().max(1600).optional(),
  public_copies:z.array(z.url({protocol:/^https$/u}).max(2048)).max(2).optional()
}).strict();
export const visualAuditSchema = z.object({
  figures:z.array(figure).max(100), none_reason:explanation.optional(),
  excluded_image_references:z.array(z.object({reference:imageReference,reason:explanation}).strict()).min(1).max(4000).optional()
}).strict();
type Inventory = z.output<typeof visualAuditSchema>;
type Figure = z.output<typeof figure>;
type Document = AuditableDocumentIndex;
type Delivery = Awaited<ReturnType<typeof acquireStudyVisual>>;
const key = randomBytes(32); // Same lifetime as the process-local document handles.
const hash = (s:string | Uint8Array) => createHash("sha256").update(s).digest("hex");
const mac = (s:string) => createHmac("sha256",key).update(s).digest("base64url");
const unique = (ids:string[]) => new Set(ids.map(s=>s.toLowerCase())).size === ids.length;
function binding(handle:string, doc:Document, f:Figure) {
  return hash(JSON.stringify([handle,doc.source.primary_identifier,doc.source.content_sha256,
    f.id,f.caption_block,f.caption_blocks,f.image_references,f.panels.map(p=>[p.id,p.exclude]),f.public_copies]));
}
function issue(bound:string, result:Delivery) {
  const {image,...metadata} = result;
  const payload = Buffer.from(JSON.stringify({bound,...metadata,pixels:image && hash(image)})).toString("base64url");
  return payload+"."+mac(payload);
}
function verify(bound:string, token:string) {
  const [payload,signature,...rest] = token.split(".");
  if (!payload || rest.length || signature !== mac(payload)) return;
  const data = JSON.parse(Buffer.from(payload,"base64url").toString()) as {bound:string; pixels?:string; attempts:string[]};
  return data.bound === bound ? data : undefined;
}
export const VISUAL_INPUT = "Study graphs are separate from printed numbers. With the study audit (including reuse) give later_inputs.visual_audit " +
  "{figures:[{id:'1' (published number without panel suffix, or a local ordinal if unnumbered),caption_block:caption block ID if indexed,image_references:[indexed image reference IDs for this figure],extracted_numbers:false,panels:[{id:'A',claim:'affected conclusion'}]}]}. " +
  "Group all image references belonging to one real figure; a panel image is not another figure. Account for each indexed image reference exactly once, on its figure or in excluded_image_references:[{reference,reason}] for an immaterial non-figure image. Put a labeled figure reference on its figure even if its panels are excluded. " +
  "For separate captions on one figure give caption_blocks with all their IDs. List every figure and panel, using whole for an undivided figure and exclude with a reason instead of claim for immaterial panels. " +
  "If none, give figures:[] and none_reason. Include up to two lawful public_copies article/PDF URLs per figure when available. " +
  "Material figures return pixels for vision inspection. Never infer individuals from means.";
const inspect = "Pass the image to a vision-capable reader. Return the same inventory with receipt on this figure and observation on each material panel. " +
  "Give axes_units, scale, legend, denominator, uncertainty, missing, finding, comparison (consistent, discrepant or unclear), " +
  "synthesis and display {kind:individual,variation,outliers,overlap}, {kind:aggregate_only} or {kind:other,description}. " +
  "Explain inapplicable aspects. If unreadable, report that explicitly and use unclear. Never complete from captions.";
function pending(text:string, image?:Uint8Array): {pending:CallToolResult} {
  return {pending:{isError:!image,content:[image ? guidanceText(text) : {type:"text",text},...(image ? [{
    type:"image" as const, mimeType:"image/jpeg", data:Buffer.from(image).toString("base64")
  }] : [])]}};
}

// The signed token has a fixed budget. Never cut through a panel identifier
// or let a long list of group means hide a later conflict.
const reasons = ["discrepant","inaccessible","unclear","aggregates only","excluded"] as const;
type Reason = typeof reasons[number];
function compactLimits(limits:Map<Reason,string[]>) {
  const present = reasons.filter(reason=>limits.has(reason));
  const budget = Math.floor(220 / Math.max(1,present.length)) - 3;
  return {
    vis:present.join(","),
    vlim:present.map(reason=>{
      const ids = limits.get(reason)!;
      const shown:string[] = [];
      let used = reason.length+1;
      for (const id of ids) {
        const length = Array.from(id).length+(shown.length ? 2 : 0);
        if (used+length > budget) break;
        shown.push(id);
        used += length;
      }
      if (shown.length < ids.length) {
        while (shown.length>1 && Array.from(shown.join(", ")).length+reason.length+14>budget) shown.pop();
        return shown.join(", ")+" +"+(ids.length-shown.length)+" more "+reason;
      }
      return shown.join(", ")+" "+reason;
    }).join(" | ")
  };
}

export type VisualSummary = {vis:string; vref:string; vlim:string; note:string};
export async function checkVisualAudit(handle:string, doc:Document, input:Inventory | undefined,
    acquire:(source:Document["source"], id:string, copies:string[]|undefined, panels:string[])=>Promise<Delivery>): Promise<{pending:CallToolResult}|{summary:VisualSummary}> {
  const captions = new Set(doc.blocks.filter(b=>b.kind==="figure_caption").map(b=>b.block_id));
  const known = doc.unread_visual_components;
  const {ids:labels,owners,references,referenceOwners} = labelInventory(doc);
  const foundLabels = [...labels].map(([id,panels])=>"Figure "+id+(panels.size ? " (panels "+[...panels].join(", ")+")" : ""));
  const inventory = " Indexed captions "+([...captions].slice(0,100).join(", ") || "none")+"; image references "+
    (references.map(({reference,label})=>reference+(label ? " ("+label+")" : "")).join(", ") || "none")+
    "; recognized labels "+(foundLabels.join(", ") || "none")+".";
  // Do not infer the number of figures from image or caption counts. Numbered labels are
  // structural evidence; every other reference must be explicitly assigned or excluded.
  if (!input || ((captions.size>0 || labels.size>0) && input.figures.length===0) ||
      !unique(input.figures.map(f=>f.id)) || (!!input.none_reason !== (input.figures.length===0)))
    return pending("Not attempted. "+VISUAL_INPUT+inventory);
  if ((known?.more_figures ?? 0) !== (known?.additional_figure_references?.length ?? 0))
    return pending("Not attempted. The index cannot enumerate all image references; obtain a copy with a complete visual inventory."+inventory);
  for (const [id,panels] of labels) {
    const f = input.figures.find(f=>f.id.toLowerCase()===id);
    if (!f || [...panels].some(panel=>!f.panels.some(p=>p.id.toLowerCase()===panel)))
      return pending("Missing labeled figure "+id+(panels.size ? " or panels "+[...panels].join(", ") : "")+". "+VISUAL_INPUT+inventory);
  }
  const remainingReferences = new Set(references.map(({reference})=>reference));
  for (const f of input.figures) {
    for (const reference of f.image_references ?? []) {
      if (!remainingReferences.delete(reference) || (referenceOwners.has(reference) && referenceOwners.get(reference)!==f.id.toLowerCase()))
        return pending("Duplicate, unknown or misassigned image reference "+reference+"."+inventory);
    }
  }
  for (const {reference} of input.excluded_image_references ?? []) {
    if (!remainingReferences.delete(reference) || referenceOwners.has(reference))
      return pending("Duplicate, unknown or misassigned excluded image reference "+reference+". Put labeled references on their figure."+inventory);
  }
  if (remainingReferences.size) return pending("Account for every indexed image reference."+inventory);
  const remaining = new Set(captions);
  for (const f of input.figures) {
    const blocks = f.caption_blocks ?? (f.caption_block ? [f.caption_block] : []);
    if (!unique(f.panels.map(p=>p.id)) || (f.caption_blocks && f.caption_block) ||
        blocks.some(b => !remaining.delete(b) || (owners.has(b) && owners.get(b)!==f.id.toLowerCase())))
      return pending("Duplicate panel, invalid or misassigned caption block."+inventory);
  }
  if (remaining.size) return pending("Account for every indexed caption."+inventory);
  const states:string[] = [];
  const affected:string[] = [];
  const limits = new Map<Reason,string[]>();
  function limit(reason:Reason,id:string) {
    if (!limits.has(reason)) limits.set(reason,[]);
    limits.get(reason)!.push(id);
  }
  for (const {reference,reason} of input.excluded_image_references ?? []) {
    states.push("Image reference "+reference+" excluded — "+reason);
    limit("excluded","image:"+reference);
  }
  let inspected = false;
  for (const f of input.figures) {
    const material = f.panels.filter(p=>!p.exclude);
    for (const p of f.panels) if (p.exclude) {
      states.push(f.id+"/"+p.id+" excluded");
      limit("excluded",f.id+"/"+p.id);
    }
    if (!material.length) {
      if (f.receipt) return pending("An excluded figure takes no visual receipt.");
      continue;
    }
    const bound = binding(handle,doc,f);
    if (!f.receipt) {
      const result = await acquire(doc.source,f.id,f.public_copies,material.map(p=>p.id));
      if (!result.attempts.length) return pending("Not attempted. Supply a lawful article copy for figure "+f.id+".");
      const token = issue(bound,result);
      const response = pending("Figure "+f.id+" "+(result.image ? "retrieved but not inspected. "+inspect :
        "inaccessible through attempted routes. Try remaining public copies, otherwise return receipt without observations and restrict affected claims.")+
        " Attempts "+result.attempts.join(", ")+". receipt="+token,result.image);
      if (result.image) response.pending.structuredContent = {
        status:"visual_inspection_required", coverage_receipt:{
          document_handle:handle, source_content_sha256:doc.source.content_sha256,
          full_text_read_to_exhaustion:true, audit_validated:false, synthesis_use:"visual_inspection_required"
        }
      };
      return response;
    }
    const proof = verify(bound,f.receipt);
    if (!proof) return pending("Wrong or expired visual receipt for figure "+f.id+". Omit it to reacquire.");
    for (const p of material) {
      const id = f.id+"/"+p.id;
      const o = p.observation;
      if (!proof.pixels) {
        if (o) return pending("No pixels for "+id+". Remove unsupported visual findings.");
        states.push(id+" inaccessible");
        limit("inaccessible",id);
        affected.push(id+" — "+p.claim);
        continue;
      }
      if (!o) return pending(id+" retrieved but not inspected. "+inspect);
      inspected = true;
      states.push(id+" inspected ("+o.comparison+")");
      if (o.comparison !== "consistent" || o.display.kind==="aggregate_only") affected.push(id+" — "+p.claim);
      if (o.comparison !== "consistent") limit(o.comparison,id);
      if (o.display.kind==="aggregate_only") limit("aggregates only",id);
    }
  }
  const {vis,vlim} = compactLimits(limits);
  const guidance:string[] = [];
  if (limits.has("excluded")) guidance.push("Disclose the exclusions and the reader's reasons for them.");
  if (affected.length) guidance.push("Place each restriction beside its claim.");
  if (limits.has("discrepant")) guidance.push("Withhold contradicted conclusions.");
  if (limits.has("inaccessible") || limits.has("unclear")) guidance.push("Withhold visually unsupported conclusions.");
  if (limits.has("aggregates only")) guidance.push("Never infer responders from aggregates.");
  if (affected.length) guidance.push("Affected claims as supplied by the reader — "+affected.join(" / ").slice(0,1400));
  return {summary:{vis:vis || (inspected ? "consistent" : states.length ? "excluded" : "none"),
    vref:hash(JSON.stringify([handle,doc.source.content_sha256,input])),
    vlim,
    note:"Visual audit (server acquisition, reader-reported interpretations). "+(states.join(", ") || "No figures reported.")+
      " Printed-number checks never verify graphs."+(guidance.length ? " "+guidance.join(" ") : "")}};
}

// Called only on verified study receipts linked to one key source. A later
// numeric result cannot silently erase a discrepancy in another supplied audit.
export function visualDepth(receipts:readonly {kind:string; claims:Readonly<Record<string,unknown>>}[]) {
  const studies = receipts.filter(r=>r.kind==="study_audit");
  const current = studies.filter(({claims:c})=>typeof c.vref==="string" &&
    /^[a-f0-9]{64}$/u.test(c.vref) && typeof c.vis==="string" &&
    c.vis.split(",").every(s=>["consistent","none","excluded","inaccessible","discrepant","unclear","aggregates only"].includes(s)));
  const restrictions = new Set<string>();
  for (const {claims:c} of current) {
    const status = String(c.vis).split(",");
    const groups = typeof c.vlim==="string" ? c.vlim.split(" | ") : [];
    const namedPanels = (reason:Reason) => {
      const group = groups.find(group=>group.endsWith(" "+reason));
      const ids = group?.slice(0,-reason.length).trim() ?? "";
      const more = /(?:^| )\+(\d+) more$/u.exec(ids);
      const shown = (more ? ids.slice(0,more.index).trim() : ids).split(", ").filter(Boolean).map(id=>{
        if (id.startsWith("image:")) return "image reference "+id.slice(6);
        const [figure,panel] = id.split("/");
        return "Figure "+figure+(panel && panel !== "whole" ? ", panel "+panel : " (whole figure)");
      });
      if (more) shown.push(more[1]+" further panel(s)");
      return shown.join("; ") || "figure panels whose identifiers were not recorded";
    };
    if (status.includes("discrepant")) restrictions.add("The graph and text disagreed in "+namedPanels("discrepant")+
      ". Report the conflict beside the affected conclusion and withhold the contradicted interpretation.");
    if (status.includes("inaccessible")) restrictions.add("Visual evidence was unavailable for "+namedPanels("inaccessible")+
      ". State the missing evidence beside the affected conclusion and rely only on independently supported results.");
    if (status.includes("unclear")) restrictions.add("The visual evidence was unclear in "+namedPanels("unclear")+
      ". State the uncertainty beside the affected conclusion and rely only on independently supported results.");
    if (status.includes("aggregates only")) restrictions.add("Only group summaries were shown in "+namedPanels("aggregates only")+
      ". Group summaries cannot establish individual responses or responder counts.");
    if (status.includes("excluded")) restrictions.add("The reader excluded "+namedPanels("excluded")+
      " without inspecting the pixels.");
  }
  return {missing:studies.length>0 && !current.length,restrictions:[...restrictions]};
}
