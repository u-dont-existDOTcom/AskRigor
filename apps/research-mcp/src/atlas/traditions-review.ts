import { guidancePart } from "../tool-result.js";
import { z } from "zod";
import { AtlasTraditionError, storedTraditionLabelSchema, traditionBindingSchema, traditionItemSchema, traditionLineSchema,
  type AtlasPageSource, type AtlasTraditionStore, type AtlasTraditionSet, type AtlasTraditionDisagreement } from "@askrigor/evidence-repository";
import { atlasChanges } from "./change-signal.js";
import { ATLAS_TRADITIONS, traditionSectionOf } from "./traditions-tree.js";
import { currentTraditionSet, readTraditionCandidates, safeTraditionText } from "./traditions-data.js";
import type { AtlasReviewResult } from "../findings/atlas-review.js";

export const ATLAS_TRADITION_ACTIONS = ["list_traditions", "label_traditions"] as const;
export const ATLAS_TRADITION_OUTCOMES = ["traditions_listed", "traditions_labeled"] as const;
const labelSchema = storedTraditionLabelSchema.refine(label => traditionSectionOf(label.section) !== undefined &&
  safeTraditionText(label.tradition), "Use a listed section and a public tradition-use line without contact details.");
const changeSchema = z.object({
  item: traditionItemSchema, binding: traditionBindingSchema,
  labels: z.array(labelSchema).max(200).refine(labels => new Set(labels.map(label=>label.section)).size === labels.length),
}).strict();
const disagreementSchema = z.object({
  tcmItem: traditionItemSchema, ccmItem: traditionItemSchema, line: traditionLineSchema(199).refine(safeTraditionText),
}).strict();
export const traditionEditSchema = z.object({
  revision: z.number().int().nonnegative(),
  change: changeSchema.optional(),
  disagreements: z.array(disagreementSchema).max(200).refine(rows =>
    new Set(rows.map(row=>row.tcmItem+":"+row.ccmItem)).size === rows.length).optional(),
  reviewedPublicText: z.literal(true),
}).strict().refine(input => input.change !== undefined || input.disagreements !== undefined,
  "Give a label change or a replacement disagreement list.");
const sectionSchema = z.object({ key: z.string(), label: z.string(), description: z.string(), compare: z.boolean().optional() }).strict();
const previewSchema = z.object({
  item: traditionItemSchema, eligible: z.boolean(), atlasNumber: z.string().optional(),
  binding: traditionBindingSchema.optional(), title: z.string().optional(), evidence: z.string().optional(),
}).strict();
export const atlasTraditionsSchema = z.object({
  revision: z.number().int().nonnegative(),
  sections: z.array(sectionSchema),
  sets: z.array(z.object({ item: traditionItemSchema, atlasNumber: z.string(), binding: traditionBindingSchema,
    eligible: z.boolean(), labels: z.array(storedTraditionLabelSchema) }).strict()),
  disagreements: z.array(disagreementSchema),
  preview: previewSchema.optional(),
  guidance: z.string(),
}).strict();
export interface AtlasTraditionRequest {
  action: typeof ATLAS_TRADITION_ACTIONS[number];
  traditionPreview?: string;
  traditionEdit?: z.infer<typeof traditionEditSchema>;
}
const guidance = "Read the current public finding and its reader summary. list_traditions with later_inputs.traditionPreview (the exact P-number) returns its eligible binding. " +
  "Then label_traditions with later_inputs.traditionEdit: {revision, change:{item,binding,labels:[{section,tradition,group}]},reviewedPublicText:true}. " +
  "Replace the finding's complete label set; [] clears it using the listed binding. One line, at most 160 characters, names the system, use, form and tested match. " +
  "Use useful, correction or untested. Only public, checked, current reader summaries qualify. Do not include a claim about an identifiable person or company, contact details, withheld text or the evidence sentence again. " +
  "For religious preparations distinguish what can be tested from spiritual claims. Optional disagreements:[{tcmItem,ccmItem,line}] replaces the comparison list (both labelled and eligible); [] clears. " +
  "A stale revision or binding means list again before writing. These actions do not publish a finding or enable any page.";
function invalid(message: string): AtlasReviewResult {
  return { ok:false, text:message, error:{code:"invalid_request",message} };
}
export class AtlasTraditionReview {
  constructor(private readonly deps: { store: AtlasTraditionStore; source: AtlasPageSource }) {}
  async run(request: AtlasTraditionRequest): Promise<AtlasReviewResult> {
    const state = await this.deps.store.inspect();
    const edit = request.action === "label_traditions" ? traditionEditSchema.safeParse(request.traditionEdit) : undefined;
    if (request.action === "label_traditions" && (!edit?.success || request.traditionPreview !== undefined))
      return invalid("Give a valid later_inputs.traditionEdit. " + guidance);
    if (request.action === "list_traditions" && (request.traditionEdit !== undefined ||
      (request.traditionPreview !== undefined && !traditionItemSchema.safeParse(request.traditionPreview).success)))
      return invalid("List takes only an optional exact P-number in later_inputs.traditionPreview.");
    if (edit?.success && edit.data.revision !== state.revision) return invalid("Tradition labels changed; nothing was saved. List again.");
    const items = [...state.sets.map(set=>set.item), ...(request.traditionPreview ? [request.traditionPreview] : []),
      ...(edit?.success && edit.data.change ? [edit.data.change.item] : []),
      ...(edit?.success ? (edit.data.disagreements ?? []).flatMap(row=>[row.tcmItem,row.ccmItem]) : [])];
    const candidates = await this.deps.source.read(reads=>readTraditionCandidates(reads,items));
    if (edit?.success) {
      const input = edit.data;
      let change: AtlasTraditionSet | undefined;
      let sets = state.sets;
      if (input.change !== undefined) {
        const {item,binding,labels} = input.change;
        const prior = state.sets.find(set=>set.item === item);
        const candidate = candidates.get(item);
        if (labels.length === 0) {
          if (prior === undefined || prior.binding !== binding) return invalid("The exact prior label set is no longer present. List again.");
          change = {...prior,labels:[]};
        } else {
          if (candidate === undefined || candidate.identity.binding !== binding)
            return invalid("This publication has no matching current public reader summary. Nothing was saved; list and check it again.");
          if (prior !== undefined && prior.atlasNumber !== candidate.identity.atlasNumber)
            return invalid("This publication has moved to another canonical finding. Clear the listed old label set with its binding before labelling the new finding.");
          change = {...candidate.identity,labels};
        }
        sets = [...sets.filter(set=>set.atlasNumber !== change!.atlasNumber), ...(change.labels.length ? [change] : [])];
      }
      let disagreements: AtlasTraditionDisagreement[] | undefined;
      if (input.disagreements !== undefined) {
        disagreements = [];
        for (const row of input.disagreements) {
          const tcm = sets.find(set=>set.item===row.tcmItem && set.labels.some(l=>l.section==="tcm"));
          const ccm = sets.find(set=>set.item===row.ccmItem && set.labels.some(l=>l.section==="ccm"));
          if (!tcm || !ccm || !currentTraditionSet(tcm,candidates.get(tcm.item)) ||
            !currentTraditionSet(ccm,candidates.get(ccm.item)))
            return invalid("Both comparison findings must have matching current public labels. Nothing was saved.");
          disagreements.push({...row,tcmBinding:tcm.binding,ccmBinding:ccm.binding});
        }
      }
      try {
        if (!await this.deps.store.edit({revision:state.revision, ...(change ? {change} : {}),
          ...(disagreements === undefined ? {} : {disagreements})}))
          return invalid("Tradition labels changed; nothing was saved. List again.");
      } catch (error) {
        if (error instanceof AtlasTraditionError) return invalid("The publication or label set changed; nothing was saved. List again.");
        throw error;
      } finally { atlasChanges.announce(); }
      return {ok:true,outcome:"traditions_labeled",text:"Tradition review saved. " + guidancePart(guidance)};
    }
    const preview = request.traditionPreview;
    const candidate = preview === undefined ? undefined : candidates.get(preview);
    return {ok:true,outcome:"traditions_listed",text:guidancePart(guidance),traditions:{
      revision:state.revision, sections:ATLAS_TRADITIONS.map(section=>({...section})),
      sets:state.sets.map(set=>({item:set.item, atlasNumber:set.atlasNumber, binding:set.binding,
        labels:set.labels, eligible:currentTraditionSet(set,candidates.get(set.item))})),
      disagreements:state.disagreements.map(({tcmItem,ccmItem,line})=>({tcmItem,ccmItem,line})),
      ...(preview === undefined ? {} : {preview:candidate === undefined ? {item:preview,eligible:false} :
        {item:preview,eligible:true,atlasNumber:candidate.identity.atlasNumber,binding:candidate.identity.binding,
          title:candidate.finding.reader.title,evidence:candidate.finding.reader.howMuchLine ?? candidate.finding.reader.howMuch}}),
      guidance,
    }};
  }
}
