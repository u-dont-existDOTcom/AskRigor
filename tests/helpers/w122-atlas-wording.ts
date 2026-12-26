// The historical Atlas byte comparisons still compare all model, machine and
// page bytes. Undo only the explicitly reviewed W122 navigation wording in a
// test projection; never replace any finding text or update historical hashes.
export function beforeW122AtlasWording(html: string): string {
  if (!html.startsWith("<!doctype html>")) return html;
  const help = '<p>This searches findings already in the Atlas. To research a new question, ' +
    '<a href="https://askrigor.com/add">add AskRigor to your AI</a>.</p>';
  let original = html
    .replaceAll('<li><a href="https://askrigor.com/add">Add AskRigor to your AI</a></li>\n', "")
    .replaceAll('<li><a href="https://askrigor.com/">AskRigor home</a></li>', '<li><a href="https://askrigor.com/">AskRigor</a></li>')
    .replaceAll(/(<li><a href="\/atlas\/research-requests"(?: aria-current="page")?>)Proposed new studies(<\/a><\/li>)/gu, "$1Research requests$2")
    .replace('<label for="atlas-header-query">Search existing findings</label>', '<label for="atlas-header-query">Search findings</label>')
    .replace('<label for="atlas-phone-query">Search existing findings</label>', '<label for="atlas-phone-query">Search findings</label>')
    .replace('<label for="atlas-query">Search existing findings</label>', '<label for="atlas-query">Search findings</label>');
  if (original.includes("<title>Search existing findings | AskRigor Atlas</title>")) {
    original = original
      .replace("<title>Search existing findings | AskRigor Atlas</title>", "<title>Search findings | AskRigor Atlas</title>")
      .replace("<h1>Search existing findings</h1>", "<h1>Search findings</h1>")
      .replace(" " + help + "\n", "")
      .replace("</form>\n\n</div></header>", "</form>\n</div></header>");
  } else {
    original = original.replace(help + "\n</div></header>", "</div></header>");
  }
  // The reader phone header adds a second navigation; the joined W122 search help
  // occupies an empty line in its desktop header. Normalize that one extra newline.
  return original.replace('</form>\n\n</div><div class="shell phone-header">', '</form>\n</div><div class="shell phone-header">');
}
