/**
 * The review of draft #631 (8 December 2026): every line inside HRP's always-loaded sections lost its leading spaces,
 * because their bytes count against the 40,000-byte core page (docs/design-decisions.md). Words and line breaks are
 * unchanged, so an approved rule's lines in the current file are its earlier lines without their leading spaces.
 */
export function withoutIndentation(text: string): string {
  return text.replace(/^ +/gmu, "");
}
