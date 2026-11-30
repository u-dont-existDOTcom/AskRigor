import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
  InMemoryAtlasPageSource, InMemoryAtlasPublicationStore, researchAccountKeyForSubject, sha256, type BugIndexChange, type BugIndexItem, type BugReportIndexStore,
} from "@askrigor/evidence-repository";
import {
  BUG_REPORT_INDEX_PATH as PATH, BugReportIndex, rankBugReports, readPublicBugIssues, searchBugReports,
} from "../apps/research-mcp/src/atlas/bug-report-index.js";
import { bugIndexFormPurpose, renderBugIndex } from "../apps/research-mcp/src/atlas/bug-report-page.js";
import { createAtlasPagesHandler, type AtlasParticipationRuntime } from "../apps/research-mcp/src/atlas/pages-http.js";
import {
  ATLAS_SESSION_COOKIE, csrfToken, newSession, participantKeyForAccount, sealSession,
} from "../apps/research-mcp/src/atlas/participation.js";

const AT = new Date("2026-11-30T00:30:00Z");
const ORIGIN = "https://preview.example";
const API = "https://api.github.com/repos/u-dont-existDOTcom/AskRigor";
const repo = { id: 1329486598, private: false, visibility: "public" };
const githubIssue = (number: number, title: string) => ({
  number, title, repository_url: API, html_url: "https://github.com/u-dont-existDOTcom/AskRigor/issues/" + number,
  state: "open", labels: [],
  body: "Synthetic report text that must never be carried into the index",
  user: { login: "synthetic-reporter" },
});
const item = (issueNumber: number, checkedTitle: string | null, votes = 0,
  priority: number | null = null, fixFor: number | null = null): BugIndexItem => ({
  issueNumber, checkedTitle, priority, fixFor, votes, voted: false,
});

describe("the public GitHub source", () => {
  it("follows every page and keeps only the bug marker, number and title fingerprint", async () => {
    const read = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(repo))
      .mockResolvedValueOnce(Response.json([
        githubIssue(52, "Bug: Import button loops"),
        { ...githubIssue(53, "Bug: A pull request"), pull_request: {} },
      ], { headers: { link: '<https://api.github.com/repositories/1329486598/issues?after=opaque%2Bcursor&page=2>; rel="next"' } }))
      .mockResolvedValueOnce(Response.json([
        { ...githubIssue(61, "Login redirects"), labels: [{ name: "bug" }] },
        githubIssue(62, "An unmarked software issue"),
      ]))
      .mockResolvedValueOnce(Response.json(repo));
    expect(await readPublicBugIssues(read, [62])).toEqual({ issues: [
      { issueNumber: 52, titleDigest: sha256("Bug: Import button loops"), declaredBug: true },
      { issueNumber: 61, titleDigest: sha256("Login redirects"), declaredBug: true },
      { issueNumber: 62, titleDigest: sha256("An unmarked software issue"), declaredBug: false },
    ], removed: [] });
    expect(read.mock.calls.map(([url]) => String(url))).toEqual([
      API, expect.stringContaining(API + "/issues?"),
      expect.stringContaining("/repositories/1329486598/issues?after=opaque%2Bcursor&page=2"), API,
    ]);
    expect(read.mock.calls.every(([, init]) => init?.credentials === "omit" && init.redirect === "error" &&
      !new Headers(init.headers).has("authorization"))).toBe(true);
  });

  it("refuses a different or private repository and rejects incomplete or inconsistent listings", async () => {
    const privateRead = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...repo, private: true }));
    await expect(readPublicBugIssues(privateRead)).rejects.toThrow();
    expect(privateRead).toHaveBeenCalledTimes(1);
    for (const invalidPage of [
      Response.json([{ ...githubIssue(52, "Bug: Moved"), repository_url: `${API}-lessons` }]),
      new Response(null, { status: 429 }),
      Response.json([githubIssue(52, "Bug: Duplicate"), githubIssue(52, "Bug: Duplicate")]),
    ]) {
      const read = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json(repo)).mockResolvedValueOnce(invalidPage);
      await expect(readPublicBugIssues(read)).rejects.toThrow();
    }
    const changedVisibility = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(repo)).mockResolvedValueOnce(Response.json([githubIssue(52, "Bug: Report")]))
      .mockResolvedValueOnce(Response.json({ ...repo, id: 5 }));
    await expect(readPublicBugIssues(changedVisibility)).rejects.toThrow();
  });

  it("recovers an open report missing from the listing and confirms closed and gone reports separately", async () => {
    const read = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(repo))
      .mockResolvedValueOnce(Response.json([githubIssue(52, "Bug: On the first page")]))
      .mockResolvedValueOnce(Response.json(githubIssue(55, "Bug: Skipped but still open")))
      .mockResolvedValueOnce(Response.json({ ...githubIssue(56, "Bug: Closed"), state: "closed" }))
      .mockResolvedValueOnce(new Response(null, { status: 410 }))
      .mockResolvedValueOnce(Response.json(repo));
    expect(await readPublicBugIssues(read, [52, 55, 56, 57])).toEqual({
      issues: [
        { issueNumber: 52, titleDigest: sha256("Bug: On the first page"), declaredBug: true },
        { issueNumber: 55, titleDigest: sha256("Bug: Skipped but still open"), declaredBug: true },
      ],
      removed: [56, 57],
    });
    expect(read.mock.calls.slice(2, 5).map(([url]) => String(url))).toEqual([
      API + "/issues/55", API + "/issues/56", API + "/issues/57",
    ]);
  });

  it("rejects an untrusted cursor and an ambiguous removal", async () => {
    const outside = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(repo))
      .mockResolvedValueOnce(Response.json([githubIssue(52, "Bug: first page")], { headers: {
        link: '<https://api.github.com/repositories/1/issues?after=unknown>; rel="next"',
      } }));
    await expect(readPublicBugIssues(outside)).rejects.toThrow();
    expect(outside).toHaveBeenCalledTimes(2);
    const limited = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(repo))
      .mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(readPublicBugIssues(limited, [52])).rejects.toThrow();
  });

  it("withholds stale reports during a source outage, keeps stored votes, and still allows withdrawal", async () => {
    const store = {
      checkedAt: vi.fn(async () => new Date("2026-11-30T00:00:00Z")),
      trackedIssueNumbers: vi.fn().mockResolvedValue([]), refresh: vi.fn(), list: vi.fn(), change: vi.fn<BugReportIndexStore["change"]>().mockResolvedValue("saved"),
    };
    const read = vi.fn(async () => { throw new Error("provider unavailable"); });
    const index = new BugReportIndex(store, read);
    const results = await Promise.allSettled([index.list("voter", AT), index.list("voter", AT)]);
    expect(results.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(store.refresh).not.toHaveBeenCalled();
    expect(store.list).not.toHaveBeenCalled();
    await expect(index.change({ kind: "withdraw", issue: 52 }, AT)).resolves.toBe("saved");
    expect(store.change).toHaveBeenCalledOnce();
  });
});

describe("the bug priority list", () => {
  it("lets votes lift unpinned bugs and keeps separate fix votes out of bug rankings", () => {
    const rows = [item(81, "Slow sync", 1), item(63, "Import fails", 2), item(71, "Sorting resets", 0),
      item(99, "Repair the sync button", 42, null, 81)];
    expect(rankBugReports(rows).reports.map(({ issueNumber }) => issueNumber)).toEqual([63, 81, 71]);
    rows[0]!.votes = 3;
    expect(rankBugReports(rows).reports.map(({ issueNumber }) => issueNumber)).toEqual([81, 63, 71]);
    rows[2]!.priority = 1;
    const pinned = rankBugReports(rows);
    expect(pinned.reports.map(({ issueNumber }) => issueNumber)).toEqual([71, 81, 63]);
    expect(pinned.community.map(({ issueNumber }) => issueNumber)).toEqual([81, 63, 71]);
    expect(pinned.disagreement).toMatchObject({ earlier: { issueNumber: 71 }, preferred: { issueNumber: 81 } });
    expect(pinned.reports[1]!.fixes).toEqual([rows[3]]);
    rows[2]!.priority = null;
    expect(rankBugReports(rows).disagreement).toBeUndefined();
    expect(rankBugReports([item(81, "Slow sync", 2, 1), item(63, "Import fails", 2)]).disagreement).toBeUndefined();
  });

  it("reserves a lower numbered position for the most-voted bug", () => {
    const rows = [item(81, "Slow sync", 12, 3), item(63, "Import fails", 3), item(71, "Sorting resets", 2),
      item(79, "Dropdown closes", 1, 1), item(99, "Two tabs open", 0)];
    expect(rankBugReports(rows).reports.map(({ issueNumber }) => issueNumber)).toEqual([79, 63, 81, 71, 99]);
    expect(rankBugReports(rows.map((row) => row.issueNumber === 71 ? { ...row, priority: 3 } : row))
      .reports.map(({ issueNumber }) => issueNumber)).toEqual([79, 63, 81, 71, 99]);
  });

  it("searches checked titles, linked fixes and exact issue numbers, and escapes displayed text", () => {
    const rows = [item(81, "Réparer <Importer>", 1), item(63, null, 0),
      item(97, "Disable the bad shortcut", 0, null, 63)];
    const reports = rankBugReports(rows).reports;
    expect(searchBugReports(reports, "reparer importer")).toEqual([reports[0]]);
    expect(searchBugReports(reports, "#97 short")).toEqual([reports[1]]);
    expect(searchBugReports(reports, "7")).toEqual([]);
    expect(searchBugReports(reports, "unknown")).toEqual([]);
    const page = renderBugIndex(rows, new URLSearchParams(), true, () => "form-token");
    expect(page).toContain("Réparer &lt;Importer&gt;");
    expect(page).toContain("Bug report on GitHub");
    expect(page).toContain("Proposed fixes");
    expect(page).toContain("A fix can go ahead at any vote total.");
    expect(page).not.toContain("Réparer <Importer>");
  });
});

const settings = {
  publicOrigin: ORIGIN, sessionKey: Buffer.alloc(32, 17),
  participantSecret: Buffer.alloc(32, 37), identitySecret: Buffer.alloc(32, 57),
};
function account(name: string) {
  const key = researchAccountKeyForSubject(settings.identitySecret, `auth0|${name}`);
  return newSession(participantKeyForAccount(settings, key), AT, key);
}

function routeFixture(enabled = true) {
  const owner = account("synthetic-owner");
  const dev = account("synthetic-developer");
  const ordinary = account("synthetic-reader");
  const current = vi.fn(async () => true);
  const erase = vi.fn().mockResolvedValue({ votes: 0, comments: 0, reports: 0 });
  const participation = {
    settings,
    store: { sessionCurrent: current, forgetParticipant: erase },
    owner: { participantKeys: new Set([owner.participantKey]) },
  } as unknown as AtlasParticipationRuntime;
  const store = {
    checkedAt: vi.fn(async () => AT),
    trackedIssueNumbers: vi.fn().mockResolvedValue([]),
    refresh: vi.fn(),
    list: vi.fn(async () => [item(71, "Owner's chosen bug", 0, 1), item(81, "Readers' most-voted bug", 4)]),
    change: vi.fn<BugReportIndexStore["change"]>().mockResolvedValue("saved"),
  };
  const handler = createAtlasPagesHandler({
    enabled: true, now: () => AT.getTime(), publicOrigin: ORIGIN, participation,
    source: new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore() }),
    ...(enabled ? { bugReports: { index: new BugReportIndex(store), developmentAccounts: new Set([dev.accountKey!.slice(0, 12)]) } } : {}),
  });
  const request = async (options: {
    session?: typeof owner; url?: string; form?: Record<string, string>; origin?: string;
  } = {}) => {
    const page = options.url ?? PATH;
    const content = options.form === undefined ? [] : [Buffer.from(new URLSearchParams(options.form).toString())];
    const req = Object.assign(Readable.from(content), {
      url: page,
      method: options.form === undefined ? "GET" : "POST",
      headers: {
        host: new URL(ORIGIN).host,
        origin: options.origin ?? ORIGIN,
        ...(options.session === undefined ? {} : { cookie: `${ATLAS_SESSION_COOKIE}=${sealSession(settings, options.session)}` }),
        ...(options.form === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }),
      },
    }) as unknown as IncomingMessage;
    const response = { status: 0, headers: new Headers(), body: "" };
    const res = {
      setHeader(name: string, value: string) { response.headers.set(name, value); },
      writeHead(status: number, headers: Record<string, string>) {
        response.status = status;
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
      end(body: string) { response.body = body; },
    } as unknown as ServerResponse;
    expect(await handler.dispatch(req, res, { pathname: page.split("?")[0]!, clientIp: "127.0.0.1" })).toBe(true);
    return response;
  };
  return { request, store, current, erase, owner, dev, ordinary };
}

describe("the development preview route", () => {
  const tokenFor = (session: ReturnType<typeof account>, kind: BugIndexChange["kind"], issue?: number) =>
    csrfToken(settings, session, bugIndexFormPurpose(kind, issue));

  it("is off by default and withholds the preview from anonymous, ordinary and ended sessions", async () => {
    const off = routeFixture(false);
    expect((await off.request({ session: off.owner })).status).toBe(404);
    expect(off.current).not.toHaveBeenCalled();
    const f = routeFixture();
    expect((await f.request()).status).toBe(404);
    expect((await f.request({ session: f.ordinary })).status).toBe(404);
    f.current.mockResolvedValueOnce(false);
    expect((await f.request({ session: f.dev })).status).toBe(404);
    expect(f.store.list).not.toHaveBeenCalled();
    const response = await f.request({ session: f.dev });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.body).toContain("Vote for this bug");
    expect(response.body).not.toContain("Your priorities differ");
    expect(response.body).not.toContain('name="priority"');
    const ownerPage = await f.request({ session: f.owner, url: `${PATH}?q=voted` });
    expect(ownerPage.body).toContain("Your priorities differ from the votes");
    expect(ownerPage.body).toContain('name="priority"');
    expect(ownerPage.body).toContain("1 report.");
  });

  it("refuses owner changes by testers and vote forms from another origin or for another item", async () => {
    const f = routeFixture();
    const vote = { action: "vote", issue: "81", vote: "yes", csrf: tokenFor(f.dev, "vote", 81) };
    expect((await f.request({ session: f.dev, form: vote, origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await f.request({ session: f.dev, form: { ...vote, issue: "71" } })).status).toBe(403);
    expect((await f.request({ session: f.dev, form: {
      action: "priority", issue: "71", priority: "1", csrf: tokenFor(f.dev, "priority", 71),
    } })).status).toBe(404);
    expect(f.store.change).not.toHaveBeenCalled();
    expect((await f.request({ session: f.dev, form: vote })).status).toBe(303);
    const stored = f.store.change.mock.calls[0]![0];
    expect(stored).toMatchObject({ kind: "vote", issue: 81, voted: true, voter: expect.stringMatching(/^[a-f0-9]{64}$/u) });
    expect(stored).not.toMatchObject({ voter: f.dev.participantKey });
    expect((await f.request({ session: f.owner, form: {
      action: "priority", issue: "71", priority: "", csrf: tokenFor(f.owner, "priority", 71),
    } })).status).toBe(303);
    expect(f.store.change.mock.calls[1]![0]).toEqual({ kind: "priority", issue: 71, priority: null });
  });

  it("erases the same voting key through account deletion after the preview is switched off", async () => {
    const on = routeFixture();
    const vote = { action: "vote", issue: "81", vote: "yes", csrf: tokenFor(on.dev, "vote", 81) };
    expect((await on.request({ session: on.dev, form: vote })).status).toBe(303);
    const cast = on.store.change.mock.calls[0]![0];
    expect(cast.kind).toBe("vote");
    if (cast.kind !== "vote") throw new Error("Expected a vote");
    const off = routeFixture(false);
    const form = { confirm: "yes", csrf: csrfToken(settings, off.dev, "forget") };
    expect((await off.request({ session: off.dev, url: "/atlas/account/delete", form })).status).toBe(303);
    expect(off.erase).toHaveBeenCalledExactlyOnceWith(off.dev.participantKey, AT.toISOString(), cast.voter);
    expect(off.store.change).not.toHaveBeenCalled();
  });

  it("requires an explicit title check and provides the withdrawal form even when GitHub is unavailable", async () => {
    const f = routeFixture();
    const review = { action: "review", issue: "81", title: "Readers' most-voted bug", fix_for: "",
      csrf: tokenFor(f.owner, "review") };
    expect((await f.request({ session: f.owner, form: review })).status).toBe(400);
    expect(f.store.change).not.toHaveBeenCalled();
    expect((await f.request({ session: f.owner, form: { ...review, checked: "yes" } })).status).toBe(303);
    f.store.list.mockRejectedValueOnce(new Error("unavailable"));
    const down = await f.request({ session: f.owner });
    expect(down.status).toBe(503);
    expect(down.body).toContain("Withdraw a report or fix");
    expect(down.body).not.toContain("most-voted bug");
    expect((await f.request({ session: f.owner, form: {
      action: "withdraw", issue: "81", csrf: tokenFor(f.owner, "withdraw"), confirm: "yes",
    } })).status).toBe(303);
  });
});
