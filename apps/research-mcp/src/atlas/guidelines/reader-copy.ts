// Editorial copy for the pilot. The original recommendation and evidence remain in the entry.
import type { CHECKS, GuidelineEntry } from "./entry.js";

const PANEL = "The panel is the group responsible for developing the recommendation. Two checks cover payments and study roles. The other ten cover how the panel made and explained its decision.";
const PAYMENT = "A personal payment means a health company paid the member directly. It can include a fee, meals or travel. Money paid only to the member’s workplace does not count as a personal payment in this check. Workplace funding can still count as an indirect link on the scale. A missing record does not show that no one was paid.";
export const REPORTING_YEARS = "The reporting years are the period the guideline maker asked members to disclose, not necessarily the three years before publication.";
export const ABOUT = "AskRigor checked how the advice was made. It did not judge whether the advice is right or whether you should follow it. " + PANEL + " " + PAYMENT;
export const LIST_ABOUT = "Each page looks at one recommendation. AskRigor checks how it was made, without judging the advice or telling you whether to follow it. " + PANEL + " " + PAYMENT;
export const CHECK_RESULT_NOTE = "True means the records support the statement. Not true means the records contradict it. Can't tell from the records checked means the available evidence was insufficient, whether the published material omitted a detail or AskRigor could not check it. The count is about how the advice was made and what was disclosed, not a ranking of the severity of links.";
export const LIST_TWELVE = "The first two statements say the panel was free of personal payments from health companies during the years members had to report, and free of members with a role running or funding a study the panel used as direct evidence. " + CHECK_RESULT_NOTE + " The other checks cover who the advice is for, the search for studies, benefits and harms, confidence in the evidence, patients’ priorities, reported payments, voting, funding, outside review and plans to update the advice.";
export const LINK_NOTE = "A link to a company or study is a reason to look more closely. It does not prove that the advice is wrong or that anyone acted improperly.";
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
  "Direct link involving a panel member — a member with a direct link is counted in the decision, or the record shows a withdrawal or an instruction to withdraw from the decision but the member may have joined the discussion.",
  "Indirect link to the recommendation — a funder could benefit indirectly, or a member counted in the decision or discussion has a link such as company funding for their workplace, a role in related research not used as direct evidence, or work on earlier related guidelines.",
  "Members with links sat out both the discussion and the decision — none of them led the panel.",
  "No relevant link found in the records checked — the records cover the panel and its funders.",
] as const;
export const SCALE_INTRO = "Step 1 means the most concern and step 5 the least. The step depends on who had a link and what part they played. A direct link can mean receiving a personal payment related to the advice or helping run or fund a study the panel used as direct evidence. AskRigor counts a listed member in the decision unless the record says they did not take part.";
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
export const MONEY = "The panel was free of personal payments from health companies during the years members had to report.";
export const STUDY = "The panel was free of members with a role running or funding a study used as direct evidence for this recommendation.";

// Each sentence is also the complete recommendation summary used on the list.
const advice: Record<string, string> = {
  "ash-aml-treatment-duration-2026": "The American Society of Hematology suggests that older adults whose acute myeloid leukemia [a blood cancer] responded to treatment based on a hypomethylating drug or low-dose cytarabine [types of cancer medicine], both initially and after remission [when signs of cancer have decreased], continue it until the cancer gets worse or side effects become unacceptable, instead of stopping after a fixed number of rounds.",
  "ash-covid-critical-anticoagulation-2025": "The American Society of Hematology suggests a preventive dose of blood thinner over an intermediate dose for people critically ill with COVID-19 who have no suspected or confirmed clot in a vein or other reason to take a blood thinner.",
  "bmj-2025-colonoscopy-polyp-detection": "For adults who have agreed to a colonoscopy [a camera examination of the large bowel], BMJ Rapid Recommendations leans against routinely using a computer to help spot polyps [small growths].",
  "bmj-2025-radicular-epidural-injection": "BMJ Rapid Recommendations advises against epidural injections [injections into the space around the spinal nerves] of a local anaesthetic [numbing medicine], a steroid [medicine that reduces inflammation], or both together.",
  "esge-2025-colonoscopy-polyp-detection": "The European Society of Gastrointestinal Endoscopy believes most well-informed patients who have already chosen a colonoscopy [a camera examination of the large bowel] for screening [checking for signs of disease] or follow-up checks would favour computer help to spot polyps [small growths].",
  "nice-falls-risk-prediction-2025": "For people aged 65 or over and those aged 50 to 64 at higher risk of falling, the National Institute for Health and Care Excellence advises against using a prediction tool [a calculation or checklist that estimates risk] to estimate how likely they are to fall. The guideline separately describes how to assess individual risk factors.",
  "nice-pneumonia-early-discharge-2025": "The National Institute for Health and Care Excellence says to consider letting adults leave hospital early for a virtual ward or hospital at home [services that provide hospital care at home] if they are getting better but still need checks or treatment.",
  "uspstf-intimate-partner-violence-screening-2025": "The US Preventive Services Task Force recommends that health professionals check for violence by a partner in women of reproductive age [the years when pregnancy is possible], including during pregnancy and after giving birth.",
  "uspstf-osteoporosis-age-65-2025": "The US Preventive Services Task Force recommends checking women aged 65 or older for osteoporosis [a condition that weakens bones] to prevent broken bones.",
  "who-meningitis-gram-stain-2025": "The World Health Organization advises a Gram stain [a dye test for bacteria] on fluid from around the brain and spinal cord when acute meningitis [sudden inflammation of their protective lining] is suspected.",
  "who-sickle-cell-transfusion-2025": "The World Health Organization says to consider preventive blood transfusions [giving donated blood] for pregnant women with sickle-cell disease [an inherited condition affecting red blood cells] who have a history of severe attacks that kept returning or did not respond to other treatment, or who previously benefited from preventive transfusions outside pregnancy.",
};
export function adviceSummary(e: GuidelineEntry) {
  if (!e.wording) return `AskRigor could not read the recommendation issued by ${e.issuer}.`;
  return advice[e.slug] ?? `${e.issuer} gives this advice: “${e.wording}”`;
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
    "self-trial": { link: "The member helped write a study of steroid injections for a narrowing around the spinal nerves, but the record does not establish that he ran it.", declaration: "The member declared this link." },
  },
  "esge-2025-colonoscopy-polyp-detection": {
    inputs: { link: "The member led the NordICC bowel screening study, which supplied numbers for the panel’s calculations but did not test computer assistance.", declaration: "The record does not say whether the member declared this study link." },
  },
  "nice-falls-risk-prediction-2025": {
    study: { link: "The member led work on eFalls, a tool for predicting falls that the panel assessed.", declaration: "The member declared this link." },
  },
  "nice-pneumonia-early-discharge-2025": {
    partial: { link: "The member helped design a study of leaving hospital early and collected data for it.", declaration: "He declared the link and was excluded from drafting this advice." },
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
  "bmj-2025-radicular-epidural-injection": "AskRigor relied on the article’s assurances and published summaries. It did not obtain individual disclosure forms or ballots. Payment dates and reporting periods are missing for some members.",
  "esge-2025-colonoscopy-polyp-detection": "The report names members who received fees, but does not date the fees or give the years members had to report.",
  "nice-falls-risk-prediction-2025": "Some dates when members joined are missing, so the records do not cover everyone’s reporting period.",
  "uspstf-intimate-partner-violence-screening-2025": usForms, "uspstf-osteoporosis-age-65-2025": usForms,
  "who-meningitis-gram-stain-2025": "The records do not show whether advisory work in 2019 fell within the period members had to report.",
  "who-sickle-cell-transfusion-2025": "Some fees have no published payer or date.",
};
const niceCoverage = "AskRigor read the public summary of members’ interests and searched Disclosure UK, a public list of payments reported by drug companies. It did not read all the individual forms in full. Some application dates were missing.";
export const formCoverage: Record<string, string> = {
  "nice-falls-risk-prediction-2025": niceCoverage, "nice-pneumonia-early-discharge-2025": niceCoverage,
  "who-meningitis-gram-stain-2025": "AskRigor read the published summary of members’ interests. It did not find individual signed forms or signing dates.",
};

// Source-bound descriptions of two different limitations: what the reached
// publications state or omit, and what this review itself could not establish.
// The coverage facts and scale rules remain unchanged.
const usLimits = {
  published: "The Task Force-hosted statement and review do not give all the form dates or identify who voted on this particular decision.",
  checked: "AskRigor could not open the JAMA article to look for individual journal forms; it reached the Task Force-hosted statement and review. It did not match every member against the people who ran or funded the studies, and did not recover an earlier topic-specific ballot or recusal list.",
};
const niceLimits = {
  published: "The public interests list summarises the forms; some application dates and individual decision participation were not stated in the records checked.",
  checked: "AskRigor did not read all individual forms in full. It searched Disclosure UK for the listed names but could not cover every payment or verify every study role.",
};
export const sourceLimits: Record<string, { published: string; checked: string }> = {
  "ash-aml-treatment-duration-2026": {
    published: "The forms do not always distinguish cash and goods or identify the product or research topic. Update dates may be reporting dates rather than payment dates.",
    checked: "AskRigor read all 21 forms, but checked only part of the external payment registers; a German company report refused access, and the Italian reports, research payments, ownership and every study role were not fully checked.",
  },
  "ash-covid-critical-anticoagulation-2025": {
    published: "The Dutch and Swiss payment registers no longer supplied records covering the decision period for the members searched.",
    checked: "AskRigor read all 22 forms and checked US general payments, but did not verify research or ownership payments, early 2025 or individual payments in other countries, or match every trial investigator against the panel.",
  },
  "bmj-2025-colonoscopy-polyp-detection": {
    published: "The guideline reports 22 votes, but its list accounts for 21 people by role and does not identify all the voters.",
    checked: "AskRigor could not obtain individual dated payment forms, the corrected review, the full CADILLAC trial report or a complete list of those deciding; it could not establish the identity of some register matches or finish matching all trial leaders to the panel.",
  },
  "bmj-2025-radicular-epidural-injection": {
    published: "The public summaries do not give payment dates or reporting periods for everyone on the panel.",
    checked: "AskRigor did not obtain a record of participation in this decision or exact form dates, did not cover every person or kind of payment in the register, and could not verify all study roles or the funder’s benefit.",
  },
  "esge-2025-colonoscopy-polyp-detection": {
    published: "The list names all 23 panel members but does not say who led the group or which 19 voted. The report names fees without their dates or reporting years and does not identify the funder of the statement.",
    checked: "AskRigor could not find individual forms or a dated copy of the form used at recruitment; it could not identify a US physician to match against the US payment register or verify every role in the studies used directly.",
  },
  "nice-falls-risk-prediction-2025": niceLimits,
  "nice-pneumonia-early-discharge-2025": niceLimits,
  "uspstf-intimate-partner-violence-screening-2025": usLimits,
  "uspstf-osteoporosis-age-65-2025": usLimits,
  "who-meningitis-gram-stain-2025": {
    published: "The list of interests gives years for company work, but not exact dates, signatures or enough information to establish its relevance to this test.",
    checked: "AskRigor could not open the PDF in WHO’s IRIS library; it read a free copy and the list of interests on NCBI Bookshelf. It could not obtain individual forms or ballots, check all payment and study links, or find a statement showing the funder’s powers.",
  },
  "who-sickle-cell-transfusion-2025": {
    published: "The interests summary omits payers or dates for some fees; the named membership list does not say who attended each decision.",
    checked: "AskRigor could not find individual signed forms or open WHO’s separate evidence-to-decision explanation, match the non-US trial leader to a payment record, or verify every other investigator’s links to the panel.",
  },
};
