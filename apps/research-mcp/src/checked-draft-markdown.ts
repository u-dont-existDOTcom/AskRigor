// A conservative Markdown subset for the dormant checked-answer trial. This runs in
// the sandboxed iframe, with no parser package and no HTML insertion. Unknown
// constructs remain literal; exact original bytes are always available in the copy fold.
export const CHECKED_DRAFT_MARKDOWN_SOURCE = String.raw`
function renderCheckedDraftMarkdown(doc, parent, checkedText) {
  const add = (tag, container, text) => {
    const node = doc.createElement(tag);
    node.setAttribute("dir", "auto");
    if (text !== undefined) node.textContent = text;
    container.appendChild(node);
    return node;
  };
  const linkAt = (text, start) => {
    let close = start + 1;
    while (close < text.length && text[close] !== "]") {
      if (text[close] === "[" || /[\r\n]/.test(text[close])) return null;
      if (text[close] === "\\" && close + 1 < text.length) close++;
      close++;
    }
    if (text[close + 1] !== "(") return null;
    let end = close + 2, depth = 1;
    for (; end < text.length; end++) {
      if (text[end] === "\\" && end + 1 < text.length) { end++; continue; }
      if (text[end] === "(") depth++;
      else if (text[end] === ")" && --depth === 0) break;
    }
    if (end >= text.length) return { end: text.length, literal: true };
    const raw = text.slice(close + 2, end).trim();
    const destination = raw.startsWith("<") && raw.endsWith(">") ? raw.slice(1, -1) : raw;
    return { end: end + 1, label: text.slice(start + 1, close), destination };
  };
  const tagStart = (text, at) => text[at] === "<" && /[A-Za-z\/!?]/u.test(text[at + 1] ?? "");
  function inline(container, text) {
    let plain = "";
    const flush = () => {
      if (plain) { add("span", container, plain); plain = ""; }
    };
    for (let i = 0; i < text.length;) {
      const char = text[i];
      if (char === "\\" && i + 1 < text.length) { plain += text.slice(i, i + 2); i += 2; continue; }
      if (tagStart(text, i)) {
        const close = text.indexOf(">", i + 1);
        const end = close < 0 ? text.length : close + 1;
        plain += text.slice(i, end); i = end; continue;
      }
      if (char === "!" && text[i + 1] === "[") {
        const image = linkAt(text, i + 1);
        const end = image?.end ?? i + 2;
        plain += text.slice(i, end); i = end; continue;
      }
      if (char === "[") {
        const link = linkAt(text, i);
        if (link) {
          let url;
          if (!link.literal && link.destination && !/\s/u.test(link.destination)) {
            try { url = new URL(link.destination); } catch { /* literal */ }
          }
          if (url && (url.protocol === "http:" || url.protocol === "https:") && url.host) {
            flush();
            const anchor = add("a", container);
            add("bdi", anchor, link.label);
            anchor.setAttribute("href", url.href);
            anchor.setAttribute("target", "_blank");
            anchor.setAttribute("rel", "noopener noreferrer");
            const host = add("span", container, " (" + url.host + ")");
            host.setAttribute("dir", "ltr");
            host.setAttribute("class", "checked-answer-link-host");
          } else plain += text.slice(i, link.end);
          i = link.end; continue;
        }
      }
      if (text.startsWith("**", i)) {
        const end = text.indexOf("**", i + 2);
        if (end > i + 2) {
          flush(); inline(add("strong", container), text.slice(i + 2, end)); i = end + 2; continue;
        }
      }
      if (char.charCodeAt(0) === 96) {
        const end = text.indexOf(char, i + 1);
        if (end > i + 1) { flush(); add("code", container, text.slice(i + 1, end)); i = end + 1; continue; }
      }
      plain += char; i++;
    }
    flush();
  }
  const row = (line) => {
    const parts = []; let cell = "", hasPipe = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\" && line[i + 1] === "|") { cell += line.slice(i, i + 2); i++; }
      else if (line[i] === "|") { parts.push(cell); cell = ""; hasPipe = true; }
      else cell += line[i];
    }
    if (!hasPipe) return null;
    parts.push(cell);
    if (parts[0].trim() === "") parts.shift();
    if (parts.length && parts[parts.length - 1].trim() === "") parts.pop();
    return parts.map(part => part.trim());
  };
  const lines = checkedText.split(/\r\n|\n|\r/u);
  const heading = line => /^ {0,3}(#{1,6})[ \t]+(.+)$/u.exec(line);
  const listItem = line => /^ {0,3}([-+*]|[0-9]{1,9}[.)])[ \t]+(.+)$/u.exec(line);
  const fence = line => /^ {0,3}(\x60{3,}|~{3,})([^\x60]*)$/u.exec(line);
  const tableAt = i => {
    if (i + 1 >= lines.length) return null;
    const head = row(lines[i]), separator = row(lines[i + 1]);
    return head && head.length >= 2 && separator && separator.length === head.length &&
      separator.every(cell => /^:?-{3,}:?$/u.test(cell)) ? head : null;
  };
  const blockStart = i => heading(lines[i]) || listItem(lines[i]) || fence(lines[i]) || tableAt(i);
  for (let i = 0; i < lines.length;) {
    if (!lines[i].trim()) { i++; continue; }
    const begin = fence(lines[i]);
    if (begin) {
      let end = i + 1;
      for (; end < lines.length; end++) {
        const finish = fence(lines[end]);
        if (finish && finish[1][0] === begin[1][0] && finish[1].length >= begin[1].length && !finish[2].trim()) break;
      }
      if (end < lines.length) {
        add("pre", parent, lines.slice(i + 1, end).join("\n")); i = end + 1; continue;
      }
      add("p", parent, lines.slice(i).join("\n")); break;
    }
    const title = heading(lines[i]);
    if (title) { inline(add("h" + title[1].length, parent), title[2]); i++; continue; }
    const headers = tableAt(i);
    if (headers) {
      const scroll = add("div", parent);
      scroll.setAttribute("class", "checked-answer-table");
      const table = add("table", scroll), head = add("thead", table), header = add("tr", head);
      for (const cell of headers) inline(add("bdi", add("th", header)), cell);
      const body = add("tbody", table);
      i += 2;
      for (; i < lines.length;) {
        const cells = row(lines[i]);
        if (!cells || cells.length !== headers.length) break;
        const tr = add("tr", body);
        for (const cell of cells) inline(add("bdi", add("td", tr)), cell);
        i++;
      }
      continue;
    }
    const item = listItem(lines[i]);
    if (item) {
      const ordered = /^[0-9]/u.test(item[1]);
      const list = add(ordered ? "ol" : "ul", parent);
      if (ordered) list.setAttribute("start", String(parseInt(item[1], 10)));
      for (; i < lines.length;) {
        const next = listItem(lines[i]);
        if (!next || /^[0-9]/u.test(next[1]) !== ordered) break;
        inline(add("li", list), next[2]); i++;
      }
      continue;
    }
    const beginParagraph = i++;
    while (i < lines.length && lines[i].trim() && !blockStart(i)) i++;
    const paragraph = lines.slice(beginParagraph, i).join("\n");
    if (tagStart(paragraph.trimStart(), 0)) add("p", parent, paragraph);
    else inline(add("p", parent), paragraph);
  }
}
`;
