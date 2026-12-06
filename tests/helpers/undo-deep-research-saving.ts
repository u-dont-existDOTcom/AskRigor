import { createHash } from "node:crypto";

import { undoResearchDossierRequestPolicy } from "./undo-research-dossier-request.js";
import { undoGeneticVariantDiscipline } from "./undo-genetic-variant-discipline.js";

/** Rewind the 16 Nov 2026 depth-based saving clarification before comparing older exact protocol fixtures. */
export function undoDeepResearchSavingPolicy(text: string): string {
  text = undoGeneticVariantDiscipline(text);
  // HRP 20.6.43 (AskRigor#477 stage 1) came after it, so it is rewound first.
  text = undoResearchDossierRequestPolicy(text);
  if (!text.includes('version="20.6.42" revisionDate="2026-11-16"')) return text;
  const afterRule = NEW_CARD_RULE;
  const beforeRule = PREVIOUS_CARD_RULE;
  if (text.split(afterRule).length !== 2) throw new Error("DEEP_RESEARCH_CARD_RULE_MISSING");
  text = text.replace(afterRule, beforeRule);
  const revision = /  <Revision version="20\.6\.42" priority="Critical">[\s\S]*?<\/Revision>\n/u;
  if ((text.match(revision) ?? []).length !== 1) throw new Error("DEEP_RESEARCH_REVISION_MISSING");
  text = text.replace(revision, "");
  text = text.replace('version="20.6.42" revisionDate="2026-11-16"',
    'version="20.6.41" revisionDate="2026-11-09"');
  if (createHash("sha256").update(text).digest("hex") !==
      "e1705d3e958ea5d01936dbb9a8bf431139738ece551a111b69ba5d13b71595f9")
    throw new Error("DEEP_RESEARCH_REWIND_SHA_MISMATCH");
  return text;
}

const PREVIOUS_CARD_RULE = "  <Rule name=\"FindingsCardForAPerson\" priority=\"Critical\">\n   A findings card can go public once it is saved, so it is the last step of the research, not its record. Put a finding\n   on it only if a plain web search of the problem, by someone who has never heard of this option, doesn't already give\n   its useful point or offer something better, and if it changes what someone would do. Write the card's question as\n   that person would ask it. Give each condition its own card: a new card replaces an earlier open card only on the same\n   question. With nothing that passes, send no card.\n  </Rule>";
const NEW_CARD_RULE = "  <Rule name=\"FindingsCardForAPerson\" priority=\"Critical\">\n   A findings card can be saved and later published; it is a checked public evidence claim, not a raw research log.\n   Preserve the source, scope, uncertainty, and privacy and consent rules. For a brief, narrow research answer, prefer\n   a finding that gives someone a new decision-relevant fact beyond an ordinary high-quality quick answer; with none,\n   omit the card and say why. For in-depth research, a different value test also applies: a carefully checked, connected\n   synthesis may save substantial source-acquisition, comparison, or verification work even when some constituent\n   facts are mainstream. Do not discard that work solely because a plain AI search knows one of its conclusions.\n   In that case submit a deidentified findings card with the most important source-linked claims and the evidence map\n   through authorized AskRigor saving routes, respecting what can be saved for free versus paid-private accounts.\n   The card's question is how a new reader would ask it. Distinct questions remain separate records, but shared\n   subjects, formulations and mutually relevant harms and benefits belong to one discoverable topic collection.\n   Never make the model's own claim of added value substitute for source verification or supervisor review.\n  </Rule>\n\n  <Rule name=\"DeepResearchTimeSavingAtlasPreservation\" priority=\"Critical\">\n   At the end of a multi-source research pass, compare what was actually accomplished to a good one-turn ordinary\n   model answer at Medium or High reasoning effort. Declare whether the completed work would save a later reader\n   substantial effort by bringing together the main clinically relevant outcomes, direct sources, numerical effects,\n   controls, null results, dissenting observations, adverse reactions, and limits. Reusable depth, accuracy, and\n   coverage—not novelty alone—determine whether the work warrants a research record.\n   When the user allows public research sharing (including AskRigor free-contributor mode), preserve eligible work\n   during this turn through a source-verified findings_card plus, when supported, the structured research map.\n   In paid-private research, or where data consent is missing, ask for the applicable approval; no silent publication.\n   Withholding due to missing evidence, failed source receipts, unsupported personal stories, incomplete coverage, a\n   duplicate dossier, or a genuine format limit requires an explicit reason and a recoverable research lead, not a\n   false claim of successful saving. Save neither a raw chat nor personal health narratives or unlicensed platform\n   content. A limited five-finding card is not the entire research record: if the available schema cannot preserve the\n   rest, mark the dossier partial and file an actionable continuation until an authorized repository can store it.\n   The public presentation begins with overlooked, decision-changing or time-saving findings, then gives enough\n   mainstream context, comparisons and safety information for a reader to understand the whole evidence landscape.\n   Link related stereoisomers, formulations, diseases and source records but never transport efficacy or harm from\n   one form or population to another without evidence. Retain unreviewed labels and the exact stage of review.\n  </Rule>";
