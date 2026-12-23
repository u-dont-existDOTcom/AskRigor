import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PostgresResearchDossierStore, RESEARCH_USE_NOTICE_VERSION, researchAccountKeyForSubject } from "@askrigor/evidence-repository";
import * as pages from "../apps/research-mcp/src/atlas/pages-http.js";
import * as jobs from "../apps/research-mcp/src/findings/dossier-publication-jobs.js";
import * as recording from "../apps/research-mcp/src/research-call-recording.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { freeUseNoticePage } from "../apps/research-mcp/src/account-terms/pages.js";
import {
  dossierConsentForMode, DOSSIER_CONSENT_NOTICE as notice, DOSSIER_CONSENT_PATH as path, type DossierConsentStore,
} from "../apps/research-mcp/src/atlas/dossier-consent-pages.js";
import { NOT_CHECKED_LABEL } from "../apps/research-mcp/src/atlas/page-data.js";
import { ACCOUNT_PATH } from "../apps/research-mcp/src/atlas/pages.js";
import {
  closeAtlasServers, fixture, OTHER_SUBJECT, SUBJECT, tokenFor,
} from "./helpers/atlas-participation-fixture.js";

afterEach(closeAtlasServers);

type Permission = NonNullable<Awaited<ReturnType<DossierConsentStore["publicationConsent"]>>>;
const epoch = "6175cdaf-dc8d-4c53-a09c-41dee7575c33";
const off: Permission = { route: "off", epoch: null };
const on: Permission = { route: "contributor", epoch };
const allow = (csrf: string) => ({ csrf, notice, decision: "allow", agree: "yes" });

// Exercise the real HTTP server's mode selection, then serve its consent adapter on a signed-in fixture.
// Only the database responses are invented. No worker or sweep runs.
async function accountFromServer(mode: string, saving: boolean, permission: Permission) {
  vi.stubEnv("ASKRIGOR_RESEARCH_ACCESS_ENABLED", "true");
  vi.stubEnv("ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL", "postgresql://127.0.0.1:1/synthetic");
  vi.stubEnv("ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL", Buffer.alloc(32, 1).toString("base64url"));
  vi.stubEnv("ASKRIGOR_RESEARCH_DOSSIERS", saving ? "enabled" : "disabled");
  vi.stubEnv("ASKRIGOR_PUBLIC_DOSSIERS", mode);
  const factory = vi.spyOn(pages, "createAtlasPagesHandlerFromEnv");
  const sweep = vi.spyOn(recording, "startResearchCallRecordSweep").mockImplementation(() =>
    setInterval(() => {}, 60000).unref());
  const worker = vi.spyOn(jobs, "startDossierPublicationJobs").mockReturnValue({ stop: vi.fn() });
  const consent = vi.spyOn(PostgresResearchDossierStore.prototype, "publicationConsent").mockResolvedValue(permission);
  const status = vi.spyOn(PostgresResearchDossierStore.prototype, "publicationStatus").mockResolvedValue([]);
  const set = vi.spyOn(PostgresResearchDossierStore.prototype, "setPublicationConsent").mockResolvedValue(undefined);
  let server: ReturnType<typeof createAskRigorHttpServer> | undefined;
  try {
    server = createAskRigorHttpServer({ publicServerEnabled: true });
    const researchDossierConsent = factory.mock.calls[0]?.[1]?.researchDossierConsent;
    expect(researchDossierConsent).toBeDefined();
    const f = await fixture({ researchDossierConsent });
    const { body } = await f.get(ACCOUNT_PATH, await f.signIn());
    expect(consent).toHaveBeenCalledOnce();
    expect(set).not.toHaveBeenCalled();
    return body;
  } finally {
    server?.close();
    for (const spy of [factory, sweep, worker, consent, status, set]) spy.mockRestore();
    vi.unstubAllEnvs();
  }
}

describe("optional prospective dossier publication", () => {
  it("keeps v6 sign-in separate and links to the opt-in and withdrawal notice", async () => {
    expect(RESEARCH_USE_NOTICE_VERSION).toBe("free-contributor-v6-2026-11-15");
    expect(notice).toBe("free-contributor-v7-2026-12-20");
    const page = freeUseNoticePage({ action: "/account/terms", fields: [], noticeVersion: RESEARCH_USE_NOTICE_VERSION });
    expect(page).toContain("Accepting this notice does not authorize public research dossiers.");
    expect(page).toContain("https://askrigor.com/atlas/account#dossier-sharing");
    expect(page).not.toContain(notice);
    const privacy = await readFile(new URL("../site/privacy/index.html", import.meta.url), "utf8");
    expect(privacy).toContain("Earlier private records stay private.");
    expect(privacy).toContain("remove unreviewed automatic dossiers");
    expect(privacy).toContain(NOT_CHECKED_LABEL);
  });

  it("shows no form without the feature, to signed-out users, or for an ineligible account", async () => {
    const disabled = await fixture();
    expect((await disabled.get(ACCOUNT_PATH, await disabled.signIn())).body).not.toContain(path);
    const publicationConsent = vi.fn(async () => undefined);
    const setPublicationConsent = vi.fn(async () => undefined);
    const f = await fixture({ researchDossierConsent: { publicationConsent, setPublicationConsent } });
    expect((await f.get(ACCOUNT_PATH)).body).not.toContain(path);
    expect(publicationConsent).not.toHaveBeenCalled();
    const cookie = await f.signIn();
    expect((await f.get(ACCOUNT_PATH, cookie)).body).not.toContain(path);
    expect((await f.post(path, allow("unknown"), { cookie })).status).toBe(403);
    expect(setPublicationConsent).not.toHaveBeenCalled();
  });

  it("reports the dossier and associated findings independently and never links an unverified copy", async () => {
    const when = "2026-12-20T12:00:00.000Z";
    const publicationStatus = vi.fn(async () => [
      { started: when, stage: "verified", publicNumber: "D-8234", version: 3, paired: true },
      { started: when, stage: "card_pending", publicNumber: "D-8235", version: 1, paired: true },
      { started: when, stage: "retired_link", publicNumber: "D-8238", version: 2, paired: true },
      { started: when, stage: "held", publicNumber: "D-8236", version: 1, paired: true },
      { started: when, stage: "page_missing", publicNumber: "D-8237", version: 2, paired: false },
    ]);
    const f = await fixture({ researchDossierConsent: {
      publicationConsent: async () => on, setPublicationConsent: async () => off, publicationStatus,
    } });
    await f.get(ACCOUNT_PATH);
    expect(publicationStatus).not.toHaveBeenCalled();
    const { body, response } = await f.get(ACCOUNT_PATH, await f.signIn());
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body).toContain('href="/atlas/dossiers/D-8234"');
    expect(body).toContain('href="/atlas/dossiers/D-8235"');
    expect(body).toContain("Some findings still await");
    expect(body).toContain("Dossier held for review");
    expect(body).not.toMatch(/D-823[67]/u);
    expect(body).toContain('href="/atlas/dossiers/D-8238"');
    expect(body).toContain("Automatic checks have stopped. This link was verified earlier");
  });

  it("keeps a reviewed card’s dossier link without promising public findings or further checks", async () => {
    const f = await fixture({ researchDossierConsent: {
      publicationConsent: async () => on, setPublicationConsent: async () => off,
      publicationStatus: async () => [{ started: "2026-12-20T12:00:00Z", stage: "card_reviewed",
        publicNumber: "D-8239", version: 1, paired: true }],
    } });
    const { body } = await f.get(ACCOUNT_PATH, await f.signIn());
    expect(body).toContain('href="/atlas/dossiers/D-8239"');
    expect(body).toContain("Automatic checks ended after a review decision or closure of the findings card.");
    expect(body).not.toMatch(/findings still await|Associated findings verified|will check again/u);
  });

  it("links the shown dossier and says checks stopped when findings were withdrawn", async () => {
    const f = await fixture({ researchDossierConsent: {
      publicationConsent: async () => on, setPublicationConsent: async () => off,
      publicationStatus: async () => [{ started: "2026-12-20T12:00:00Z", stage: "card_withdrawn",
        publicNumber: "D-8240", version: 1, paired: true }],
    } });
    const { body } = await f.get(ACCOUNT_PATH, await f.signIn());
    expect(body).toContain('href="/atlas/dossiers/D-8240"');
    expect(body).toContain("Automatic checks stopped because one or more associated findings were withdrawn.");
    expect(body).not.toMatch(/findings still await|Associated findings verified|will check again/u);
  });

  it("links a previously verified dossier without promising a retired findings check", async () => {
    const f = await fixture({ researchDossierConsent: {
      publicationConsent: async () => on, setPublicationConsent: async () => off,
      publicationStatus: async () => [{ started: "2026-12-20T12:00:00Z", stage: "retired_pending",
        publicNumber: "D-8239", version: 1, paired: true }],
    } });
    const { body } = await f.get(ACCOUNT_PATH, await f.signIn());
    expect(body).toContain('href="/atlas/dossiers/D-8239"');
    expect(body).toContain("Automatic checks stopped before all associated findings were confirmed.");
    expect(body).not.toContain("Some findings still await");
    expect(body).not.toContain("AskRigor will check again");
  });

  it("requires a current session, a current notice and exactly one affirmative choice", async () => {
    const setPublicationConsent = vi.fn(async () => on);
    const f = await fixture({ researchDossierConsent: { publicationConsent: async () => off, setPublicationConsent } });
    const cookie = await f.signIn();
    const other = await f.signIn(OTHER_SUBJECT);
    const { body, response } = await f.get(ACCOUNT_PATH, cookie);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const csrf = tokenFor(body, path);
    expect(body).toContain(`name="notice" value="${notice}"`);
    expect(body).toContain('type="checkbox" name="agree" value="yes" required>');
    expect(body).toContain("separate from findings cards");
    expect(body).toContain(NOT_CHECKED_LABEL);
    expect(body).toContain("This permission never opens earlier private dossiers.");
    expect((await f.post(path, allow(csrf), { cookie: other })).status).toBe(403);
    expect((await f.post(path, allow(csrf), { cookie, origin: "https://other.example" })).status).toBe(403);
    expect((await f.post(path, { ...allow(csrf), notice: RESEARCH_USE_NOTICE_VERSION }, { cookie })).status).toBe(403);
    expect((await f.post(path, { csrf, notice, decision: "allow" }, { cookie })).status).toBe(400);
    // The opt-in token cannot authorize a withdrawal, even if the checkbox is removed.
    expect((await f.post(path, { csrf, notice, decision: "withdraw" }, { cookie })).status).toBe(403);
    for (const [key, value] of Object.entries(allow(csrf))) {
      const fields = new URLSearchParams(allow(csrf));
      fields.append(key, value);
      const r = await fetch(f.base + path, { method: "POST", redirect: "manual", headers: { origin: f.base, cookie },
        body: fields });
      expect([400, 403]).toContain(r.status);
    }
    expect(setPublicationConsent).not.toHaveBeenCalled();
    const res = await f.post(path, allow(csrf), { cookie });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/atlas/account?done=dossier-choice-saved#dossier-sharing");
    expect(setPublicationConsent).toHaveBeenCalledExactlyOnceWith(
      researchAccountKeyForSubject(f.settings.identitySecret, SUBJECT), true, notice, null);
  });

  it.each(["owner", "contributor"] as const)("lets a %s withdraw and refuses stale opt-in after withdrawal", async route => {
    let current: Permission = off;
    const setPublicationConsent = vi.fn(async (_key: string, enabled: boolean) => {
      current = enabled ? { route, epoch } : { route: "off", epoch: "9724ea84-4c16-44cf-ba8e-f373d53176f4" };
      return current;
    });
    const f = await fixture({ researchDossierConsent: { publicationConsent: async () => current, setPublicationConsent } });
    const cookie = await f.signIn();
    const original = allow(tokenFor((await f.get(ACCOUNT_PATH, cookie)).body, path));
    expect((await f.post(path, original, { cookie })).status).toBe(303);
    const body = (await f.get(ACCOUNT_PATH, cookie)).body;
    expect(body).toContain("Withdraw permission");
    expect(body).not.toContain(epoch);
    expect(body).toContain("Removing the current version takes its page down.");
    expect(body).toContain("An older version stays replaced, even if it was accepted.");
    expect(body.includes("Your standing instruction")).toBe(route === "owner");
    const withdraw = { csrf: tokenFor(body, path), notice, decision: "withdraw" };
    const invalidate = vi.fn();
    f.signal.subscribe(invalidate);
    expect((await f.post(path, withdraw, { cookie })).status).toBe(303);
    expect(invalidate).toHaveBeenCalled();
    expect(setPublicationConsent).toHaveBeenLastCalledWith(
      researchAccountKeyForSubject(f.settings.identitySecret, SUBJECT), false, notice, epoch);
    expect((await f.post(path, original, { cookie })).status).toBe(403);
    expect((await f.post(path, withdraw, { cookie })).status).toBe(403);
    expect(setPublicationConsent).toHaveBeenCalledTimes(2);
  });

  it.each([["enabled", true], ["automatic", false]] as const)(
    "does not call dossier pages off in %s mode with private saving %s", async (mode, saving) => {
      const body = await accountFromServer(mode, saving, { ...on, automaticHistory: true });
      expect(body).not.toContain("Dossier pages are off");
      expect(body).toContain("Automatic publication is paused");
      expect(body).toContain("Withdraw permission");
      expect(body).not.toContain("Allow automatic publication");
    });

  it("offers withdrawal without owner actions to a contributor in owner mode", async () => {
    const body = await accountFromServer("owner", true, { ...on, automaticHistory: true });
    expect(body).toContain("Publication is paused for automatic dossiers");
    expect(body).toContain("Withdraw permission");
    expect(body).not.toContain("Explicit owner publication");
    expect(body).not.toContain("Copies published by explicit owner request");
    expect(body).not.toContain("Your standing instruction");
  });

  it("distinguishes disabled pages from explicit owner review through the server", async () => {
    const owner = { route: "owner" as const, epoch, automaticHistory: true };
    const disabled = await accountFromServer("disabled", true, owner);
    expect(disabled).toContain("Dossier pages are off");
    expect(disabled).toContain("Withdraw permission");
    expect(disabled).not.toContain("Explicit owner publication");
    const explicit = await accountFromServer("owner", true, owner);
    expect(explicit).toContain("Explicit owner publication remains available");
    expect(explicit).toContain("Withdraw permission");
    expect(explicit).not.toContain("Allow automatic publication");
  });

  it("never treats a pause-only epoch as an agreement or a publication in automatic mode", async () => {
    const paused = { ...off, epoch, automaticHistory: false };
    const ineligible = await accountFromServer("automatic", true, { ...paused, withdrawalOnly: true });
    expect(ineligible).not.toContain("Public research dossiers");
    expect(ineligible).not.toContain(path);
    const eligible = await accountFromServer("automatic", true, paused);
    expect(eligible).toContain("Automatic publication is <strong>off</strong>");
    expect(eligible).toContain("Allow automatic publication");
    expect(eligible).not.toContain("Withdraw permission");
    expect(eligible).not.toContain("Remove unreviewed automatic dossiers");
    expect(eligible).not.toContain(epoch);
  });

  it.each(["off", "owner"] as const)("hides pause-only and designation-only records in %s mode", async mode => {
    const setPublicationConsent = vi.fn(async () => off);
    let current: Permission = { ...off, epoch, withdrawalOnly: true, automaticHistory: false };
    const store = dossierConsentForMode({ publicationConsent: async () => current, setPublicationConsent,
      publicationStatus: async () => [] }, mode);
    const f = await fixture({ researchDossierConsent: store });
    const cookie = await f.signIn();
    for (const route of ["off", "owner"] as const) {
      current = { ...current, route, withdrawalOnly: route === "off" };
      const { body } = await f.get(ACCOUNT_PATH, cookie);
      expect(body).not.toContain("Public research dossiers");
      expect(body).not.toContain("Optional publication notice");
      expect(body).not.toContain(path);
    }
    current = { ...current, automaticHistory: true };
    const { body } = await f.get(ACCOUNT_PATH, cookie);
    expect(body).toContain(mode === "owner" ? "Explicit owner publication remains available" : "Dossier pages are off");
    expect(body).not.toContain("Your permission is still on");
    expect(body).not.toContain("Copies published by explicit owner request are unaffected");
    expect(body).toContain("An older version stays replaced, even if it was accepted.");
    expect(body).not.toContain("Optional publication notice");
    expect(body).not.toContain("Allow automatic publication");
    expect(body).toContain("Withdraw permission");
    expect(setPublicationConsent).not.toHaveBeenCalled();
  });

  it.each(["saving stopped", "automatic mode rolled back"] as const)(
    "keeps verified links and removal available when %s, without allowing enrollment", async reason => {
      const setPublicationConsent = vi.fn(async () => off);
      const store: DossierConsentStore = {
        publicationConsent: async () => reason === "saving stopped"
          ? { route: "off", epoch, withdrawalOnly: true, automaticHistory: true } : on,
        setPublicationConsent,
        publicationStatus: async () => [
          { started: "2026-12-20T12:00:00Z", stage: "verified", publicNumber: "D-8234", version: 3, paired: false },
          { started: "2026-12-20T12:00:00Z", stage: "held", publicNumber: "D-8235", version: 1, paired: false },
        ],
      };
      const f = await fixture({ researchDossierConsent: reason === "saving stopped"
        ? store : dossierConsentForMode(store, "owner") });
      const cookie = await f.signIn();
      const { body } = await f.get(ACCOUNT_PATH, cookie);
      expect(body).toContain('href="/atlas/dossiers/D-8234"');
      expect(body).not.toContain("D-8235");
      expect(body).not.toContain("Allow automatic publication");
      expect(body).toContain(reason === "saving stopped" ? "Remove unreviewed" : "Publication is paused");
      const csrf = tokenFor(body, path);
      expect((await f.post(path, allow(csrf), { cookie })).status).toBe(403);
      expect((await f.post(path, { csrf, notice, decision: "withdraw" }, { cookie })).status).toBe(303);
      expect(setPublicationConsent).toHaveBeenCalledExactlyOnceWith(
        researchAccountKeyForSubject(f.settings.identitySecret, SUBJECT), false, notice, epoch);
    });

  it("rejects a still-valid opt-in form after rollback, even with an eligible account", async () => {
    const setPublicationConsent = vi.fn(async () => on);
    const store: DossierConsentStore = { publicationConsent: async () => ({ ...off, epoch, automaticHistory: true }), setPublicationConsent };
    const f = await fixture({ researchDossierConsent: store });
    const cookie = await f.signIn();
    const csrf = tokenFor((await f.get(ACCOUNT_PATH, cookie)).body, path);
    Object.assign(store, dossierConsentForMode({ ...store }, "off"));
    expect((await f.get(ACCOUNT_PATH, cookie)).body).not.toContain("Allow automatic publication");
    expect((await f.post(path, allow(csrf), { cookie })).status).toBe(400);
    expect(setPublicationConsent).not.toHaveBeenCalled();
  });

  it("removes earlier public copies after saving resumes without opting back in", async () => {
    let current: Permission | undefined = on;
    const rotated = "9724ea84-4c16-44cf-ba8e-f373d53176f4";
    const setPublicationConsent = vi.fn(async () => {
      current = { route: "off", epoch: "b97030c3-cfb2-4f6a-a4ff-65b2baf42144" };
      return current;
    });
    const f = await fixture({ researchDossierConsent: { publicationConsent: async () => current, setPublicationConsent } });
    const cookie = await f.signIn();
    const before = tokenFor((await f.get(ACCOUNT_PATH, cookie)).body, path);
    // No choice is exposed if the account is unavailable. Restoring eligibility leaves the grant off.
    current = undefined;
    expect((await f.get(ACCOUNT_PATH, cookie)).body).not.toContain(path);
    current = { route: "off", epoch: rotated, automaticHistory: true };
    const { body } = await f.get(ACCOUNT_PATH, cookie);
    expect(body).toContain("Automatic publication is <strong>off</strong>");
    expect(body).toContain("Remove unreviewed automatic dossiers");
    expect(body).not.toContain(rotated);
    const forms = body.match(/<form\b[^>]*>[\s\S]*?<\/form>/gu) ?? [];
    const optIn = forms.find(form => form.includes('name="decision" value="allow"'))!;
    const removal = forms.find(form => form.includes('name="decision" value="withdraw"'))!;
    expect(optIn).toContain('name="agree" value="yes" required');
    expect(removal).not.toContain('name="agree"');
    const grantToken = tokenFor(optIn, path);
    const csrf = tokenFor(removal, path);
    expect(csrf).not.toBe(grantToken);
    const withdraw = { csrf, notice, decision: "withdraw" };
    for (const stale of [before, grantToken]) {
      expect((await f.post(path, { ...withdraw, csrf: stale }, { cookie })).status).toBe(403);
    }
    expect((await f.post(path, allow(csrf), { cookie })).status).toBe(403);
    expect((await f.post(path, { ...withdraw, agree: "yes" }, { cookie })).status).toBe(400);
    expect(setPublicationConsent).not.toHaveBeenCalled();
    const invalidate = vi.fn();
    f.signal.subscribe(invalidate);
    expect((await f.post(path, withdraw, { cookie })).status).toBe(303);
    expect(invalidate).toHaveBeenCalled();
    expect(setPublicationConsent).toHaveBeenCalledExactlyOnceWith(
      researchAccountKeyForSubject(f.settings.identitySecret, SUBJECT), false, notice, rotated);
    expect((await f.post(path, withdraw, { cookie })).status).toBe(403);
    expect((await f.post(path, allow(grantToken), { cookie })).status).toBe(403);
    expect(setPublicationConsent).toHaveBeenCalledTimes(1);
  });

  it("never claims success after a failed read, lost reply or concurrent permission change", async () => {
    const store: DossierConsentStore = {
      publicationConsent: async () => { throw new Error("read failed"); },
      setPublicationConsent: async () => undefined,
    };
    const f = await fixture({ researchDossierConsent: store });
    const cookie = await f.signIn();
    const unavailable = (await f.get(ACCOUNT_PATH, cookie)).body;
    expect(unavailable).toContain("could not read your publication choice");
    expect(unavailable).not.toContain(path);
    store.publicationConsent = async () => off;
    const fields = allow(tokenFor((await f.get(ACCOUNT_PATH, cookie)).body, path));
    expect((await f.post(path, fields, { cookie })).status).toBe(409);
    store.setPublicationConsent = async () => { throw new Error("lost reply"); };
    const invalidate = vi.fn();
    f.signal.subscribe(invalidate);
    expect((await f.post(path, fields, { cookie })).status).toBe(503);
    expect(invalidate).toHaveBeenCalled();
  });
});
