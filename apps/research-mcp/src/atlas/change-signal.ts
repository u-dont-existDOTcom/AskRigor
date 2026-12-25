import type {
  AtlasModerationStore,
  AtlasParticipationStore,
  AtlasPublicationStore,
  AtlasReviewStore,
  AtlasPlacementStore,
  AtlasReportReviewStore,
  AtlasGlanceStore,
  AtlasClaimSourceStore,
  ResearchDossierPublicationReviewStore,
  ResearchDossierPublisher,
} from "@askrigor/evidence-repository";

/**
 * The Atlas pages cache rendered pages briefly (decision 171, section 4C) and drop them whenever a publication or an
 * accepted finding changes in this process. Every write this process makes through the publication store (publishing
 * at a save, the owner's publication actions, accepting, editing, rejecting, erasing, forgetting) and through the
 * review store (the owner's decisions and intents) announces itself on a signal, and the pages' cache listens. The
 * canonical Atlas is written by the one-shot admin runner, in its own process: the cache's 60 seconds bound how long a
 * page shows the state before one of its writes.
 */
export class AtlasChangeSignal {
  private readonly listeners = new Set<() => void>();

  /** Calls the listener after every announced change; returns what stops it. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  announce(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch {
        // A listener never affects the write that announced the change.
      }
    }
  }
}

/** The process's own signal, which the runtime's stores announce on and the pages' cache listens to. */
export const atlasChanges = new AtlasChangeSignal();

async function announcing<T>(signal: AtlasChangeSignal, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } finally {
    // Also after a failed call: the cache is dropped, which is never wrong.
    signal.announce();
  }
}

/** The publication store, announcing each write on the signal once the write has returned. */
export function announcingPublicationStore(
  store: AtlasPublicationStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasPublicationStore {
  return {
    publish: (input) => announcing(signal, () => store.publish(input)),
    inspect: (query) => store.inspect(query),
    publishedPositions: (digests) => store.publishedPositions(digests),
    setDisplayTopic: (number, topic) => announcing(signal, () => store.setDisplayTopic(number, topic)),
    setCallerReviewedTopic: (number, topic) => announcing(signal, () => store.setCallerReviewedTopic(number, topic)),
    decide: (decision) => announcing(signal, () => store.decide(decision)),
    markEdited: (atlasNumber, editedAt) => announcing(signal, () => store.markEdited(atlasNumber, editedAt)),
    withdraw: (withdrawal) => announcing(signal, () => store.withdraw(withdrawal)),
    eraseTexts: (atlasNumber, erasedAt) => announcing(signal, () => store.eraseTexts(atlasNumber, erasedAt)),
    // Owner answers 229a and 231a: keeping a publication for research takes it off every list.
    keep: (change) => announcing(signal, () => store.keep(change)),
    inspectKept: () => store.inspectKept(),
    // The owner, 6 Nov 2026: a challenge mark changes a shown finding's page and the challenges page.
    markChallenges: (change) => announcing(signal, () => store.markChallenges(change)),
    inspectChallenges: () => store.inspectChallenges(),
  };
}

/** The owner's review store, announcing each decision, intent and forgetting on the signal. */
export function announcingReviewStore(
  store: AtlasReviewStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasReviewStore {
  return {
    inspectCards: (cardNumbers) => store.inspectCards(cardNumbers),
    decide: (input) => announcing(signal, () => store.decide(input)),
    recordIntent: (input) => announcing(signal, () => store.recordIntent(input)),
    recordIntents: (inputs) => announcing(signal, () => store.recordIntents(inputs)),
    inspectIntents: (publicNumbers) => store.inspectIntents(publicNumbers),
    forgetCards: (cardNumbers, forgottenAt) => announcing(signal, () => store.forgetCards(cardNumbers, forgottenAt)),
  };
}

/** Votes, comments and reports (section 4E), announcing each write: a page shows them within the cache's life. */
export function announcingParticipationStore(
  store: AtlasParticipationStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasParticipationStore {
  return {
    inspectParticipant: (participantKey) => store.inspectParticipant(participantKey),
    setDisplayName: (participantKey, displayName, at) =>
      announcing(signal, () => store.setDisplayName(participantKey, displayName, at)),
    setVote: (participantKey, publicationNumber, vote, at) =>
      announcing(signal, () => store.setVote(participantKey, publicationNumber, vote, at)),
    postComment: (participantKey, publicationNumber, body, at, firstDisplayName) =>
      announcing(signal, () => store.postComment(participantKey, publicationNumber, body, at, firstDisplayName)),
    deleteComment: (participantKey, publicId) => announcing(signal, () => store.deleteComment(participantKey, publicId)),
    reportComment: (reporterKey, publicId, at) => announcing(signal, () => store.reportComment(reporterKey, publicId, at)),
    forgetParticipant: (participantKey, at) => announcing(signal, () => store.forgetParticipant(participantKey, at)),
    // Sessions show on no page: ending them changes nothing a cached page holds.
    endSessions: (participantKey, at) => store.endSessions(participantKey, at),
    sessionCurrent: (participantKey, signedInAt, at) => store.sessionCurrent(participantKey, signedInAt, at),
  };
}

/** The owner's moderation and picks (section 4E), announcing each write. */
export function announcingModerationStore(
  store: AtlasModerationStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasModerationStore {
  return {
    inspectComments: (query) => store.inspectComments(query),
    moderateComment: (publicId, moderation, at) => announcing(signal, () => store.moderateComment(publicId, moderation, at)),
    setCommenterStopped: (commenterTag, stopped, at) =>
      announcing(signal, () => store.setCommenterStopped(commenterTag, stopped, at)),
    setHomePicks: (picks, at) => announcing(signal, () => store.setHomePicks(picks, at)),
    inspectHomePicks: () => store.inspectHomePicks(),
  };
}

/** The placements (owner answer 229a): a change moves items between the Health pages. */
export function announcingPlacementStore(
  store: AtlasPlacementStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasPlacementStore {
  return {
    setPlacements: (changes, at) => announcing(signal, () => store.setPlacements(changes, at)),
    listPlacements: () => store.listPlacements(),
  };
}

/** People's reports in the review (owner answer 229a): a verdict can publish one, so it drops the pages' cache. */
export function announcingReportReviewStore(
  store: AtlasReportReviewStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasReportReviewStore {
  return {
    inspectReports: (state, after, limit) => store.inspectReports(state, after, limit),
    decideReport: (decision) => announcing(signal, () => store.decideReport(decision)),
  };
}

/** The rows at a glance (the owner, 3 Nov): showing or withdrawing one changes a Health page. */
export function announcingGlanceStore(store: AtlasGlanceStore, signal: AtlasChangeSignal = atlasChanges): AtlasGlanceStore {
  return {
    propose: (row, at) => store.propose(row, at),
    setState: (publicId, state, at) => announcing(signal, () => store.setState(publicId, state, at)),
    inspect: (state, after, limit, readerPlaces) => store.inspect(state, after, limit, readerPlaces),
  };
}

/** W60: recording or removing a checked source changes the finding's page and lists. */
export function announcingClaimSourceStore(
  store: AtlasClaimSourceStore,
  signal: AtlasChangeSignal = atlasChanges,
): AtlasClaimSourceStore {
  return {
    recordClaimSource: (input) => announcing(signal, () => store.recordClaimSource(input)),
    removeClaimSource: (publicationNumber, key, at) =>
      announcing(signal, () => store.removeClaimSource(publicationNumber, key, at)),
    listClaimSources: () => store.listClaimSources(),
  };
}

/** AskRigor#477 stage 2: the dossiers' publisher, announcing each publication, so a shown dossier shows at once. */
export function announcingDossierPublisher(
  publisher: ResearchDossierPublisher,
  signal: AtlasChangeSignal = atlasChanges,
): ResearchDossierPublisher {
  return {
    publish: (input) => announcing(signal, () => publisher.publish(input)),
    conflictCandidates: (accountKey, versionId, after, limit) =>
      publisher.conflictCandidates(accountKey, versionId, after, limit),
  };
}

/** AskRigor#477 stage 2: the dossiers' review, announcing each decision. */
export function announcingDossierReview(
  store: ResearchDossierPublicationReviewStore,
  signal: AtlasChangeSignal = atlasChanges,
): ResearchDossierPublicationReviewStore {
  return {
    list: (state, limit) => store.list(state, limit),
    inspect: (publicNumber) => store.inspect(publicNumber),
    showCandidates: (publicNumber, versionNumber, after, limit) =>
      store.showCandidates(publicNumber, versionNumber, after, limit),
    decide: (input) => announcing(signal, () => store.decide(input)),
    decideLivingPerson: (input) => announcing(signal, () => store.decideLivingPerson(input)),
    // A statement shows nothing by itself, but it is a write to the copies, which the pages' number follows too.
    stateLivingPerson: (input) => announcing(signal, () => store.stateLivingPerson(input)),
    privacyPending: (limit) => store.privacyPending(limit),
    recordPrivacyReading: (input) => announcing(signal, () => store.recordPrivacyReading(input)),
    admitAfterPrivacy: (input) => announcing(signal, () => store.admitAfterPrivacy(input)),
    admissionPending: (limit) => store.admissionPending(limit),
    reviseImportance: (input) => announcing(signal, () => store.reviseImportance(input)),
  };
}
