import {
  BUG_INDEX_MAX_ISSUES, PostgresBugIndexStore, type BugIndexChange, type BugIndexFixSource, type BugIndexResult,
} from "@askrigor/evidence-repository";
import type { IncomingMessage } from "node:http";

import type { AtlasPageReader } from "../atlas/pages.js";
import { renderAtlasMessage } from "../atlas/pages.js";
import { AtlasFormError, commentProblem, csrfToken, normalizedComment, readForm, sameSitePost, validCsrfToken, type AtlasParticipationSettings,
  type AtlasSession } from "../atlas/participation.js";
import { devAccountKeysFromEnv, researchContributorAccessConfigFromEnv } from "../config.js";
import { isDevAccount } from "../research-contributor-access-tool.js";
import { issueNumber, readPublicBugFixes, readPublicBugIndexSource, reviewedWording, wordingDigest } from "./github.js";
import { bugIndexLink, bugIndexQuery, renderBugIndex } from "./pages.js";
import { BUG_INDEX_PATH, BUG_INDEX_REVIEW_PATH, BugIndexService, bugComparison, bugVoterKey } from "./service.js";

export interface BugIndexRuntime {
  publicAccess?: { voting: boolean };
  service: BugIndexService;
  devAccountKeys: ReadonlySet<string>;
  readFixes: (number: number) => Promise<BugIndexFixSource | null>;
}

export function bugIndexFromEnv(env: NodeJS.ProcessEnv, settings: AtlasParticipationSettings): BugIndexRuntime | undefined {
  const mode = env.ASKRIGOR_BUG_INDEX_PUBLIC;
  const publicAccess = mode === "read-only" || mode === "enabled" ? { voting: mode === "enabled" } : undefined;
  // Pass an explicit string: undefined would fall back to the process environment.
  const devAccountKeys = devAccountKeysFromEnv(env.ASKRIGOR_BUG_INDEX_PREVIEW === "enabled"
    ? env.ASKRIGOR_DEV_ACCOUNT_KEYS ?? "" : "");
  if (publicAccess === undefined && devAccountKeys.size === 0) return undefined;
  const access = researchContributorAccessConfigFromEnv(env);
  if (access === undefined) return undefined;
  const store = new PostgresBugIndexStore({ connectionString: access.connectionString, schema: access.schema, ssl: access.ssl,
    connectionTimeoutMillis: 2_000, queryTimeoutMillis: 4_000, statementTimeoutMillis: 4_000 });
  return { publicAccess, service: new BugIndexService(store, (previous) => readPublicBugIndexSource(settings.participantSecret, fetch, previous)),
    devAccountKeys, readFixes: (number) => readPublicBugFixes(settings.participantSecret, number) };
}

export function bugIndexPreviewAllowed(runtime: BugIndexRuntime, session: AtlasSession | undefined): session is AtlasSession {
  // switch: bug-index-preview
  return session !== undefined && session.accountKey !== null && isDevAccount(session.accountKey, runtime.devAccountKeys);
}

const DIGEST = /^[0-9a-f]{64}$/u;
const FORM_PURPOSE = "bug-index";

type FormChange = Exclude<BugIndexChange, { source: BugIndexFixSource }> |
  Omit<Extract<BugIndexChange, { kind: "fix" }>, "source"> | { kind: "recheckFixes"; number: number };

function parseChange(form: URLSearchParams, voterKey: string, secret: Uint8Array): FormChange | null {
  const action = form.get("action");
  if (action === "clearVotes") return form.get("confirm") === "yes" ? { kind: action, voterKey } : null;
  if (action === "approveAssessment") {
    const comparison = form.get("comparison") ?? "";
    const wording = normalizedComment(form.get("assessment"));
    return form.get("confirm") === "yes" && DIGEST.test(comparison) && commentProblem(wording) === undefined
      ? { kind: action, assessment: { comparison, wording } } : null;
  }
  if (action === "removeAssessment") return form.get("confirm") === "yes" ? { kind: action } : null;
  const rawNumber = form.get("number") ?? "";
  const parsed = issueNumber.safeParse(/^[1-9][0-9]{0,9}$/u.test(rawNumber) ? Number(rawNumber) : NaN);
  if (!parsed.success) return null;
  const number = parsed.data;
  switch (action) {
    case "vote": {
      const choice = form.get("choice") ?? "";
      const selected = form.get("selected");
      return (choice === "report" || DIGEST.test(choice)) && (selected === "yes" || selected === "no")
        ? { kind: action, number, choice, voterKey, selected: selected === "yes" } : null;
    }
    case "classify": {
      const disposition = form.get("disposition");
      return disposition === "bug" || disposition === "exclude" ? { kind: action, number, disposition } : null;
    }
    case "pin": {
      const text = form.get("position") ?? "";
      if (text === "") return { kind: action, number, position: null };
      const position = /^[1-9][0-9]{0,3}$/u.test(text) ? Number(text) : NaN;
      return position <= BUG_INDEX_MAX_ISSUES ? { kind: action, number, position } : null;
    }
    case "title":
    case "fix": {
      const wording = reviewedWording(form.get("wording") ?? "");
      return wording === null ? null : { kind: action, number, wording, digest: wordingDigest(secret, action, wording) };
    }
    case "recheckFixes": return { kind: action, number };
    case "clearTitle": return { kind: action, number };
    case "removeFix": {
      const digest = form.get("digest") ?? "";
      return DIGEST.test(digest) ? { kind: action, number, digest } : null;
    }
    case "hide": return form.get("confirm") === "yes" ? { kind: action, number } : null;
    default: return null;
  }
}

const FORM_FAILURE: Record<Exclude<BugIndexResult, "saved">, { status: number; text: string }> = {
  session_ended: { status: 403, text: "Sign in again to vote." },
  missing: { status: 404, text: "This bug or fix is no longer in the index." },
  stale: { status: 503, text: "The current GitHub issue list is unavailable. Try again shortly." },
  mismatch: { status: 409, text: "The wording did not match a current line on GitHub. Open the issue and check its wording again." },
  position_taken: { status: 409, text: "Another bug is pinned at that position. Move it or choose an open spot." },
};

export async function bugIndexResponse(input: {
  request: IncomingMessage; pathname: string; query: URLSearchParams; runtime: BugIndexRuntime;
  settings: AtlasParticipationSettings; session: AtlasSession | undefined; owner: boolean; reader: AtlasPageReader;
  allowWrite: () => boolean;
}): Promise<{ status: number; html: string; location?: string }> {
  const { request, pathname, runtime, settings, session, owner, reader } = input;
  const review = pathname === BUG_INDEX_REVIEW_PATH;
  const publicIndex = !review && runtime.publicAccess !== undefined;
  const votingOpen = !publicIndex || runtime.publicAccess?.voting === true;
  const voter = session === undefined ? null : bugVoterKey(session.participantKey);
  const message = (status: number, text: string) => ({ status,
    html: renderAtlasMessage("Change not saved", text, { href: pathname, text: "Back to bug reports" }, reader) });
  if (request.method !== "POST") {
    const snapshot = await runtime.service.view(voter, review);
    return { status: snapshot === null ? 503 : 200, html: renderBugIndex({
      snapshot, query: bugIndexQuery(input.query), owner, review, publicIndex, votingOpen,
      saved: session !== undefined && input.query.get("saved") === "1",
      csrf: session === undefined ? null : csrfToken(settings, session, FORM_PURPOSE), reader,
    }) };
  }
  if (session === undefined || voter === null) return message(403, "Sign in to change a vote.");
  if (!sameSitePost(request, settings.publicOrigin)) return message(403, "Send the form from the bug index page.");
  let form: URLSearchParams;
  try {
    form = await readForm(request);
  } catch (error) {
    if (!(error instanceof AtlasFormError)) throw error;
    return message(error.status, "The form could not be read.");
  }
  if (!validCsrfToken(settings, session, FORM_PURPOSE, form.get("csrf"))) {
    return message(403, "Reload the page before sending the form.");
  }
  const change = parseChange(form, voter, settings.participantSecret);
  if (change === null) return message(422, "Check the form fields and try again.");
  if (change.kind !== "vote" && change.kind !== "clearVotes" && !owner) {
    return message(403, "Only the owner can make this change.");
  }
  if ((change.kind === "approveAssessment" || change.kind === "removeAssessment") && !review) {
    return message(403, "Use the owner’s review page to change the assessment.");
  }
  if (change.kind === "vote" && (review || (change.selected && !votingOpen))) return message(403, "Public voting is closed.");
  if (!input.allowWrite()) return message(429, "Too many changes. Try again in a minute.");
  if (change.kind !== "clearVotes" && change.kind !== "hide" && change.kind !== "removeAssessment") {
    await runtime.service.refreshIfNeeded();
  }
  if (change.kind === "approveAssessment") {
    const snapshot = await runtime.service.store.read(null, false);
    const current = snapshot === null ? null : bugComparison(snapshot.issues);
    if (current?.code !== change.assessment.comparison) {
      return message(409, "The comparison changed. Get the new packet before approving an assessment.");
    }
  }
  let result: BugIndexResult;
  if (change.kind === "fix" || change.kind === "recheckFixes") {
    const source = await runtime.readFixes(change.number);
    result = source === null ? "missing" : await runtime.service.store.change({ ...change, source });
  } else if (change.kind === "vote" && change.selected) {
    result = await runtime.service.store.change(publicIndex ? { ...change, reviewedOnly: true } : change,
      { participantKey: session.participantKey,
        signedInAt: new Date(session.signedInAt).toISOString() });
  } else {
    result = await runtime.service.store.change(change);
  }
  if (result !== "saved") return message(FORM_FAILURE[result].status, FORM_FAILURE[result].text);
  return { status: 303, html: "", location: bugIndexLink(review ? BUG_INDEX_REVIEW_PATH : BUG_INDEX_PATH, bugIndexQuery(form), true) };
}
