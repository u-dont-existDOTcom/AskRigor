import { SIZEINCONTEXTOFALTERNATIVES, NAMEDSELLERRECORDCHECK } from "./context-and-seller-rules.js";

export const CONTEXT_AND_SELLER_SECTION = "context_and_seller_trial";
export const CONTEXT_AND_SELLER_REMINDER =
  'Before choosing research or giving health-product advice, load the additional context and named-seller instructions ' +
  'with load_protocol (protocol "hrp", section "context_and_seller_trial"). They apply by meaning, in any language; ' +
  'they do not turn a plain lookup into research or delay urgent care.';

export const CONTEXT_SEARCH_TASK =
  "Once research goes ahead, make one context search for a source comparing the main causes or options on a common measure. " +
  "If none turns up, record none found and move on. Reuse the result when replanning; this is not an additional search " +
  "after each menu or a reason to delay urgent action.";

export const CONTEXT_AND_SELLER_GUIDANCE =
  "Additional account-scoped trial instructions; these are not canonical HRP bytes and give no claim of having read HRP.\n" +
  SIZEINCONTEXTOFALTERNATIVES + "\n" + NAMEDSELLERRECORDCHECK +
  "\nFor the context rule, make one dedicated search for a source with the main comparisons on a common measure; " +
  "reuse what you found on replanning. If no comparison turns up, record none found and move on. Do not stop " +
  "other required research. With plan_research, give later_inputs.context_applies as true or false beside researchMenu, " +
  "including when you made or were handed the plan. Do not make a chart from incomparable figures. For the seller rule, use your own " +
  "available search and source-reading tools. AskRigor does not search regulator records for you; if access is " +
  "missing, say what was not checked. Neither instruction adds a blocking final check.";
