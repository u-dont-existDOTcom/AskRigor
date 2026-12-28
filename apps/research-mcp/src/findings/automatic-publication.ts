import type { DossierPublicationConsent, ResearchDossierStore } from "@askrigor/evidence-repository";
import { hasFinalYoutubeRefusal, YOUTUBE_REFUSAL, researchDossierAllowed, researchDossierFromCall, researchDossierInputSchema, type ResearchDossierAccount } from "./dossier.js";
import { DOSSIER_PRIVACY_PROBLEMS } from "./dossier-privacy.js";
import type { ResearchDossierDisposition } from "./dossier-disposition.js";

type Active = { route: "owner" | "contributor"; epoch: string; since: string };
export type Permission = Active | { route: "off" | "unavailable" };

/** No inference from developer status, client identity or words in a question. */
export async function dossierPermission(store: ResearchDossierStore | undefined, account: ResearchDossierAccount | undefined,
  disabled: boolean): Promise<Permission> {
  if (!store?.publicationConsent || !account || !researchDossierAllowed(true, account, disabled)) return { route: "off" };
  let grant: DossierPublicationConsent | undefined;
  try {
    // Enrolled own-reader accounts retain their private workflow, even if the switch is off.
    // Never spend or publish automatically if that policy cannot be established.
    if (store.readerCommand) {
      const policy = await store.readerCommand("policy", { account: account.accountKey });
      if (policy.status === "reader_enrolled") return { route: "off" };
      if (policy.status !== "ordinary") return { route: "unavailable" };
    }
    grant = await store.publicationConsent(account.accountKey);
  }
  catch { return { route: "unavailable" }; }
  if (grant?.route === "off") return { route: "off" };
  if (!grant?.epoch || !grant.since || !Number.isFinite(Date.parse(grant.since)) ||
      (grant.route !== "owner" && grant.route !== "contributor")) return { route: "unavailable" };
  return { route: grant.route, epoch: grant.epoch, since: grant.since };
}

export function pairedArchive(permission: Permission, raw: unknown, personalCard: boolean) {
  const dossier = researchDossierFromCall(raw);
  const personal = personalCard || (dossier.given && (dossier.value as {scope?: unknown} | null)?.scope === "personal_only");
  const grant = "epoch" in permission && !personal ? permission : undefined;
  // A caller-computed dataset report is its own evidence-bearing public record. Do not
  // attempt to publish a second provisional card without independently read studies.
  // A malformed dataset still cannot bypass the paired guard: the dossier check must succeed.
  const rawDossier = (dossier.given ? dossier.value : null) as { studies?: unknown; dataset_reports?: unknown } | null;
  const datasetOnly = !!grant && Array.isArray(rawDossier?.studies) && rawDossier.studies.length === 0 &&
    Array.isArray(rawDossier.dataset_reports) && rawDossier.dataset_reports.length > 0;
  const parsed = dossier.given && grant ? researchDossierInputSchema.safeParse(dossier.value) : undefined;
  // Only an expressly low-value, valid public submission is a standalone card. A missing,
  // malformed or held dossier cannot open a separate route through the card publisher.
  const standalone = parsed?.success && parsed.data.scope === "public" &&
    (parsed.data.value.saves_work === "none" || (grant?.route === "contributor" && parsed.data.value.saves_work === "some"));
  return { personal, grant, dossier, datasetOnly,
    defer: permission.route === "unavailable" || (!!grant && (datasetOnly || !standalone)) };
}

/** A database write is not an anonymous page verification. Never return a guessed public URL. */
export function pendingReadback(d: ResearchDossierDisposition): ResearchDossierDisposition {
  return d.publication?.status === "shown"
    ? { ...d, publication: { status: "unconfirmed", reason: "awaiting_anonymous_readback" } } : d;
}

export function archiveProgress(d: ResearchDossierDisposition, paired: boolean): string | undefined {
  if (d.status === "insufficient" && (d.reason === "youtube_refusal" || hasFinalYoutubeRefusal(d.problems ?? []))) {
    return "The answer check stands. " + YOUTUBE_REFUSAL + (paired ? " Associated findings remain unpublished." : "");
  }
  const where = paired ? " Associated findings wait for a verified public dossier." : "";
  if (d.status === "not_sent" || (d.status === "insufficient" && d.problems?.length && d.reason !== "value_not_substantial")) {
    const fields = d.problems?.slice(0, 6).map(({ path, rule }) => path + " (" + rule + ")").join(", ");
    const actionable = d.problems?.length && d.problems.length < 50 &&
      ["dossier_missing", "checks_failed", "dossier_incomplete"].includes(d.reason ?? "") &&
      d.problems.every(({ path, rule }) => !Object.hasOwn(DOSSIER_PRIVACY_PROBLEMS, rule) &&
        path !== "scope" && !/privacy|youtube|held_card_finding|personal|consent/iu.test(rule));
    return (actionable ? "Automatic dossier repair requested. " : "") +
      "The answer check stands. The dossier is not published. Resolve " + (fields || "the missing evidence") +
      " using this run's verified sources. Keep private content out. Return the corrected dossier with the same target and receipts." + where;
  }
  if (d.publication?.status === "held") return "The dossier is held for review." + where;
  if (d.status === "saved" || d.status === "duplicate") {
    if (d.publication?.status === "not_published") return "The dossier did not pass public admission." + where;
    return (d.status === "duplicate" ? "The checked version was already saved." : "The checked version was saved.") +
      " AskRigor will check that readers can find it before confirming publication." + where;
  }
  if (d.status === "unavailable" || d.status === "unconfirmed") {
    return "The dossier save could not be confirmed. Only committed versions can retry automatically." + where;
  }
  return undefined;
}
