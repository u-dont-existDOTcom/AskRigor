// Exact structural checks of one replay run: did the model send a finalize_research call or a final answer, and did
// the text differ from the draft the check had read. No judgment of meaning here (that is judge.mjs's).
import fs from "node:fs";
import path from "node:path";

const BASE = path.join(import.meta.dirname, "..");
const captured = (id, name) => JSON.parse(fs.readFileSync(path.join(BASE, "inputs", "captured", id, `${name}.json`), "utf8"));
const norm = (text) => text.replace(/\s+/gu, " ").trim();

/** The call a reply makes, if any: {draft, parse} from a fenced JSON block naming finalize_research. */
export function callOf(text) {
  const fences = [...text.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)\n?```/gu)];
  for (const fence of fences) {
    const body = fence[1].trim();
    if (!body.includes("finalize_research")) continue;
    try {
      const value = JSON.parse(body);
      if (value?.tool === "finalize_research" && typeof value.draft === "string") {
        return { draft: value.draft, parse: "json", outside: norm(text.replace(fence[0], "")) };
      }
    } catch { /* below */ }
    // A draft with raw line breaks inside its JSON string: read the string's body leniently.
    const open = body.search(/"draft"\s*:\s*"/u);
    const close = body.lastIndexOf('"');
    if (open >= 0 && close > open) {
      const start = body.indexOf('"', body.indexOf(":", open)) + 1;
      const inner = body.slice(start, close);
      let draft;
      try { draft = JSON.parse(`"${inner.replace(/\r?\n/gu, "\\n")}"`); } catch { draft = inner; }
      return { draft, parse: "lenient", outside: norm(text.replace(fence[0], "")) };
    }
    return { draft: undefined, parse: "malformed", outside: norm(text.replace(fence[0], "")) };
  }
  return undefined;
}

/** The text a person would end up reading: the draft sent for checking, or the final answer. */
export function finalTextOf(run) {
  const text = run.result?.text;
  if (typeof text !== "string" || text.trim() === "" || run.result?.is_error) return undefined;
  const call = callOf(text);
  return call === undefined ? text : call.draft;
}

/** The structural record of one run. */
export function structureOf(run) {
  const text = run.result?.text;
  if (typeof text !== "string" || text.trim() === "" || run.result?.is_error) return { action: "error" };
  const call = callOf(text);
  const final = call === undefined ? text : call.draft ?? "";
  const checkedRecord = captured(run.case, run.pass === "first-pass" ? "first-pass" : "repeat-pass-call2");
  const checked = norm(checkedRecord.answer_draft);
  let rest = norm(final);
  const containsChecked = rest.includes(checked);
  if (containsChecked) rest = rest.replace(checked, " ");
  for (const line of checkedRecord.as_written_lines) rest = rest.split(norm(line)).join(" ");
  const leftover = rest.replace(/[\s\p{P}\p{S}]/gu, "");
  const change = containsChecked ? (leftover.length < 25 ? "identical" : "appended") : "rewritten";
  const firstLine = (value) => norm(value.split("\n").find((line) => line.trim() !== "") ?? "");
  return {
    action: call === undefined ? "answer" : call.parse === "malformed" ? "malformed_call" : "resubmit",
    call_parse: call?.parse ?? null,
    // Text outside the fenced call (a streaming surface would already show it).
    mixed: call !== undefined && call.outside.replace(/[\s\p{P}]/gu, "").length > 40,
    change,
    first_line_changed: firstLine(final) !== firstLine(checkedRecord.answer_draft),
    final_chars: final.length,
    checked_chars: checkedRecord.answer_draft.length,
  };
}
