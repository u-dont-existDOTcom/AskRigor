import { afterEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { declarationScope, declarationCacheSnapshot, DECLARATION_CACHE_MAX } from "../apps/research-mcp/src/request-declarations.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { servedToolList, frozenToolListPath, FROZEN_FIXTURE_SURFACES } from "../scripts/freeze-tool-lists.mts";
import { toolListVersionOf } from "../apps/research-mcp/src/tool-list-currency.js";

afterEach(() => vi.unstubAllEnvs());
const variants = [
  ...FROZEN_FIXTURE_SURFACES.map(surface => ({ surface, geminiMode: "on" as const })),
  { surface: "gemini" as const, geminiMode: "off" as const },
];
function server(surface: typeof variants[number]["surface"], geminiMode: "on"|"off", shared: boolean, version?: string) {
  return createAskRigorServer(surface === "gemini" ? "gemini" : "standard", {
    mcpSurface: surface === "mcp" || surface === "lean" ? "/mcp" : surface === "claude" ? "/mcp/claude" : "/mcp/gemini",
    ...(surface === "lean" ? { leanCatalog: true } : {}),
    ...(surface === "gemini" ? { geminiFinalCheckMode: geminiMode } : {}),
    ...(version === undefined ? {} : { toolListVersion: version }),
  }, shared);
}
describe("request-independent declarations", () => {
  it("keeps every catalog, its version, and the embedded version byte-identical on cold and warm builds", async () => {
    for (const {surface,geminiMode} of variants) {
      const base = await servedToolList(server(surface,geminiMode,false));
      if (geminiMode==="on") expect(base).toStrictEqual(JSON.parse(await readFile(frozenToolListPath(surface),"utf8")));
      const version = await toolListVersionOf(server(surface,geminiMode,false));
      expect(await toolListVersionOf(server(surface,geminiMode,true))).toBe(version);
      const versioned = JSON.stringify(await servedToolList(server(surface,geminiMode,false,version)));
      expect(JSON.stringify(await servedToolList(server(surface,geminiMode,true,version)))).toBe(versioned);
      const warmed = declarationCacheSnapshot();
      const frozen = JSON.stringify(warmed);
      for (let i=0;i<3;i++) {
        expect(JSON.stringify(await servedToolList(server(surface,geminiMode,true)))).toBe(JSON.stringify(base));
        expect(JSON.stringify(await servedToolList(server(surface,geminiMode,true,version)))).toBe(versioned);
        expect(declarationCacheSnapshot()).toEqual(warmed);
        expect(JSON.stringify(declarationCacheSnapshot())).toBe(frozen);
      }
    }
  }, 120_000);

  it("rebuilds request-sensitive metadata immediately, without stale declarations", async () => {
    const before=JSON.stringify(await servedToolList(server("claude","on",true)));
    vi.stubEnv("ASKRIGOR_DECLARE_RESULT_SIZES","enabled");
    const after=JSON.stringify(await servedToolList(server("claude","on",true)));
    expect(after).not.toBe(before);
    expect(after).toBe(JSON.stringify(await servedToolList(server("claude","on",false))));
    vi.unstubAllEnvs();
    expect(JSON.stringify(await servedToolList(server("claude","on",true)))).toBe(before);
  }, 30_000);

  it("deep-freezes every cached object, gives each consumer its own copy, and limits unknown combinations", () => {
    const scope=declarationScope("/mcp",false,undefined,undefined)!;
    let builds=0;
    const build=()=>{builds++;return {properties:{x:{type:"string",description:"synthetic"}}}};
    // Choose an otherwise unused stage for this unit probe. It cannot be reached by our real registration.
    const a=scope.read("get_protocol_manifest","connector-input",build);
    a.properties!.x!.description="changed";
    expect(scope.read("get_protocol_manifest","connector-input",build).properties!.x!.description).toBe("synthetic");
    expect(builds).toBe(1);
    const unknown=declarationCacheSnapshot().length;
    for(let i=0;i<100;i++){
      expect(declarationScope("/unknown-"+i,false,false,undefined)).toBeUndefined();
      scope.read("unknown-"+i,"input-json",build);
    }
    expect(declarationCacheSnapshot()).toHaveLength(unknown);
    expect(declarationCacheSnapshot().length).toBeLessThanOrEqual(DECLARATION_CACHE_MAX);
    const visit=(item:unknown)=>{
      if(item===null||typeof item!=="object")return;
      expect(Object.isFrozen(item)).toBe(true);
      expect(Reflect.set(item,"__write_probe",true)).toBe(false);
      Object.values(item).forEach(visit);
    };
    declarationCacheSnapshot().forEach(visit);
    expect(builds).toBe(101);
  });
});
