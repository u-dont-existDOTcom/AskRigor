/**
 * Replace the historical "<...>" spans in a title or abstract without
 * restarting the search for ">" at every unmatched "<". This is plain-text
 * normalization, not HTML parsing or sanitization. In particular it uses
 * the first closing angle, even inside a quoted value, exactly as before.
 */
export function replaceAngleMarkup(value: string, replacement: string, allowEmpty: boolean): string {
  const parts: string[] = [];
  let from = 0;
  while (from < value.length) {
    const open = value.indexOf("<", from);
    if (open < 0) break;
    const close = value.indexOf(">", open + 1);
    // If this opener has no closer, neither can a later one.
    if (close < 0) break;
    parts.push(value.slice(from, open));
    parts.push(!allowEmpty && close === open + 1 ? "<>" : replacement);
    from = close + 1;
  }
  parts.push(value.slice(from));
  return parts.join("");
}
