import { checkedStoredOfficialWarningsSchema, officialWarningTexts, officialWarningLinks, type OfficialWarnings } from "@askrigor/evidence-repository";
import { passesPageGuard, opensYouTube } from "./page-guard.js";
import { contactDetailKinds } from "./contact-check.js";
import { screenFindingsText } from "../findings/text-screen.js";
import { containsSecretLikeData } from "../lessons/privacy-screen.js";

export interface ShownOfficialWarningBlock {
  lines: string[];
  link: string | null;
  linkText: string;
  readLabel: boolean;
  withheld?: true;
}

/** The same gates for the public projection and the owner's diagnostic. Never return the rejected text. */
function checkOfficialWarningDisplay(data: unknown): { validated?: OfficialWarnings; failures: string[] } {
  if (data === undefined) return { failures: [] };
  const parsed = checkedStoredOfficialWarningsSchema.safeParse(data);
  if (!parsed.success) return { failures: ["declaration validation"] };
  const d = parsed.data;
  const texts = officialWarningTexts(d);
  const links = officialWarningLinks(d);
  const values = [...texts, ...links];
  const failures = [
    ...(!values.every(passesPageGuard) ? ["public-page guard"] : []),
    ...(!values.every(t => contactDetailKinds(t).length === 0) ? ["contact-details check"] : []),
    ...(!values.every(t => !containsSecretLikeData(t)) ? ["secret-data check"] : []),
    ...(!texts.every(t => screenFindingsText(t) === undefined) ? ["findings-text privacy check"] : []),
    ...(!links.every(t => !opensYouTube(t)) ? ["YouTube destination check"] : []),
  ];
  return failures.length === 0 ? { validated: d, failures } : { failures };
}

/** Fixed check names, for owner inspection only. A valid not-applicable declaration is not a failure. */
export function officialWarningDisplayFailures(data: unknown): string[] {
  return checkOfficialWarningDisplay(data).failures;
}

/** One plain projection used by both layouts, the person check and disputes. No raw declaration reaches HTML. */
export function shownOfficialWarnings(data: unknown): ShownOfficialWarningBlock[] | undefined {
  const { validated: d } = checkOfficialWarningDisplay(data);
  if (d === undefined) return undefined;
  const speaker = d.reviewer === undefined ? "The AI that wrote this finding says it"
    : d.reviewer.read_by === "ai" ? "AskRigor's reviewer says an AI" : "AskRigor's reviewer says they";
  const blocks = d.entries.flatMap((e): ShownOfficialWarningBlock[] => {
    const block = (lines: string[], link: string | null = null, linkText = "Source", readLabel = false) =>
      [{ lines, link, linkText, readLabel }];
    switch (e.status) {
      case "not_applicable": return [];
      case "not_looked_for": return block([d.reviewer === undefined ? "The AI that wrote this finding says it didn't look for official warnings."
        : `${speaker} didn't look for official warnings.`]);
      case "none_found": return block([`${speaker} looked for an official source in ${e.where} and found none.`]);
      case "could_not_open": return block([`${speaker} found an official source at ${e.where} but could not open it.`], e.url ?? null);
    }
    const source = e.source_type === "label" ? "label" : "safety notice";
    const reader = d.reviewer === undefined ? `The AI that wrote this finding says it read the ${source}`
      : d.reviewer.read_by === "ai" ? `An AI read this ${source} for AskRigor's reviewer`
      : `AskRigor's reviewer read this ${source}`;
    const choice = d.reviewer?.chosen_by === "person" ? "AskRigor's reviewer chose these" : "An AI chose these";
    const attributedTo = d.reviewer === undefined ? "the AI that wrote this finding" : "AskRigor's reviewer";
    const lines = [
      `From the ${e.country} ${source}, according to ${attributedTo}:`,
      ...(e.status === "read_other" ? [`Different product or use: ${e.mismatch}`] : []),
      ...e.warnings.map(w => {
        const basis = { human_rate: "Rate in people", reports_unknown_rate: "Reports with unknown rate",
          animals: "Animal evidence", blood_levels: "Blood levels", not_stated: "Basis not stated" }[w.basis];
        const rate = w.rate === undefined ? "" : "events" in w.rate ? `; ${w.rate.events} of ${w.rate.denominator}`
          : `; ${w.rate.reported} (how many people used it isn't known)`;
        return `${w.warning} Evidence: ${basis}${rate}. ${w.evidence}`;
      }),
      ...(e.withdrawal === undefined ? [] : [`The source describes a withdrawal in ${e.country} in ${e.withdrawal.year} of ${e.product}: ${e.withdrawal.reason} Afterwards: ${e.withdrawal.after}`]),
      ...(e.warnings.length === 0 && e.withdrawal === undefined ? ["No warning was selected for this finding."] : []),
      `${reader}. Source: ${e.agency} (${e.country}), for ${e.product}, ${e.form}, ${e.route}; ${e.use} (printed: ${e.printed_date}; opened: ${e.opened_on}${e.language === undefined ? "" : "; language: " + e.language}).`,
      `${e.source_type === "label" ? "The label lists more." : "The notice may say more."} ${choice}; AskRigor didn't check them.`,
    ];
    return block(lines, e.url, e.source_type === "label" ? "Read the label" : "Read the safety notice", e.source_type === "label");
  });
  return blocks.length === 0 ? undefined : blocks;
}
