import { PERCENT_SIGNS, withAsciiDigits } from "./publisher-table-numbers.js";

type Role = "count" | "percent" | "number" | "fraction";
const integer = /^(?:0|[1-9]\d*)$/u;
const fraction = /^(?:0|[1-9]\d*)\/(?:0|[1-9]\d*)$/u;
const decimal = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/u;

// Exclude the pipe separating cells in a text table. An equals sign is accepted
// only to the left, for assignments such as n=40.
const operator = /^(?!\|)[\p{Sm}\p{Pd}\p{Cf}*/^·⋅‰‱%٪％／]/u;

function ambiguousLeft(prefix: string): boolean {
  if (/[\p{L}\p{M}_.]$/u.test(prefix)) return true;
  let left = prefix.trimEnd();
  if (left.endsWith("=")) left = left.slice(0, -1).trimEnd();
  const last = left.match(/.$/u)?.[0] ?? "";
  if (operator.test(last) || /\p{N}$/u.test(left) || left.endsWith("^{")) return true;
  // A comma followed by whitespace can separate values in ordinary prose.
  if (left.endsWith(",") && !prefix.endsWith(",")) return false;
  return /[,:.’'٫٬xXeE]$/u.test(left) && /\p{N}$/u.test(left.slice(0, -1).trimEnd());
}

function ambiguousRight(suffix: string, role: Role): boolean {
  if (/^[\p{L}\p{M}_]/u.test(suffix)) return true;
  let right = suffix.trimStart();
  if (/^\^\{[A-Za-z]\}/u.test(right)) right = right.slice(4).trimStart();
  if (PERCENT_SIGNS.has(right.charAt(0))) {
    if (role === "count" || role === "fraction") return true;
    right = right.slice(1).trimStart();
  }
  return (
    operator.test(right) ||
    /^\p{N}/u.test(right) ||
    /^,\p{N}/u.test(right) ||
    /^[:.’'٫٬]\s*\p{N}/u.test(right) ||
    /^[xXeE]\s*[-+−–]?\p{N}/u.test(right)
  );
}

/**
 * Check a reviewer-selected literal at a zero-based UTF-16 offset. The literal
 * excludes any percent sign. This checks adjacent syntax only. The reviewer
 * supplies the unit and the link between observations.
 */
export type StudyLiteralResult =
  | { value: string }
  | { detail: "literal_not_at_position" | "unsupported_numeric_form" | "ambiguous_numeric_form" | "ambiguous_numeric_neighbour" | "unconfirmed_sentence_stop" };

export function verifyStudyLiteral(
  text: string,
  start: number,
  printed: string,
  role: Role,
  decimalPointVerified = false,
  pairedBoundary: { left?: boolean; right?: boolean; meanSpread?: boolean; decimalCommaVerified?: boolean; sentenceStopVerified?: "before" | "after" } = {}
): StudyLiteralResult {
  if (
    !Number.isSafeInteger(start) ||
    start < 0 ||
    !printed.length ||
    printed.length > 32 ||
    !text.startsWith(printed, start)
  )
    return { detail: "literal_not_at_position" };
  // Some signed intervals use an en dash. The same glyph between values
  // is a range separator and must fail the boundary checks.
  let normalized = withAsciiDigits(printed).replace(role === "number" ? /^[−–]/u : /^−/u, "-");
  // A comma before exactly three digits can name a decimal or a group of thousands.
  // Space-grouped prose can also be separate numbers. Never resolve either ambiguity by guessing.
  if (/^[+-]?[1-9]\d{0,2},\d{3}$/u.test(normalized) ||
      /^[+-]?\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+$/u.test(normalized))
    return { detail: "ambiguous_numeric_form" };
  if (/^[+-]?(?:0|[1-9]\d*),\d+$/u.test(normalized) && role !== "count" && role !== "fraction") {
    if (!pairedBoundary.decimalCommaVerified) return { detail: "ambiguous_numeric_form" };
    normalized = normalized.replace(",", ".");
  }
  const grammar = role === "count" ? integer : role === "fraction" ? fraction : decimal;
  if (!grammar.test(normalized)) return { detail: "unsupported_numeric_form" };
  // Preserve main's explicit confirmation for a decimal point, not for a three-digit comma.
  if (!printed.includes(",") && !decimalPointVerified && /^[+-]?[1-9]\d{0,2}\.\d{3}$/u.test(normalized))
    return { detail: "ambiguous_numeric_form" };
  // Fold compatibility punctuation at the boundaries only. Preserve source
  // offsets, signs, mathematical operators and the exact printed literal.
  const punctuation = (s: string) => s.replace(/[．，：﹒﹐﹕․]/gu, (p) => p.normalize("NFKC"));
  const prefix = text.slice(0, start);
  const suffix = text.slice(start + printed.length);
  // A dot and space between two counts can be a sentence stop or a
  // split decimal. The shape alone cannot establish meaning. The reader
  // must confirm which adjacent stop is real; still refuse a possible
  // broken three-digit group and any partial decimal.
  const sentenceAfter = role === "count" ? /^\.\s+(\p{Nd}+)(?=\s+\p{L})/u.exec(suffix) : null;
  const sentenceBefore = role === "count" && /^\s+\p{L}/u.test(suffix) ? /(?<!\p{Nd})(\p{Nd}+)\.\s+$/u.exec(prefix) : null;
  const countBreak = (first: string, second: string) =>
    !(withAsciiDigits(first).length <= 3 && withAsciiDigits(second).length === 3);
  if ((sentenceAfter !== null && pairedBoundary.sentenceStopVerified !== "after") ||
      (sentenceBefore !== null && pairedBoundary.sentenceStopVerified !== "before"))
    return { detail: "unconfirmed_sentence_stop" };
  const afterStop = sentenceAfter !== null && countBreak(normalized, sentenceAfter[1]);
  const beforeStop = sentenceBefore !== null && countBreak(sentenceBefore[1], normalized);
  // Mean ± spread is a complete printed form only for a selected mean, not
  // for the difference, a count or a lone numeric fragment. Check the spread's outer boundary too.
  const spread = pairedBoundary.meanSpread ? /^\s*±\s*((?:\p{Nd}+(?:[.,]\p{Nd}+)?|\.\p{Nd}+))/u.exec(suffix) : null;
  const completeSpread = spread !== null &&
    "value" in verifyStudyLiteral(suffix, spread[0].length - spread[1].length, spread[1], "number",
      decimalPointVerified, { left: true, decimalCommaVerified: pairedBoundary.decimalCommaVerified });
  if (
    (!pairedBoundary.left && !beforeStop && ambiguousLeft(punctuation(prefix))) ||
    (!pairedBoundary.right && !afterStop && !completeSpread && ambiguousRight(punctuation(suffix), role))
  ) {
    return { detail: "ambiguous_numeric_neighbour" };
  }
  const result = normalized.replace(/^([+-]?)\./u, (_, sign: string) => sign + "0.");
  return result.length <= 32 ? { value: result } : { detail: "unsupported_numeric_form" };
}

/** Keep the value-only helper for callers that do not need a refusal reason. */
export function studyLiteral(
  text: string, start: number, printed: string, role: Role, decimalPointVerified = false
): string | undefined {
  const result = verifyStudyLiteral(text, start, printed, role, decimalPointVerified);
  return "value" in result ? result.value : undefined;
}
