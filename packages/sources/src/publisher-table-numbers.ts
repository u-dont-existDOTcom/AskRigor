import { TableWork } from "./publisher-table-work.js";

/**
 * Numbers in table cells, in any script (W48 table facts, point 3.1). Digits of any script are read as their ASCII values
 * (withAsciiDigits, copied from apps/research-mcp/src/unicode-numbers.ts; a test holds both copies equal). The minus sign
 * is "-" or U+2212; percent signs are %, U+066A and U+FF05. Separators are ".", ",", U+066B, U+066C, the middle dot,
 * the apostrophe and the spaces U+0020, U+00A0, U+2009 and U+202F.
 *
 * The table decides the separators: a token in which a separator is followed by anything other than exactly three
 * digits fixes that separator as the decimal mark for the whole table, and every other separator is then a group mark;
 * space-like separators are always group marks. With no deciding token, a token such as 1,234 or 1.234 keeps both
 * readings and is refused (ambiguous_numeric_token). The document's language attribute is not used.
 */

// Build once from this runtime's Unicode decimal-digit runs (as unicode-numbers.ts does).
const decimalDigit = /\p{Nd}/u;
const digitValues = new Map<string, string>();
let runStart = -1;
for (let codePoint = 0; codePoint <= 0x1ffff; codePoint += 1) {
  const character = String.fromCodePoint(codePoint);
  if (decimalDigit.test(character)) {
    if (runStart < 0) runStart = codePoint;
    digitValues.set(character, String((codePoint - runStart) % 10));
  } else {
    runStart = -1;
  }
}

/** Text with each decimal digit, in any script, written as the ASCII digit of the same value (unicode-numbers.ts). */
export function withAsciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (digit) => digitValues.get(digit) ?? digit);
}

export const MINUS_SIGNS = new Set(["-", "−"]);
export const PERCENT_SIGNS = new Set(["%", "٪", "％"]);
const MARK_SEPARATORS = new Set([".", ",", "٫", "٬", "·", "'"]);
const SPACE_SEPARATORS = new Set([" ", " ", " ", " "]);

/** A decimal number kept exactly: (negative ? -1 : 1) * digits / 10^scale. */
export interface ExactDecimal {
  negative: boolean;
  digits: bigint;
  scale: number;
}

export function decimalToNumber(value: ExactDecimal): number {
  const magnitude = Number(value.digits) / 10 ** value.scale;
  return value.negative ? -magnitude : magnitude;
}

export function isWholeDecimal(value: ExactDecimal): boolean {
  return value.scale === 0 && !value.negative;
}

/** A number token found in a text: where it starts and ends, its raw characters and its separators. */
export interface NumberToken {
  /** Code-point offsets of the token in the text. */
  start: number;
  end: number;
  /** The same offsets in UTF-16 code units, for string slicing. */
  startUnit: number;
  endUnit: number;
  raw: string;
  negative: boolean;
  /** Digit runs (ASCII) and the single separator character before each run after the first. */
  runs: string[];
  separators: string[];
}

/** The decimal mark a table's tokens decide, or why they decide none. */
export type DecimalMarkDecision =
  | { kind: "decided"; mark: string }
  | { kind: "undecided" }
  | { kind: "conflicting"; marks: string[] };

/**
 * Number tokens in a text. A run of digits may continue through one separator character into another run of digits; a
 * space-like separator continues it only into exactly three digits. Characters of the text are kept as they are.
 */
export function numberTokens(text: string, work = new TableWork()): NumberToken[] {
  const characters = Array.from(text);
  const units: number[] = [0];
  for (const character of work.items(characters)) units.push(units[units.length - 1]! + character.length);
  const ascii = characters.map(work.visit((character) => digitValues.get(character) ?? character));
  const isDigit = (index: number) => index < ascii.length && /^[0-9]$/u.test(ascii[index]!);
  const tokens: NumberToken[] = [];
  let index = 0;
  while (index < characters.length) {
    work.step();
    if (!isDigit(index)) { index += 1; continue; }
    const start = index;
    const negative = start > 0 && MINUS_SIGNS.has(characters[start - 1]!) &&
      (start < 2 || !isDigit(start - 2));
    const runs: string[] = [];
    const separators: string[] = [];
    let run = "";
    while (isDigit(index)) {
      work.step();
      run += ascii[index];
      index += 1;
    }
    runs.push(run);
    for (;;) {
      work.step();
      const separator = characters[index];
      if (separator === undefined || !(MARK_SEPARATORS.has(separator) || SPACE_SEPARATORS.has(separator))) break;
      let next = index + 1;
      let digits = "";
      while (isDigit(next)) {
        work.step();
        digits += ascii[next];
        next += 1;
      }
      if (digits === "") break;
      if (SPACE_SEPARATORS.has(separator) && digits.length !== 3) break;
      separators.push(separator);
      runs.push(digits);
      index = next;
    }
    const tokenStart = negative ? start - 1 : start;
    tokens.push({ start: tokenStart, end: index, startUnit: units[tokenStart]!, endUnit: units[index]!, raw: characters.slice(tokenStart, index).join(""), negative, runs,
      separators });
  }
  return tokens;
}

/** The separator a token decides as the decimal mark: one followed by a digit run that is not exactly three long. */
export function decidingMark(token: NumberToken, work = new TableWork()): string | undefined {
  for (let index = token.separators.length - 1; index >= 0; index -= 1) {
    work.step();
    const separator = token.separators[index]!;
    if (SPACE_SEPARATORS.has(separator)) continue;
    return token.runs[index + 1]!.length !== 3 ? separator : undefined;
  }
  return undefined;
}

/** The decimal mark decided by every token of a table's texts. */
export function decideDecimalMark(texts: Iterable<string>, work = new TableWork()): DecimalMarkDecision {
  const marks = new Set<string>();
  for (const text of work.items(texts)) {
    for (const token of work.items(numberTokens(text, work))) {
      const mark = decidingMark(token, work);
      if (mark !== undefined) marks.add(mark);
    }
  }
  if (marks.size === 0) return { kind: "undecided" };
  if (marks.size === 1) return { kind: "decided", mark: [...marks][0]! };
  return { kind: "conflicting", marks: [...marks].sort() };
}

/** A token's value under the table's decision, or why it has no single reading. */
export function readToken(token: NumberToken, decision: DecimalMarkDecision, work = new TableWork()):
  { value: ExactDecimal } | { refused: "ambiguous_numeric_token" } {
  const refused = { refused: "ambiguous_numeric_token" as const };
  const markSeparators = token.separators.filter(work.visit((separator) => !SPACE_SEPARATORS.has(separator)));
  if (token.separators.length > 0 && token.runs[0]!.length > 3 &&
      token.separators.some(work.visit((separator) => SPACE_SEPARATORS.has(separator)))) return refused;
  if (markSeparators.length === 0) {
    return { value: { negative: token.negative, digits: BigInt(token.runs.join("")), scale: 0 } };
  }
  if (decision.kind === "conflicting") return refused;
  let decimal: string | undefined;
  if (decision.kind === "decided") {
    decimal = decision.mark;
  } else {
    // With no deciding token, only a token whose separators can be group marks alone has one reading: one separator
    // character, used more than once (a decimal mark appears at most once), each followed by exactly three digits.
    const distinct = new Set(markSeparators);
    if (distinct.size !== 1 || markSeparators.length < 2) return refused;
  }
  let integerDigits = token.runs[0]!;
  let fraction = "";
  let sawDecimal = false;
  let grouped = false;
  for (const [offset, separator] of work.items(token.separators.entries())) {
    const run = token.runs[offset + 1]!;
    if (separator === decimal) {
      if (sawDecimal) return refused;
      sawDecimal = true;
      fraction = run;
      continue;
    }
    // A group mark: never after the decimal part, always before exactly three digits, after a first group of one to three.
    if (sawDecimal || run.length !== 3) return refused;
    grouped = true;
    integerDigits += run;
  }
  if (grouped && token.runs[0]!.length > 3) return refused;
  return { value: { negative: token.negative, digits: BigInt(integerDigits + fraction), scale: fraction.length } };
}

/** The canonical decimal text of an exact value ("27.0", "-3", "0.52"). */
export function decimalText(value: ExactDecimal): string {
  const digits = value.digits.toString().padStart(value.scale + 1, "0");
  const text = value.scale === 0 ? digits : `${digits.slice(0, -value.scale)}.${digits.slice(-value.scale)}`;
  return value.negative ? `-${text}` : text;
}
