import type { ShownFinding } from "./page-data.js";

// Source-controlled, explicitly approved public interim research notes, not a caller upload or a checked Atlas finding.
// The content is structured text only; code is displayed for reproduction, never executed.
export type ResearchNoteBlock =
  | { kind: "heading"; heading: string; id: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "table"; head: readonly string[]; rows: readonly (readonly string[])[] }
  | { kind: "code"; language: string; text: string };

export interface CuratedResearchNote {
  slug: string;
  title: string;
  publicationNumber: string;
  atlasNumber: string;
  topicKey: string;
  blocks: readonly ResearchNoteBlock[];
}

const MORTALITY_NOTE: CuratedResearchNote = {
  "slug": "2021-janssen-tts-mortality-coding",
  "title": "Can death-certificate codes measure COVID-19 vaccine deaths? A 2021 Janssen TTS validation check",
  "publicationNumber": "P-1361",
  "atlasNumber": "F-1097",
  "topicKey": "vaccine-death-certificate-coding",
  "blocks": [
    {
      "kind": "paragraph",
      "text": "**Interim research note — 28 December 2026** Computational analysis, literature retrieval and drafting assisted by ChatGPT and AskRigor. Independent human verification pending; not peer reviewed. This is a reproducible exploratory analysis, not an estimate of vaccine mortality risk."
    },
    {
      "kind": "heading",
      "heading": "Executive summary",
      "id": "executive-summary"
    },
    {
      "kind": "paragraph",
      "text": "**Question.** Can multiple-cause death-certificate codes establish the relative mortality risks of COVID-19 and influenza vaccination? An important first step is to test whether independently clinically reviewed vaccine-attributed fatalities appear in the relevant mortality-file queries."
    },
    {
      "kind": "paragraph",
      "text": "**Methods.** We used the 2021 U.S. NCHS public-use mortality file (3,472,120 records) and a clinically reviewed CDC reference cohort of nine fatalities from thrombosis with thrombocytopenia syndrome (TTS) following Janssen vaccination, ages 28–62, confirmed by December 9, 2021. The aggregate analysis counted records containing Y59.0 in any cause field, and records jointly carrying Y59.0 and selected intracranial hemorrhage or cerebral venous thrombosis codes. No individual records were linked to the nine clinical cases."
    },
    {
      "kind": "paragraph",
      "text": "**Results.** Among deaths ages 18–64, 46 records carried Y59.0 anywhere (13 as underlying cause), but none also carried the selected complication codes. At all ages, 195 records carried Y59.0 (66 underlying), of which two met the joint-code criterion. Restricting the analysis to U.S. residents, or using either entity-axis or record-axis Y59.0 mentions, did not change the Y59.0 counts. Rancourt et al.'s reported 198 mentions from CDC WONDER differ from the 195 obtained in this archive; the three-record discrepancy remains unresolved."
    },
    {
      "kind": "paragraph",
      "text": "**Interpretation.** If the nine fatalities are represented in this file in the correct year and age range, none meets this particular joint-code query. But any number from zero to all nine could carry Y59.0 alone; the selected complication codes are not exhaustive. Neither vaccine-code sensitivity alone nor the fraction of the reported 34-fold apparent COVID-to-influenza rate ratio explained by differential coding can be estimated from these results. Y59.0 is not specific to one vaccine product."
    },
    {
      "kind": "paragraph",
      "text": "**Next step.** Obtain aggregate linkage of clinically reviewed COVID-19 and influenza vaccine fatalities to final death certificates, documenting matched, missing and amended records, underlying and contributing codes, and literal vaccine attribution. CDC requests and a FOIA filing are pending. This preliminary AI-assisted analysis has not been independently human-verified or peer reviewed."
    },
    {
      "kind": "paragraph",
      "text": "**Methods and checks:** [Clinical reference cohort](#clinical-reference-cohort) · [Mortality-file analysis](#national-mortality-file-analysis) · [Reconciliation checks](#appendix-a-reconciliation-checks) · [Reproduction script](#appendix-b-reproduction-script) · [Exact aggregate output](#appendix-c-aggregate-output) · [Source references](#sources-and-reproducibility)."
    },
    {
      "kind": "heading",
      "heading": "Question",
      "id": "question"
    },
    {
      "kind": "paragraph",
      "text": "Can a comparison of death certificates carrying vaccine-adverse-effect codes reliably estimate the relative number of deaths caused by COVID-19 and seasonal influenza vaccines? A necessary validation is whether known vaccine-attributed deaths are captured by the same certificate query, in each period and age group."
    },
    {
      "kind": "heading",
      "heading": "Clinical reference cohort",
      "id": "clinical-reference-cohort"
    },
    {
      "kind": "paragraph",
      "text": "The CDC's December 2021 presentation (slides 27–28) describes nine TTS fatalities following Janssen COVID-19 vaccination, confirmed through December 9, 2021. All were aged 28–62; seven had confirmed cerebral venous sinus thrombosis (CVST), and the group had clinical features of severe CVST. The February 25, 2022 CDC update explicitly attributes the nine deaths causally to Janssen vaccination. The earlier clinical series by See and colleagues covers vaccinations through August 2021 and includes eight fatal cases. This series relies on passive reporting followed by clinical adjudication; it is not an ascertainment study of all vaccine deaths. It was CDC-funded. Its clinical data do not provide an individual-level cross-tabulation of final national mortality-file codes. The main and supplementary tables and figures were visually checked separately after a text-extraction limitation; the CDC presentation was examined specifically at slides 27–28, not audited in full. The 16 of 29 CVST cases with intracranial hemorrhage reported in the article's table footnote is a clinical subgroup count, not a fatality count."
    },
    {
      "kind": "heading",
      "heading": "National mortality-file analysis",
      "id": "national-mortality-file-analysis"
    },
    {
      "kind": "paragraph",
      "text": "We analyzed the NCHS public-use 2021 multiple-cause mortality archive, member `VS21MORT.DUSMCPUB_r20230320.txt`. Archive SHA-256: `4666c46c615ef0926908f2f60593cec85faaea962bb1bc3030bbd211fded6550`. The accompanying Python script streams every fixed-width mortality record, using the 2021 record layout. It checks underlying cause, entity-axis and record-axis codes for Y59.0 (viral vaccines causing adverse effects in therapeutic use); age in completed years; and residency status. It also checks co-occurrence with nontraumatic intracranial hemorrhage codes I60–I62 and selected CVST codes I67.6, I63.6 and G08. Each death is counted at most once in each criterion. It separately checks U12.9. No person-level linkage or identification was attempted; only aggregate results are retained. The included script completed successfully against the specified archive and reproduced the aggregate counts below."
    },
    {
      "kind": "table",
      "head": [
        "Group",
        "Records",
        "Y59.0 any field",
        "Y59.0 underlying",
        "Y59.0 & I60–I62",
        "Y59.0 & (I60–I62 or selected CVST codes)",
        "U12.9 any field"
      ],
      "rows": [
        [
          "All occurrences",
          "3,472,120",
          "195",
          "66",
          "2",
          "2",
          "0"
        ],
        [
          "U.S. residents",
          "3,464,231",
          "195",
          "66",
          "2",
          "2",
          "0"
        ],
        [
          "Age 18–64, all occurrences",
          "938,185",
          "46",
          "13",
          "0",
          "0",
          "0"
        ],
        [
          "Age 18–64, U.S. residents",
          "933,785",
          "46",
          "13",
          "0",
          "0",
          "0"
        ]
      ]
    },
    {
      "kind": "paragraph",
      "text": "The original Correlation report (Rancourt et al., 2026) reports 66 underlying-cause records and 198 records with Y59.0 anywhere in its 2021 CDC WONDER tabulation. This independently scanned public-use archive reproduces 66 but yields 195 any-mention records. The three-record discrepancy is unresolved. Restricting to U.S. residents and comparing the entity and record axes produced the same counts; file revision and exact WONDER query scope or implementation still need checking. See Appendix A."
    },
    {
      "kind": "heading",
      "heading": "Interpretation",
      "id": "interpretation"
    },
    {
      "kind": "paragraph",
      "text": "Among the 2021 certificates in the scanned archive, none for ages 18–64 had both Y59.0 and one of the selected intracranial hemorrhage/CVST codes. Since all nine documented fatalities were within this age range and confirmed by December 9, 2021, none can have been captured by this particular joint-code query if the clinical cohort is represented in this archive with correct year and age. This is a bound for the joint search criterion (0/9, conditional on the record coverage and correct code definitions), not an observed matched sensitivity and not proof that any of the nine lacked Y59.0 itself. At all ages there were two joint-code records, giving a looser conditional maximum of 2/9. There are 46 Y59.0 mentions among ages 18–64, so the aggregate data alone allow anywhere from zero to all nine clinical fatalities to carry Y59.0. Some could have vaccine attribution but a different clinical code; others may have the clinical condition recorded without vaccine attribution. These possibilities cannot be distinguished without linkage. The selected condition codes are not an exhaustive TTS definition. The absence of U12.9 in this archive does not itself establish whether clinicians documented vaccination in certificate text."
    },
    {
      "kind": "paragraph",
      "text": "The finding therefore identifies a specific limitation of a joint-code approach and a practical opportunity for validation. It is not a measure of the total false-negative rate for COVID-19 vaccine fatalities, and it does not generalize from the Janssen vaccine to mRNA vaccines, other adverse events, or other years. Nor does it establish a rate of adverse events per dose, overall vaccine safety, or vaccine benefits and risks."
    },
    {
      "kind": "heading",
      "heading": "Implications for the reported 34-fold difference",
      "id": "implications-for-the-reported-34-fold-difference"
    },
    {
      "kind": "paragraph",
      "text": "Treat 34 as the reported apparent certificate-code rate ratio, not as an independently validated age-adjusted causal risk ratio. If both vaccine groups have comparable denominators and case definitions, negligible false-positive coding, and sensitivities s_COVID and s_flu, then apparent rate ratio = true rate ratio × s_COVID / s_flu. A ratio of 34 could be entirely explained by a 34-fold sensitivity difference, e.g. 68% versus 2%; these are illustrative numbers, not estimates. Differential coding specificity, time period, age, product mix, exposure denominators, and diagnostic or certification practices could also change the comparison. If sensitivities vary by age, they must be estimated within the relevant strata before age standardization. The current analysis does not identify either group's sensitivity to the vaccine-attribution code alone, so it cannot quantify how much of the apparent difference is due to coding."
    },
    {
      "kind": "heading",
      "heading": "Proposed follow-up and status",
      "id": "proposed-follow-up-and-status"
    },
    {
      "kind": "paragraph",
      "text": "Seek aggregate linkage of clinically adjudicated vaccine-related fatalities with final NCHS multiple-cause codes, separately for Janssen TTS, any other adjudicated COVID-19 vaccine fatality, and seasonal influenza vaccine fatalities. A useful table gives the eligible clinical cohort, number successfully linked, dates of death, age group, vaccine product, and counts with a vaccine-adverse-effect code as underlying or contributing cause; specify original certificate text availability, exact ICD codes, and missing/unlinked records. For each cohort, calculate sensitivity among linked cases, with uncertainty, and assess whether missing linkage could bias it. For specificity, an appropriately sampled comparator group of deaths not attributable to the vaccine would be required. CDC data requests and a FOIA submission are outstanding. A preliminary finding should be updated when linked data become available rather than presented as definitive."
    },
    {
      "kind": "heading",
      "heading": "Sources and reproducibility",
      "id": "sources-and-reproducibility"
    },
    {
      "kind": "list",
      "items": [
        "CDC/NCHS, Multiple Cause of Death data, 2021 public-use archive: https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Datasets/DVS/mortality/mort2021us.zip . Record layout: https://www.cdc.gov/nchs/data/dvs/multiple-cause-record-layout-2021.pdf .",
        "See I et al., *Case Series of Thrombosis With Thrombocytopenia Syndrome After COVID-19 Vaccination—United States, December 2020 to August 2021*, Ann Intern Med. 2022;175:513–522. https://doi.org/10.7326/M21-4502 . Full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC8787833/ .",
        "CDC, December 2021 TTS presentation, slides 27–28: https://stacks.cdc.gov/view/cdc/112665/cdc_112665_DS1.pdf .",
        "CDC, *Use of the Janssen (Johnson & Johnson) COVID-19 Vaccine: Updated Interim Recommendations*, MMWR 2022, Table 1 and footnote: https://www.cdc.gov/mmwr/volumes/71/wr/mm7103a4.htm .",
        "CDC, *Selected Adverse Events Reported after COVID-19 Vaccination*, February 25, 2022: https://stacks.cdc.gov/view/cdc/114890/cdc_114890_DS1.pdf .",
        "Rancourt et al., 2026, Correlation report: https://doi.org/10.5281/zenodo.23768386 ."
      ]
    },
    {
      "kind": "paragraph",
      "text": "Run `python3 scan_coding.py mort2021us.zip > coding_counts.json` with Python 3 and Info-ZIP unzip supporting Deflate64. Verify archive SHA-256, code offsets against the NCHS layout, and results against the included JSON. Independently review the clinical references, in particular the actual slides and the paper's table footnotes. No restricted individual-level data are included in this package."
    },
    {
      "kind": "heading",
      "heading": "Appendix A: Reconciliation checks",
      "id": "appendix-a-reconciliation-checks"
    },
    {
      "kind": "paragraph",
      "text": "This review checked the saved output against the report and the field selections against the [official 2021 NCHS record layout](https://www.cdc.gov/nchs/data/dvs/multiple-cause-record-layout-2021.pdf) (PDF pages 2, 4–5, 11–13). It did not re-run the archive or independently verify each record."
    },
    {
      "kind": "table",
      "head": [
        "Check",
        "Saved result"
      ],
      "rows": [
        [
          "All-occurrence versus U.S.-resident record totals",
          "3,472,120 versus 3,464,231; 7,889 fewer resident records"
        ],
        [
          "Resident classification",
          "Resident-status field at position 20, codes 1–3; position 19 instead distinguishes state/county match"
        ],
        [
          "Y59.0 underlying cause",
          "66 all ages, 13 ages 18–64, unchanged with resident restriction"
        ],
        [
          "Entity-axis, record-axis and union Y59.0 counts",
          "Each 195 all ages and 46 ages 18–64, unchanged with resident restriction"
        ],
        [
          "Y59.0 plus selected complications",
          "Two all ages, zero ages 18–64, unchanged with resident restriction"
        ],
        [
          "Comparison with reported 2021 WONDER count",
          "195 archive mentions vs. 198 reported; not explained by this residence restriction or switching between the saved entity and record axes"
        ]
      ]
    },
    {
      "kind": "paragraph",
      "text": "The clinical cohort's age range is supported by the CDC presentation, [slides 27–28](https://stacks.cdc.gov/view/cdc/112665/cdc_112665_DS1.pdf). To reconcile the mention-count difference, preserve the exact WONDER queries and results, date of access, dataset release, code selection and scope; do not attribute the discrepancy to revisions until checked. The saved archive hash and original scanner are below. HHS acknowledged the FOIA filing on December 28, 2026; this was not a response supplying linked records."
    },
    {
      "kind": "heading",
      "heading": "Appendix B: Reproduction script",
      "id": "appendix-b-reproduction-script"
    },
    {
      "kind": "paragraph",
      "text": "Save as `scan_coding.py` and run as described in [Sources and reproducibility](#sources-and-reproducibility)."
    },
    {
      "kind": "code",
      "language": "python",
      "text": "#!/usr/bin/env python3\n\"\"\"Count aggregate 2021 US death certificate mortality codes; no linkage or row-level output.\nRequires Python 3 and Info-ZIP unzip with Deflate64 support.\nUsage: python3 scan_coding.py /path/to/mort2021us.zip\nSource: https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Datasets/DVS/mortality/mort2021us.zip\nLayout: https://www.cdc.gov/nchs/data/dvs/multiple-cause-record-layout-2021.pdf\n\"\"\"\nimport argparse\nimport collections\nimport hashlib\nimport json\nimport subprocess\n\ndef sha256(path):\n    h=hashlib.sha256()\n    with open(path,\"rb\") as f:\n        for block in iter(lambda:f.read(1024*1024),b\"\"): h.update(block)\n    return h.hexdigest()\n\ndef scan(path):\n    groups={g:collections.Counter() for g in (\"all_occurrences\",\"us_residents\",\"age_18_64\",\"us_residents_age_18_64\")}\n    keys=(\"records\",\"any_Y590\",\"underlying_Y590\",\"entity_Y590\",\"record_axis_Y590\",\n          \"any_Y590_and_I60_I61_I62\",\"any_Y590_and_hemorrhage_or_CVST\",\"any_U129\")\n    proc=subprocess.Popen([\"unzip\",\"-p\",path],stdout=subprocess.PIPE)\n    count=0\n    for row in proc.stdout:\n        count+=1\n        if len(row)<443: raise ValueError(\"Short row\")\n        uc=row[145:149].strip()\n        entity={row[n+2:n+6].strip() for n in range(164,304,7)}\n        record={row[n:n+4].strip() for n in range(343,443,5)}\n        codes=entity|record|{uc}\n        adult=(row[69:70]==b\"1\" and 18<=int(row[70:73])<=64)\n        resident=row[19:20] in (b\"1\",b\"2\",b\"3\")\n        selected=[\"all_occurrences\"]+([\"us_residents\"] if resident else [])+([\"age_18_64\"] if adult else [])+([\"us_residents_age_18_64\"] if adult and resident else [])\n        y=b\"Y590\" in codes\n        bleed=any(c[:3] in (b\"I60\",b\"I61\",b\"I62\") for c in codes)\n        cvst=any(c in (b\"I676\",b\"I636\",b\"G08\") for c in codes)\n        for g in selected:\n            values=(True,y,uc==b\"Y590\",b\"Y590\" in entity,b\"Y590\" in record,\n                    y and bleed,y and (bleed or cvst),b\"U129\" in codes)\n            for key,value in zip(keys,values):groups[g][key]+=int(value)\n    if proc.wait()!=0:raise RuntimeError(\"unzip failed\")\n    assert groups[\"all_occurrences\"][\"records\"]==count\n    return {\"archive_sha256\":sha256(path),\"counts\":groups}\n\nif __name__==\"__main__\":\n    p=argparse.ArgumentParser();p.add_argument(\"archive\");a=p.parse_args()\n    print(json.dumps(scan(a.archive),indent=2,sort_keys=True))"
    },
    {
      "kind": "heading",
      "heading": "Appendix C: Aggregate output",
      "id": "appendix-c-aggregate-output"
    },
    {
      "kind": "paragraph",
      "text": "Saved analysis output (`coding_counts.json`)."
    },
    {
      "kind": "code",
      "language": "json",
      "text": "{\n  \"archive_sha256\": \"4666c46c615ef0926908f2f60593cec85faaea962bb1bc3030bbd211fded6550\",\n  \"counts\": {\n    \"age_18_64\": {\n      \"any_U129\": 0,\n      \"any_Y590\": 46,\n      \"any_Y590_and_I60_I61_I62\": 0,\n      \"any_Y590_and_hemorrhage_or_CVST\": 0,\n      \"entity_Y590\": 46,\n      \"record_axis_Y590\": 46,\n      \"records\": 938185,\n      \"underlying_Y590\": 13\n    },\n    \"all_occurrences\": {\n      \"any_U129\": 0,\n      \"any_Y590\": 195,\n      \"any_Y590_and_I60_I61_I62\": 2,\n      \"any_Y590_and_hemorrhage_or_CVST\": 2,\n      \"entity_Y590\": 195,\n      \"record_axis_Y590\": 195,\n      \"records\": 3472120,\n      \"underlying_Y590\": 66\n    },\n    \"us_residents\": {\n      \"any_U129\": 0,\n      \"any_Y590\": 195,\n      \"any_Y590_and_I60_I61_I62\": 2,\n      \"any_Y590_and_hemorrhage_or_CVST\": 2,\n      \"entity_Y590\": 195,\n      \"record_axis_Y590\": 195,\n      \"records\": 3464231,\n      \"underlying_Y590\": 66\n    },\n    \"us_residents_age_18_64\": {\n      \"any_U129\": 0,\n      \"any_Y590\": 46,\n      \"any_Y590_and_I60_I61_I62\": 0,\n      \"any_Y590_and_hemorrhage_or_CVST\": 0,\n      \"entity_Y590\": 46,\n      \"record_axis_Y590\": 46,\n      \"records\": 933785,\n      \"underlying_Y590\": 13\n    }\n  }\n}"
    }
  ]
};

const NOTES: readonly CuratedResearchNote[] = [MORTALITY_NOTE];

export const researchNotePath = (note: CuratedResearchNote): string => `/atlas/research-notes/${note.slug}`;

export function curatedResearchNote(slug: string): CuratedResearchNote | undefined {
  return NOTES.find((note) => note.slug === slug);
}

/** A withdrawn, hidden or replaced parent must not leave a publicly reachable note. */
export function researchNoteForFinding(finding: Pick<ShownFinding, "publicationNumber" | "status" | "topic" | "kept">):
  CuratedResearchNote | undefined {
  return NOTES.find((note) => finding.publicationNumber === note.publicationNumber &&
    finding.status.kind === "checked" &&
    finding.status.atlasNumber === note.atlasNumber && finding.topic?.key === note.topicKey && !finding.kept);
}
