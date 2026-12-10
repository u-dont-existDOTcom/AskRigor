// Measurement entry point for owner answer 485b. Importing it creates no client and starts no review.
// Pass a SectionCall to runSectionedReview to receive each production prompt, schema and input packet.
export { cutReviewParts, type ReviewPart } from "../apps/research-mcp/src/review-sections.js";
export {
  RESEARCH_REVIEWER_RUBRIC, RESEARCH_REVIEWER_OUTPUT_SCHEMA,
  type ResearchReviewerSource,
} from "../apps/research-mcp/src/research-reviewer.js";
export {
  PART_ADDENDUM, CROSS_PASS_PROMPT, CROSS_SCHEMA, PRESENCE_PROMPT, PRESENCE_SCHEMA,
  hasPresenceQuote, orderedReviewGaps, runSectionedReview, type SectionCall,
} from "../apps/research-mcp/src/sectioned-review.js";
