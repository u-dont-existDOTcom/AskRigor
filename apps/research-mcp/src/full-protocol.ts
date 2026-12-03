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
const RESEARCH_DEPTH_GUIDANCE = "Do each step diligently: read what a step says to read, at the depth it says. " +
  "Before you answer, fix everything AskRigor's checks ask you to fix, and run the check again until it passes or says " +
  "what is left; never answer around a failed check. When people's own reports (forums, comments, reviews) and " +
  "published sources both bear on the question, use each to direct the search of the other, and say what each added. " +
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

// The owner's sense-check trial adds this direction only where the account has the pilot.
export const SENSE_CHECK_FIX_LINE = "Fix each confirmed item or dispute it with a reason. Preserve meaning; a correct answer need not change. " +
  "Use the one focused sense-check repair pass for earlier findings and edits. An ordinary final-check pass does not verify a semantic repair. " +
  "Open and disputed findings stay visible; do not start another review loop.";

export const SENSE_CHECK_GEMINI_FIX_LINE = "Fix or dispute each confirmed item with a reason. This connector cannot submit a repair check; " +
  "a revised draft is not rechecked. Keep open items visible.";
