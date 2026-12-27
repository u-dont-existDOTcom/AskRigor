// Editorial copy for the pilot. The original recommendation and evidence remain in the entry.
import type { CHECKS, GuidelineEntry, Tie } from "./entry.js";
import { METHOD_EXTENSIONS } from "./derive.js";

const PANEL = "The panel is the group responsible for developing the recommendation. Two checks cover payments and study roles. The other ten cover how the panel made and explained its decision.";
const paymentCopy = () => "A personal payment means a health company paid the member directly. It can include a fee, meals or travel. Money paid only to the member’s workplace does not count as a personal payment in this check. Workplace funding can still count as an indirect link on the scale. " + (METHOD_EXTENSIONS.ownershipFirstCheck ? "A personal ownership stake in a health company also counts for the first check. " : "") + "A missing record does not show that no one was paid.";
export const DATE_MARK="counted within reporting years by rule; dates not confirmed";
export const OVERLAP_MARK="counted because related business and a personal stake are not ruled out";
export const REPORTING_YEARS = "The reporting years are the period the guideline maker asked members to disclose, not necessarily the three years before publication.";
export const timingRuleCopy = () => (METHOD_EXTENSIONS.declaredUndatedBeyondRelatedPersonal ? "A link, including a role, declared for this guideline without dates is treated as falling in those years before the decision" : "A related personal payment or ownership link declared for this guideline without dates is treated as falling in those years before the decision") + ". The dates are not confirmed. That assumption does not apply if a dated record or the declaration’s own stated period rules it out, or a mandatory register covering that member and link throughout the reporting years rules it out. An outside record needs evidence that the link existed during reporting years. Even a dated register payment cannot be placed if those years are unknown. Dated roles need the same evidence. Check roles running or funding studies used as direct evidence separately: they must not begin after the decision.";
export const ownershipRuleCopy = () => "Founding, setting up or owning a health company, holding its shares or options, or holding a patent or royalty right on health technology can set the step. A direct link counts when its business is related to this advice, or " + (METHOD_EXTENSIONS.vagueRequiresKnownHealthCompany ? "when it is a health company and" : "when") + " the declaration and public records are too vague to rule out business related to the advice. AskRigor marks this assumption even if personal ownership is not established. A company role in a known different health field is indirect; a role known to carry no personal stake is indirect.";
export const aboutCopy = () => "AskRigor checked how the advice was made. It did not judge whether the advice is right or whether you should follow it. " + PANEL + " " + paymentCopy();
export const listAboutCopy = () => "AskRigor checks how each recommendation on this list was made, without judging the advice or telling you whether to follow it. " + PANEL + " " + paymentCopy();
export const CHECK_RESULT_NOTE = "True means the records support the statement. Not true means the records contradict it. Can't tell from the records checked means the available evidence was insufficient, whether the published material omitted a detail or AskRigor could not check it. The count is about how the advice was made and what was disclosed, not a ranking of the severity of links.";
export const listTwelveCopy = () => "The first two statements say the panel was free of personal payments from" + (METHOD_EXTENSIONS.ownershipFirstCheck ? ", or personal ownership stakes in," : "") + " health companies during the years members had to report, and free of members with a role running or funding a study the panel used as direct evidence. " + CHECK_RESULT_NOTE + " The other checks cover who the advice is for, the search for studies, benefits and harms, confidence in the evidence, patients’ priorities, reported payments, voting, funding, outside review and plans to update the advice.";
export const LINK_NOTE = "A recorded link is a reason to look more closely. It does not prove that the advice is wrong or that anyone acted improperly.";
export const UNKNOWN = "Can't tell from the records checked";
// One set of words for each of the 12 lines and for the count above them, so the count can never
// call a line "shown" that the line itself says falls short. The count sentence reuses these words.
export const OUTCOME = { met: "True", unmet: "Not true", unknown: UNKNOWN } as const;
export type Outcome = (typeof OUTCOME)[keyof typeof OUTCOME];
export function countSentence(outcomes: readonly string[]) {
  const count = (o: Outcome) => outcomes.filter(x => x === o).length;
  const met = count(OUTCOME.met), unmet = count(OUTCOME.unmet), unknown = count(OUTCOME.unknown);
  if (met + unmet + unknown !== outcomes.length) throw new Error("A line carries a result outside the three results.");
  const be = (n: number) => n === 1 ? "is" : "are";
  const shown = [`${met || "none"} ${be(met)} ${OUTCOME.met.toLowerCase()}`, ...(unmet ? [`${unmet} ${be(unmet)} ${OUTCOME.unmet.toLowerCase()}`] : [])];
  return `Of the ${outcomes.length} checks, the records checked show that ${shown.join(" and ")}.` +
    (unknown ? ` For ${unknown}, AskRigor ${OUTCOME.unknown.charAt(0).toLowerCase() + OUTCOME.unknown.slice(1)}.` : "") +
    ` This count describes how the advice was made.`;
}
export const SCALE_TITLE = "Could money or research links have influenced the advice?";
export const SCALE = [
  "Direct link involving a leader, a funder or a majority — a panel leader has a direct link, a funder stands to gain directly, or more than half the members counted in the decision have direct links.",
  "Direct link involving a panel member — a member with a direct link is counted in the decision, or the record shows a withdrawal or an instruction to withdraw from the decision but the member may have joined the discussion. The scale can count a member who joined the discussion even when the record does not identify the member’s vote.",
  "Indirect link involving a member or funder — a funder could benefit indirectly, or a member eligible to count in the decision or involved in the discussion has a link such as a payment from a health company unrelated to the advice, company funding for their workplace, founding or owning a health company in another field, an office in a society that writes guidelines on the same subject, a role in related research not used as direct evidence, or an interest in providing the treatment.",
  "Members with direct or indirect links sat out both discussion and decision — the records are complete, none led the panel, and no funder link counts.",
  "No direct or indirect link found — complete records cover the panel and its funders.",
] as const;
// The same complete definitions accompany the scale, list, and link table.
export const DIRECT_LINK_DEFINITION = "Direct links can be personal payments (including meals or travel) from related-product companies, shares, ownership or company roles where related business and a personal stake are not ruled out, or running or funding a study used as direct evidence. An assumed company link is not proof of ownership or profit.";
export const INDIRECT_LINK_DEFINITION = "Indirect links include health-company payments about other products, workplace funding from health companies, company roles in another health field or without a personal stake, society offices writing guidelines on the same subject, related research roles not used as direct evidence, earlier roles with no known view on this advice, and income from providing treatment.";
export const SCALE_INTRO = "Step 1 means the most concern and step 5 the least. The step depends on who had a link and what part they played. Earlier positions are shown on their own line. "+DIRECT_LINK_DEFINITION+" "+INDIRECT_LINK_DEFINITION;
export const METHOD_NOTE = "Broadcast and social media are not searched.";
export const methodNoteFor = (practice: boolean) => (practice ? "The scale counts clinical income from providing the recommended treatment only when the records identify it as a relevant practice link. " : "") + METHOD_NOTE;
export const methodNote = (entries: readonly GuidelineEntry[]) => methodNoteFor(entries.some(e => e.people.some(p => p.ties.some(t => t.kind === "practice"))));
export const STATEMENTS: Record<keyof typeof CHECKS, string> = {
  scope: "The guideline says who the advice is for and which choices the panel compared.",
  search: "It explains how and when the panel looked for studies.",
  outcomes: "It weighs benefits, harms and what the choices demand of patients.",
  certainty: "It says how sure the panel is of the evidence and how strongly it advises.",
  values: "It explains how patients’ priorities shaped the advice.",
  interests: "It publishes the money links each panel member reported.",
  voting: "It says who could vote and who stepped aside from this decision.",
  funding: "It names the funder and shows that the funder did not shape the advice.",
  review: "It shows how people outside the panel reviewed the advice and how disagreements were handled.",
  currency: "It gives a plan for keeping the advice up to date.",
};
export const moneyStatement = () => "The panel was free of personal payments from" + (METHOD_EXTENSIONS.ownershipFirstCheck ? ", or personal ownership stakes in," : "") + " health companies during the years members had to report.";
// Default text retained for existing consumers; renderers call the copy functions.
export const ABOUT = aboutCopy();
export const LIST_ABOUT = listAboutCopy();
export const LIST_TWELVE = listTwelveCopy();
export const MONEY = moneyStatement();
export const STUDY = "The panel was free of members with a role running or funding a study used as direct evidence for this recommendation.";

// Each sentence is also the complete recommendation summary used on the list.
export function adviceSummary(e: GuidelineEntry) {
  if (!e.wording) return `AskRigor could not read the recommendation issued by ${e.issuer}.`;
  return e.readerContext?.advice.text ?? `${e.issuer} gives this advice: “${e.wording}”`;
}
export const quoteGloss: Record<string, string> = {
  "ash-aml-treatment-duration-2026": "[AML is the blood cancer named above. HMA and LDAC are the two types of treatment. The panel calls its advice conditional and says it has very little confidence in the evidence.]",
  "ash-covid-critical-anticoagulation-2025": "[Anticoagulation means blood thinning. VTE means a blood clot in a vein. The panel calls its advice conditional and says it has very little confidence in the evidence.]",
  "bmj-2025-colonoscopy-polyp-detection": "[CADe means computer-aided detection. A weak recommendation means the panel leans against routine use.]",
  "esge-2025-colonoscopy-polyp-detection": "[CADe means computer-aided detection.]",
  "uspstf-intimate-partner-violence-screening-2025": "[IPV means intimate partner violence. Postpartum means after giving birth.]",
  "who-sickle-cell-transfusion-2025": "[SCD means sickle-cell disease. Prophylactic means preventive.]",
};
export const plainContext: Record<string, string> = {
  "ash-aml-treatment-duration-2026": "This covers older adults whose blood cancer responded to the initial treatment and the treatment after remission described above. The panel makes a conditional suggestion and has very little confidence in the evidence.",
  "ash-covid-critical-anticoagulation-2025": "This covers people critically ill with COVID-19 without a suspected or confirmed blood clot in a vein or another medical reason to take blood thinners. The suggestion is conditional and the panel has very little confidence in the evidence.",
  "bmj-2025-radicular-epidural-injection": "This covers adults with pain from spinal nerves lasting at least three months. It excludes cancer, infection and inflammatory joint disease [conditions that cause swollen or painful joints]. The panel advises strongly against the injections. Compared with a simulated injection, its confidence in the evidence for pain relief was moderate for a numbing medicine and a steroid together, and low for either alone.",
  "esge-2025-colonoscopy-polyp-detection": "This covers adults who have chosen a bowel check for cancer, a bowel camera examination after a stool test detected blood, or follow-up checks for bowel growths. The panel leans in favour of computer help. It had little confidence in the calculated estimates for results that matter to patients. Its tables 1–3 rate each result separately.",
  "nice-pneumonia-early-discharge-2025": "This covers adults recovering in hospital from pneumonia [a lung infection] caught outside hospital who still need checks or treatment. The panel says to consider home care and describes important limits in the studies of it.",
  "uspstf-intimate-partner-violence-screening-2025": "This covers women of reproductive age, including during pregnancy and after giving birth, with no recognised signs or symptoms of violence by a partner. The panel gives this a B grade: it is moderately confident that, on balance, the benefit is moderate.",
  "uspstf-osteoporosis-age-65-2025": "This covers women aged 65 or older without known osteoporosis or a previous fragility fracture [a broken bone from a minor injury]. The panel gives this a B grade: it is moderately confident that, on balance, the benefit is moderate.",
  "who-meningitis-gram-stain-2025": "This covers people with suspected acute meningitis acquired outside hospital. The panel advises strongly in favour of the test and has moderate confidence in the evidence.",
  "who-sickle-cell-transfusion-2025": "This covers pregnant women with sickle-cell disease who meet either condition in the recommendation. The panel did not grade the strength of its advice. Its confidence was low for the effect on painful attacks in the mother and very low for the other results reported.",
  "bmj-2025-colonoscopy-polyp-detection": "This covers adults who agree to a bowel camera examination for screening, a repeat check, follow-up after an abnormal stool test or bowel symptoms. The guideline’s summary chart leaves out people with inflammatory bowel disease [ongoing bowel inflammation], abnormal scan results or a procedure to treat a problem. The panel leans against routine computer help. It has low confidence in the evidence for many results and is very uncertain whether the computer reduces the number of people who develop bowel cancer.",
  "nice-falls-risk-prediction-2025": "This covers people aged 65 or over and people aged 50 to 64 with factors that could make a fall more likely. The panel uses the firm wording “Do not use”. Its confidence in the studies varied with the prediction tool and the result being measured. It gave no single confidence rating for the advice as a whole.",
};
// Link and disclosure are separate facts. A register payment is not a personal declaration.
// These short readings are bound to a cited tie, never just to a person's name or job.
type Reading = { link: string; declaration: string };
export const readings: Record<string, Record<string, Reading>> = {
  "ash-aml-treatment-duration-2026": {
    "form-1-105-1": { link: "BMS/Celgene paid the panel co-leader for advisory board work, and Celgene makes a drug for continued treatment of this blood cancer.", declaration: "The member declared this link." },
    "form-1-132-1": { link: "The member reported paid work advising a company about which people with this blood cancer could have a transplant.", declaration: "The member declared this link." },
    "form-1-172-1": { link: "AbbVie paid the member for speaking.", declaration: "The member declared this link." },
    "form-1-206-1": { link: "Servier paid the member for advisory board work.", declaration: "The member declared this link." },
    "form-1-236-1": { link: "Stemline paid the member for an online advisory board about two blood cancers, including the one covered by this advice.", declaration: "The member declared this link." },
    "form-1-241-6": { link: "The member reported payment from AbbVie for an advisory board meeting about research on this blood cancer.", declaration: "The member declared this link." },
    "form-1-275-1": { link: "AbbVie paid the member for a talk.", declaration: "The member declared this link." },
    "form-1-291-1": { link: "AbbVie paid the member for consulting work.", declaration: "The member declared this link." },
    "form-1-373-1": { link: "The member listed advisory board work and fees from BMS.", declaration: "The member declared this link." },
    "form-1-390-2": { link: "Jazz Pharmaceuticals Canada covered speaking fees, travel and meals for two speaking tours at academic institutions.", declaration: "The member declared this link and said the talks did not mention company products." },
    "form-1-407-3": { link: "The member reported paid consulting or speaking work for Jazz Pharmaceutical.", declaration: "The member declared this link." },
  },
  "ash-covid-critical-anticoagulation-2025": {
    "register-6-2019": { link: "The payment register lists meals or drinks from Janssen Pharmaceuticals linked to Xarelto [a blood thinner].", declaration: "The record does not say whether the member declared these payments." },
    "form-21-126-1": { link: "Sanofi paid the member for consulting work related to the subject of this advice.", declaration: "The member declared this link." },
    "form-21-231-9": { link: "Pfizer paid the member for consulting on blood clots in people with cancer.", declaration: "The member declared this link." },
    "form-21-264-1": { link: "BMS-Pfizer paid the member for consulting meetings and a presentation.", declaration: "The member declared this link." },
  },
  "bmj-2025-radicular-epidural-injection": {
    "self-trial": { link: "The member helped write a study of steroid injections for a narrowing around the spinal nerves, but the record does not establish that the member ran it.", declaration: "The member declared this link." },
  },
  "esge-2025-colonoscopy-polyp-detection": {
    inputs: { link: "The member led the NordICC bowel screening study, which supplied numbers for the panel’s calculations but did not test computer assistance.", declaration: "The record does not say whether the member declared this study link." },
  },
  "nice-falls-risk-prediction-2025": {
    study: { link: "The member led work on eFalls, a tool for predicting falls that the panel assessed.", declaration: "The member declared this link." },
  },
  "nice-pneumonia-early-discharge-2025": {
    partial: { link: "The member helped design a study of leaving hospital early and collected data for it.", declaration: "The member declared the link and was excluded from drafting this advice." },
  },
  "who-sickle-cell-transfusion-2025": {
    "member-oteng-ntim": { link: "The member led a study of preventive blood transfusions that the panel used.", declaration: "The member declared this link." },
  },
};

export const plainRole: Record<string, string> = {
  "Clinical co-chair": "One of the panel leaders, responsible for the medical side of its work",
  "Clinical expert": "Panel member with experience treating patients",
  "Co-opted acute care consultant (brought in as an additional panel member)": "Doctor who treats acute illness [illness needing prompt care], invited to join the panel",
  "Consultant respiratory physician": "Panel member and specialist in lung care",
  "Obstetrics panel member": "Panel member specialising in care during pregnancy and birth",
  "Panel member at the April 2021 decision; clinical co-chair from March 2022": "Panel member in April 2021, later a co-leader from March 2022",
};

// Short reasons for the whole-panel payment check. The full account of which
// records were public and which were read belongs above the member list.
const usForms = "The panel’s article summarises what members reported, but the dates do not show whether the records cover every member’s reporting period.";
export const missingMoney: Record<string, string> = {
  "bmj-2025-colonoscopy-polyp-detection": "The article says the publisher checked members’ interests. AskRigor did not obtain individual disclosure forms or ballots and could not identify the whole panel.",
  "bmj-2025-radicular-epidural-injection": "The saved list gives 21 of 22 declarations. One is missing; payment dates and reporting years are incomplete.",
  "esge-2025-colonoscopy-polyp-detection": "The report names members who received fees, but does not date the fees or give the years members had to report.",
  "nice-falls-risk-prediction-2025": "Some dates when members joined are missing, so the records do not cover everyone’s reporting period.",
  "uspstf-intimate-partner-violence-screening-2025": usForms, "uspstf-osteoporosis-age-65-2025": usForms,
  "who-meningitis-gram-stain-2025": "The records do not show whether advisory work in 2019 fell within the period members had to report.",
  "who-sickle-cell-transfusion-2025": "Some fees have no published payer or date.",
};
export const NICE_INTERESTS_REGISTER = "NICE interests register";
const niceCoverage = "AskRigor read the "+NICE_INTERESTS_REGISTER+" and searched Disclosure UK, a public list of payments reported by drug companies. It did not read all the individual forms in full. Some application dates were missing.";
export const formCoverage: Record<string, string> = {
  "nice-falls-risk-prediction-2025": niceCoverage, "nice-pneumonia-early-discharge-2025": niceCoverage,
  "who-meningitis-gram-stain-2025": "AskRigor read the published summary of members’ interests. It did not find individual signed forms or signing dates.",
};

// Source-bound descriptions of two different limitations: what the reached
// publications state or omit, and what this review itself could not establish.
// The coverage facts and scale rules remain unchanged.


// One owner label and one reason for each recorded gap, on every result surface.
export const issuerPossessive = (e: GuidelineEntry) => e.issuer + (e.issuer === "BMJ Rapid Recommendations" ? "’" : "’s");
export const gapOwner = (e: GuidelineEntry, group: NonNullable<GuidelineEntry["recordGaps"]>[number]["group"]) => group === "maker" ? issuerPossessive(e) + " published records" : group === "askrigor" ? "AskRigor’s checking" : "public payment-register coverage";
export const gapText = (e: GuidelineEntry, g: NonNullable<GuidelineEntry["recordGaps"]>[number]) => gapOwner(e,g.group)+": "+g.text;
export const checkGaps = (e: GuidelineEntry,key:string) => (e.recordGaps??[]).filter(g=>g.checks?.includes(key));

export function checkGapOwnerSentence(gaps: NonNullable<GuidelineEntry["recordGaps"]>) {
  const groups = new Set(gaps.map(g => g.group));
  const maker = groups.has("maker"), checking = groups.has("askrigor");
  const owner = maker && checking ? "There are gaps in the maker’s published records and in AskRigor’s checking."
    : maker ? "The gap is in the maker’s published records." : checking ? "The gap is in AskRigor’s checking." : "";
  const register = groups.has("no public register") ? "The US payment register does not cover some of the members; see the separate register-coverage gap below." : "";
  return [owner, register].filter(Boolean).join(" ");
}

// The first check is broader than the advice-specific five-step scale.
export const firstCheckUnrelatedSentence = (example?: Tie) => example?.inField === "no"
  ? (example.declaredUnrelated ? " The member declared it unrelated to this advice; this check counts any health company." : " This check counts any health company.")
  : "";

// Render narrower recorded kinds where the entry explicitly gives them. These
// are display labels only; the stored kind and classification stay unchanged.
export function specificLinkKind(t:Tie):string|undefined {
  if(t.readerKind)return t.readerKind;
  if(t.kind==="ownership"){
    if(t.purpose==="Equity: Stock in basic portfolio")return "shares held in a basic stock portfolio";
    if(t.purpose.startsWith("Reported stock, stock options or another ownership stake"))return "reported stock, options or other ownership stake";
    if(t.purpose.startsWith("NICE’s pneumonia register declares ownership of a consultancy"))return "consultancy ownership";
  }
  if(t.kind==="personal"&&t.provenance==="register"){
    if(t.purpose.startsWith("Food and Beverage.")||t.purpose.startsWith("CMS reports food and beverage, "))return "meals or drinks";
    if(t.purpose.startsWith("Travel and Lodging."))return "travel and lodging";
    if(t.purpose.startsWith("Consulting Fee."))return "consulting fee";
    if(t.purpose.startsWith("Honoraria."))return "honoraria";
  }
  return undefined;
}
export function conciseLinkKind(t:Tie):string {
  return specificLinkKind(t)??({personal:"personal payments or benefits",employer:"workplace funding",study:"study role",ownership:"company interest",other:"other professional role",practice:"treatment income",position:"earlier role","earlier stance":"earlier position"}[t.kind]);
}
