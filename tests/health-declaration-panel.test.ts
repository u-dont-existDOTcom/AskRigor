import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { FINAL_CHECK_PANEL_RENDER_SOURCE } from "../apps/research-mcp/src/final-check-panel.js";
import { HEALTH_SCOPE_PANEL as lines } from "../apps/research-mcp/src/health-declaration.js";
import { SAFETY_LIMIT_PREFIXES } from "../apps/research-mcp/src/safety-limits.js";

// The repository has no DOM library. This shim deliberately rejects HTML assignment.
class Element {
  children: Element[] = [];
  hidden = false;
  private readonly attributes = new Map<string, string>();
  private readonly listeners = new Map<string, () => void>();
  private text = "";
  constructor(readonly tagName: string) {}
  get textContent(): string { return this.text + this.children.map((child) => child.textContent).join(""); }
  set textContent(value: string) { this.text = String(value); this.children = []; }
  set innerHTML(_value: string) { throw new Error("Result text must never be HTML"); }
  appendChild(child: Element): Element { this.children.push(child); return child; }
  replaceChildren(): void { this.children = []; this.text = ""; }
  getAttribute(name: string): string | undefined { return this.attributes.get(name); }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  addEventListener(name: string, listener: () => void): void { this.listeners.set(name, listener); }
  click(): void { this.listeners.get("click")?.(); }
  all(tag: string): Element[] { return this.children.flatMap((child) => [...(child.tagName === tag ? [child] : []), ...child.all(tag)]); }
}
function documentShim() {
  const root = new Element("main");
  return { root, getElementById: (id: string) => id === "final-check-panel" ? root : null, createElement: (tag: string) => new Element(tag) };
}
function render(result: unknown, doc = documentShim()) {
  runInNewContext(`${FINAL_CHECK_PANEL_RENDER_SOURCE}\nrenderFinalCheck(document, result);`, { document: doc, result, URL });
  return doc.root;
}
// The one fold of the panel whose closed line starts with these words. A fold the page opened by itself would carry an
// `open` property, which the shim lacks.
function fold(root: Element, opening: string): Element {
  const found = root.children.filter(({ tagName, children }) =>
    tagName === "details" && children[0]?.tagName === "summary" && children[0].textContent.startsWith(opening));
  expect(found).toHaveLength(1);
  expect("open" in found[0]!).toBe(false);
  return found[0]!;
}

const reason = "The question is about the classical limit of quantum mechanics";
const fixture = (status: string, scope?: object) => ({
  status, limits: [SAFETY_LIMIT_PREFIXES[0] + "example"], reading_summary: { sentence: "Reading summary." },
  ...(scope === undefined ? {} : { health_scope: scope }),
});

describe("the declaration in the final-check panel", () => {
  it.each([
    ["ready", undefined, lines.outside],
    ["not_ready", false, lines.outside],
    ["ready_with_limits", true, lines.changedToOutside],
  ] as const)("shows the reason above the first fold under %s", (status, registered, line) => {
    const root = render(fixture(status, { touches_health_or_safety: false, reason, registered }));
    const children = root.children.map(child => child.textContent);
    expect(children[1]).toBe("Reading summary.");
    expect(children[2]).toContain("a model's safety rules limited");
    expect(children[3]).toBe(line + " " + lines.reasonLead + reason + ".");
    expect(root.children.slice(0, 4).every(child => child.tagName === "p")).toBe(true);
  });
  it.each(["ready", "ready_with_limits"])("explains the change back inside in the passing fold (%s)", status => {
    const root = render(fixture(status, { touches_health_or_safety: true, registered: false }));
    const checked = fold(root, "What AskRigor checked");
    const previous = fold(render(fixture(status)), "What AskRigor checked");
    expect(checked.children[1]!.textContent).toBe(previous.children[1]!.textContent);
    expect(checked.children[2]!.textContent).toBe(lines.changedToHealth);
    expect(root.children.filter(c => c.tagName === "p").every(c => !c.textContent.includes(lines.changedToHealth))).toBe(true);
  });
  it.each([
    ["not_ready", { touches_health_or_safety: true, registered: false }],
    ["stopped", { touches_health_or_safety: false, reason }],
    ["ready", { touches_health_or_safety: true, registered: true }],
  ] as const)("adds nothing under %s for this scope", (status, scope) => {
    expect(render(fixture(status, scope)).textContent).toBe(render(fixture(status)).textContent);
  });
  it("renders markup in the reason as text", () => {
    const root = render(fixture("ready", { touches_health_or_safety: false, reason: "<b>Physics</b>" }));
    expect(root.children[3]!.textContent).toContain("<b>Physics</b>.");
    expect(root.all("b")).toHaveLength(0);
  });
  it("renders the same text without a scope, even with the new constant removed", () => {
    const source = FINAL_CHECK_PANEL_RENDER_SOURCE.replace(/^const HEALTH_SCOPE = .*;$/m, "");
    expect(source).not.toBe(FINAL_CHECK_PANEL_RENDER_SOURCE);
    for (const status of ["ready", "ready_with_limits", "not_ready", "stopped"]) {
      const doc = documentShim(), result = fixture(status);
      runInNewContext(source + "\nrenderFinalCheck(document, result);", { document: doc, result, URL });
      expect(doc.root.textContent).toBe(render(result).textContent);
    }
  });
});
