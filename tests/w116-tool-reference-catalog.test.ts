import { readFile } from "node:fs/promises";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, DEFAULT_RESEARCH_STEERING } from "@askrigor/evidence-repository";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { leanPublication } from "../apps/research-mcp/src/lean-tool-catalog.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { finalizeResearchRuntimeInputSchema } from "../apps/research-mcp/src/research-finalization-gate.js";
import { candidateFullReferenceText } from "../apps/research-mcp/src/tool-reference-catalog.js";
import { createAskRigorHttpServer, createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { planResearch, readResearchMenu, researchMenuSchema } from "../apps/research-mcp/src/research-steering.js";
import { digestCanonicalJson } from "../apps/research-mcp/src/lessons/incident-contracts.js";
import { toolListVersionDescription, toolListVersionOf, TOOL_LIST_REFRESH_SENTENCE } from "../apps/research-mcp/src/tool-list-currency.js";
import { frozenSurfaceServer, frozenToolListPath, FROZEN_FIXTURE_SURFACES, servedToolList, type FrozenSurface } from "../scripts/freeze-tool-lists.mts";

afterEach(() => vi.unstubAllEnvs());

const profile = (surface: FrozenSurface, plainReferenceCatalog = true, geminiFinalCheckMode: "on" | "off" = "on") =>
  createAskRigorServer(surface === "gemini" ? "gemini" : "standard", {
    mcpSurface: surface === "mcp" || surface === "lean" ? "/mcp" : surface === "claude" ? "/mcp/claude" : "/mcp/gemini",
    ...(surface === "lean" ? { leanCatalog: true } : {}),
    ...(surface === "gemini" ? { geminiFinalCheckMode } : {}),
    plainReferenceCatalog,
  });
const version = (tools: unknown) => digestCanonicalJson(tools).slice(0, 16);
// All annotations, schemas, fields, security metadata and enums other than description must remain the same.
const nonPresentation = (tools: unknown) => JSON.parse(JSON.stringify(tools, (key, value) =>
  key === "description" || key === "anthropic/maxResultSizeChars" ? undefined : value));
const resultText = (result: unknown) => JSON.stringify(result);

type WordPair = { old: string; new: string };
type CatalogReceipt = {
  todaySha256?: string; oldCandidateSha256?: string; newCandidateSha256?: string;
  todayVersion: string; oldCandidateVersion: string; newCandidateVersion: string;
  jsonBytes: { current: number; old: number; new: number };
};
async function w134Words() {
  const original = JSON.parse(await readFile(new URL(
    "../docs/superpowers/plans/2026-12-26-w134-old-new-words.json", import.meta.url), "utf8"));
  const current = JSON.parse(await readFile(new URL(
    "../docs/superpowers/plans/2026-12-26-w146-catalog-receipts.json", import.meta.url), "utf8"));
  return { ...original, catalogs: current.catalogs } as {
    oldPassage: string; newPassage: string;
    changes: Record<Exclude<FrozenSurface, "gemini">, { description: WordPair; later_inputs: WordPair }>;
    catalogs: Record<FrozenSurface | "gemini-off", CatalogReceipt>;
  };
}
const W134_PASSAGE = "For plan_research, later_inputs.researchMenu.clarifying_question is none, unless the answer would differ by something only the person knows; then it is that one question in the person's language. The older name steering_choice means the same and continues to work. The menu's question test decides.";

// W214 is a new authorized refresh, not a rewrite of W116/W134/W146's accepted receipts.
const W214_NOTE = "plain_answer_note is the full comparison of the two, for AskRigor's panel; the result says what the answer's end gives from it.";
const W214_OLD_NOTE = "plain_answer_note is the note comparing the two, for the end of the answer.";
const W214_SCHEMA_OLD = "From it the final check writes plain_answer_note, for the end of the answer.";
const W214_PUBLICATION_OLD = "a card saved in free contributor mode is published in the Atlas as soon as it is saved, one publication (P-1001) per finding, marked not checked by supervisors yet until accept_finding, edit_finding or reject_finding moves it; a finding whose text holds contact details is held.";
const W214_PUBLICATION_NEW = "Eligible findings on an ordinary free contributor's card receive publication numbers at save. Visibility depends on the Atlas display and safety checks. Findings wait for the quick-answer test unless the display setting and safety checks allow showing them immediately; safety-linked or incomplete safety declarations wait. Developer findings stay private even in free contributor mode. Only a supervisor's accept_finding or edit_finding on the inspected card publishes the corresponding finding as checked. Rejection publishes nothing. A finding whose text holds contact details is held.";
const W214_PUBLISH_OLD = "up to 20) publishes cards you choose, such as your own research saved before publishing began, never a paid private card;";
const W214_PUBLISH_NEW = "up to 20) accepts eligible cards, including earlier research, and refuses both paid-private cards and cards marked for supervisor review;";
const W214_COPY_OLD = "Records expanded public-copy searches with public_copy_search; lead receipts require exact DOI and known-title queries without technical failures.";
const W214_COPY_NEW = "Report in public_copy_search only the public-copy searches you actually ran, for the exact DOI (or PMCID/PMID without a DOI) and the known title. A completed lead also needs a call in which no fetch failed for a technical reason (an outage, rate limit, timeout or network error).";
const W214_DEPTH = " full_text_read can also be the caller's own declaration of an outside full reading for lead_only with other_route: read and an accepted lead. It earns no AskRigor full-text or audit credit.";

// W219B's authorized refresh must not rewrite the frozen W116/W134/W146 receipts.
const W219_PMC_OLD = "Without a DOI, uses Europe PMC by PMCID or resolves the PMID there; no Unpaywall or owner library. With a DOI, tries Europe PMC, Unpaywall PDFs";
const W219_PMC_NEW = "Without a DOI, uses Europe PMC and NCBI PMC by PMCID, resolving a PMID through Europe PMC; no Unpaywall or owner library. With a DOI, tries Europe PMC and NCBI PMC, Unpaywall PDFs";
const W219_CARRY_OLD = "observations, retractions, outcomes";
const W219_CARRY_NEW = "observations, statements taken back earlier in this conversation, outcomes";

// W299 is a words-only refresh; retain W116/W134/W146's historical catalog receipts.
const W299_REVERSE: readonly (readonly [string, string])[] = [
  [
    "the serious harms plausible for this exposure, apart from its common side effects, each searched by name; also serious outcomes, including deaths from any cause, reported more often with the exposure in studies or reviews you read, including studies within reviews. Qualify indirect or uncertain findings rather than dropping them; omit unrelated findings. No new search is needed for a result already read. Record what was found",
    "the serious harms plausible for this exposure, apart from its common side effects, each searched by name, with what the search found"
  ],
  [
    "One serious harm plausible or reported more often with this exposure,",
    "One serious harm plausible for this exposure,"
  ],
  [
    "post-marketing reports, serious events in clinical studies or reviews, case reports or community reports describe it,",
    "post-marketing reports, trials' serious adverse events, case reports or community reports describe it,"
  ],
  [
    "The kinds of source read or searched for it: label, regulator_warning (a regulator's safety warnings), post_marketing (pharmacovigilance and post-marketing reports), trial_serious_events (serious events and withdrawals in clinical trials, observational studies or their reviews), case_reports and community (firsthand reports); needed for every state except not_checked.",
    "The kinds of source searched for it: label, regulator_warning (a regulator's safety warnings), post_marketing (pharmacovigilance and post-marketing reports), trial_serious_events (trials' serious adverse events and withdrawals), case_reports and community (firsthand reports); needed for every state except not_checked."
  ],
  [
    "With label_warning or reported_signal: the answer's sentence reporting it, copied from answer_draft. For an excess reported in a study, give the comparison, population and uncertainty.",
    "With label_warning or reported_signal: the answer's sentence reporting it, copied from answer_draft."
  ],
  [
    "the serious harms plausible for the exposure, apart from its common side effects, each searched by name, and serious outcomes including deaths from any cause reported more often with it in studies or reviews read (including studies within reviews); qualify indirect or uncertain findings rather than dropping them, omit unrelated findings, no new search for a result already read (harm_screen: label_warning or reported_signal with the answer's sentence reporting it, comparison, population and uncertainty for a study's excess,",
    "the serious harms plausible for the exposure, apart from its common side effects, each screened by name (harm_screen: label_warning or reported_signal with the answer's sentence reporting it,"
  ]
];
function undoW299(node: unknown): void {
  if (node === null || typeof node !== "object") return;
  const value = node as Record<string, unknown>;
  if (typeof value.description === "string") {
    let text = value.description;
    for (const [current, previous] of W299_REVERSE) text = text.replace(current, previous);
    value.description = text;
  }
  for (const child of Object.values(value)) undoW299(child);
}

function undoW214(tools: Awaited<ReturnType<typeof servedToolList>>, surface: FrozenSurface, candidate: boolean) {
  const copy = structuredClone(tools);
  undoW299(copy.find(t => t.name === "finalize_research"));
  const replaceOnce = (text: string, current: string, previous: string) => {
    expect(text.split(current)).toHaveLength(2);
    return text.replace(current, previous);
  };
  const find = (name: string) => copy.find(t => t.name === name)!;
  if (surface === "mcp" || surface === "claude") {
    const acquire = find("acquire_open_full_text");
    acquire.description = replaceOnce(acquire.description!, W219_PMC_NEW, W219_PMC_OLD);
  }
  if (candidate && surface !== "gemini") {
    const carry = find("finalize_research").inputSchema.properties!.carried_state as { description: string };
    carry.description = replaceOnce(carry.description, W219_CARRY_NEW, W219_CARRY_OLD);
  }
  if (surface === "mcp" || surface === "claude") {
    const final = find("finalize_research");
    final.description = replaceOnce(final.description!, W214_NOTE, W214_OLD_NOTE);
    const comparison = final.inputSchema.properties!.plain_answer_comparison as { description: string };
    comparison.description = replaceOnce(comparison.description, W214_NOTE, W214_SCHEMA_OLD);
    if (!candidate) {
      const review = find("review_research_contribution");
      review.description = replaceOnce(review.description!, W214_PUBLICATION_NEW, W214_PUBLICATION_OLD);
      review.description = replaceOnce(review.description, W214_PUBLISH_NEW, W214_PUBLISH_OLD);
      const acquire = find("acquire_open_full_text");
      acquire.description = replaceOnce(acquire.description!, W214_COPY_NEW, W214_COPY_OLD);
      const keys = final.inputSchema.properties!.key_sources as { items: { properties: { read_depth: { description: string } } } };
      keys.items.properties.read_depth.description = replaceOnce(keys.items.properties.read_depth.description, W214_DEPTH, "");
    }
  }
  if (!candidate && surface !== "gemini") {
    const meta = find("read_forum_thread")._meta!;
    expect(meta["anthropic/maxResultSizeChars"]).toBe(250000);
    delete meta["anthropic/maxResultSizeChars"];
  }
  return copy;
}

describe("W116 reference catalog, not a new runtime contract", () => {
  it.each(FROZEN_FIXTURE_SURFACES)("keeps the original %s bytes and compares only metadata", async surface => {
    const current = await servedToolList(frozenSurfaceServer(surface));
    const proposed = await servedToolList(profile(surface));
    expect(JSON.stringify(current, null, 2) + "\n").toBe(await readFile(frozenToolListPath(surface), "utf8"));
    expect(nonPresentation(proposed)).toStrictEqual(nonPresentation(current));
    expect(version(proposed)).not.toBe(version(current));
    expect(await toolListVersionOf(profile(surface))).toBe(version(proposed));
    const words = await w134Words();
    const digest = words.catalogs[surface];
    // W151 changes only one word in the full audit description. Restore it
    // before comparing with W146's immutable accepted catalog receipts.
    const restoreW146 = (tools: typeof current, candidate: boolean) => {
      const copy = undoW214(tools, surface, candidate);
      const audit = copy.find(t => t.name === "audit_youtube_video_community")!;
      if (surface === "mcp" || surface === "claude") {
        expect(audit.description).toContain("authenticated continuation");
        expect(audit.description).not.toContain("authenticated stateless continuation");
        audit.description = audit.description!.replace("authenticated continuation", "authenticated stateless continuation");
      }
      return copy;
    };
    const beforeCurrent = restoreW146(current, false), beforeProposed = restoreW146(proposed, true);
    expect(digestCanonicalJson(beforeCurrent)).toBe(digest.todaySha256);
    expect(digestCanonicalJson(beforeProposed)).toBe(digest.newCandidateSha256);
    expect(version(beforeCurrent)).toBe(digest.todayVersion);
    expect(version(beforeProposed)).toBe(digest.newCandidateVersion);
    expect(Buffer.byteLength(JSON.stringify({ tools: beforeCurrent }))).toBe(digest.jsonBytes.current);
    expect(Buffer.byteLength(JSON.stringify({ tools: beforeProposed }))).toBe(digest.jsonBytes.new);
    expect(words.newPassage).toBe(W134_PASSAGE);
    // Explicitly pin the human comparison to the actual catalog's tool descriptions, including every unchanged tool.
    const table = await readFile(new URL(`../docs/superpowers/plans/w116-tool-reference/${surface}.md`, import.meta.url), "utf8");
    const escape = (text: string) => text.replaceAll("\\", "\\\\").replaceAll("|", "\\|").replaceAll("\n", "<br>");
    const tableCurrent = undoW214(current, surface, false), tableProposed = undoW214(proposed, surface, true);
    for (const tool of tableProposed) {
      const row = table.split("\n").find(line => line.startsWith("| `" + tool.name + "` |"));
      expect(row, tool.name).toBeDefined();
      expect(row!.endsWith("| " + escape(tool.description!) + " |"), tool.name).toBe(true);
    }
    // Pin all proposed/changed field descriptions in the same public table.
    function checkSchema(name: string, now: any, before: any) {
      if (now === null || typeof now !== "object") return;
      if (typeof now.description === "string" && now.description !== before?.description) {
        const line = table.split("\n").find(row => row.startsWith("| `" + name + "` |"));
        expect(line?.endsWith("| " + escape(now.description) + " |"), name).toBe(true);
      }
      for (const [key, child] of Object.entries(now.properties ?? {})) checkSchema(name + "." + key, child, before?.properties?.[key]);
      if (now.items) {
        // The catalog path for arrays places [] after the field itself.
        checkSchema(name + "[]", now.items, before?.items);
      }
    }
    for (let i = 0; i < tableProposed.length; i++) {
      const next = tableProposed[i]!, prior = tableCurrent[i]!;
      checkSchema(next.name + ".input", next.inputSchema, prior.inputSchema);
      checkSchema(next.name + ".output", next.outputSchema, prior.outputSchema);
    }
    if (surface !== "gemini") {
      expect(proposed.find(tool => tool.name === "read_forum_thread")?._meta?.["anthropic/maxResultSizeChars"]).toBe(250000);
      const final = proposed.find(tool => tool.name === "finalize_research")!;
      expect(final.description).toContain("before");
      expect(JSON.stringify(final.inputSchema.properties?.carried_state)).toContain("can contain the person's");
      expect(JSON.stringify(final.inputSchema.properties?.round_token)).toContain("turn's first check");
      expect(JSON.stringify(final.inputSchema.properties?.receipts)).toContain("signed");
      const access = proposed.find(tool => tool.name === "manage_research_access")!;
      const delta = words.changes[surface];
      const later = access.inputSchema.properties?.later_inputs as { description?: string };
      expect(access.description).toBe(delta.description.new);
      expect(access.description).toBe(delta.description.old.replace(words.oldPassage + " ", ""));
      expect(access.description).not.toContain("clarifying_question");
      expect(access.description).not.toContain("steering_choice");
      expect(access.description).not.toContain("menu's question test");
      expect(access.description).toContain("Paid private research is not shared");
      expect(later.description).toBe(delta.later_inputs.new);
      expect(later.description).toBe(delta.later_inputs.old.replace(words.oldPassage, W134_PASSAGE));
      expect(later.description).toContain(W134_PASSAGE);
      // Reinsert only the old two strings. The full canonical hash must recover the accepted W116 list.
      const prior = restoreW146(proposed, true);
      const priorAccess = prior.find(tool => tool.name === "manage_research_access")!;
      priorAccess.description = delta.description.old;
      (priorAccess.inputSchema.properties?.later_inputs as { description?: string }).description = delta.later_inputs.old;
      expect(digestCanonicalJson(prior)).toBe(digest.oldCandidateSha256);
      expect(version(prior)).toBe(digest.oldCandidateVersion);
      expect(Buffer.byteLength(JSON.stringify({ tools: prior }))).toBe(digest.jsonBytes.old);
    } else {
      expect(Buffer.byteLength(JSON.stringify({ tools: proposed }))).toBeLessThan(24700);
      expect(proposed.find(tool => tool.name === "get_protocol_manifest")?.description).toBe("Canonical protocol versions, identities and hashes.");
      expect(digest.newCandidateSha256).toBe(digest.oldCandidateSha256);
      expect(proposed.some(tool => tool.name === "manage_research_access")).toBe(false);
    }
    console.info(`W116 catalog ${surface}: ${version(current)} -> ${version(proposed)}, ${Buffer.byteLength(JSON.stringify({tools: current}))} -> ${Buffer.byteLength(JSON.stringify({tools: proposed}))} bytes`);
    console.info(`W134 digest ${surface}: ${digestCanonicalJson(current)} -> ${digestCanonicalJson(proposed)}`);
  }, 30000);

  it.each(["mcp", "claude"] as const)("W214 published comparison and outside-read words on %s", async surface => {
    const ordinary = await servedToolList(frozenSurfaceServer(surface));
    const candidate = await servedToolList(profile(surface));
    for (const tools of [ordinary, candidate]) {
      const final = tools.find(tool => tool.name === "finalize_research")!;
      expect(final.description).toContain(W214_NOTE);
      expect(final.description).not.toContain(W214_OLD_NOTE);
      expect(final.inputSchema.properties!.plain_answer_comparison).toMatchObject({ description: expect.stringContaining(W214_NOTE) });
      expect(final.inputSchema.properties!.plain_answer_comparison).not.toMatchObject({ description: expect.stringContaining(W214_SCHEMA_OLD) });
      expect(final.inputSchema.properties!.key_sources).toMatchObject({ items: { properties: { read_depth: {
        description: expect.stringContaining("outside full reading for lead_only with other_route: read and an accepted lead."),
      } } } });
    }
    expect(ordinary.find(tool => tool.name === "acquire_open_full_text")!.description).toContain(W214_COPY_NEW);
    expect(ordinary.find(tool => tool.name === "review_research_contribution")!.description).toContain(W214_PUBLICATION_NEW);
  });

  it("W219B names the conversation's withdrawn statements in the draft and both reference catalogs", async () => {
    const draft = finalizeResearchRuntimeInputSchema().shape.answer_draft.description;
    expect(draft).toContain("whether a statement taken back earlier in this conversation is still in the answer");
    expect(draft).not.toContain("named-harm screen, retractions,");
    for (const surface of ["mcp", "claude", "lean"] as const) {
      const published = await servedToolList(profile(surface));
      const final = published.find(tool => tool.name === "finalize_research")!;
      expect(final.inputSchema.properties!.carried_state).toMatchObject({ description: expect.stringContaining(W219_CARRY_NEW) });
      expect(final.inputSchema.properties!.carried_state).not.toMatchObject({ description: expect.stringContaining(W219_CARRY_OLD) });
    }
  });

  it("preserves the Gemini catalog without the final check too, and its existing smaller budget", async () => {
    const current = await servedToolList(profile("gemini", false, "off"));
    const proposed = await servedToolList(profile("gemini", true, "off"));
    expect(nonPresentation(proposed)).toStrictEqual(nonPresentation(current));
    expect(proposed.some(tool => tool.name === "finalize_research")).toBe(false);
    expect(proposed.some(tool => Object.hasOwn(tool.inputSchema.properties ?? {}, "run"))).toBe(false);
    expect(Buffer.byteLength(JSON.stringify({ tools: proposed }))).toBeLessThan(24500);
    const digest = (await w134Words()).catalogs["gemini-off"];
    expect(version(current)).toBe(digest.todayVersion);
    expect(version(proposed)).toBe(digest.oldCandidateVersion);
    expect(version(proposed)).toBe(digest.newCandidateVersion);
    expect(Buffer.byteLength(JSON.stringify({ tools: current }))).toBe(digest.jsonBytes.current);
    expect(Buffer.byteLength(JSON.stringify({ tools: proposed }))).toBe(digest.jsonBytes.new);
    expect(proposed.some(tool => tool.name === "manage_research_access")).toBe(false);
    console.info(`W134 digest gemini-off: ${digestCanonicalJson(current)} -> ${digestCanonicalJson(proposed)}`);
    console.info(`W116 catalog gemini-off: ${version(current)} -> ${version(proposed)}, ${Buffer.byteLength(JSON.stringify({tools: current}))} -> ${Buffer.byteLength(JSON.stringify({tools: proposed}))} bytes`);
  }, 30000);

  it("the plain menu field is only an alias: the same ask/go-on decisions and older names, with explicit ignored conflicts", () => {
    const menu = { research_target: "Synthetic clarification", tasks: [{ task: "Look up a named fact", kind: "study_search",
      could_change: "conclusion", sources: 1 }] };
    const decide = (fields: Record<string, unknown>) => {
      const read = readResearchMenu({ researchMenu: { ...menu, ...fields } });
      return { read, plan: planResearch(researchMenuSchema.parse(read.menu), DEFAULT_RESEARCH_STEERING) };
    };
    for (const value of ["none", "Which edition?"]) {
      const previous = decide({ steering_choice: value });
      const reference = decide({ clarifying_question: value });
      expect(reference.read.menu).toEqual(previous.read.menu);
      expect(reference.plan).toEqual(previous.plan);
    }
    const conflict = decide({ steering_choice: "none", clarifying_question: "Which edition?" });
    expect(conflict.plan).toEqual(decide({ steering_choice: "none" }).plan);
    expect(conflict.read.ignored).toContain("later_inputs.researchMenu.clarifying_question");
    // An undefined alias must not manufacture consent or allocation.
    expect(researchMenuSchema.parse(decide({ clarifying_question: "none" }).read.menu).person_answered).toBeUndefined();
  });

  it("isolates list and version across two signed-in dev accounts and every route, including rollback", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const issuerUrl = new URL("https://issuer.example/");
    const primaryResource = new URL("https://mcp.example/mcp");
    const claudeResource = new URL("https://mcp.example/mcp/claude");
    const service = new ResearchContributorAccessService({
      store: new InMemoryResearchContributorAccessStore(), identitySecret: Buffer.alloc(32, 71),
    });
    const chosen = "synthetic-reference-account", other = "synthetic-other-account";
    const key = service.accountKeyForSubject(chosen);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key + "," + service.accountKeyForSubject(other));
    vi.stubEnv("ASKRIGOR_TOOL_REFERENCE_CATALOG", "account");
    vi.stubEnv("ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY", key);
    vi.stubEnv("ASKRIGOR_LEAN_CHATGPT", "dev");
    vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", "on");
    const jwks = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "reference" }] });
    const oauth = (resourceUrl: URL) => createJwtOAuthResourceServer({ resourceUrl, issuerUrl, jwks, allowedClientIds: ["client"] });
    const server = createAskRigorHttpServer({
      publicServerEnabled: true, researchContributorAccessService: service,
      oauthResourceServer: oauth(primaryResource), claudeOAuthResourceServer: oauth(claudeResource),
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const bearer = async (subject: string, surface: FrozenSurface, scope = "research:use") => new SignJWT({
      iss: issuerUrl.href, aud: (surface === "claude" ? claudeResource : primaryResource).href,
      client_id: "client", scope, sub: subject,
    }).setExpirationTime("5m").setProtectedHeader({ alg: "RS256", kid: "reference" }).sign(privateKey);
    const rpc = async (surface: FrozenSurface, token: string | undefined, method = "tools/list", params?: unknown) => {
      const path = surface === "mcp" ? "/mcp" : "/mcp/" + surface;
      const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
        method: "POST",
        headers: { accept: "application/json, text/event-stream", "content-type": "application/json",
          ...(token === undefined ? {} : { authorization: "Bearer " + token }) },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params === undefined ? {} : { params }) }),
      });
      const wire = await response.text();
      const json = JSON.parse(response.headers.get("content-type")?.includes("text/event-stream")
        ? wire.match(/^data: (.+)$/mu)![1]! : wire);
      return { response, json };
    };
    const withVersion = (tools: Awaited<ReturnType<typeof servedToolList>>, surface: FrozenSurface, _candidate: boolean) => {
      const result = structuredClone(tools);
      const v = version(result);
      for (const t of result) {
        const field: any = t.inputSchema.properties?.tool_list_version;
        if (!field) continue;
        if (surface !== "gemini") field.description = toolListVersionDescription(v);
        else field.description = `${v} (send this tool-list version).`;
      }
      return result;
    };
    try {
      for (const surface of FROZEN_FIXTURE_SURFACES) {
        const a = await bearer(chosen, surface), b = await bearer(other, surface);
        const original = await servedToolList(frozenSurfaceServer(surface));
        const candidate = await servedToolList(profile(surface));
        const first = await rpc(surface, b);
        expect(first.response.status, surface).toBe(200);
        expect(first.json.result.tools, surface).toStrictEqual(withVersion(original, surface, false));
        const selected = await rpc(surface, a);
        expect(selected.response.status, surface).toBe(200);
        expect(selected.json.result.tools, surface).toStrictEqual(withVersion(candidate, surface, true));
        expect(selected.response.headers.get("cache-control"), surface).toContain("no-store");
        expect(selected.response.headers.get("cache-control"), surface).toContain("private");
        expect(selected.response.headers.get("cache-control"), surface).toContain("no-transform");
        if (surface === "gemini") expect(Buffer.byteLength(JSON.stringify(selected.json.result))).toBeLessThan(24700);
        // Cache may not bleed either direction after serving a candidate.
        expect((await rpc(surface, b)).json.result.tools, surface).toStrictEqual(withVersion(original, surface, false));
        // The version that the candidate publishes is the one its own server compares with.
        const manifest = (declared: string) => rpc(surface, a, "tools/call", { name: "get_protocol_manifest",
          arguments: { protocol: "hrp", tool_list_version: declared } });
        expect(resultText((await manifest(version(candidate))).json.result)).not.toContain(TOOL_LIST_REFRESH_SENTENCE);
        expect(resultText((await manifest(version(original))).json.result)).toContain("older than the tools AskRigor now serves");
      }
      const current = withVersion(await servedToolList(frozenSurfaceServer("mcp")), "mcp", false);
      const a = await bearer(chosen, "mcp");
      expect((await rpc("mcp", undefined)).json.result.tools).toStrictEqual(current);
      expect((await rpc("mcp", await bearer(chosen, "mcp", "cases:review"))).json.result.tools).toStrictEqual(current);
      vi.stubEnv("ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY", key.slice(0, 12));
      expect((await rpc("mcp", a)).json.result.tools).toStrictEqual(current);
      vi.stubEnv("ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY", key + "," + service.accountKeyForSubject(other));
      expect((await rpc("mcp", a)).json.result.tools).toStrictEqual(current);
      vi.stubEnv("ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY", key);
      vi.stubEnv("ASKRIGOR_TOOL_REFERENCE_CATALOG", "off");
      expect((await rpc("mcp", a)).json.result.tools).toStrictEqual(current);
    } finally {
      server.close();
      await once(server, "close");
    }
  }, 60000);

  it("short-catalog error references use the candidate text only for the selected account", async () => {
    const operation = RESEARCH_OPERATIONS.find(op => op.name === "finalize_research")!;
    const old = (operation.mcpConfig as { description: string }).description;
    const revised = candidateFullReferenceText(operation.name, old);
    expect(revised).not.toBe(old);
    const error = { content: [{ type: "text" as const, text: "Synthetic refused call" }], isError: true };
    const success = { content: [{ type: "text" as const, text: "Synthetic successful call" }] };
    const withError = async () => error;
    const withSuccess = async () => success;
    const ordinary = await leanPublication(operation, withError).withReference({});
    const candidate = await leanPublication(operation, withError, true).withReference({});
    expect(ordinary.content).toContainEqual({ type: "text", text: expect.stringContaining(old) });
    expect(candidate.content).toContainEqual({ type: "text", text: expect.stringContaining(revised) });
    expect(candidate.content).toContainEqual({ type: "text", text: expect.stringContaining("It earns no AskRigor full-text or audit credit.") });
    expect(candidate.content).not.toContainEqual({ type: "text", text: expect.stringContaining(old) });
    expect(await leanPublication(operation, withSuccess, true).withReference({})).toBe(success);
    expect(await leanPublication(operation, withSuccess).withReference({})).toBe(success);
  });

  it("W134 short error reference teaches the alias only in later_inputs", async () => {
    const operation = RESEARCH_OPERATIONS.find(op => op.name === "manage_research_access")!;
    const error = { content: [{ type: "text" as const, text: "Synthetic refused call" }], isError: true };
    const result = await leanPublication(operation, async () => error, true).withReference({});
    const words = await w134Words();
    const full = words.changes.mcp;
    const reference = result.content.find(item => item.type === "text" && item.text.startsWith("Reference for manage_research_access"));
    expect(reference?.type).toBe("text");
    if (reference?.type !== "text") throw new Error("Missing short error reference");
    expect(reference.text.split("\n")[1]).toBe(full.description.new);
    expect(reference.text).toContain("later_inputs: " + full.later_inputs.new);
    expect(reference.text).not.toContain(words.oldPassage);
    expect(reference.text.split(W134_PASSAGE)).toHaveLength(2);
  });

  it("metadata trial never changes runtime refusals or calls save/lesson storage without the user's agreement", async () => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-reference-test-not-a-real-secret-46");
    const capture = async (plainReferenceCatalog: boolean) => {
      const findingsSave = vi.fn(async () => { throw new Error("unexpected findings save"); });
      const lessonSubmission = vi.fn(async () => { throw new Error("unexpected lesson save"); });
      const server = createAskRigorServer("standard", { plainReferenceCatalog, findingsSave, lessonSubmission });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: "reference-contract", version: "1" });
      try {
        await server.connect(serverTransport);
        await client.connect(clientTransport);
        // Read the exact candidate or old list first, then call the same registered handlers.
        await client.listTools();
        const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
        const lesson = await call("submit_lesson_candidate", {});
        const save = await call("save_research_findings", {});
        expect(lesson.isError).toBe(true);
        expect(save.isError).toBe(true);
        expect(findingsSave).not.toHaveBeenCalled();
        expect(lessonSubmission).not.toHaveBeenCalled();
        const final = await call("finalize_research", { receipts: ["rr1~not-a-valid-receipt"], research_target: "Synthetic reference question",
          research_depth: "deep", treatment_choice: "not_compared", community_evidence: "not_relevant",
          not_relevant_basis: "emergency_before_triage", not_relevant_reason: "Synthetic fixture",
          key_sources: [], answer_draft: "A synthetic draft." });
        // The check's actual status and requirements, not its random round identifier or signed timestamp.
        const value = final.structuredContent as Record<string, unknown> | undefined;
        expect(value).toBeDefined();
        return { lesson: lesson.isError, save: save.isError, status: value?.status, steps: value?.next_steps, limits: value?.limits };
      } finally { await client.close(); await server.close(); }
    };
    expect(await capture(true)).toEqual(await capture(false));
  }, 30000);
});
