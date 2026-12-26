import {
  RESEARCH_USE_NOTICE_VERSION,
  type FreeContributorAgreement,
  type ResearchContributorAccessService,
  type SignInNoticeStatus,
  type TermsPageAnswerStore,
  type TermsPageClaim,
} from "@askrigor/evidence-repository";

import type { TermsAnswer } from "./tokens.js";

/**
 * The free-use notice's answer wherever AskRigor shows it while a person signs in (owner answer 419a): its terms page,
 * /account/terms, between Auth0's post-login Action and Auth0's /continue (routes.ts), and Gemini's sign-in on
 * AskRigor's own pages, after the login and before Allow (gemini-sign-in/routes.ts). Both read and record through these
 * two functions, so a yes is recorded the same way, with the same checks, wherever it is given:
 *
 * - An account whose yes covers the current notice, the owner's own free login (under the owner's standing instruction)
 *   and an active paid private account are asked nothing.
 * - Accept records the yes as accept_free_contributor does, noted PERSON_SIGN_IN_PAGE, only for the notice version the
 *   page showed, and only by the request that first used the page's token (the security review of 26 Nov 2026).
 * - Decline records nothing, and a token used for one answer never gives the other: a Decline never becomes a yes.
 * - A store that does not answer records nothing and never stops the sign-in: the research tools' refusal stays the
 *   backstop.
 */

/** What the notice step needs of the connector's research accounts. */
export type AccountTermsAccess = Pick<ResearchContributorAccessService,
  "signInNoticeStatus" | "readSignInNotice" | "acceptFreeContributorFromNotice">;

export type NoticeDecision = "accept" | "decline";

export const FAILED_SEARCHES_OPT_IN_LABEL = "Help fix AskRigor: keep my failed searches for 30 days";
export const FAILED_SEARCHES_OPT_IN_DISCLOSURE = "Names in your searches are not taken out.";
export const KEEP_FAILED_SEARCHES_FIELD = "keep_failed_searches";
export const FAILED_SEARCHES_CHOICE_NOT_SAVED =
  "Your checkbox choice for “keep my failed searches” was not saved. You can change it on your Atlas account page.";
export const NOTICE_PREFERENCES_NOT_SAVED =
  "Your optional choices could not be saved. Check them on your Atlas account page.";
export const CONVERSATION_LEARNING_LABEL = "Help improve AskRigor using my follow-up questions";
export const CONVERSATION_LEARNING_DISCLOSURE =
  "On full AskRigor checks in ChatGPT and Claude, your AI can send a category for what a follow-up changed, such as a missed comparison. " +
  "Minimal (default) keeps category totals only. Balanced and Personalized also permit the name of an existing protocol rule (or no rule) and a reason chosen from a fixed list. " +
  "No wording from your chat is sent in this contribution. The totals do not say which account contributed, so AskRigor cannot subtract your contributions when you delete your own votes, comments or reports.";
export const LEARNING_NOTICE_RESET = "A new notice ends any earlier yes to follow-up learning; you can turn it on again on your Atlas account page.";
export const CONVERSATION_LEARNING_FIELD = "conversation_learning";
export const LEARNING_OFFER_FIELD = "learning_offer";
export const LEARNING_OFFER_VERSION = "v2";

/** Only the current form offers this choice. An accepted form without a tick records the choice as off.
 * A legacy form never enables learning or changes a previously saved choice. */
export function conversationLearningFromNoticeForm(form: URLSearchParams): boolean | undefined {
  const offers = form.getAll(LEARNING_OFFER_FIELD);
  if (offers.length !== 1 || offers[0] !== LEARNING_OFFER_VERSION) return undefined;
  const values = form.getAll(CONVERSATION_LEARNING_FIELD);
  return values.length === 1 && values[0] === "true";
}

export function keepFailedSearchesFromNoticeForm(form: URLSearchParams): boolean {
  const values = form.getAll(KEEP_FAILED_SEARCHES_FIELD);
  return values.length === 1 && values[0] === "true";
}

/** The yes the step records: the notice it showed, with each part accept_free_contributor's agreement names. */
export const NOTICE_AGREEMENT: FreeContributorAgreement = Object.freeze({
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true,
});

/** The answer for an account the step asks nothing of; undefined for one it asks. */
function answerWithoutAsking(status: SignInNoticeStatus): TermsAnswer | undefined {
  if (status === "covered") return { accepted: true, noticeVersion: RESEARCH_USE_NOTICE_VERSION };
  // Paid private: the free-use notice does not govern it, so the sign-in goes on with no notice recorded anywhere.
  if (status === "paid_private") return { accepted: true };
  return undefined;
}

/**
 * What is recorded for the account behind a verified subject. Ask when needed; every offered learning box starts unticked (owner answer 553a).
 * Do not offer renewed consent to an account with an earlier learning choice. If the store fails, return "not recorded". Only reads.
 */
export async function recordedNoticeAnswer(access: AccountTermsAccess, subject: string, learningAvailable = false): Promise<TermsAnswer | "ask" | "ask_learning_off"> {
  try {
    if (!learningAvailable) return answerWithoutAsking(await access.signInNoticeStatus(subject)) ?? "ask";
    const { status, account } = await access.readSignInNotice(subject);
    return answerWithoutAsking(status) ?? (account?.conversationLearning !== undefined ? "ask_learning_off" : "ask");
  } catch {
    return { notRecorded: "account_store_unavailable" };
  }
}

export type NoticeDecisionResult =
  /** Accept for a notice version other than the current one: nothing recorded and the token unused; show the current one. */
  | { kind: "show_again"; learningOff: boolean }
  /** The token was used for the other answer: nothing changes, and the step does not go on from here. */
  | { kind: "answered_otherwise" }
  /** The step's answer: accepted (and what is recorded), declined, or not recorded with a reason. */
  | { kind: "answer"; answer: TermsAnswer; checkboxChoiceNotSaved?: true };

/**
 * One press of Accept or Decline on the notice, for the person a verified token names. tokenSha256 keys the token's one
 * answer, kept until usableUntil, when the token can no longer be used anywhere.
 */
export async function decideNotice(input: {
  subject: string;
  decision: NoticeDecision;
  /** The notice version the page's form carried; undefined when it carried none, or more than one. */
  noticeVersionShown: string | undefined;
  keepFailedSearches: boolean;
  conversationLearning?: boolean;
  tokenSha256: string;
  usableUntil: Date;
  access: AccountTermsAccess;
  answers: TermsPageAnswerStore;
  now: Date;
}): Promise<NoticeDecisionResult> {
  const { subject, decision, access } = input;
  // A yes counts only for the notice the person was shown, as accept_free_contributor refuses an earlier version's: the
  // page is shown again with the current notice, and the token stays unused.
  if (decision === "accept" && input.noticeVersionShown !== RESEARCH_USE_NOTICE_VERSION) {
    // Read the latest choice without consuming the form token. A store outage still shows the current
    // notice unchecked, never preselected; do not claim an earlier choice unless we read one.
    let learningOff = false;
    try {
      const { account } = await access.readSignInNotice(subject);
      learningOff = account?.conversationLearning !== undefined;
    } catch { /* The stale form records nothing. */ }
    return { kind: "show_again", learningOff };
  }
  let claim: TermsPageClaim;
  try {
    claim = await input.answers.claim(input.tokenSha256, decision, input.usableUntil, input.now);
  } catch {
    return { kind: "answer", answer: decision === "decline" ? { accepted: false }
      : { notRecorded: "account_store_unavailable" } };
  }
  // A token used for one answer never gives the other: a declined token never becomes a yes.
  if (!claim.claimed && claim.decision !== decision) return { kind: "answered_otherwise" };
  if (decision === "decline") return { kind: "answer", answer: { accepted: false } };
  // Accept. An account the step would not have asked (a yes given meanwhile in an app, or by this token's first press)
  // is not written over, and a paid private account is never switched to free use from here.
  try {
    const { status, account } = await access.readSignInNotice(subject);
    const recorded = answerWithoutAsking(status);
    if (recorded !== undefined) return { kind: "answer", answer: recorded,
      ...((claim.claimed && input.keepFailedSearches) ||
        (input.conversationLearning !== undefined && input.conversationLearning !== account?.conversationLearning)
        ? { checkboxChoiceNotSaved: true } : {}) };
    // Only the request that claimed the token can record the submission.
    if (!claim.claimed) return { kind: "answer", answer: { notRecorded: "already_answered" } };
    if (!await access.acceptFreeContributorFromNotice(subject, NOTICE_AGREEMENT, account, input.keepFailedSearches,
      input.conversationLearning)) {
      return { kind: "answer", answer: { notRecorded: "account_changed" }, checkboxChoiceNotSaved: true };
    }
  } catch {
    return { kind: "answer", answer: { notRecorded: "account_store_unavailable" } };
  }
  return { kind: "answer", answer: { accepted: true, noticeVersion: RESEARCH_USE_NOTICE_VERSION } };
}
