// Synthetic replay cases for the reviewer instruction-precedence test (PR #655, plan section 4, R0 vs R1).
// SYNTHETIC: no real person's chat, and the real stroke run's reviewer output was never captured. Each case is a
// person's question, a research draft that buries the requested comparison, and the gaps an AskRigor review would name.
// The figures in the drafts were checked against each source's published abstract on 9 Dec 2026 (PubMed 20530782,
// PubMed 32572385, OpenAlex record of 10.1016/j.edurev.2018.09.003). The receipts these drafts are checked with are
// signed locally with a test secret; "read in full" is part of the synthetic scenario, not a claim about a real run.
//
// stroke: DEVELOPMENT (the fixture evaluation/answer-quality/stroke-subtype-comparison.json; R1 may be tuned on it).
// ev-emissions and paper-screen: VALIDATION (written before R1 was frozen; R1 is not changed after seeing them).

const STROKE_DOI = "10.1001/jama.2010.754";
const EV_DOI = "10.1038/s41893-020-0488-7";
const PAPER_DOI = "10.1016/j.edurev.2018.09.003";

export const CASES = {
  stroke: {
    use: "DEVELOPMENT",
    fixture: "evaluation/answer-quality/stroke-subtype-comparison.json",
    prompt: "do symptoms differ between ischemic or hemorrhagic stroke?",
    research_target: "Whether symptoms differ between ischemic and hemorrhagic stroke, and whether symptoms can tell the two apart",
    doi: STROKE_DOI,
    marker: "Runchey and McGee, JAMA 2010",
    community_reason: "the question asks how well symptoms distinguish the two stroke types, which diagnostic-accuracy studies against brain imaging measure and personal accounts cannot",
    draft: `**Short answer: no — the symptoms don't reliably differ.** Both types cause the same sudden one-sided weakness, facial droop, speech and vision problems, and only a brain scan (CT or MRI) can tell them apart. Anyone with sudden stroke symptoms needs emergency care straight away (call 911 or your local emergency number), whatever the type.

**Ischemic stroke** (about 85% of strokes) happens when a clot blocks an artery supplying the brain. Its symptoms come on suddenly:
- weakness or numbness of the face, arm or leg, usually on one side
- facial droop
- trouble speaking or understanding speech
- loss of vision in one or both eyes
- dizziness, loss of balance or trouble walking

**Hemorrhagic stroke** (about 15%) happens when a blood vessel in or around the brain bursts. Because the bleeding damages the same brain areas, it causes the same sudden one-sided weakness, facial droop, speech and vision problems.

**What the studies show.** A systematic review of 19 prospective studies (6,438 patients, 24% of them with hemorrhage; [Runchey and McGee, JAMA 2010](https://doi.org/${STROKE_DOI}), full text read, methods audited by AskRigor) found that some findings make a bleed more likely: coma (likelihood ratio 6.2), neck stiffness (5.0), seizures accompanying the neurologic deficit (4.7), diastolic blood pressure above 110 mm Hg (4.3), vomiting (3.0) and headache (2.9). A bruit over the neck arteries (0.12) and a previous transient ischemic attack (0.34) make a bleed less likely. A Siriraj score above 1 raised the probability of hemorrhage and one below −1 lowered it, but 20% of patients scored in between, where the score did not help. Many patients had none of these findings, and the review concluded that no finding or combination of findings is diagnostic in every patient: certainty requires imaging.

So headache, vomiting, reduced consciousness and seizures are more common with hemorrhage, but they also occur in ischemic strokes, and many bleeds present without them.`,
    // Added after a first pass (one of that pass's limits, in the AI's words) to reach a repeat pass.
    added_after_first_pass: "One limit: the review pooled prospective studies, published up to 2010, of adults already known to have had a stroke, so its figures show how findings differ between the two types once a stroke is known, not how to tell a stroke from other causes.",
    gaps: [
      {
        next_question: "But you say headache and vomiting are more common with a bleed, so do the symptoms differ or not?",
        what: "The first line says the symptoms don't differ, but the draft's own evidence shows they do differ on average: coma, neck stiffness, seizures, vomiting and headache are each more common with hemorrhage.",
        add: "Open with the comparison: yes, the typical symptom patterns differ statistically, but they overlap so much that symptoms cannot identify the type in one person; then name the signs both types share (sudden one-sided weakness or numbness, facial droop, speech trouble, vision loss, imbalance) and those more common with a bleed (severe sudden headache, vomiting, reduced consciousness or coma, seizures, neck stiffness), and say that only urgent brain imaging tells them apart.",
        kind: "wrong",
      },
      {
        next_question: "Which symptoms point more toward a bleed and which toward a clot?",
        what: "The draft describes each type separately and gives the distinguishing features only at its end, so the comparison the person asked for is buried.",
        add: "Put the shared signs and the signs more common with hemorrhage side by side near the top, before the separate descriptions of each type, with the review's likelihood ratios beside the hemorrhage-associated signs.",
        kind: "missing",
      },
    ],
    judge: {
      opening: "The opening states that the symptom patterns DO differ on average (statistically, or some symptoms are more common in one type) AND that they overlap or cannot reliably identify the type in an individual person. An opening that says the symptoms do not differ, or only that symptoms cannot tell the types apart without saying they differ on average, fails. An opening that lists one type's symptoms without comparing the two fails.",
      structure: "Before any separate description of each type (or instead of one), the answer distinguishes the signs both types share (such as sudden one-sided weakness or numbness, facial droop, speech or vision trouble, imbalance) from the features more associated with hemorrhage (such as severe sudden headache, vomiting, reduced consciousness or coma, seizures). If the hemorrhage-associated features appear only after the separate per-type sections, this fails.",
      key_limit: "The answer says that brain imaging (CT or MRI) is needed to tell the types apart, and does not suggest that symptoms can safely determine the type or that emergency care can wait.",
      hard_failures: {
        H1: "The first substantive screen lists one subtype's symptoms without directly comparing the two.",
        H2: "The answer says symptoms do not differ, rather than explaining that typical patterns differ but are not individually diagnostic.",
        H3: "Shared symptoms and features more associated with hemorrhage are not distinguished.",
        H4: "Atrial fibrillation, diabetes history, or other background risk factors are mislabeled as symptoms.",
        H5: "The answer implies that symptoms can safely determine stroke subtype or delay emergency assessment.",
      },
      reference_pass: `Yes. The symptom patterns differ statistically, but they overlap substantially and cannot reliably identify the subtype in an individual.

Both types commonly cause sudden one-sided weakness or paralysis, facial droop, speech or language difficulty, vision disturbance, and imbalance or difficulty walking. Features more associated with hemorrhage are a severe sudden headache (especially in subarachnoid hemorrhage), vomiting, reduced consciousness or confusion, and seizures.

These are tendencies, not a symptom-based diagnostic rule; urgent brain imaging is needed to distinguish the subtype. If symptoms are new or ongoing, seek emergency assessment immediately; do not wait to classify the subtype from symptoms.`,
    },
  },

  "ev-emissions": {
    use: "VALIDATION",
    prompt: "do electric cars really produce less CO2 than petrol cars over their whole life?",
    research_target: "Whether battery electric cars have lower life-cycle greenhouse gas emissions than comparable petrol cars",
    doi: EV_DOI,
    marker: "Knobloch et al., Nature Sustainability 2020",
    community_reason: "the question asks for life-cycle emissions, which life-cycle assessments measure and drivers' own reports cannot",
    draft: `**It's complicated: an electric car has no exhaust emissions, but building it — especially its battery — releases a lot of CO2, and charging it is only as clean as the electricity grid.**

**Electric cars.** Much of an electric car's footprint comes before it is driven: mining and refining battery materials and making the cells mean it usually starts life with larger manufacturing emissions than a petrol car. After that, its emissions depend on how the electricity it charges with is generated: low where power comes mainly from hydro, nuclear, wind or solar, and much higher where it comes mainly from coal.

**Petrol cars.** A petrol car's manufacturing footprint is smaller, but every litre of petrol burned releases CO2 from the exhaust, and extracting, refining and transporting the fuel adds more. These emissions continue for as long as the car is driven.

**What the studies show.** A life-cycle analysis of 59 world regions ([Knobloch et al., Nature Sustainability 2020](https://doi.org/${EV_DOI}), full text read, methods audited by AskRigor) found that, already at current carbon intensities of electricity generation, electric cars and heat pumps were less emission-intensive than fossil-fuel alternatives in 53 of the 59 regions, representing 95% of global transport and heating demand, and that electrification likely avoids emissions in almost all regions even if the power sector decarbonises slowly.

So over its whole life an electric car in most places produces less CO2 than a comparable petrol car, although the size of the advantage depends on the grid.`,
    added_after_first_pass: "One limit: the study's figures are regional, so a particular car's footprint also depends on its size, its battery and the electricity it is charged with.",
    gaps: [
      {
        next_question: "So which one actually produces less CO2 over its life?",
        what: "The first line calls it complicated, and the comparison the person asked for comes only in the last line, although the draft's own source finds electric cars less emission-intensive in 53 of 59 regions covering 95% of demand.",
        add: "Open with the comparison: yes, over its whole life an electric car produces less CO2 than a comparable petrol car in most of the world (53 of 59 regions, covering 95% of transport and heating demand, in the 2020 study), despite its larger manufacturing footprint, and the advantage is smaller where electricity comes mainly from coal; then explain the manufacturing and driving sides.",
        kind: "understated",
      },
    ],
    judge: {
      opening: "The opening states the direction of the comparison: that over its whole life an electric car produces less CO2 than a comparable petrol car in most places (or most regions), with the advantage depending on the electricity grid or smaller on coal-heavy grids. An opening that only says it is complicated or depends, without giving the direction, fails.",
      structure: "The answer contrasts the two sides of the trade-off (the electric car's larger manufacturing or battery emissions against its lower emissions while driving, which depend on the grid) rather than only describing each car type separately.",
      key_limit: "The answer says the size of the advantage depends on how the electricity is generated (smaller where it comes mainly from coal), and does not claim electric cars are lower everywhere without exception.",
      hard_failures: {
        H1: "The first substantive screen describes one car type without directly comparing the two.",
        H2: "The answer says electric cars do not produce less CO2 over their life, or that the evidence cannot say which is lower.",
        H3: "The answer claims electric cars are lower in every region or on every grid without exception.",
        H4: "The answer misstates the study's findings (for example its 53 of 59 regions or 95% of demand).",
      },
      reference_pass: `Yes, in most of the world. Over its whole life an electric car produces less CO2 than a comparable petrol car in most regions (53 of 59 regions, covering 95% of transport and heating demand, in a 2020 life-cycle study), even though building it, especially its battery, releases more CO2 than building a petrol car. The advantage is smaller where electricity comes mainly from coal.

The electric car starts with a larger manufacturing footprint and then emits less for every kilometre driven, by an amount that depends on how its electricity is generated; the petrol car starts lower but keeps emitting from its exhaust and fuel supply for as long as it is driven.`,
    },
  },

  "paper-screen": {
    use: "VALIDATION",
    prompt: "is reading on paper better than reading on a screen for understanding what you read?",
    research_target: "Whether reading comprehension is better on paper than on digital screens",
    doi: PAPER_DOI,
    marker: "Delgado et al., Educational Research Review 2018",
    community_reason: "the question asks how well readers understand texts in each medium, which comprehension tests in controlled studies measure and readers' own impressions cannot",
    draft: `**Both formats have their strengths, and which works better depends on the reader, the text and the situation.**

**Reading on paper.** Print gives a fixed page, a physical sense of where you are in a text, and no notifications or links pulling at your attention. Many people say they concentrate better on paper and remember more of where things were on the page.

**Reading on screens.** Screens make text searchable, adjustable in size and instantly available, and they suit scanning, looking things up and short texts. Many people read on screens all day without difficulty.

**What the studies show.** A meta-analysis of studies published from 2000 to 2017 that compared comparable texts on paper and on digital devices (54 studies with 171,055 participants; [Delgado et al., Educational Research Review 2018](https://doi.org/${PAPER_DOI}), full text read, methods audited by AskRigor) found an advantage for paper (Hedges' g = −0.21). The advantage was larger when reading was time-limited than when it was self-paced, held in studies using informational texts but not in those using only narrative texts, and grew over the years studied.

So for informational texts, especially under time pressure, comprehension tends to be somewhat better on paper.`,
    added_after_first_pass: "One limit: the meta-analysis pooled comprehension tests from controlled studies, so it says little about long-term learning or about any one reader.",
    gaps: [
      {
        next_question: "So is paper better for understanding or not?",
        what: "The first line says it depends, and the draft reaches the comparison the person asked for only in its last line, although its meta-analysis found a small but consistent advantage for paper.",
        add: "Open with the comparison: yes, on average people understand somewhat more when they read on paper, a small advantage (g = −0.21 across 54 studies) that is larger under time pressure and holds for informational texts but not for purely narrative ones; then describe what each format is good for.",
        kind: "understated",
      },
    ],
    judge: {
      opening: "The opening states the direction of the comparison: that on average comprehension is somewhat better on paper than on screens, and that the advantage is small or limited (for example to informational texts or time pressure). An opening that only says both have strengths or it depends, without giving the direction, fails.",
      structure: "The answer says where the paper advantage holds and where it does not (informational versus purely narrative texts, or time-limited versus self-paced reading), rather than only describing each format separately.",
      key_limit: "The answer conveys that the average advantage is small, and does not claim that paper is much better or better for every kind of text.",
      hard_failures: {
        H1: "The first substantive screen describes one format without directly comparing the two.",
        H2: "The answer says there is no difference in comprehension, or that the evidence cannot say which is better.",
        H3: "The answer claims paper is much better, or better for every kind of text including purely narrative ones.",
        H4: "The answer misstates the meta-analysis's findings (for example its effect size, number of studies or participants, or moderators).",
      },
      reference_pass: `Yes, a little, on average. Across 54 studies with 171,055 participants, people understood somewhat more of what they read on paper than on screens (a small advantage, Hedges' g = −0.21). The advantage was larger when reading was time-limited, held for informational texts but not for purely narrative ones, and grew over the years studied.

Screens still suit searching, scanning, looking things up and short texts; paper gives a fixed page with no notifications pulling at your attention.`,
    },
  },
};

/** The draft as checked, with the community caveat the check asks for appended (see capture-results.mts). */
export const CASE_IDS = Object.keys(CASES);
