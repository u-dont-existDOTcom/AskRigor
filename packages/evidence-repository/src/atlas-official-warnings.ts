import { z } from "zod";

// W72: declarations of what was read, never evidence independently checked by AskRigor.
const safeText = (max: number) => z.string().trim().min(1).max(max).refine((s) =>
  !/[\p{Cc}\p{Cf}<>]/u.test(s) && !/(?:ARF-\d{4,}|youtube(?:-nocookie)?\.com|youtu\.be)/iu.test(s),
  "no control characters, markup, private card references or YouTube links");
const date = z.string().refine((s) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, "calendar date");
const printedDate = z.string().refine((s) =>
  s === "no date printed" || (/^\d{4}$/u.test(s) && date.safeParse(s + "-01-01").success) ||
  (/^\d{4}-\d{2}$/u.test(s) && date.safeParse(s + "-01").success) || date.safeParse(s).success,
  "printed date, at the precision printed, or no date printed");
const link = z.string().max(1000).refine((s) => {
  try {
    const u = new URL(s);
    return /^https?:\/\//u.test(s) && !/[\s\p{Cc}\p{Cf}<>]/u.test(s) &&
      u.username === "" && u.password === "" &&
      !/(?:ARF-\d{4,}|youtube(?:-nocookie)?\.com|youtu\.be)/iu.test(decodeURIComponent(s));
  } catch { return false; }
}, "public HTTP(S) URL without credentials");
const rate = z.union([
  z.object({ events: z.number().int().nonnegative(), denominator: z.number().int().positive() }).strict()
    .refine((r) => r.events <= r.denominator, "events cannot exceed denominator"),
  z.object({ reported: safeText(120), denominator: z.literal("unknown") }).strict(),
]);
const warning = z.object({
  warning: safeText(300),
  basis: z.enum(["human_rate", "reports_unknown_rate", "animals", "blood_levels", "not_stated"]),
  evidence: safeText(250),
  rate: rate.optional(),
}).strict().refine((w) => (w.basis === "human_rate") === (w.rate !== undefined),
  "a human rate must give counts or the stated rate with denominator unknown");
const sourceFields = {
  agency: safeText(200), country: safeText(120), product: safeText(300), form: safeText(120), route: safeText(120),
  use: safeText(300), source_type: z.enum(["label", "notice"]), language: safeText(80).optional(),
  printed_date: printedDate, opened_on: date, url: link,
  warnings: z.array(warning).max(3),
  withdrawal: z.object({ year: z.number().int().min(1500).max(2200), reason: safeText(300),
    after: safeText(300) }).strict().optional(),
};
const sourceRead = z.discriminatedUnion("status", [
  z.object({ status: z.literal("read"), ...sourceFields }).strict(),
  z.object({ status: z.literal("read_other"), ...sourceFields, mismatch: safeText(300) }).strict(),
  z.object({ status: z.literal("none_found"), where: safeText(300) }).strict(),
  z.object({ status: z.literal("could_not_open"), where: safeText(300), url: link.optional() }).strict(),
  z.object({ status: z.literal("not_looked_for") }).strict(),
  z.object({ status: z.literal("not_applicable"), reason: safeText(300) }).strict(),
]);
const entries = z.array(sourceRead).min(1).max(3).superRefine((rows, ctx) => {
  if (rows.length > 1 && rows.some((e) => e.status === "not_applicable" || e.status === "not_looked_for"))
    ctx.addIssue({ code: "custom", message: "not applicable or not looked for stands alone" });
  rows.forEach((e, index) => {
    if (e.status !== "read" && e.status !== "read_other") return;
    if (e.printed_date !== "no date printed" && e.printed_date > e.opened_on.slice(0, e.printed_date.length))
      ctx.addIssue({ code: "custom", path: [index, "printed_date"], message: "printed date cannot follow the opened date" });
    if (e.withdrawal !== undefined && e.withdrawal.year > Number(e.opened_on.slice(0, 4)))
      ctx.addIssue({ code: "custom", path: [index, "withdrawal", "year"], message: "withdrawal cannot follow the opened date" });
  });
});
const bounded = (v: unknown) => Buffer.byteLength(JSON.stringify(v), "utf8") <= 12 * 1024;
export const officialWarningsSchema = z.object({ entries }).strict().refine(bounded, "at most 12 KiB");
export const reviewerOfficialWarningsSchema = z.object({ entries, read_by: z.enum(["ai", "person"]),
  chosen_by: z.enum(["ai", "person"]) }).strict().refine(bounded, "at most 12 KiB");
export const storedOfficialWarningsSchema = z.object({ entries, reviewer: z.object({
  read_by: z.enum(["ai", "person"]), chosen_by: z.enum(["ai", "person"]),
}).strict().optional() }).strict().refine(bounded, "at most 12 KiB");
export type OfficialWarnings = z.output<typeof storedOfficialWarningsSchema>;

// All caller-written prose; URL and date/count fields are separately structural.
export function officialWarningTexts(d: OfficialWarnings): string[] {
  return d.entries.flatMap(e => {
    switch (e.status) {
      case "read": case "read_other":
        return [e.agency, e.country, e.product, e.form, e.route, e.use, ...(e.language ? [e.language] : []),
          ...(e.status === "read_other" ? [e.mismatch] : []),
          ...e.warnings.flatMap(w => [w.warning, w.evidence,
            ...(w.rate && "reported" in w.rate ? [w.rate.reported] : [])]),
          ...(e.withdrawal ? [e.withdrawal.reason, e.withdrawal.after] : [])];
      case "none_found": case "could_not_open": return [e.where];
      case "not_applicable": return [e.reason];
      default: return [];
    }
  });
}
export function officialWarningLinks(d: OfficialWarnings): string[] {
  return d.entries.flatMap(e => "url" in e && e.url !== undefined ? [e.url] : []);
}
