import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";

import { InMemoryAtlasPageSource, InMemoryAtlasParticipation, InMemoryAtlasPublicationStore, type BugIndexIssue, type BugIndexStore } from "@askrigor/evidence-repository";
import { describe, expect, it, vi } from "vitest";

import { createAtlasPagesHandler, type AtlasParticipationRuntime } from "../apps/research-mcp/src/atlas/pages-http.js";
import { ATLAS_SESSION_COOKIE, csrfToken, newSession, participantKeyForAccount, sealSession }
  from "../apps/research-mcp/src/atlas/participation.js";
import { githubIssueLink, readPublicBugFixes, readPublicBugIndexSource, wordingDigest } from "../apps/research-mcp/src/bug-index/github.js";
import { bugIndexFromEnv, bugIndexPreviewAllowed, type BugIndexRuntime } from "../apps/research-mcp/src/bug-index/http.js";
import { BUG_INDEX_PATH, BUG_INDEX_REVIEW_PATH, BugIndexService, bugComparison, bugIndexOrders, bugVoterKey, matchingBugs }
  from "../apps/research-mcp/src/bug-index/service.js";

const secret = new Uint8Array(32).fill(18);
const repositoryUrl = "https://api.github.com/repos/u-dont-existDOTcom/AskRigor";
const origin = "https://preview.example";
const firstBug = 34101;
const secondBug = 34102;
const sourceUpdatedAt = "2026-11-30T00:00:00Z";
const nextPage = () => `<${cursorUrl}>; rel="next"`;
const now = new Date("2026-11-30T08:00:00Z");

function issue(number: number, title: string, extra: Record<string, unknown> = {}) {
  return { number, title, repository_url: repositoryUrl, html_url: githubIssueLink(number), state: "open",
    body: null, updated_at: sourceUpdatedAt, labels: [], ...extra };
}

function sourceResponse(data: unknown, link?: string) {
  return Response.json(data, { headers: link === undefined ? {} : { link } });
}

const listed = (number: number, votes: number, ownerPosition: number | null = null, title: string | null = null): BugIndexIssue =>
  ({ number, votes, ownerPosition, title, voted: false, fixes: [] });

const publicRepository = { id: 1329486598, private: false, visibility: "public" };
const cursorUrl = "https://api.github.com/repositories/1329486598/issues?after=opaque%2Bcursor&page=2";

describe("public issue source for the bug index", () => {
  it("keeps only metadata during a refresh, even when public issues contain proposal text", async () => {
    const title = "Regression: Créate two bookmarks";
    const request = vi.fn<typeof fetch>(async (url) => String(url) === repositoryUrl ? sourceResponse(publicRepository)
      : sourceResponse([
        issue(firstBug, title, { body: "## Proposed fixes\n- Keep the selection after a reload" }),
        issue(34103, "Bug: a draft pull request", { pull_request: {} }),
        issue(34104, "Bug: withdrawn", { labels: [{ name: "bug-index-hide" }] }),
      ]));
    const snapshot = await readPublicBugIndexSource(secret, request);
    expect(snapshot).toEqual({ issues: [{ number: firstBug, declaredBug: true,
      titleDigest: wordingDigest(secret, "title", title), updatedAt: sourceUpdatedAt }], removed: [] });
    expect(request.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      new URL(repositoryUrl).pathname, new URL(repositoryUrl + "/issues").pathname, new URL(repositoryUrl).pathname,
    ]);
  });

  it("uses GitHub's cursor and checks each missing tracked report before removing anything", async () => {
    const closed = 34103;
    const unavailable = 34104;
    const transferred = 34105;
    const hidden = 34106;
    const other = 34107;
    const request = vi.fn<typeof fetch>(async (url) => {
      const path = new URL(String(url));
      if (String(url) === repositoryUrl) return sourceResponse(publicRepository);
      if (path.searchParams.get("after") === "opaque+cursor") return sourceResponse([issue(other, "Bug: second page")]);
      if (path.pathname.endsWith("/issues")) return sourceResponse([issue(firstBug, "Bug: first page")], nextPage());
      if (String(url) === repositoryUrl + "/issues/" + closed) return sourceResponse(issue(closed, "Bug: closed", { state: "closed" }));
      if (String(url) === repositoryUrl + "/issues/" + unavailable) return new Response(null, { status: 404 });
      if (String(url) === repositoryUrl + "/issues/" + transferred) {
        return new Response(null, { status: 301, headers: { location: "https://elsewhere.example/issue" } });
      }
      if (String(url) === repositoryUrl + "/issues/" + hidden) {
        return sourceResponse(issue(hidden, "Bug: hidden", { labels: [{ name: "bug-index-hide" }] }));
      }
      if (String(url) === repositoryUrl + "/issues/" + secondBug) return sourceResponse(issue(secondBug, "Bug: still open"));
      throw new Error("Unexpected request");
    });
    const snapshot = await readPublicBugIndexSource(secret, request, [firstBug, secondBug, closed, unavailable, transferred, hidden]);
    expect(snapshot.issues.map(({ number }) => number)).toEqual([firstBug, other, secondBug]);
    expect(snapshot.removed).toEqual([closed, unavailable, transferred, hidden]);
    expect(request.mock.calls.some(([url]) => new URL(String(url)).pathname === "/repositories/1329486598/issues")).toBe(true);
    expect(request.mock.calls.every(([, init]) => init?.credentials === "omit" &&
      !new Headers(init.headers).has("authorization"))).toBe(true);
    expect(request.mock.calls.find(([url]) => String(url).endsWith("/issues/" + transferred))?.[1]?.redirect).toBe("manual");
  });

  it("rejects a next page outside the verified repository", async () => {
    for (const url of ["https://elsewhere.example/next", "https://api.github.com/repositories/1/issues?after=cursor",
      repositoryUrl + "/issues?after=cursor&state=all", repositoryUrl + "/issues?after=x&after=y"]) {
      const request = vi.fn<typeof fetch>().mockResolvedValueOnce(sourceResponse(publicRepository))
        .mockResolvedValueOnce(sourceResponse([issue(firstBug, "Bug: export is slow")], "<" + url + '>; rel="next"'));
      await expect(readPublicBugIndexSource(secret, request)).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(2);
    }
  });

  it("refuses a replacement or private repository before listing and rechecks identity before acting on missing issues", async () => {
    for (const repository of [{ ...publicRepository, id: 5 }, { ...publicRepository, private: true },
      { ...publicRepository, visibility: "internal" }]) {
      const request = vi.fn<typeof fetch>(async (url) => String(url) === repositoryUrl ? sourceResponse(repository)
        : sourceResponse([issue(firstBug, "Bug: valid-looking report")]));
      await expect(readPublicBugIndexSource(secret, request)).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
    }
    for (const response of [new Response(null, { status: 403 }), new Response(null, { status: 429 }),
      sourceResponse(issue(firstBug, "Bug: wrong issue number"))]) {
      const request = vi.fn<typeof fetch>().mockResolvedValueOnce(sourceResponse(publicRepository))
        .mockResolvedValueOnce(sourceResponse([issue(firstBug, "Bug: first page")])).mockResolvedValueOnce(response);
      await expect(readPublicBugIndexSource(secret, request, [secondBug])).rejects.toThrow();
    }
    const changed = vi.fn<typeof fetch>().mockResolvedValueOnce(sourceResponse(publicRepository))
      .mockResolvedValueOnce(sourceResponse([])).mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(sourceResponse({ ...publicRepository, private: true, visibility: "private" }));
    await expect(readPublicBugIndexSource(secret, changed, [secondBug])).rejects.toThrow();
  });
});

describe("bug priority orders", () => {
  it("promotes popular bugs except at exact owner-selected places, including a lower place", () => {
    const list = [listed(firstBug, 1), listed(secondBug, 5, 4), listed(34103, 2), listed(34104, 0, 1), listed(34105, 2)];
    const orders = bugIndexOrders(list);
    expect(orders.community.map(({ number }) => number)).toEqual([secondBug, 34103, 34105, firstBug, 34104]);
    expect(orders.effective.map(({ number }) => number)).toEqual([34104, 34103, 34105, secondBug, firstBug]);
    expect(orders.disagreement).toMatchObject({ ownerFirst: { number: 34104 }, communityFirst: { number: 34103 } });
    expect(bugIndexOrders(list.filter(({ number }) => number !== 34105 && number !== firstBug)).effective.map(({ number }) => number))
      .toEqual([34104, 34103, secondBug]);
    expect(bugIndexOrders(list.map((bug) => ({ ...bug, votes: 0 }))).disagreement).toBeUndefined();
    expect(bugIndexOrders(list.map((bug) => ({ ...bug, ownerPosition: null }))).disagreement).toBeUndefined();
  });

  it("searches reviewed titles, proposals and exact issue numbers across the full list", () => {
    const first = listed(firstBug, 0, null, "Sélection lost after refresh");
    first.fixes.push({ digest: "f".repeat(64), label: "Restore the bookmark", voted: false, votes: 0 });
    const all = [first, listed(secondBug, 0)];
    expect(matchingBugs(all, "SELECTION book")).toEqual([first]);
    expect(matchingBugs(all, `#${secondBug}`)).toEqual([all[1]]);
    expect(matchingBugs(all, "340")).toEqual([]);
    expect(matchingBugs(all, "SYNTHETIC_UNREVIEWED_ISSUE_BODY")).toEqual([]);
  });
});

function preview(publicAccess?: BugIndexRuntime["publicAccess"]) {
  const settings = { publicOrigin: origin, participantSecret: secret, sessionKey: new Uint8Array(32).fill(19),
    identitySecret: new Uint8Array(32).fill(20) };
  const key = (letter: string) => letter.repeat(64);
  const makeSession = (account: string) => newSession(participantKeyForAccount(settings, account), now, account);
  const owner = makeSession(key("a"));
  const voter = makeSession(key("b"));
  const regular = makeSession(key("c"));
  const participation: AtlasParticipationRuntime = { settings, store: new InMemoryAtlasParticipation(),
    owner: { participantKeys: new Set([owner.participantKey]) },
    signIn: { issuerUrl: new URL("https://identity.example/"), clientId: "synthetic", clientSecret: "synthetic",
      jwks: async () => { throw new Error("No provider needed for these visits"); } } };
  const issues = [listed(firstBug, 1, 1, "Keep bookmarks"), listed(secondBug, 5, null, "Restore selected tabs")];
  const store = {
    claimRefresh: vi.fn<BugIndexStore["claimRefresh"]>().mockResolvedValue(null),
    trackedIssueNumbers: vi.fn<BugIndexStore["trackedIssueNumbers"]>().mockResolvedValue([]),
    replaceSnapshot: vi.fn<BugIndexStore["replaceSnapshot"]>(),
    read: vi.fn<BugIndexStore["read"]>().mockResolvedValue({ issues, review: [], assessment: null }),
    readPrioritySignal: vi.fn<BugIndexStore["readPrioritySignal"]>().mockResolvedValue({ current: true, issues }),
    change: vi.fn<BugIndexStore["change"]>().mockResolvedValue("saved"),
  } satisfies BugIndexStore;
  const readFixes = vi.fn<BugIndexRuntime["readFixes"]>();
  const runtime = { publicAccess, service: new BugIndexService(store, async () => ({ issues: [], removed: [] })),
    devAccountKeys: new Set(["a".repeat(12), "b".repeat(12)]), readFixes };
  const dispatch = async (url: string, opts: { session?: typeof owner; form?: Record<string, string>; crossOrigin?: boolean;
    disabled?: boolean } = {}) => {
    const form = opts.form === undefined ? undefined : new URLSearchParams(opts.form).toString();
    const request = Object.assign(Readable.from(form === undefined ? [] : [Buffer.from(form)]), {
      method: form === undefined ? "GET" : "POST", url,
      headers: { host: "preview.example", origin: opts.crossOrigin ? "https://elsewhere.example" : origin,
        "content-type": "application/x-www-form-urlencoded",
        ...(opts.session === undefined ? {} : { cookie: `${ATLAS_SESSION_COOKIE}=${sealSession(settings, opts.session)}` }) },
    });
    const out = { status: 0, headers: {} as Record<string, string>, body: "" };
    const response = { setHeader(name: string, value: string) { out.headers[name.toLowerCase()] = value; },
      writeHead(status: number, headers: Record<string, string>) { out.status = status; Object.assign(out.headers, headers); },
      end(body = "") { out.body = body; } };
    const handler = createAtlasPagesHandler({ enabled: true, participation, publicOrigin: origin, now: () => now.valueOf(),
      source: new InMemoryAtlasPageSource({ publications: new InMemoryAtlasPublicationStore() }),
      ...(opts.disabled ? {} : { bugIndex: runtime }) });
    await handler.dispatch(request as unknown as IncomingMessage, response as unknown as ServerResponse,
      { pathname: new URL(url, origin).pathname, clientIp: "192.0.2.2" });
    return out;
  };
  return { owner, voter, regular, participation, dispatch, store, issues, readFixes,
    csrf: (session: typeof owner) => csrfToken(settings, session, "bug-index") };
}

describe("bug index preview and reminder", () => {
  it("is off by default and rejects signed-out, ordinary and ended sessions before reading the index", async () => {
    const p = preview();
    expect(bugIndexFromEnv({}, p.participation.settings)).toBeUndefined();
    expect(bugIndexFromEnv({ ASKRIGOR_BUG_INDEX_PREVIEW: "public" }, p.participation.settings)).toBeUndefined();
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.owner, disabled: true })).status).toBe(404);
    expect((await p.dispatch(BUG_INDEX_PATH)).status).toBe(404);
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.regular })).status).toBe(404);
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.voter })).status).toBe(404);
    await p.participation.store.endSessions(p.voter.participantKey, now.toISOString());
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter })).status).toBe(404);
    expect(p.store.read).not.toHaveBeenCalled();
  });

  it("renders search and both orders, and alerts only the eligible owner on their private page", async () => {
    const p = preview();
    const priority = await p.dispatch(BUG_INDEX_PATH, { session: p.voter });
    expect(priority.status).toBe(200);
    expect(priority.headers).toMatchObject({ "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" });
    expect(priority.body).not.toContain("Save position");
    expect(priority.body.indexOf(`id="bug-${firstBug}"`)).toBeLessThan(priority.body.indexOf(`id="bug-${secondBug}"`));
    const community = await p.dispatch(`${BUG_INDEX_PATH}?order=community`, { session: p.voter });
    expect(community.body.indexOf(`id="bug-${secondBug}"`)).toBeLessThan(community.body.indexOf(`id="bug-${firstBug}"`));
    const search = await p.dispatch(`${BUG_INDEX_PATH}?q=selected`, { session: p.owner });
    expect(search.body).toContain(`id="bug-${secondBug}"`);
    expect(search.body).not.toContain(`id="bug-${firstBug}"`);
    const owner = await p.dispatch("/atlas/account/private", { session: p.owner });
    expect(owner.body).toContain("The order by votes differs from your pinned bug priorities.");
    expect((await p.dispatch("/atlas/account/private", { session: p.voter })).status).toBe(404);
    p.store.readPrioritySignal.mockResolvedValueOnce({ current: false, issues: p.issues });
    expect((await p.dispatch("/atlas/account/private", { session: p.owner })).body).toContain("At the last GitHub check");
    p.issues[0]!.ownerPosition = null;
    expect((await p.dispatch("/atlas/account/private", { session: p.owner })).body).not.toContain("The order by votes differs");
  });

  it("binds votes to the current session and allows only an owner to pin or withdraw a report", async () => {
    const p = preview();
    const vote = { action: "vote", number: String(firstBug), csrf: p.csrf(p.voter), choice: "report", selected: "yes" };
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter, form: vote, crossOrigin: true })).status).toBe(403);
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.owner, form: vote })).status).toBe(403);
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter, form: { ...vote, action: "pin", position: "2" } })).status).toBe(403);
    expect(p.store.change).not.toHaveBeenCalled();
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter, form: vote })).status).toBe(303);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "vote", number: firstBug, choice: "report", selected: true,
      voterKey: bugVoterKey(p.voter.participantKey) }, { participantKey: p.voter.participantKey, signedInAt: now.toISOString() });
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter,
      form: { ...vote, choice: "a".repeat(64), selected: "no" } })).status).toBe(303);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "vote", number: firstBug, choice: "a".repeat(64), selected: false,
      voterKey: bugVoterKey(p.voter.participantKey) });
    p.store.read.mockResolvedValue(null);
    const change = { action: "hide", confirm: "yes", number: String(firstBug), csrf: p.csrf(p.owner) };
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner })).body).toContain("Remove from index");
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner, form: change })).status).toBe(303);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "hide", number: firstBug });
    const forget = { action: "clearVotes", confirm: "yes", csrf: p.csrf(p.voter) };
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter, form: forget })).status).toBe(303);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "clearVotes", voterKey: bugVoterKey(p.voter.participantKey) });
  });

  it("reads only the selected issue when an owner submits a proposed fix for approval", async () => {
    const p = preview();
    const wording = "Keep the selection after a reload";
    const request = vi.fn<typeof fetch>(async (url) => {
      if (String(url) === repositoryUrl) return sourceResponse(publicRepository);
      expect(String(url)).toBe(repositoryUrl + "/issues/" + firstBug);
      return sourceResponse(issue(firstBug, "Bug: Selection resets", {
        body: "```markdown\n## Proposed fixes\n- Example inside a code block\n```\n\n" +
          "Synthetic text outside the proposed fixes section.\n\n## Proposed fixes\n- " + wording +
          "\n- An unsafe link https://example.test/\n- " + wording,
      }));
    });
    p.readFixes.mockImplementation((number) => readPublicBugFixes(secret, number, request));
    const fields = { action: "fix", number: String(firstBug), wording };
    await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner });
    expect((await p.dispatch(BUG_INDEX_PATH, { session: p.voter,
      form: { ...fields, csrf: p.csrf(p.voter) } })).status).toBe(403);
    expect(p.readFixes).not.toHaveBeenCalled();
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner,
      form: { ...fields, csrf: p.csrf(p.owner) } })).status).toBe(303);
    const digest = wordingDigest(secret, "fix", wording);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "fix", number: firstBug, wording, digest,
      source: { updatedAt: sourceUpdatedAt, digests: [digest] } });
    expect(request.mock.calls.map(([url]) => String(url))).toEqual([
      repositoryUrl, repositoryUrl + "/issues/" + firstBug, repositoryUrl,
    ]);
  });

  it("erases the account's bug votes through Atlas even with the preview disabled", async () => {
    const p = preview();
    const erase = vi.spyOn(p.participation.store, "forgetParticipant");
    const form = { confirm: "yes", csrf: csrfToken(p.participation.settings, p.regular, "forget") };
    expect((await p.dispatch("/atlas/account/delete", { disabled: true, session: p.regular, form })).status).toBe(303);
    expect(erase).toHaveBeenCalledExactlyOnceWith(p.regular.participantKey, now.toISOString(),
      bugVoterKey(p.regular.participantKey));
    expect(p.store.claimRefresh).not.toHaveBeenCalled();
  });

  it("selects the public access stage independently of preview accounts", () => {
    const { settings } = preview().participation;
    const env = { ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true",
      ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgresql://fixture@127.0.0.1/fixture",
      ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: Buffer.from(secret).toString("base64url") };
    expect(bugIndexFromEnv({ ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true" }, settings)).toBeUndefined();
    expect(bugIndexFromEnv({ ...env, ASKRIGOR_BUG_INDEX_PUBLIC: "true" }, settings)).toBeUndefined();
    expect(bugIndexFromEnv({ ...env, ASKRIGOR_BUG_INDEX_PUBLIC: "read-only" }, settings)?.publicAccess)
      .toEqual({ voting: false });
    expect(bugIndexFromEnv({ ...env, ASKRIGOR_BUG_INDEX_PUBLIC: "enabled" }, settings)?.publicAccess)
      .toEqual({ voting: true });
  });

  it("does not let process dev keys open a disabled preview, even when public access is unavailable", () => {
    const p = preview();
    const { settings } = p.participation;
    const env = { ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true",
      ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgresql://fixture@127.0.0.1/fixture",
      ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: Buffer.from(secret).toString("base64url"),
      ASKRIGOR_DEV_ACCOUNT_KEYS: p.owner.accountKey! };
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", p.voter.accountKey!);
    try {
      for (const stage of [undefined, "disabled", "public"]) {
        const off = { ...env, ASKRIGOR_BUG_INDEX_PREVIEW: stage };
        expect(bugIndexFromEnv(off, settings)).toBeUndefined();
        for (const mode of ["read-only", "enabled"]) {
          const publicRuntime = bugIndexFromEnv({ ...off, ASKRIGOR_BUG_INDEX_PUBLIC: mode }, settings)!;
          expect(publicRuntime.publicAccess).toEqual({ voting: mode === "enabled" });
          expect(publicRuntime.devAccountKeys.size).toBe(0);
          expect(bugIndexPreviewAllowed(publicRuntime, p.owner)).toBe(false);
          expect(bugIndexPreviewAllowed(publicRuntime, p.voter)).toBe(false);
        }
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("uses only keys in the injected environment when the preview is explicitly enabled", () => {
    const p = preview();
    const { settings } = p.participation;
    const env = { ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true",
      ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgresql://fixture@127.0.0.1/fixture",
      ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: Buffer.from(secret).toString("base64url"),
      ASKRIGOR_BUG_INDEX_PREVIEW: "enabled" };
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", p.voter.accountKey!);
    try {
      expect(bugIndexFromEnv(env, settings)).toBeUndefined();
      expect(bugIndexFromEnv({ ...env, ASKRIGOR_DEV_ACCOUNT_KEYS: "" }, settings)).toBeUndefined();
      const runtime = bugIndexFromEnv({ ...env, ASKRIGOR_DEV_ACCOUNT_KEYS: p.owner.accountKey! }, settings)!;
      expect(runtime.publicAccess).toBeUndefined();
      expect(runtime.devAccountKeys).toEqual(new Set([p.owner.accountKey!.slice(0, 12)]));
      expect(bugIndexPreviewAllowed(runtime, p.owner)).toBe(true);
      expect(bugIndexPreviewAllowed(runtime, p.voter)).toBe(false);
      expect(bugIndexPreviewAllowed(runtime, p.regular)).toBe(false);
      expect(bugIndexPreviewAllowed(runtime, undefined)).toBe(false);
      const publicRuntime = bugIndexFromEnv({ ...env, ASKRIGOR_BUG_INDEX_PUBLIC: "read-only" }, settings)!;
      expect(publicRuntime.publicAccess).toEqual({ voting: false });
      expect(bugIndexPreviewAllowed(publicRuntime, p.voter)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("opens public reading first and lets only signed-in accounts vote when voting opens", async () => {
    const readOnly = preview({ voting: false });
    const draft = listed(34108, 90);
    readOnly.issues.push(draft);
    const anonymous = await readOnly.dispatch(BUG_INDEX_PATH);
    expect(anonymous.status).toBe(200);
    expect(anonymous.headers["cache-control"]).toBe("private, no-store");
    expect(anonymous.body).toContain("Public voting is closed");
    expect(anonymous.body).not.toContain("Development preview");
    expect(anonymous.body).not.toContain("34108");
    expect(anonymous.body).not.toContain('name="action" value="vote"');
    expect(anonymous.body).not.toContain('name="action" value="clearVotes"');
    expect((await readOnly.dispatch(BUG_INDEX_REVIEW_PATH, { session: readOnly.regular })).status).toBe(404);

    const cast = { action: "vote", number: String(firstBug), choice: "report", selected: "yes" };
    expect((await readOnly.dispatch(BUG_INDEX_PATH, { session: readOnly.regular,
      form: { ...cast, csrf: readOnly.csrf(readOnly.regular) } })).status).toBe(403);
    expect(readOnly.store.change).not.toHaveBeenCalled();

    const live = preview({ voting: true });
    const publicPage = await live.dispatch(BUG_INDEX_PATH + "?order=community");
    expect(publicPage.body).toContain("Sign in to vote");
    expect(publicPage.body).toContain('href="/privacy"');
    expect(publicPage.body.indexOf(`id="bug-${secondBug}"`)).toBeLessThan(publicPage.body.indexOf(`id="bug-${firstBug}"`));
    expect((await live.dispatch(BUG_INDEX_PATH, { form: cast })).status).toBe(403);
    expect((await live.dispatch(BUG_INDEX_PATH, { session: live.regular,
      form: { ...cast, csrf: live.csrf(live.regular) } })).status).toBe(303);
    expect(live.store.change).toHaveBeenCalledWith({ kind: "vote", number: firstBug, choice: "report",
      selected: true, voterKey: bugVoterKey(live.regular.participantKey), reviewedOnly: true },
    { participantKey: live.regular.participantKey, signedInAt: now.toISOString() });
  });

  it("publishes only an owner-approved explanation for the current reviewed comparison", async () => {
    const p = preview({ voting: true });
    p.issues.push(listed(34108, 9));
    p.issues[0]!.voted = true;
    const comparison = bugComparison(p.issues)!;
    const report = { ...p.issues[0]!, declaredBug: false, disposition: null, inIndex: false, needsFixReview: false };
    p.store.read.mockResolvedValue({ issues: p.issues, review: [report], assessment: null });
    const privateView = await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner });
    expect(privateView.status).toBe(200);
    expect(privateView.body).toContain("1 unmarked issue needs classification");
    expect(privateView.body).toContain("Packet for Claude");
    const packet = privateView.body.split('id="comparison-packet"')[1]!.split("</textarea>")[0]!;
    expect(packet).toContain(comparison.code);
    expect(packet).toContain("Keep bookmarks");
    expect(packet).not.toContain("34108");
    expect(packet).not.toContain("voted");
    expect(packet).not.toContain(p.voter.participantKey);
    expect((await p.dispatch(BUG_INDEX_PATH)).body).not.toContain(comparison.code);

    const wording = "Votes favor restoring tabs. Keeping bookmarks first would make sense if the issue affects more readers.";
    const form = { action: "approveAssessment", comparison: comparison.code, assessment: wording,
      confirm: "yes", csrf: p.csrf(p.owner) };
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.regular, form })).status).toBe(404);
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner, form: { ...form, confirm: "no" } })).status).toBe(422);
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner,
      form: { ...form, comparison: "f".repeat(64) } })).status).toBe(409);
    expect(p.store.change).not.toHaveBeenCalled();
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner, form })).status).toBe(303);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "approveAssessment", assessment: { comparison: comparison.code, wording } });
    p.store.read.mockResolvedValue({ issues: p.issues, review: [report], assessment: { comparison: comparison.code, wording } });
    expect((await p.dispatch(BUG_INDEX_PATH)).body).toContain(wording);
    p.issues[1]!.votes++;
    expect((await p.dispatch(BUG_INDEX_PATH)).body).not.toContain(wording);
    expect((await p.dispatch(BUG_INDEX_REVIEW_PATH, { session: p.owner,
      form: { action: "removeAssessment", confirm: "yes", csrf: p.csrf(p.owner) } })).status).toBe(303);
    expect(p.store.change).toHaveBeenLastCalledWith({ kind: "removeAssessment" });
  });

  it("shares an in-flight refresh and leaves the snapshot alone on source failure", async () => {
    const p = preview();
    p.store.claimRefresh.mockResolvedValueOnce("lease");
    p.store.read.mockResolvedValue(null);
    const source = vi.fn(async () => { throw new Error("Missing later page"); });
    const service = new BugIndexService(p.store, source);
    expect(await Promise.all([service.view(null), service.view(null)])).toEqual([null, null]);
    expect(source).toHaveBeenCalledTimes(1);
    expect(p.store.replaceSnapshot).not.toHaveBeenCalled();
  });
});
