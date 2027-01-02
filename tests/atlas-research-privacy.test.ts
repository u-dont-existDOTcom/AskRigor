import { afterEach, describe, expect, it, vi } from "vitest";
import { researchAccountKeyForSubject, type ResearchPrivacy, type ResearchRecordStep } from "@askrigor/evidence-repository";
import type { AtlasResearchRecord } from "../apps/research-mcp/src/atlas/research-record-pages.js";
import { FINALIZE_RESEARCH_CONTRACT } from "../apps/research-mcp/src/research-finalization-gate.js";
import { bytes, closeAtlasServers, fixture, OTHER_SUBJECT, SUBJECT, tokenFor } from "./helpers/atlas-participation-fixture.js";

afterEach(closeAtlasServers);

const account = "/atlas/account";
const privacy = `${account}/research-privacy`;
const preview = `${privacy}/preview`;
const select = `${privacy}/select`;
const topic = "saffron";
const first = "Saffron flowers in autumn & needs sunlight.";
const second = "Saffron grows from corms.";
const foreign = "Saffron from another garden.";
const key = researchAccountKeyForSubject(bytes(11), SUBJECT);
const otherKey = researchAccountKeyForSubject(bytes(11), OTHER_SUBJECT);
const group = "a".repeat(64);

async function setup(withRevision = false, learning?: boolean) {
  const saved = new Map([[key, `${first}\n${second}`], [otherKey, foreign]]);
  const levels = new Map<string, ResearchPrivacy>([[key, "personalized"], [otherKey, "personalized"]]);
  const steps = vi.fn(async (id: string, groupId: string): Promise<ResearchRecordStep[]> => {
    if (groupId !== group || !saved.has(id)) return [];
    return [{ id: "1", receivedAt: "2026-12-01T00:00:00Z", route: "/mcp", app: "chatgpt", tool: "finalize_research",
      outcome: "answered", cut: false, arguments: { answer_draft: "Saffron unreviewed text" },
      result: { structuredContent: { contract: FINALIZE_RESEARCH_CONTRACT, status: "ready",
        answer_checked: true, checked_answer: saved.get(id) } } }];
  });
  const record: AtlasResearchRecord = {
    geminiFinalCheckMode: "off", isDevAccount: () => false,
    enabled: async () => false, setPreference: vi.fn(async () => false),
    async list(id) {
      return { groups: saved.has(id) ? [{ id: group, day: "2026-12-01", app: "chatgpt", question: null,
        stepCount: 1, finalized: true, findingsSaved: false }] : [], notices: [] };
    },
    steps, ungroupedTimelineIds: async () => [], exportIds: async () => [], stepsById: async () => [],
    deleteConfirmed: vi.fn(async () => false),
  };
  const revisions = new Map([[key,0],[otherKey,0]]);
  const write = vi.fn(async (id: string, level: ResearchPrivacy, expected?: ResearchPrivacy, revision?: string) => {
    if (expected !== undefined && levels.get(id) !== expected) return false;
    if (withRevision && revision !== String(revisions.get(id))) return false;
    levels.set(id, level); revisions.set(id,(revisions.get(id) ?? 0)+1); return true;
  });
  const read = vi.fn(async (id: string) => levels.get(id));
  const f = await fixture({ researchRecord: record, researchPrivacy: { read, write },
    ...(withRevision ? { privacyChoiceRevision: async (id: string) => String(revisions.get(id)) } : {}),
    ...(learning === undefined ? {} : {conversationLearning: {read: async () => learning, write: async () => false}}) });
  const cookie = await f.signIn();
  const other = await f.signIn(OTHER_SUBJECT);
  const initialPage = await f.get(account, cookie);
  expect(initialPage.response.status,initialPage.body.slice(0,240)).toBe(200);
  const page = initialPage.body;
  const fields = { csrf: tokenFor(page, preview), topic };
  return { ...f, page, fields, cookie, other, record, steps, read, write, saved };
}

function selectionFields(body: string) {
  const ids = [...body.matchAll(/name="passage" value="([0-9a-f]{64})"/gu)].map(match => match[1]!);
  const snapshot = /name="snapshot" value="([0-9a-f]{64})"/u.exec(body)![1]!;
  return { ids, selection: { topic, snapshot, csrf: tokenFor(body, select), passage: ids[0]! } };
}

async function privateResponse(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const policy = response.url.endsWith(preview) ? "same-origin" : "no-referrer";
  expect(response.headers.get("referrer-policy")).toBe(policy);
  expect(response.headers.get("x-robots-tag")).toContain("noindex");
  expect(response.headers.get("location")).toBeNull();
  expect(response.url).not.toContain(topic);
  const body = await response.text();
  expect(body).toContain(`<meta name="referrer" content="${policy}">`);
  expect(body).not.toContain("<script");
  expect(body).not.toContain(key);
  expect(body).not.toContain(group);
  return body;
}

describe("Personalized research on the private account page", () => {
  it("shows only meaningful choices, including when learning can be chosen but starts off", async () => {
    const offered = await setup(false,false);
    expect(offered.page).toContain("Minimal and Balanced keep the same amount unless you turn learning on below.");
    expect(offered.page).toContain("With learning on at Balanced or Personalized, your AI reads a list of rule names when a follow-up changes an answer, using a little of your own AI allowance.");
    expect(offered.page).toContain('min="1" max="3" step="1"');
    expect(offered.page).toContain('label="Balanced"');
    offered.saved.delete(key);
    const empty = (await offered.get(account,offered.cookie)).body;
    expect(empty).toContain('min="1" max="2" step="1" value="2"');
    expect(empty).toContain("Personalized works like Balanced");
    expect(empty).not.toContain('label="Personalized"');
    expect(empty).not.toContain(preview);
    const noLearning = await setup();
    expect(noLearning.page).toContain('min="1" max="3" step="2"');
    expect(noLearning.page).not.toContain('label="Balanced"');
    expect(noLearning.page).not.toContain("Conversation learning is off.");
    expect(noLearning.page).not.toContain("using a little of your own AI allowance.");
    noLearning.saved.delete(key);
    const neither = (await noLearning.get(account,noLearning.cookie)).body;
    expect(neither).not.toContain('id="privacy-level"');
    expect(neither).not.toContain(preview);
    expect(offered.write).not.toHaveBeenCalled();
    expect(noLearning.write).not.toHaveBeenCalled();
  });
  it("refuses an old tab even after the privacy level goes away and comes back", async () => {
    const f = await setup(true);
    const { cookie } = f;
    const fields = (page: string, previous: string, level: string) => ({
      csrf: tokenFor(page, privacy), previous, level, revision: /name="revision" value="([0-9]+)"/u.exec(page)![1]!,
    });
    const stale = fields(f.page,"personalized","1");
    expect((await f.post(privacy, {...stale,level:"1"}, {cookie})).status).toBe(303);
    expect((await f.post(privacy, fields((await f.get(account,cookie)).body,"minimal","3"), {cookie})).status).toBe(303);
    expect((await f.post(privacy, stale, {cookie})).status).toBe(409);
    expect((await f.post(privacy, {...stale,revision:""}, {cookie})).status).toBe(409);
  });
  it("reads no answer until a private POST, then offers only unchecked matches and prepares only selected server text", async () => {
    const f = await setup();
    const { cookie, other, fields } = f;
    expect(f.page).toContain(`method="post" action="${preview}"`);
    expect(f.page).toContain("last four steps of up to ten recent finalized research records");
    expect(f.page).toContain("This can miss earlier answers");
    expect(f.page).not.toContain(second);
    expect(f.steps).not.toHaveBeenCalled();
    for (const path of [preview, select]) expect((await f.get(path, cookie)).response.status).toBe(405);
    expect((await f.post(preview, fields)).status).toBe(403);
    expect((await f.post(preview, fields, { cookie: other })).status).toBe(403);
    expect((await f.post(preview, fields, { cookie, origin: "https://other.example" })).status).toBe(403);
    expect((await f.post(preview, { ...fields, csrf: tokenFor(f.page, privacy) }, { cookie })).status).toBe(403);
    for (const invalid of [" ", "s".repeat(321)]) {
      expect((await f.post(preview, { ...fields, topic: invalid }, { cookie })).status).toBe(400);
    }
    expect(f.steps).not.toHaveBeenCalled();
    const body = await privateResponse(await f.post(preview, { ...fields, accountKey: otherKey }, { cookie }));
    expect(f.steps.mock.calls.map(([id]) => id)).toEqual([key]);
    expect(body).toContain(first.replace("&", "&amp;"));
    expect(body).toContain(second);
    expect(body).not.toContain(foreign);
    expect(body).not.toContain("unreviewed text");
    expect(body).not.toMatch(/type="checkbox"[^>]*\bchecked\b/u);
    expect(body).not.toContain("<textarea");
    const { selection, ids } = selectionFields(body);
    expect(ids).toHaveLength(2);
    const chosen = await privateResponse(await f.post(select, { ...selection, text: "forged", accountKey: otherKey }, { cookie }));
    expect(f.steps.mock.calls.map(([id]) => id)).toEqual([key, key]);
    expect(chosen).toContain('id="selected-passages"');
    expect(chosen).toContain("for this question only, copy and paste");
    expect(chosen).toContain(`>${first.replace("&", "&amp;")}</textarea>`);
    for (const absent of [second, foreign, "forged", 'name="topic"', 'name="passage"']) expect(chosen).not.toContain(absent);
    expect(f.write).not.toHaveBeenCalled();
    expect(f.record.setPreference).not.toHaveBeenCalled();
    expect(f.record.deleteConfirmed).not.toHaveBeenCalled();
  });

  it("rejects tokens from a different session or action, forged selections, changed records and a changed level", async () => {
    const f = await setup();
    const { cookie, other, fields } = f;
    const { selection } = selectionFields(await privateResponse(await f.post(preview, fields, { cookie })));
    const otherPage = (await f.get(account, other)).body;
    const theirs = await privateResponse(await f.post(preview, { csrf: tokenFor(otherPage, preview), topic }, { cookie: other }));
    expect(theirs).toContain(foreign);
    expect(theirs).not.toContain(second);
    const foreignId = selectionFields(theirs).selection.passage;
    expect((await f.post(select, selection, { cookie: other })).status).toBe(403);
    expect((await f.post(select, selection, { cookie, origin: null, referer: f.base + preview })).status).toBe(200);
    expect((await f.post(select, selection, { cookie, origin: null })).status).toBe(403);
    expect((await f.post(select, { ...selection, csrf: fields.csrf }, { cookie })).status).toBe(403);
    expect((await f.post(select, { ...selection, snapshot: "f".repeat(64) }, { cookie })).status).toBe(403);
    const { passage, ...empty } = selection;
    expect((await f.post(select, empty, { cookie })).status).toBe(400);
    for (const id of [foreignId, "0".repeat(64), "invalid"]) {
      expect((await f.post(select, { ...selection, passage: id }, { cookie })).status).toBe(400);
    }
    const duplicate = new URLSearchParams(selection);
    duplicate.append("passage", passage);
    expect((await fetch(f.base + select, { method: "POST", headers: { cookie, origin: f.base }, body: duplicate })).status).toBe(400);
    expect((await f.post(select, { ...selection, topic: "flowers" }, { cookie })).status).toBe(409);
    f.saved.set(key, "Saffron now grows somewhere else.");
    expect((await f.post(select, selection, { cookie })).status).toBe(409);
    f.saved.delete(key);
    expect((await f.post(select, selection, { cookie })).status).toBe(409);
    const emptyPage = (await f.get(account, cookie)).body;
    expect(emptyPage).not.toContain('id="privacy-level"');
    expect(emptyPage).not.toContain(preview);
    f.saved.set(key, `${first}\n${second}`);
    for (const level of ["1"]) {
      expect((await f.post(privacy, { csrf: tokenFor(f.page, privacy), level, previous: "personalized" }, { cookie })).status).toBe(303);
      expect((await f.get(account, cookie)).body).not.toContain(preview);
      f.steps.mockClear();
      expect((await f.post(preview, fields, { cookie })).status).toBe(403);
      expect((await f.post(select, selection, { cookie })).status).toBe(403);
      expect(f.steps).not.toHaveBeenCalled();
    }
    expect((await f.post(privacy, { csrf: tokenFor(f.page, privacy), level: "3", previous: "personalized" }, { cookie })).status).toBe(409);
  });

  it("rechecks Personalized immediately before writing both preview and selection, even if the read fails", async () => {
    const f = await setup();
    const { cookie, fields } = f;
    const { selection } = selectionFields(await privateResponse(await f.post(preview, fields, { cookie })));
    for (const [path, form] of [[preview, fields], [select, selection]] as const) {
      for (const late of ["minimal", "balanced", undefined, "throws"] as const) {
        f.read.mockClear();
        f.steps.mockClear();
        f.read.mockResolvedValueOnce("personalized");
        if (late === "throws") f.read.mockRejectedValueOnce(new Error("synthetic privacy read failure"));
        else f.read.mockResolvedValueOnce(late);
        const response = await f.post(path, form, { cookie });
        expect(response.status, path + "/" + late).toBe(late === "throws" ? 503 : 403);
        expect(f.read.mock.calls).toEqual([[key], [key]]);
        expect(f.steps.mock.calls.map(([id]) => id)).toEqual([key]);
        const body = await response.text();
        for (const absent of [first, first.replace("&", "&amp;"), second, foreign, "synthetic privacy read failure"]) {
          expect(body).not.toContain(absent);
        }
      }
    }
  });

  it("escapes the topic, distinguishes no matches and refuses an unavailable record", async () => {
    const f = await setup();
    const { cookie, fields } = f;
    const escaped = await privateResponse(await f.post(preview, { ...fields, topic: 'saffron"><&' }, { cookie }));
    expect(escaped).toContain('name="topic" value="saffron&quot;&gt;&lt;&amp;"');
    const none = await privateResponse(await f.post(preview, { ...fields, topic: "alpine" }, { cookie }));
    expect(none).toContain("No matching passages found in the recent steps checked");
    expect(none).not.toContain(select);
    f.record.list = async () => { throw new Error("synthetic store outage"); };
    expect((await f.get(account, cookie)).body).not.toContain(preview);
    const response = await f.post(preview, fields, { cookie });
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).not.toContain("synthetic store outage");
  });
});
