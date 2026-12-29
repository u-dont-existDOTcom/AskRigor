/** Owner review is not the reviewer's research. Its contents belong to the people being reviewed.
 * Tested against the independent review-scope security metadata of the registered tools.
 */
const OWNER_REVIEW_TOOLS = new Set(["review_research_contribution", "review_evidence_gap_submissions"]);

export function isOwnerReviewTool(tool: string): boolean {
  return OWNER_REVIEW_TOOLS.has(tool);
}
