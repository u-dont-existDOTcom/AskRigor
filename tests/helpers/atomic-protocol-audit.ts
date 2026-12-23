import { protocolSections, type ProtocolName } from "@askrigor/protocol";
import { atomicDeliverySections, atomicParent, atomicRuleMenu } from "../../apps/research-mcp/src/protocol-atomic-ranges.js";
import { chooseElement, resolveNamedElements } from "../../apps/research-mcp/src/protocol-delivery.js";

/** Pin both the exact alias bytes and every gap in a parent with synthetic aliases.
 * Named, independently loadable XML rules count as covered too. The remaining
 * fragments are literal source text (including structural wrappers), not a guess
 * about which instructions are relevant. */
export function atomicProtocolAudit(protocol: ProtocolName, text: string) {
  const sections = protocolSections(protocol, text);
  const aliases = atomicDeliverySections(protocol, sections, text).slice(sections.length);
  const menu = atomicRuleMenu(protocol, text);
  const bytes = Buffer.from(text);
  const parents = [...new Set(aliases.map(({ name }) => atomicParent(protocol, name)!))];
  const leftovers = Object.fromEntries(parents.map((parent) => {
    const holder = sections.find(({ name }) => name === parent)!;
    const ranges = (menu.get(parent) ?? []).map((name) => aliases.find((item) => item.name === name)
      ?? chooseElement(resolveNamedElements(text, name)));
    if (ranges.some((range) => !range)) throw new Error("Unresolvable directory entry in " + parent);
    let cursor = holder.byte_start;
    const gaps: string[] = [];
    const addGap = (end: number) => {
      const text = bytes.subarray(cursor, end).toString().trim();
      if (text) gaps.push(text);
    };
    for (const range of ranges.sort((a, b) => a!.byte_start - b!.byte_start)) {
      if (range!.byte_start > cursor) addGap(range!.byte_start);
      cursor = Math.max(cursor, range!.byte_end_exclusive);
    }
    if (cursor < holder.byte_end_exclusive) addGap(holder.byte_end_exclusive);
    return [parent, gaps];
  }));
  return {
    aliases: Object.fromEntries(aliases.map(({ name, sha256 }) => [name, { parent: atomicParent(protocol, name), sha256 }])),
    leftovers,
  };
}
