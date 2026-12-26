import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FULL_CALL_LOG_TRUNCATED, researchAccountKeyForSubject, type ResearchRecordGroup, type ResearchRecordStep } from "@askrigor/evidence-repository";
import { decodeResearchRecordAttachment, RESEARCH_RECORD_DATA_HEADING, verifyResearchRecordDownload } from "../apps/research-mcp/src/atlas/research-record-download.js";
import { researchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { geminiFinalCheckModeFromEnv } from "../apps/research-mcp/src/config.js";
import {
  privateRecordPageProblems, RECORD_PAGE_SIZE, RECORD_PATH, type AtlasResearchRecord,
} from "../apps/research-mcp/src/atlas/research-record-pages.js";
import {
  closeAtlasServers, fixture, OTHER_SUBJECT, SUBJECT, tokenFor,
} from "./helpers/atlas-participation-fixture.js";

afterEach(closeAtlasServers);

const grouped = "a".repeat(64);
const otherGroup = "b".repeat(64);
const stamp = "2026-10-26T00:00:00.000000Z";
const privateWords = "ARF-1000 <script>youtube.com</script>";

function group(id: string, stepCount: number): ResearchRecordGroup {
  return { id, day: stamp.slice(0, 10), question: `Which paper covers ${privateWords}?`, app: "chatgpt",
    stepCount, finalized: true, findingsSaved: true };
}

function step(number: number): ResearchRecordStep {
  return { id: String(number), receivedAt: stamp, app: "chatgpt", route: "/mcp", outcome: "answered",
    tool: "search_pubmed", arguments: number === 3 ? null : { query: `Private words ${number}` },
    result: number === 3 ? '{"arguments":{"query":"incomplete' + FULL_CALL_LOG_TRUNCATED : { content: [{ type: "text", text: privateWords }], structuredContent: {
      pagination: { returned: 2 }, raw_metadata: { total_count: 54 }, data: [1, 2],
    } }, cut: number === 3 };
}

function projectedFixtureRow(row: ResearchRecordStep): ResearchRecordStep {
  return row.cut ? { ...row, arguments: {}, result: { omitted: "incomplete_full_call_payload" } } : row;
}

function deleteFields(body: string, action: string) {
  const form = body.split(`action="${action}"`)[1]?.split("</form>")[0] ?? "";
  const snapshot = form.match(/name="snapshot" value="([a-f0-9]{64})"/u)?.[1];
  if (!snapshot) throw new Error("Missing deletion snapshot");
  return { csrf: tokenFor(body, action), snapshot };
}

const forgetAction = "/atlas/account/delete";

function forgetRecordFields(page: string) {
  const form = page.split(`action="${forgetAction}"`)[1]?.split("</form>")[0] ?? "";
  const recordCsrf = form.match(/name="recordCsrf" value="([^"]+)"/u)?.[1];
  const recordSnapshot = form.match(/name="recordSnapshot" value="([a-f0-9]{64})"/u)?.[1];
  if (!recordCsrf || !recordSnapshot) throw new Error("Missing account deletion snapshot or token");
  return { form, fields: { csrf: tokenFor(page, forgetAction), confirm: "yes", return: "/atlas/account", recordCsrf, recordSnapshot } };
}

async function researchFixture(dev = false, subject = SUBJECT) {
  let key = "";
  let active = true;
  let enabled = dev;
  const rows = new Map([[grouped, Array.from({ length: 7 }, (_, i) => step(i + 1))], ["ungrouped", [step(8)]]]);
  // One stored step can belong to two researches when two final checks verify the same receipt.
  const allById = () => new Map([...rows.values()].flat().map((step) => [step.id, step]));
  const registrationIds = new Set<string>();
  const record: AtlasResearchRecord = {
    get geminiFinalCheckMode() { return geminiFinalCheckModeFromEnv(); },
    isDevAccount: (account) => dev && account === key,
    async enabled(account) { return active && account === key && enabled; },
    async setPreference(account, choice) {
      if (!active || account !== key) return false;
      enabled = choice;
      return true;
    },
    async list(account) {
      return account !== key ? { groups: [], notices: [] } : {
        groups: [...rows].map(([id, steps]) => group(id, steps.length)),
        notices: [{ day: "2026-10-26", kind: "failed", count: 3 }, { day: "2026-10-25", kind: "cut", count: 1 }],
      };
    },
    async steps(account, id, options = {}) {
      const own = account === key ? rows.get(id) ?? [] : [];
      const start = options.after ? own.findIndex((row) => row.id === options.after!.id) + 1 : options.offset ?? 0;
      return own.slice(start, start + (options.limit ?? own.length));
    },
    async exportIds(account, groupId) {
      if (account !== key) return [];
      const scope = groupId === "all" ? [...allById().values()] : rows.get(groupId) ?? [];
      return [...scope].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt) || Number(BigInt(a.id) - BigInt(b.id)))
        .map((step) => step.id);
    },
    async ungroupedTimelineIds(account, options = {}) {
      const ungrouped = new Set((rows.get("ungrouped") ?? []).map(row => row.id));
      const all = await record.exportIds(account, "all");
      const timeline = all.filter(id => options.allSteps || ungrouped.has(id) || registrationIds.has(id))
        .map(id => ({ id, registrationDivider: registrationIds.has(id) }));
      const start = options.offset ?? 0;
      return timeline.slice(start, start + (options.limit ?? timeline.length));
    },
    async stepsById(account, ids) {
      const all = allById();
      return account === key ? ids.flatMap((id) => all.has(id) ? [all.get(id)!] : []) : [];
    },
    deleteConfirmed: vi.fn(async (account, scope, expected) => {
      const current = [...rows].filter(([id]) => scope === "all" || id === scope)
        .map(([id, steps]) => ({ id, stepCount: steps.length })).sort((a, b) => a.id.localeCompare(b.id));
      if (account !== key || JSON.stringify(current) !== JSON.stringify(expected)) return false;
      for (const group of expected) rows.delete(group.id);
      return true;
    }),
  };
  const f = await fixture({ researchRecord: record });
  key = researchAccountKeyForSubject(f.settings.identitySecret, subject);
  return { ...f, rows, key, record, registrationIds, revoke() { active = false; if (!dev) rows.clear(); }, cookie: await f.signIn(subject), other: await f.signIn(subject === SUBJECT ? OTHER_SUBJECT : SUBJECT) };
}

describe("the signed-in Atlas research record", () => {
  it("shows an omitted YouTube result and its error code on the signed-in step page", async () => {
    const f = await researchFixture();
    f.rows.set(grouped, [{ ...step(1), tool: "get_youtube_video", outcome: "refused",
      result: { omitted: "youtube_result", error_code: "invented_refusal" } }]);
    const { body } = await f.get(`${RECORD_PATH}/${grouped}`, f.cookie);
    expect(body).toContain("What YouTube returned for this step is not kept.");
    expect(body).toContain("invented_refusal");
    expect(body).not.toContain("youtube_result");
    const planted = "invented-pinecone-canary";
    f.rows.set(grouped, [{ ...step(1), tool: "get_youtube_video", result: { structuredContent: { title: planted } } }]);
    const legacy = await f.get(`${RECORD_PATH}/${grouped}`, f.cookie);
    expect(legacy.body).not.toContain(planted);
    expect(legacy.body).toContain("What YouTube returned for this step is not kept.");
  });

  it.each([false, true])("explains what the research record saves and when it is deleted (developer %s)", async (dev) => {
    const f = await researchFixture(dev);
    const { body } = await f.get("/atlas/account", f.cookie);
    expect(body.replace(/\s+/gu, " ")).toContain(
      "Save what your app sends to each AskRigor tool and what the tool returns, including private details. " +
      "Results of YouTube tools are never kept, here or in the call log. In structured inputs, YouTube video and channel IDs, " +
      "video addresses, page markers and YouTube receipts are replaced with fingerprints. Your AI’s search words and notes stay, " +
      "even if they contain a video address or ID. You cannot use a fingerprint to make the same tool call again. AskRigor keeps your record until you delete it" +
      (dev ? ". Revoking research access stops recording and keeps your saved steps."
        : " or revoke research access. Revoking research access deletes your saved steps."));
  });

  it("shows groups, losses by UTC day, and what AskRigor never sees, on the owning account alone", async () => {
    const f = await researchFixture();
    const account = await f.get("/atlas/account", f.cookie);
    expect(account.response.status).toBe(200);
    expect(account.response.headers.get("cache-control")).toBe("private, no-store");
    expect(account.body).toContain("My research record");
    expect(account.body).toContain("Without it, AskRigor cannot tell two parallel Gemini chats apart.");
    expect(account.body).toContain("Which paper covers ARF-1000 &lt;script&gt;youtube.com&lt;/script&gt;?");
    expect(account.body).toContain("2026-10-26 (UTC) · ChatGPT · 7 steps · Reached final check · Findings saved");
    expect(account.body).toContain("Ungrouped steps");
    expect(account.body).toContain("2026-10-26 (UTC) · 3 steps that could not be saved");
    expect(account.body).toContain("2026-10-25 (UTC) · 1 step with only part of the call saved");
    const disclosure = account.body.replace(/\s+/gu, " ");
    expect(disclosure).toContain("AskRigor sees what your app sends in a tool call.");
    expect(disclosure).toContain("your record can include a plain answer your AI registers before the research or a draft it sends in a research note.");
    expect(disclosure).toContain("Either can be saved even if your AI never runs the final check.");
    expect(disclosure).toContain("AskRigor cannot see your AI's own reasoning, the text it writes between calls, or pages it reads with its own browser.");
    expect(account.body).not.toContain("<script>");
    expect((await f.get("/atlas/account", f.other)).body).not.toContain("Which paper");
    expect((await f.get("/atlas/account")).body).not.toContain("Keep my research record");
    for (const suffix of ["", "/download"]) {
      const path = `${RECORD_PATH}/${grouped}${suffix}`;
      const otherAccount = await f.get(path, f.other);
      const signedOut = await f.get(path);
      expect(otherAccount.response.status).toBe(404);
      expect(signedOut.response.status).toBe(403);
      for (const denied of [otherAccount, signedOut]) {
        expect(denied.response.headers.get("content-disposition")).toBeNull();
        expect(denied.body).not.toContain("Which paper covers");
        expect(denied.body).not.toContain("Private words");
      }
    }
    expect(privateRecordPageProblems('<pre class="record-text"><script>alert(1)</script></pre>')).toContain("script");
    expect(privateRecordPageProblems('<a href="https://youtube.com">paper</a>')).toContain("youtube_link");
  });

  it.each([false, true])("shows the six-tool offer only for the catalog served to the account (dev %s)", async (dev) => {
    const f = await researchFixture(dev);
    const offered = async () => (await f.get("/atlas/account", f.cookie)).body.includes("six of its tools");
    const trial = { claimAccounting: false, hrpCore: false, indirectEvidence: false, geminiFinalCheck: true };
    try {
      for (const [mode, expected] of [["on", true], ["off", false], ["dev", dev], ["trial", false]] as const) {
        vi.stubEnv("ASKRIGOR_GEMINI_FINAL_CHECK", mode);
        expect(await offered(), mode).toBe(expected);
      }
      researchTrialWindows.set(f.key, { ...trial, minutes: 1 });
      expect(await offered(), "active trial").toBe(dev);
    } finally {
      researchTrialWindows.set(f.key, { ...trial, minutes: 0 });
      vi.unstubAllEnvs();
    }
  });

  it("shows paged, folded steps and downloads the complete research in order with no HTML interpretation", async () => {
    const f = await researchFixture();
    const path = `${RECORD_PATH}/${grouped}`;
    f.rows.set(grouped, Array.from({ length: 150 }, (_, i) => step(i + 1)));
    f.rows.set("ungrouped", [step(151)]);
    f.rows.get(grouped)![0] = { ...step(1), tool: "continue_open_full_text", arguments: { document_handle: "example" },
      result: { structuredContent: { source: { primary_identifier: "PMC12345" }, blocks: ["text", "more text"] } } };
    const page = await f.get(path, f.cookie);
    expect(page.response.status).toBe(200);
    expect(page.response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(page.body.match(/<details>/gu)).toHaveLength(25);
    expect(page.body).toContain("continue_open_full_text · PMC12345 · 2 text blocks · answered");
    expect(page.body).toContain("search_pubmed · Private words 2 · 2 returned · 54 found · answered");
    expect(page.body).toContain("Only part of this call was saved.");
    expect(page.body).toContain("&lt;script&gt;youtube.com&lt;/script&gt;");
    expect(page.body).toContain("Next steps");
    for (const offset of [0, 25, 50, 75, 100, 125]) {
      const body = offset === 0 ? page.body : (await f.get(`${path}?offset=${offset}`, f.cookie)).body;
      expect(body.match(/<details>/gu)).toHaveLength(25);
      expect(body).not.toMatch(/<details[^>]*\bopen\b/u);
      expect(body).toContain(`<ol start="${offset + 1}">`);
      if (offset < 125) expect(body).toContain(`href="${path}?offset=${offset + 25}">Next steps`);
      else expect(body).not.toContain("Next steps");
    }
    expect((await f.get(`${path}?offset=-1`, f.cookie)).response.status).toBe(400);
    const download = await f.get(`${path}/download`, f.cookie);
    expect(download.response.headers.get("cache-control")).toBe("private, no-store");
    expect(download.response.headers.get("content-disposition")).toContain("attachment");
    expect(download.response.headers.get("content-type")).toMatch(/^text\/plain; charset=utf-8$/u);
    const data = decodeResearchRecordAttachment(download.body);
    verifyResearchRecordDownload(data);
    expect(data).toMatchObject({ research: grouped, stepCount: 150, steps: f.rows.get(grouped)!.map(projectedFixtureRow) });
    expect((await f.get(`${RECORD_PATH}/ungrouped`, f.cookie)).body).toContain("Private words 151");
  });

  it("gives every signed-in download a unique portable name without account, question or group identifiers", async () => {
    const first = await researchFixture();
    const second = await researchFixture(false, OTHER_SUBJECT);
    first.rows.set(otherGroup, [step(9)]);
    const nameFor = async (account: typeof first, id: string, label: string) => {
      const download = await account.get(`${RECORD_PATH}/${id}/download`, account.cookie);
      expect(download.response.status).toBe(200);
      const name = download.response.headers.get("content-disposition");
      const utc = String.raw`\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z`;
      const uuid = "[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
      expect(name).toMatch(new RegExp(`^attachment; filename="askrigor-${label}-${utc}-${uuid}\\.txt"$`, "u"));
      return name;
    };
    const names = [await nameFor(first, grouped, "research"), await nameFor(first, grouped, "research")];
    first.rows.get(grouped)!.push(step(10));
    names.push(await nameFor(first, grouped, "research"), await nameFor(first, otherGroup, "research"),
      await nameFor(second, grouped, "research"), await nameFor(first, "all", "whole-record"),
      await nameFor(first, "ungrouped", "ungrouped-steps"));
    expect(new Set(names).size).toBe(names.length);
  });

  it("explains the separate full call log beside each record deletion checkbox", async () => {
    const f = await researchFixture();
    const account = await f.get("/atlas/account", f.cookie);
    const detail = await f.get(`${RECORD_PATH}/${grouped}`, f.cookie);
    const ungrouped = await f.get(`${RECORD_PATH}/ungrouped`, f.cookie);
    const notice = "Deleting a step also deletes its matching copy in the full call log. " +
      "If “Keep my full call log” is on, a copy AskRigor cannot match to a saved step can stay in that log for up to 30 days after the call. " +
      "Turning off the full call log deletes that log.";
    for (const [body, action] of [
      [account.body, forgetAction],
      [account.body, `${RECORD_PATH}/delete-all`],
      [detail.body, `${RECORD_PATH}/${grouped}/delete`],
      [ungrouped.body, `${RECORD_PATH}/ungrouped/delete`],
    ] as const) {
      const form = body.split(`action="${action}"`)[1]?.split("</form>")[0] ?? "";
      expect(form).toContain(`${notice}</label>`);
    }
  });

  it("inserts registration dividers in time order without claiming or erasing nearby steps", async () => {
    const f = await researchFixture();
    const registration = (n: number, question: string) => ({ ...step(n), tool: "manage_research_access",
      arguments: { action: "register_plain_answer", plainAnswer: { researchTarget: question, text: "Private draft." } } });
    const first = registration(1, "East question?");
    const last = registration(RECORD_PAGE_SIZE + 1, "West question?");
    f.registrationIds.add(first.id);
    f.registrationIds.add(last.id);
    f.rows.set(grouped, [first]);
    f.rows.set(otherGroup, [last]);
    const ungrouped = Array.from({ length: RECORD_PAGE_SIZE - 1 }, (_, i) => step(i + 2));
    ungrouped.push(step(RECORD_PAGE_SIZE + 2));
    f.rows.set("ungrouped", ungrouped);
    const path = `${RECORD_PATH}/ungrouped`;
    const label = "Registration in time order only. Nearby steps may belong to other researches.";
    const page = await f.get(path, f.cookie);
    expect(page.response.status).toBe(200);
    expect(page.body).toContain(label);
    expect(page.body.indexOf("East question?")).toBeLessThan(page.body.indexOf("Private words 2"));
    expect(page.body).not.toContain("West question?");
    expect(page.body).toContain(`Delete 0 researches and ${ungrouped.length} ungrouped steps.`);
    const next = await f.get(`${path}?offset=${RECORD_PAGE_SIZE}`, f.cookie);
    expect(next.body).toContain("West question?");
    expect(next.body).not.toContain("East question?");
    const download = await f.get(`${path}/download`, f.cookie);
    const data = decodeResearchRecordAttachment(download.body);
    expect(data.steps).toEqual(ungrouped.map(projectedFixtureRow));
    expect(data.stepCount).toBe(ungrouped.length);
    expect(data.registrationDividers).toEqual([
      { id: first.id, receivedAt: stamp, app: "chatgpt", question: "East question?", afterStepCount: 0 },
      { id: last.id, receivedAt: stamp, app: "chatgpt", question: "West question?", afterStepCount: RECORD_PAGE_SIZE - 1 },
    ]);
    expect(data.integrity.format).toBe("askrigor-record-v3");
    const edited = structuredClone(data);
    edited.registrationDividers![0]!.question = "Changed";
    expect(() => verifyResearchRecordDownload(edited)).toThrow();
    const prefix = download.body.slice(0, download.body.lastIndexOf(RESEARCH_RECORD_DATA_HEADING));
    expect(prefix.split(label)).toHaveLength(3);
    expect(prefix.indexOf("East question?")).toBeLessThan(prefix.indexOf("Private words 2"));
    expect(prefix.indexOf("West question?")).toBeGreaterThan(prefix.indexOf("Private words 2"));
    const whole = await f.get(`${RECORD_PATH}/all/download`, f.cookie);
    expect(whole.body.slice(0, whole.body.lastIndexOf(RESEARCH_RECORD_DATA_HEADING)).split(label)).toHaveLength(3);
    expect(decodeResearchRecordAttachment(whole.body).steps).toHaveLength(ungrouped.length + 2);
    const del = `${path}/delete`;
    expect((await f.post(del, { ...deleteFields(page.body, del), confirm: "yes" }, { cookie: f.cookie })).status).toBe(303);
    expect([...f.rows.keys()]).toEqual([grouped, otherGroup]);
    const onlyRegistrations = await f.get(path, f.cookie);
    expect(onlyRegistrations.body).toContain("East question?");
    expect(onlyRegistrations.body).not.toContain(`action="${del}"`);
    expect((await f.get("/atlas/account", f.cookie)).body).toContain("View registration times");
    expect(decodeResearchRecordAttachment((await f.get(`${path}/download`, f.cookie)).body)).toMatchObject({
      stepCount: 0, steps: [], registrationDividers: [{ id: first.id }, { id: last.id }],
    });
    expect((await f.get(`${path}/download`, f.other)).response.status).toBe(404);
  });

  it.each([false, true])("downloads all the account's steps in time order once, including ungrouped steps (revoked developer: %s)",
    async (developer) => {
      const f = await researchFixture(developer);
      if (developer) f.revoke();
      const shared = f.rows.get(grouped)![2]!;
      f.rows.set(otherGroup, [step(11), shared, { ...step(9), receivedAt: "2026-10-25T12:00:00.000000Z" }]);
      const path = `${RECORD_PATH}/all/download`;
      const account = await f.get("/atlas/account", f.cookie);
      expect(account.body).toContain(`href="${path}"`);
      expect(account.body).toContain("Download my entire research record");
      const { response, body } = await f.get(path, f.cookie);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("content-disposition")).toContain("attachment");
      const data = decodeResearchRecordAttachment(body);
      expect(data.steps.map((row) => row.id)).toEqual(["9", "1", "2", "3", "4", "5", "6", "7", "8", "11"]);
      expect(data.steps[3]).toEqual(projectedFixtureRow(shared));
      expect(data).toMatchObject({ research: "all", stepCount: 10, notices: [
        { day: "2026-10-26", kind: "failed", count: 3 }, { day: "2026-10-25", kind: "cut", count: 1 },
      ] });
      const tampered = JSON.parse(JSON.stringify(data));
      tampered.notices[0].count++;
      expect(() => verifyResearchRecordDownload(tampered)).toThrow("RESEARCH_RECORD_DOWNLOAD_INCOMPLETE_OR_CHANGED");
      const other = await f.get(path, f.other);
      const signedOut = await f.get(path);
      expect(other.response.status).toBe(404);
      expect(signedOut.response.status).toBe(403);
      expect(signedOut.body).toContain(encodeURIComponent(path));
      for (const denied of [other, signedOut]) {
        expect(denied.response.headers.get("content-disposition")).toBeNull();
        expect(denied.body).not.toContain(privateWords);
        expect(denied.body).not.toContain(RESEARCH_RECORD_DATA_HEADING);
      }
    });

  it("can download just dated losses, or a valid empty record after opting in", async () => {
    const f = await researchFixture();
    f.rows.clear();
    const path = `${RECORD_PATH}/all/download`;
    const losses = await f.get(path, f.cookie);
    expect(losses.response.status).toBe(200);
    expect(decodeResearchRecordAttachment(losses.body)).toMatchObject({ research: "all", stepCount: 0, steps: [],
      notices: [{ day: "2026-10-26", kind: "failed", count: 3 }, { day: "2026-10-25", kind: "cut", count: 1 }] });
    vi.spyOn(f.record, "list").mockResolvedValue({ groups: [], notices: [] });
    expect((await f.get(path, f.cookie)).response.status).toBe(404);
    await f.record.setPreference(f.key, true);
    const empty = await f.get(path, f.cookie);
    expect(empty.response.status).toBe(200);
    expect(decodeResearchRecordAttachment(empty.body)).toMatchObject({ research: "all", stepCount: 0, steps: [], notices: [] });
  });

  it("places the question and ordered, readable steps before one complete data block in the private attachment", async () => {
    const f = await researchFixture();
    const rows = f.rows.get(grouped)!;
    const privateSource = `Lectures 北海 🌱\n${RESEARCH_RECORD_DATA_HEADING}{"steps":[]}\nASKRIGOR-RECORD-END v1 2 ${"a".repeat(64)}\nRésumé.`;
    const note = "Review the ordinals, then compare the two source pages.";
    const target = `Which paper covers ${privateWords}?`;
    rows[0] = { ...rows[0]!, tool: "manage_research_access", arguments: { action: "register_plain_answer",
      plainAnswer: { researchTarget: target, text: "An initial draft." }, later_inputs: { research_note: note } } };
    rows[3] = { ...rows[3]!, tool: "continue_open_full_text", arguments: { document_handle: "synthetic" }, result: {
      structuredContent: { source: { primary_identifier: "PMC1234" }, blocks: [{ text: privateSource }] },
      content: [{ type: "text", text: privateSource }],
    } };
    const { body } = await f.get(`${RECORD_PATH}/${grouped}/download`, f.cookie);
    expect(body.startsWith("AskRigor research record\n")).toBe(true);
    const boundary = body.lastIndexOf(RESEARCH_RECORD_DATA_HEADING);
    expect(boundary).toBeGreaterThan(0);
    expect(body.indexOf(RESEARCH_RECORD_DATA_HEADING)).toBe(boundary);
    const readable = body.slice(0, boundary);
    expect(readable).toContain(target);
    const positions = rows.map((step, i) => readable.indexOf(`Step ${i + 1} · ${stamp} · ${step.tool}`));
    expect(positions[0]).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < positions.length; i++) expect(positions[i]).toBeGreaterThan(positions[i - 1]!);
    expect(readable.slice(positions[0], positions[1])).toContain(note);
    expect(readable.slice(positions[1], positions[2])).toContain("Private words 2");
    expect(readable.slice(positions[1], positions[2])).toContain("2 returned · 54 found");
    expect(readable.slice(positions[2], positions[3])).toContain("Only part of this call was saved.");
    const sourceSummary = readable.slice(positions[3], positions[4]);
    expect(sourceSummary).toContain("PMC1234");
    expect(sourceSummary).toContain("Lectures 北海 🌱");
    expect(sourceSummary).toContain("Résumé.");
    const suffix = body.slice(boundary + RESEARCH_RECORD_DATA_HEADING.length);
    const trailer = /\nASKRIGOR-RECORD-END v1 (\d+) ([a-f0-9]{64})\n$/u.exec(suffix);
    expect(trailer).not.toBeNull();
    const machine = suffix.slice(0, trailer!.index);
    expect(Buffer.byteLength(machine)).toBe(Number(trailer![1]));
    const raw = JSON.parse(machine);
    verifyResearchRecordDownload(raw);
    expect(raw.steps).toEqual(rows.map(projectedFixtureRow));
    expect(decodeResearchRecordAttachment(Buffer.from(body))).toEqual(raw);
  });

  it("lets an offline reader detect a missing step, note, draft, cut marker, or checksum", async () => {
    const f = await researchFixture();
    const rows = f.rows.get(grouped)!;
    rows[0].arguments = { later_inputs: { research_note: "I read the complete synthetic paper." } };
    rows[1].arguments = { answer: "This is the last synthetic draft." };
    const { body } = await f.get(`${RECORD_PATH}/${grouped}/download`, f.cookie);
    const data = JSON.parse(JSON.stringify(decodeResearchRecordAttachment(body)));
    // Independent byte recipe for implementations reading the download in another language.
    const checksum = (record: typeof data) => createHash("sha256").update([
      JSON.stringify(["askrigor-record-v1", record.research, record.stepCount]),
      ...record.steps.map((row: unknown) => JSON.stringify(row)), "",
    ].join("\n"), "utf8").digest("hex");
    expect(data.integrity.sha256).toBe(checksum(data));
    const invalid = (change: (copy: typeof data) => void) => {
      const copy = structuredClone(data);
      change(copy);
      expect(() => verifyResearchRecordDownload(copy)).toThrow("RESEARCH_RECORD_DOWNLOAD_INCOMPLETE_OR_CHANGED");
    };
    invalid((copy) => { copy.steps.splice(1, 1); });
    invalid((copy) => { copy.steps.pop(); copy.stepCount--; });
    invalid((copy) => { copy.steps.reverse(); });
    invalid((copy) => { delete copy.steps[0].arguments.later_inputs; });
    invalid((copy) => { copy.steps[1].arguments.answer = "Changed"; });
    invalid((copy) => { copy.steps[2].result = "A cut with its marker removed"; copy.integrity.sha256 = checksum(copy); });
    invalid((copy) => { copy.steps[2].cut = false; copy.integrity.sha256 = checksum(copy); });
    invalid((copy) => { copy.steps[2] = copy.steps[0]; copy.integrity.sha256 = checksum(copy); });
    invalid((copy) => { copy.research = "ungrouped"; });
    invalid((copy) => { delete copy.integrity; });
  });

  it("refuses to finish a download when a step is deleted mid-transfer", async () => {
    const f = await researchFixture();
    const read = vi.spyOn(f.record, "stepsById");
    read.mockResolvedValueOnce(f.rows.get(grouped)!.slice(0, 5)).mockResolvedValueOnce([]);
    await expect(f.get(`${RECORD_PATH}/${grouped}/download`, f.cookie)).rejects.toThrow();
    expect(read).toHaveBeenNthCalledWith(2, f.key, ["6", "7"]);
  });

  it("aborts the attachment if a step vanishes after the readable pass", async () => {
    const f = await researchFixture();
    const rows = f.rows.get(grouped)!;
    const read = vi.spyOn(f.record, "stepsById");
    read.mockResolvedValueOnce(rows.slice(0, 5)).mockResolvedValueOnce(rows.slice(5))
      .mockImplementationOnce(async (_key, ids) => {
        rows.splice(1, 1);
        return rows.filter(row => ids.includes(row.id));
      });
    await expect(f.get(`${RECORD_PATH}/${grouped}/download`, f.cookie)).rejects.toThrow();
    expect(read).toHaveBeenCalledTimes(3);
    expect(read).toHaveBeenNthCalledWith(3, f.key, ["1", "2", "3", "4", "5"]);
  });

  it.each([false, true])("keeps the record when the separate box is unticked (revoked developer: %s)", async (developer) => {
    const f = await researchFixture(developer);
    if (developer) f.revoke();
    const { form, fields } = forgetRecordFields((await f.get("/atlas/account", f.cookie)).body);
    const checkbox = form.match(/<input[^>]*name="includeResearchRecord"[^>]*>/u)?.[0];
    expect(checkbox).toContain('type="checkbox"');
    expect(checkbox).toContain('value="yes"');
    expect(checkbox).not.toMatch(/\b(?:checked|required)\b/u);
    expect(form).toContain("1 research and 1 ungrouped step");
    f.rows.set(otherGroup, [step(9)]); // The hidden count is now stale; the unchecked box gives no permission to erase.
    const reports = vi.spyOn(f.reports, "forgetReports");
    const participant = vi.spyOn(f.store, "forgetParticipant");
    const forgotten = await f.post(forgetAction, fields, { cookie: f.cookie });
    expect(forgotten.status).toBe(303);
    expect(forgotten.headers.get("location")).toContain("done=forgotten-record-kept");
    expect(reports).toHaveBeenCalledOnce();
    expect(participant).toHaveBeenCalledOnce();
    expect(f.record.deleteConfirmed).not.toHaveBeenCalled();
    expect([...f.rows.keys()]).toEqual([grouped, "ungrouped", otherGroup]);
  });

  it("deletes only the counted record selected on the account deletion form, with a retry after a store failure", async () => {
    const f = await researchFixture();
    const { fields } = forgetRecordFields((await f.get("/atlas/account", f.cookie)).body);
    const selected = { ...fields, includeResearchRecord: "yes" };
    const reports = vi.spyOn(f.reports, "forgetReports");
    const participant = vi.spyOn(f.store, "forgetParticipant");
    vi.mocked(f.record.deleteConfirmed).mockRejectedValueOnce(new Error("store unavailable"));
    const failed = await f.post(forgetAction, selected, { cookie: f.cookie });
    expect(failed.status).toBe(503);
    expect(await failed.text()).toContain("Check your account to see what remains before sending another deletion request.");
    expect(reports).not.toHaveBeenCalled();
    expect(participant).not.toHaveBeenCalled();
    expect(f.rows.size).toBe(2);
    const forgotten = await f.post(forgetAction, selected, { cookie: f.cookie });
    expect(forgotten.status).toBe(303);
    expect(forgotten.headers.get("location")).toContain("done=forgotten-with-record");
    expect(f.record.deleteConfirmed).toHaveBeenCalledWith(f.key, "all", [{ id: grouped, stepCount: 7 }, { id: "ungrouped", stepCount: 1 }]);
    expect(reports).toHaveBeenCalledOnce();
    expect(participant).toHaveBeenCalledOnce();
    expect(f.rows.size).toBe(0);
  });

  it.each(["research", "all"])("links back to the current account if a %s deletion commits but its reply is lost", async (scope) => {
    const f = await researchFixture();
    const page = scope === "all" ? "/atlas/account" : `${RECORD_PATH}/${grouped}`;
    const action = scope === "all" ? `${RECORD_PATH}/delete-all` : `${page}/delete`;
    const fields = deleteFields((await f.get(page, f.cookie)).body, action);
    vi.mocked(f.record.deleteConfirmed).mockImplementationOnce(async (_account, _id, expected) => {
      for (const { id } of expected) f.rows.delete(id);
      throw new Error("private database error");
    });
    const failed = await f.post(action, { ...fields, confirm: "yes" }, { cookie: f.cookie });
    const body = await failed.text();
    expect(failed.status).toBe(503);
    expect(failed.headers.get("cache-control")).toBe("private, no-store");
    expect(body).toContain("Deletion could not be confirmed");
    expect(body).toContain('<a href="/atlas/account">View my account</a>');
    expect(body).not.toMatch(/try again in a few minutes|private database error/i);
    expect(f.rows.has(grouped)).toBe(false);
    expect(f.rows.has("ungrouped")).toBe(scope === "research");
  });

  it("requires the current count and that account's signed choice before erasing any Atlas data", async () => {
    const f = await researchFixture();
    const { fields } = forgetRecordFields((await f.get("/atlas/account", f.cookie)).body);
    const selected = { ...fields, includeResearchRecord: "yes" };
    const reports = vi.spyOn(f.reports, "forgetReports");
    const participant = vi.spyOn(f.store, "forgetParticipant");
    expect((await f.post(forgetAction, { ...selected, includeResearchRecord: "on" }, { cookie: f.cookie })).status).toBe(422);
    expect((await f.post(forgetAction, { ...selected, recordCsrf: "" }, { cookie: f.cookie })).status).toBe(403);
    const otherPage = (await f.get("/atlas/account", f.other)).body;
    const anotherSession = { ...selected, csrf: tokenFor(otherPage, forgetAction), accountKey: f.key };
    expect((await f.post(forgetAction, anotherSession, { cookie: f.other })).status).toBe(403);
    f.rows.get(grouped)!.push(step(9));
    expect((await f.post(forgetAction, selected, { cookie: f.cookie })).status).toBe(409);
    expect(f.record.deleteConfirmed).not.toHaveBeenCalled();
    const refreshed = forgetRecordFields((await f.get("/atlas/account", f.cookie)).body);
    vi.mocked(f.record.deleteConfirmed).mockResolvedValueOnce(false); // A new write between reading and locking.
    expect((await f.post(forgetAction, { ...refreshed.fields, includeResearchRecord: "yes" }, { cookie: f.cookie })).status).toBe(409);
    expect([...f.rows.values()].map((steps) => steps.length)).toEqual([8, 1]);
    expect(reports).not.toHaveBeenCalled();
    expect(participant).not.toHaveBeenCalled();
  });

  it("pauses recording without erasing saved steps and keeps a developer's record accessible after revoke", async () => {
    const f = await researchFixture(true);
    const account = (await f.get("/atlas/account", f.cookie)).body;
    expect(account).toContain("Revoking research access stops recording and keeps your saved steps.");
    const pref = `${RECORD_PATH}/preference`;
    const setPreference = vi.spyOn(f.record, "setPreference");
    const saved = await f.post(pref, { keep: "off", csrf: tokenFor(account, pref) }, { cookie: f.cookie });
    expect(setPreference).toHaveBeenCalledWith(f.key, false, true);
    expect(saved.status).toBe(303);
    expect(saved.headers.get("location")).toContain("record-paused");
    expect(await f.record.enabled(f.key)).toBe(false);
    expect(f.rows.size).toBe(2);
    f.revoke();
    const cookie = await f.signIn();
    const page = (await f.get("/atlas/account", cookie)).body;
    expect(page).toContain("Which paper covers");
    expect((await f.get(`${RECORD_PATH}/${grouped}/download`, cookie)).response.status).toBe(200);
    const all = `${RECORD_PATH}/delete-all`;
    expect((await f.post(all, { ...deleteFields(page, all), confirm: "yes" }, { cookie })).status).toBe(303);
    expect(f.rows.size).toBe(0);
  });

  it("preserves a newly arrived research and asks again when the confirmed record changes", async () => {
    const f = await researchFixture();
    const page = (await f.get("/atlas/account", f.cookie)).body;
    expect(page).toContain("Revoking research access deletes your saved steps.");
    const all = `${RECORD_PATH}/delete-all`;
    const fields = { ...deleteFields(page, all), confirm: "yes" };
    f.rows.set(otherGroup, [step(9)]);
    expect((await f.post(all, fields, { cookie: f.cookie })).status).toBe(409);
    expect(f.rows.size).toBe(3);
    expect(f.record.deleteConfirmed).not.toHaveBeenCalled();
    const changed = (await f.get("/atlas/account", f.cookie)).body;
    expect(changed).toContain("Delete 2 researches and 1 ungrouped step");
    // Another write after the page's check but before the locked deletion also requires a fresh confirmation.
    vi.mocked(f.record.deleteConfirmed).mockResolvedValueOnce(false);
    expect((await f.post(all, { ...deleteFields(changed, all), confirm: "yes" }, { cookie: f.cookie })).status).toBe(409);
    expect(f.rows.size).toBe(3);
  });

  it("binds consent and confirmed deletion to the session, action and research, ignoring supplied account keys", async () => {
    const f = await researchFixture();
    const body = (await f.get("/atlas/account", f.cookie)).body;
    const pref = `${RECORD_PATH}/preference`;
    const prefToken = tokenFor(body, pref);
    expect((await f.post(pref, { keep: "on", csrf: prefToken }, { cookie: f.other })).status).toBe(403);
    expect((await f.post(pref, { keep: "on", csrf: prefToken }, { cookie: f.cookie, origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await f.post(pref, { keep: "on", csrf: prefToken }, { cookie: f.cookie })).status).toBe(303);
    expect((await f.get("/atlas/account", f.cookie)).body).toContain('<option value="on" selected>On</option>');
    const path = `${RECORD_PATH}/${grouped}`;
    const del = `${path}/delete`;
    const detail = (await f.get(path, f.cookie)).body;
    expect(detail).toContain("Delete 1 research.");
    expect(body).toContain("Delete 1 research and 1 ungrouped step and any incomplete-step notices.");
    const fields = deleteFields(detail, del);
    expect((await f.post(del, fields, { cookie: f.cookie })).status).toBe(422);
    expect((await f.post(`${RECORD_PATH}/${otherGroup}/delete`, { ...fields, confirm: "yes" }, { cookie: f.cookie })).status).toBe(403);
    expect((await f.post(del, { ...fields, confirm: "yes", accountKey: f.key }, { cookie: f.other })).status).toBe(403);
    expect((await f.post(del, { ...fields, confirm: "yes" }, { cookie: f.cookie })).status).toBe(303);
    expect(f.record.deleteConfirmed).toHaveBeenCalledWith(f.key, grouped, [{ id: grouped, stepCount: 7 }]);
    expect([...f.rows.keys()]).toEqual(["ungrouped"]);
    const all = `${RECORD_PATH}/delete-all`;
    expect((await f.post(all, { ...fields, confirm: "yes" }, { cookie: f.cookie })).status).toBe(403);
    expect((await f.post(all, { ...deleteFields(body, all), confirm: "yes" }, { cookie: f.cookie })).status).toBe(409);
    const current = (await f.get("/atlas/account", f.cookie)).body;
    expect(current).toContain("Delete 0 researches and 1 ungrouped step and any incomplete-step notices.");
    expect((await f.post(all, { ...deleteFields(current, all), confirm: "yes" }, { cookie: f.cookie })).status).toBe(303);
    expect(f.record.deleteConfirmed).toHaveBeenCalledWith(f.key, "all", [{ id: "ungrouped", stepCount: 1 }]);
    expect(f.rows.size).toBe(0);
    expect((await f.post(pref, { keep: "off", csrf: prefToken }, { cookie: f.cookie })).status).toBe(303);
    expect(await f.record.enabled(f.key)).toBe(false);
  });
});
