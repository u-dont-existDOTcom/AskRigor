import { z } from "zod";

/** Fixed stable IDs, ordered from relatively common to specialized. Display labels are not stored. */
export const PREFERENCE_SUBJECTS = [
  {id:"health", label:"Health and medicine", terms:[["placebo","placebo"],["contraindication","contraindication"],["half-life","half-life"],["bioavailability","bioavailability"],["therapeutic-index","therapeutic index"]]},
  {id:"statistics", label:"Statistics", terms:[["median","median"],["confidence-interval","confidence interval"],["odds-ratio","odds ratio"],["hazard-ratio","hazard ratio"],["i-squared","I-squared"]]},
  {id:"methods", label:"Study methods", terms:[["control-group","control group"],["randomized-trial","randomized trial"],["blinding","blinding"],["confounding","confounding"],["allocation-concealment","allocation concealment"]]},
  {id:"computing", label:"Computing and technology", terms:[["encryption","encryption"],["api","application programming interface"],["latency","latency"],["dependency-injection","dependency injection"],["race-condition","race condition"]]},
  {id:"economics", label:"Economics and finance", terms:[["inflation","inflation"],["real-interest-rate","real interest rate"],["price-elasticity","price elasticity"],["discounted-cash-flow","discounted cash flow"],["marginal-propensity","marginal propensity to consume"]]},
  {id:"law", label:"Law and public policy", terms:[["jurisdiction","jurisdiction"],["precedent","precedent"],["burden-of-proof","burden of proof"],["statutory-interpretation","statutory interpretation"],["proportionality-review","proportionality review"]]},
  {id:"engineering", label:"Engineering and physical science", terms:[["force","force"],["efficiency","efficiency"],["thermal-conductivity","thermal conductivity"],["fatigue-limit","fatigue limit"],["fourier-transform","Fourier transform"]]},
  {id:"society", label:"Society and psychology", terms:[["survey","survey"],["sampling-bias","sampling bias"],["socioeconomic-status","socioeconomic status"],["construct-validity","construct validity"],["measurement-invariance","measurement invariance"]]},
] as const;

const storedShape = z.object({
  terms: z.enum(["plain","more"]),
  length: z.enum(["concise","standard","detailed"]),
  layout: z.enum(["automatic","paragraphs","bullets"]),
  subjects: z.record(z.string(), z.array(z.string()).max(40)),
}).strict();
/** Chat edits share the page's exact fixed choices; subjects and revisions are not editable in this patch. */
export const answerPreferencesPatchSchema=storedShape.pick({terms:true,length:true,layout:true}).partial()
  .refine(patch=>Object.keys(patch).length>0,"Choose at least one presentation setting.");
export type AnswerPreferences = z.infer<typeof storedShape>;
export interface SavedAnswerPreferences { revision: string; choices: AnswerPreferences }
export const DEFAULT_ANSWER_PREFERENCES: AnswerPreferences = {
  terms:"plain", length:"standard", layout:"automatic", subjects:{},
};

export const answerPreferencesSchema = storedShape.superRefine((value,ctx) => {
  for (const [id, ticks] of Object.entries(value.subjects)) {
    const subject = PREFERENCE_SUBJECTS.find(s=>s.id===id);
    if (!subject || new Set(ticks).size!==ticks.length || ticks.some(t=>!subject.terms.some(pair=>pair[0]===t))) {
      ctx.addIssue({code:"custom",path:["subjects",id],message:"Choose only the named examples for this subject."});
    }
  }
});

/** On a changed catalog, keep unchanged IDs only. Newly introduced terms are not ticked. */
export function normalizeAnswerPreferences(value: unknown): AnswerPreferences {
  const parsed=storedShape.parse(value);
  const subjects: Record<string,string[]>={};
  for (const subject of PREFERENCE_SUBJECTS) {
    const ticks=parsed.subjects[subject.id];
    if (ticks!==undefined) subjects[subject.id]=subject.terms.filter(t=>ticks.includes(t[0])).map(t=>t[0]);
  }
  return {...parsed,subjects};
}

export function hasAnswerPreferences(value: AnswerPreferences): boolean {
  return value.terms!=="plain" || value.length!=="standard" || value.layout!=="automatic" || Object.keys(value.subjects).length>0;
}
