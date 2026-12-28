import {
  DOSSIER_SUPPLEMENT_NOTICE_VERSION, type OwnDossierStatus, type DossierPublicationConsent as Consent, type PostgresResearchDossierStore,
} from "@askrigor/evidence-repository";
import { dossierPagePath } from "../findings/dossier-publication.js";
import { NOT_CHECKED_LABEL } from "./page-data.js";
import { ACCOUNT_PATH, hiddenFields, html, type SafeHtml } from "./pages.js";

/** A second, optional decision. Accepting the free-use notice, even again, never gives this permission. */
export const DOSSIER_CONSENT_PATH = `${ACCOUNT_PATH}/dossier-sharing`;
export const DOSSIER_CONSENT_NOTICE = DOSSIER_SUPPLEMENT_NOTICE_VERSION;
export type DossierConsentStore = Pick<PostgresResearchDossierStore, "publicationConsent" | "setPublicationConsent"> &
  Partial<Pick<PostgresResearchDossierStore, "publicationStatus">>;

/** Existing grants remain withdrawable when the operator pauses publication.
 * Reject even an allow form minted on an instance that has not rolled back yet. */
export function dossierConsentForMode(store: DossierConsentStore, mode: "automatic" | "owner" | "pages" | "off"): DossierConsentStore {
  if (mode === "automatic") return store;
  return {
    publicationConsent: async key => {
      const current = await store.publicationConsent(key);
      return current && (current.automaticHistory || current.route === "contributor")
        ? { ...current, withdrawalOnly: true, pausedMode: mode } : undefined;
    },
    setPublicationConsent: (key, enabled, notice, epoch) => enabled
      ? Promise.resolve(undefined) : store.setPublicationConsent(key, false, notice, epoch),
    ...(store.publicationStatus ? { publicationStatus: store.publicationStatus.bind(store) } : {}),
  };
}

function recentStatus(item: OwnDossierStatus): SafeHtml {
  const valid = ["verified", "card_pending", "card_reviewed", "card_withdrawn", "retired_link", "retired_pending"]
    .includes(item.stage) && item.publicNumber &&
    /^D-[1-9][0-9]{3,}$/u.test(item.publicNumber) && Number.isSafeInteger(item.version) && item.version! > 0;
  const dossier = valid
    ? html`<a href="${dossierPagePath(item.publicNumber!)}">Public dossier ${item.publicNumber}, version ${item.version}</a>.`
    : item.stage === "held" ? "Dossier held for review. It will be checked again after a decision."
    : item.stage === "card_repair" ? "The findings card did not save. Retry the same card and dossier with the original research receipts."
    : item.stage === "repair" ? "Dossier needs a correction. Contact AskRigor to resolve it."
    : item.stage === "page_missing" ? "Dossier could not be found on the public site. AskRigor will check again."
    : "Dossier publication pending. AskRigor will check again.";
  const findings = valid && item.stage === "retired_pending"
    ? "Automatic checks stopped before all associated findings were confirmed."
    : valid && item.stage === "retired_link"
    ? "Automatic checks have stopped. This link was verified earlier and the page may have changed."
    : !item.paired ? "No findings card attached."
    : valid && item.stage === "card_reviewed" ? "Automatic checks ended after a review decision or closure of the findings card."
    : valid && item.stage === "card_withdrawn" ? "Automatic checks stopped because one or more associated findings were withdrawn."
    : valid && item.stage === "verified" ? "Associated findings verified on the public site."
    : valid ? "Some findings still await checks or public confirmation."
    : "Associated findings await dossier clearance.";
  return html`<li><time datetime="${item.started}">${item.started.slice(0, 16).replace("T", " ")} UTC</time>
    <br>${dossier} ${findings}</li>`;
}

// Bind the form to the notice, the action and the exact grant shown. The opaque database epoch never leaves the server.
function purpose(current: Consent, decision: "allow" | "withdraw"): string {
  return `dossier-sharing:${DOSSIER_CONSENT_NOTICE}:${current.route}:${current.epoch ?? "initial"}:${decision}`;
}

// Interrupting eligibility rotates the grant to off without withdrawing the earlier public copies.
// A pause-only token is not evidence that permission or a publication exists.
const canWithdraw = (current: Consent) => current.route !== "off" || current.automaticHistory === true;

export function dossierConsentSection(current: Consent | null | undefined, token: (purpose: string) => string,
  recent?: OwnDossierStatus[] | null): SafeHtml | undefined {
  if (current === undefined) return undefined;
  if (current === null) return html`<h2 id="dossier-sharing">Public research dossiers</h2>
<p>AskRigor could not read your publication choice. Reload this page to check it.</p>`;
  if (current.withdrawalOnly && !canWithdraw(current)) return undefined;
  const active = current.route !== "off";
  return html`<section aria-labelledby="dossier-sharing">
<h2 id="dossier-sharing">Public research dossiers</h2>
<p>${current.pausedMode === "owner" ? (current.route === "owner"
    ? "Publication is paused for automatic dossiers. Explicit owner publication remains available."
    : "Publication is paused for automatic dossiers.") :
    current.pausedMode === "pages" ? "Automatic publication is paused." :
    current.pausedMode === "off" ? "Dossier pages are off. Automatic publication is paused." :
    html`Automatic publication is <strong>${active ? "on" : "off"}</strong>.`} This choice is separate from findings cards,
the privacy level used for planning and your private research record.</p>
${current.withdrawalOnly ? html`<p>You can remove unreviewed automatic copies. Accepted automatic copies can remain
without their private version link.</p>` : html`<details open>
<summary>Optional publication notice, version 7</summary>
<p>If you opt in, anyone can find eligible write-ups on the Atlas for research you start afterward.
Each includes the question in general terms, searches, sources, full public-facing research report, methods, checks, results, uncertainties, disagreements and open questions. Public aggregate datasets may include exact aggregate declarations and a bounded, inert reproduction script authored for public research, never private uploads or individual records.
Later research can use it as a lead.</p>
<p>The public copy excludes your identity, private details, chat, answer, uploads, source passages and individual comments.
AskRigor keeps which app did the research privately with the dossier.</p>
<p>Once evidence and privacy checks pass, AskRigor publishes automatically when the AI that did the research
judges with high confidence that the write-up saves readers substantial work, even if the findings are already known.
Other cases may need more review or stay private. The owner’s own accounts have a separate standing
instruction to include routine results and findings of no effect.</p>
<p>Automatic publication carries the label “${NOT_CHECKED_LABEL}” until an actual review.
This permission never opens earlier private dossiers.</p>
<p>Withdraw here to stop automatic publication and remove unreviewed automatic dossiers.
A copy already accepted by supervisors can remain without a link to you. Findings cards have separate deletion rules.
For a correction or deletion request, email <a href="mailto:joel@askrigor.com">joel@askrigor.com</a> with the page link.</p>
</details>`}
${current.route === "owner" && !current.withdrawalOnly ? html`<p>Your standing instruction covers all shareable research on this account.</p>` : ""}
${!active && !current.withdrawalOnly ? html`<form method="post" action="${DOSSIER_CONSENT_PATH}" autocomplete="off">
${hiddenFields(token(purpose(current, "allow")), ACCOUNT_PATH)}
<input type="hidden" name="notice" value="${DOSSIER_CONSENT_NOTICE}">
<label><input type="checkbox" name="agree" value="yes" required> I agree to automatic publication of future eligible
research under this notice.</label>
<button type="submit" name="decision" value="allow">Allow automatic publication</button>
</form>` : ""}
${canWithdraw(current) ? html`<p>Removing the current version takes its page down. An older version stays replaced, even if it was accepted.</p>
${active ? "" : html`<p>Turning off findings saving or changing plans can leave earlier
dossiers public. You can remove unreviewed automatic dossiers while keeping automatic publication off.</p>`}
<form method="post" action="${DOSSIER_CONSENT_PATH}" autocomplete="off">
${hiddenFields(token(purpose(current, "withdraw")), ACCOUNT_PATH)}
<input type="hidden" name="notice" value="${DOSSIER_CONSENT_NOTICE}">
<button type="submit" name="decision" value="withdraw">${active ? "Withdraw permission" : "Remove unreviewed automatic dossiers"}</button>
</form>` : ""}
${recent === null ? html`<p>Publication status is temporarily unavailable. Reload to try again.</p>` :
    recent?.length ? html`<h3>Recent publications and checks</h3><ul>${recent.map(recentStatus)}</ul>` : ""}
</section>`;
}

export async function saveDossierConsent(store: DossierConsentStore, key: string, form: URLSearchParams,
  validToken: (purpose: string, token: string | null) => boolean): Promise<"expired" | "invalid" | "changed" | "saved"> {
  const one = (name: string) => form.getAll(name).length === 1 ? form.get(name) : null;
  const decision = one("decision");
  if (one("notice") !== DOSSIER_CONSENT_NOTICE || !one("csrf")) return "expired";
  if (decision !== "allow" && decision !== "withdraw") return "invalid";
  const enabled = decision === "allow";
  if (enabled ? one("agree") !== "yes" : form.has("agree")) return "invalid";
  const current = await store.publicationConsent(key);
  if (!current || !validToken(purpose(current, decision), one("csrf"))) return "expired";
  if (enabled ? current.withdrawalOnly || current.route !== "off" : !canWithdraw(current)) return "invalid";
  // A withdrawal or a new grant between this read and the write invalidates the old form inside the transaction too.
  const result = await store.setPublicationConsent(key, enabled, DOSSIER_CONSENT_NOTICE, current.epoch);
  return result && enabled === (result.route !== "off") ? "saved" : "changed";
}
