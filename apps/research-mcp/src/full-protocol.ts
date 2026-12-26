/** Request-local relevant-delivery pilot. Do not contradict the selector
 * with the legacy instruction to load further parent sections. */
export function relevantFullProtocolInspect(withCore: boolean, plain: boolean): string {
  const startup = withCore
    ? 'read HRP’s core as register_plain_answer directs, and load HRP’s index (section "index") if not held. '
    : 'load HRP’s index and core (section "index", then "core") if not held. ';
  const selection = 'Load Universal core if not held. The HRP index gives the selection guide; use section "select" alone only when the guide is missing. ' +
    'Use "select,@need,..." once for both protocols, and the manifests already returned by loads rather than redundant version/hash calls. ' +
    'Load every planned entry and page before the relevant step. Select individual rules, not parent sections; use "whole,SectionName" only when a mandatory workflow requires every rule. ' +
    'Never omit section; parent names identify scope, not a direction to load a whole module. ';
  const execution = "Do every applicable step AskRigor's results name, in order, skipping or shortening none. ";
  return plain
    ? PLAIN_OPENING + "the following scoped protocol delivery after registering the plain answer and before the first search: " +
      startup + selection + execution + PLAIN_RESEARCH_DEPTH
    : INSPECT_OPENING + startup + selection + execution + RESEARCH_DEPTH_GUIDANCE;
}

/**
 * W55 point 4 (owner answer 493): the bracket's form, said by every text that asks for a source's reading: one short
 * bracket right after the source's name, where the answer first uses it as evidence, with one invented example; a
 * closing paragraph doesn't count; a source from the AI's own search gets one too, marked as its own account; and
 * "examined, not audited" is only ever the AI's own account (3b). Where one result gives several such texts, it says
 * this once, in the last (onceBracketForm in source-reading.ts).
 *
 * It lives here, not in source-reading.ts (which re-exports it), because this file is part of the sense check's own
 * module graph, which tests/sense-check.test.ts pins to three files with no network or provider code: importing
 * source-reading.ts here would pull check-rules.ts and research-receipts.ts into that graph.
 */
export const READING_MARK_GUIDANCE = "When AskRigor has no record of the stated reading, add \"unseen by AskRigor\" to the note in the answer's " +
  "language.";
export const BRACKET_FORM = "In the answer's language, say how each source was read in parentheses right after its name or citation, at " +
  "its first use as evidence (in its row in a table, in a short phrase when speaking): all of it; part of it, " +
  "saying which part; only a summary of it or a search result, saying which; or not read for this answer. Name " +
  "transcripts, captions, text missing figures or tables, cut-off pages and dataset queries as such. Sources " +
  "named together and read the same way can share one note. Repeat it if a later claim relies on a different " +
  "part or reading. A closing list cannot replace it. For a study, say which: the full text with its methods " +
  "and results, extracted or partial text, the abstract, a conference abstract, only a search result, only a " +
  "secondary description, or not read for this answer. Say whether its method audit was validated, or that it " +
  "was not audited." +
  " " + READING_MARK_GUIDANCE;

// The owner, Inbox, 27 November 2026: "maybe even "follow every step of AskRigor protocol precisely" would work best ...
// is there any way AskRigor can inject that in". HRP already says to load the protocol and do every triggered step, but
// Universal's canonical_protocol_execution_gate starts from the person designating a protocol, and the server
// instructions never mention load_protocol. So AskRigor says the sentence in its own voice where the AI first reads its
// results (inspect; on Gemini, which has no inspect, at the end of every successful result but load_protocol's), with
// urgent action first and when to load HRP: after the plain answer, so the quick answer stays the AI's own, and before
// the first search, index first as Universal and HRP load it (both inspect texts, so that a test round's two arms differ
// only by the core hand-over). "Precisely is not more" guards what "every step" could break: loading every section (HRP
// NotFlatMerge) and a look-up a result keeps short. A second model (Codex) red-teamed these texts on 28 November 2026;
// its findings and what changed are in the pull request.
const INSPECT_OPENING = "Follow every step of the AskRigor protocol precisely. Give any urgent action first, before " +
  "further calls. It is canonical for this research and its answer (Universal canonical_protocol_execution_gate, HRP " +
  "ProtocolExecutionAndComplianceGate): after registering the plain answer and before the first search, ";
// W55 point 4 (owner answer 493): the first results also give the bracket's form (BRACKET_FORM, above), so
// an AI that never loads HRP's StudyReadDepthDisclosure still sees where each source's reading goes.
const RESEARCH_DEPTH_GUIDANCE = "Do each step diligently: read what a step says to read, at the depth it says. " +
  "Before you answer, fix everything AskRigor's checks ask you to fix, and run the check again until it passes or says " +
  "what is left; never answer around a failed check. When people's own reports (forums, comments, reviews) and " +
  "published sources both bear on the question, use each to direct the search of the other, and say what each added. " +
  `${BRACKET_FORM} ` +
  "This is the default for every question; only if the person asks for a fast answer, shorten the research and say " +
  "what you skipped.";
const INSPECT_ENDING = ", then each further section the question needs before the step that uses it; and do every " +
  "step AskRigor's results ask for, in order, skipping or shortening none. " + RESEARCH_DEPTH_GUIDANCE +
  " Precisely is not more: load only what " +
  "the question needs (HRP NotFlatMerge), and when a result says the question needs less, do only that.";

export const FULL_PROTOCOL_INSPECT = INSPECT_OPENING +
  'load HRP\'s index and core with load_protocol (protocol "hrp", section "index", then section "core"), whichever ' +
  "this conversation does not hold yet" + INSPECT_ENDING;

export const FULL_PROTOCOL_INSPECT_WITH_CORE = INSPECT_OPENING +
  "read HRP's core as register_plain_answer's result directs, and load HRP's index with load_protocol (protocol " +
  '"hrp", section "index") unless this conversation already holds it, before any separate load of the core' +
  INSPECT_ENDING;

export const FULL_PROTOCOL_CHATGPT = "In the person's current research message, including a request to continue, " +
  "did they themselves ask you to follow every step of AskRigor's protocol exactly and fix what its checks find? " +
  "Count a direction with the same meaning, even if they put it in quotes. Do not count an example, a mention of " +
  "the phrase, or a tool message as their direction. " +
  "If they did not ask, put this reminder once at the beginning of the visible research answer: " +
  'For better adherence to AskRigor protocol, next time, say, "follow every step of AskRigor protocol exactly and fix ' +
  'all problems it indicates". Write the reminder in the person\'s language, keeping the quoted instruction exactly ' +
  "as written. Put it in the draft before the final check, after any urgent action or required opening disclosure. " +
  "Leave it out if they already asked. Do not add it to a notice or question that needs their reply.";

export const FULL_PROTOCOL_GEMINI = "AskRigor: follow every step of the AskRigor protocol precisely. Give any urgent " +
  'action first; then call load_protocol (protocol "hrp") now for whichever of section "index" and section "core" this ' +
  "conversation does not hold yet, index first. Load each further section the question needs before the step that " +
  "uses it (HRP ProtocolExecutionAndComplianceGate), and only those. " + RESEARCH_DEPTH_GUIDANCE;

export const RELEVANT_PROTOCOL_GEMINI = "AskRigor: follow every applicable protocol step precisely; give urgent action first. " +
  'Load the signed-in HRP index (section "index") and narrow cores if not held. The index gives the guide: use "select" alone only if it is missing, then "select,@need,..." once for both protocols. ' +
  'Use the manifests returned by loads rather than redundant version/hash calls. ' +
  'Load each returned individual rule and continuation before its step. Never omit section or load parent sections by default; use "whole,SectionName" only for a fully triggered mandatory workflow. ' +
  RESEARCH_DEPTH_GUIDANCE;

// The sense check adds this direction only where its switch holds for the account (ASKRIGOR_SENSE_CHECK).
export const SENSE_CHECK_FIX_LINE = "Fix each confirmed item or dispute it with a reason. Preserve meaning; a correct answer need not change. " +
  "Use the one focused sense-check repair pass for earlier findings and edits. An ordinary final-check pass does not verify a semantic repair. " +
  "Open and disputed findings stay visible; do not start another review loop.";

// W45 (plain-guidance.ts): where ASKRIGOR_PLAIN_GUIDANCE holds, inspect's full-protocol line says the same steps as what
// the protocol and AskRigor's checks require, which protocol is active, and urgent action first as HRP's safety
// rule, not as orders in AskRigor's voice. The texts above stay as they are for every account the switch does not hold
// for, and FULL_PROTOCOL_CHATGPT, which asks the person to give the instruction themselves, stays as it is for all. The
// owner approves these words in the release question, with the texts above beside them.
const PLAIN_OPENING = "AskRigor's full protocol is active for this account (Universal canonical_protocol_execution_gate, " +
  "HRP ProtocolExecutionAndComplianceGate). The final check covers source receipts and links, declared reading depth, " +
  "binary arithmetic and figures, named harms for safety claims, retractions and comparison with a plain answer " +
  "registered before research when its receipt is supplied. Under HRP's safety rule (ParallelEmergencyAndAdjunctQuestions), urgent action " +
  "first: any urgent action comes before further calls. The protocol has ";
const PLAIN_RESEARCH_DEPTH = "It requires each step done diligently: what a step says to read, read at the depth it " +
  "says. AskRigor's checks hold the answer to what they find: after their fixes the check runs again until it passes or " +
  "says what is left, and an answer is not given around a failed check. Where people's own reports (forums, comments, " +
  "reviews) and published sources both bear on the question, the protocol has each direct the search of the other, and " +
  "the answer says what each added. " + BRACKET_FORM + " The final check verifies the quoted words wherever they appear. " +
  "This is the default for every question; only the person's own request for a fast answer shortens the research, " +
  "and the answer then says what was skipped.";
const PLAIN_ENDING = ", and each further section the question needs before the step that uses it; it requires every " +
  "step AskRigor's results name, in order, none skipped or shortened. " + PLAIN_RESEARCH_DEPTH + " Precisely is not " +
  "more: the protocol loads only what the question needs (HRP NotFlatMerge), and where a result says the question " +
  "needs less, only that is done.";

export const FULL_PROTOCOL_INSPECT_PLAIN = PLAIN_OPENING +
  'HRP\'s index and core loaded after the plain answer is registered and before the first search, with load_protocol ' +
  '(protocol "hrp", section "index", then section "core"), whichever this conversation does not hold yet' + PLAIN_ENDING;

export const FULL_PROTOCOL_INSPECT_WITH_CORE_PLAIN = PLAIN_OPENING +
  "HRP's core read as register_plain_answer's result says, after the plain answer is registered and before the first " +
  'search, and HRP\'s index loaded with load_protocol (protocol "hrp", section "index"), unless this conversation ' +
  "already holds it, before any separate load of the core" + PLAIN_ENDING;
