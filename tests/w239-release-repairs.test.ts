import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, it } from "vitest";
import { SERVER_INSTRUCTIONS } from "../apps/research-mcp/src/config.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { frozenSurfaceServer } from "../scripts/freeze-tool-lists.mts";

it.each(["mcp", "claude", "lean", "gemini-on", "gemini-off"] as const)(
  "%s opening names only tools on the wire list", async (surface) => {
    const server = surface === "gemini-on" || surface === "gemini-off"
      ? createAskRigorServer("gemini", { geminiFinalCheckMode: surface === "gemini-on" ? "on" : "off" })
      : frozenSurfaceServer(surface);
    const client = new Client({ name: "w239-opening-test", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const { tools } = await client.listTools();
      const opening = client.getInstructions()!;
      expect(opening).toBeTypeOf("string");
      const names = new Set(tools.map(tool => tool.name));
      const known = new Set([...RESEARCH_OPERATIONS.map(operation => operation.name), ...names]);
      const named = [...new Set((opening.match(/[A-Za-z0-9_]+/gu) ?? []).filter(word => known.has(word)))];
      expect(named.length).toBeGreaterThan(0);
      expect(named.filter(name => !names.has(name))).toEqual([]);
      expect(opening.includes("finalize_research")).toBe(surface !== "gemini-off");
      if (!surface.startsWith("gemini")) expect(opening).toBe(SERVER_INSTRUCTIONS);
      console.info(`W239_SERVED ${surface} ${tools.length} tools, ${Buffer.byteLength(JSON.stringify({ tools }))} list bytes, ${Buffer.byteLength(opening)} opening bytes`);
    } finally {
      await client.close();
      await server.close();
    }
  });

it("uses the approved conditional currency words at the unreleased version", () => {
  const xml = readFileSync(new URL("../protocols/Universal_Instructions.xml", import.meta.url), "utf8");
  const rule = xml.match(/<rule name="ToolListCurrency" priority="Critical">([\s\S]*?)<\/rule>/u)?.[1]?.replace(/\s+/gu, " ").trim();
  expect(rule).toBe("At the start of research, send get_protocol_manifest the tool_list_version its field description gives. " +
    "If the result shows that this app's copy of AskRigor's tools is out of date, tell the user before researching, in the words the result gives, " +
    "and add that some newer checks may not run in this chat. Continue in it only if the user chooses to, and then name any check that could not run. Otherwise don't mention the tool list.");
  expect(xml).toContain('version="20.5.55" revisionDate="2026-12-27"');
});

it("retains the audit continuation and discloses the separate raw-comment store", () => {
  const html = readFileSync(new URL("../site/privacy/index.html", import.meta.url), "utf8");
  const section = html.match(/<section id="youtube-retention">([\s\S]*?)<\/section>/u)?.[1] ?? "";
  expect(section).toContain("A continuation may resume the same bounded retrieval. Further pages of comments your AI has already fetched come from a temporary copy in AskRigor's server memory, not from a new request to YouTube.");
  expect(section).toContain("For the direct comment reader, AskRigor keeps a nonempty result that fits its limits in server memory for up to ten minutes");
  expect(section).toContain("AskRigor replaces the authors' display names and channel IDs with numbers before returning the records or keeping a copy.");
  expect(section).toContain("Names written inside comments stay, and the text and public comment IDs may still reveal who wrote them.");
  expect(section).toContain("The separate Custom GPT comment audit can still return public author details.");
  expect(section).toContain("at most two such copies per account or address fingerprint and 32 in all per server process.");
  expect(section).toContain("A copy is deleted ten minutes after it is stored, or sooner if the space is needed or the server restarts; reading it again doesn't extend the time.");
  expect(section.indexOf("at most one hour from the start of the audit")).toBeLessThan(section.indexOf("For the direct comment reader"));
  expect(section.indexOf("For the direct comment reader")).toBeLessThan(section.indexOf("During an active controlled research session"));
});
