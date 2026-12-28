import { atlasMortalityDatasetLinks, atlasMortalityDatasetSchema, sha256, stableJson, type AtlasMortalityDataset } from "@askrigor/evidence-repository";
import { z } from "zod";
const controls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const text = (max: number) => z.string().trim().min(1).max(max).refine(s => !controls.test(s));
const paragraphs = (max: number, count: number) => z.array(text(max)).min(1).max(count);
const sourceFields = { label: text(240), locator: text(300).optional() };
export const reportSourceSchema = z.discriminatedUnion("kind", [
  z.object({kind: z.literal("doi"), value: z.string().regex(/^10\.\d{4,9}\/[A-Za-z0-9._;()/:+-]{1,220}$/u), ...sourceFields}).strict(),
  z.object({kind: z.literal("cdc_stacks"), value: z.string().regex(/^[1-9]\d{0,8}$/u), ...sourceFields}).strict(),
  z.object({kind: z.literal("cdc_mmwr"), value: z.string().regex(/^\d{2}\/mm\d{4}[a-z]\d{1,2}$/u), ...sourceFields}).strict(),
]);
export function reportSourceUrl(ref: z.infer<typeof reportSourceSchema>): string {
  return ref.kind === "doi" ? "https://doi.org/" + ref.value :
    ref.kind === "cdc_stacks" ? "https://stacks.cdc.gov/view/cdc/" + ref.value :
    "https://www.cdc.gov/mmwr/volumes/" + ref.value.slice(0,2) + "/wr/" + ref.value.slice(3) + ".htm";
}
export const researchReportSchema = z.object({
  executive_summary: text(4000), methods: paragraphs(1800, 8), checks: paragraphs(1800, 8),
  interpretation: text(4000), limitations: paragraphs(1800, 8), next_steps: paragraphs(1000, 8).optional(),
  source_refs: z.array(reportSourceSchema).max(20),
}).strict();
export const datasetReportSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/u), evidence: atlasMortalityDatasetSchema,
  reproduction_steps: paragraphs(1500, 8),
  original_script: z.object({language: z.literal("python"), filename: z.string().regex(/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,79}\.py$/u),
    source: z.string().min(1).max(16000).refine(s => !controls.test(s))}).strict().optional(),
}).strict().superRefine((d, ctx) => {
  if ((d.evidence.analysis_script_sha256 !== undefined || d.original_script !== undefined) &&
      (d.original_script === undefined || sha256(d.original_script.source) !== d.evidence.analysis_script_sha256)) {
    ctx.addIssue({code:"custom",path:["original_script"],message:"provide exact UTF-8 source matching analysis_script_sha256"});
  }
});
export type ResearchReport = z.infer<typeof researchReportSchema>;
export type DatasetReport = z.infer<typeof datasetReportSchema>;
export const dossierReportFields = {research_report: researchReportSchema.optional(), dataset_reports: z.array(datasetReportSchema).min(1).max(5).optional()};
const bundleSchema = z.object(dossierReportFields).strict().superRefine((report, ctx) => {
  if (report.dataset_reports !== undefined && report.research_report === undefined)
    ctx.addIssue({code:"custom",path:["research_report"],message:"a dataset requires a full report"});
  if (Buffer.byteLength(stableJson(report),"utf8") > 48000)
    ctx.addIssue({code:"custom",message:"report exceeds 48 KB UTF-8"});
});
export type DossierReportBundle = z.infer<typeof bundleSchema>;
export function hasDossierReport(value: unknown): boolean {
  return value !== null && typeof value === "object" && ("research_report" in value || "dataset_reports" in value);
}
export function dossierReportBundle(value: unknown): DossierReportBundle | undefined {
  if (!hasDossierReport(value)) return undefined;
  const v = value as Record<string,unknown>;
  const result = bundleSchema.safeParse({...("research_report" in v ? {research_report:v.research_report}:{}),
    ...("dataset_reports" in v ? {dataset_reports:v.dataset_reports}:{})});
  return result.success ? result.data : undefined;
}
export const reportDigest = (bundle: DossierReportBundle) => sha256(stableJson(bundle));
export const datasetEvidenceDigest = (evidence: AtlasMortalityDataset) => sha256(stableJson(evidence));
export function dossierReportBinding(value: unknown, draft: string | undefined): string | undefined {
  const bundle = dossierReportBundle(value);
  if (!bundle || !draft) return undefined;
  if (bundle.dataset_reports?.some(({evidence}) => {
    const {archive, layout} = atlasMortalityDatasetLinks(evidence);
    return !draft.includes(archive) || !draft.includes(layout);
  })) return undefined;
  return reportDigest(bundle);
}
export function screenReportScript(path: string, value: string, bundle: DossierReportBundle | undefined): string {
  const match = /^dataset_reports\[(\d+)\]\.original_script\.source$/u.exec(path);
  const dataset = match && bundle?.dataset_reports?.[Number(match[1])];
  if (!dataset || dataset.original_script?.source !== value) return value;
  const links = Object.values(atlasMortalityDatasetLinks(dataset.evidence));
  return value.replace(/[\r\n\t]+/gu, " ").replace(/https:\/\/[^\s"'<>]+/gu, uri => links.includes(uri) ? "[public archive reference]" : uri);
}
export function privateReportScript(source: string): boolean {
  return /(?:\/(?:home|Users|root|mnt|workspace)\/|[A-Za-z]:\\Users\\|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|(?:api[_-]?key|password|access[_-]?token)\s*=\s*["'][^"'\s]{8,}["'])/iu.test(source);
}
export const DOSSIER_REPORT_SHAPE = "For substantial public research include research_report: {executive_summary, methods (list), checks (list), interpretation, limitations (list), next_steps (optional list), source_refs (list of {kind: doi, cdc_stacks or cdc_mmwr, value, label, locator optional})}. Keep the complete public-facing report, not merely findings; supplemental source refs are not receipt-verified papers. For public aggregate NCHS mortality analyses include dataset_reports: [{id, evidence (same exact atlas mortality dataset as the checked finding), reproduction_steps (list), original_script if an analysis script hash is given ({language: python, filename, source}, exact source bytes)}]. Cite canonical archive and layout URLs in the answer, reference each dataset by id in findings rests_on. Dataset-only dossiers may use studies: []. Preserve every aggregate, query, denominator and limitation. Never include raw records, personal data, local paths, secrets, private materials or user-supplied files. Code is inert, not executed or independently verified.";
