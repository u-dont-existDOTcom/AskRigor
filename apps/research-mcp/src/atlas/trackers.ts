/**
 * Sites that already track the research on a topic, which the Atlas links so people, and AskRigor's own research,
 * can build on work already done (the owner, 6 Nov 2026, on the c19early family: "we should also directly link to
 * c19early websites for the research they have i think since they do a good job of summarizing all their stuff"; and
 * 1 Dec 2026: "learn from https://ipakedu.online/LiveActiveCultureAsMedicine and we can also link to that for
 * probiotics research in the atlas, as a resource for askrigor. same for c19early family of sites, it could help our
 * research go faster and deeper, building on what's already done").
 *
 * A tracker shows on a topic's page and on the page of each finding filed under it, by the topic's exact key: which
 * topics a tracker covers is the owner's choice, written here and reviewed, never guessed from words. Each says in
 * plain words what the site does and how far to trust its own verdicts, so a link is a lead to studies, not an
 * endorsement of the site's conclusions: both sites pool or grade studies by their own rules, and AskRigor reads the
 * studies themselves before relying on a result.
 */
export interface AtlasTracker {
  id: string;
  name: string;
  /** The https address the pages link; checked by opening it on the day it was added. */
  url: string;
  /** What the site does, in one or two plain sentences. */
  what: string;
  /** How to use it and how far to trust it, in one plain sentence. */
  use: string;
  /** The exact Atlas topic keys it covers. */
  topics: readonly string[];
  /** The day it was added and its link last opened, YYYY-MM-DD. */
  checkedOn: string;
}

export const ATLAS_TRACKERS: readonly AtlasTracker[] = [
  {
    id: "c19early",
    name: "c19early.org",
    url: "https://c19early.org/",
    what: "Tracks every study it finds on 227 COVID-19 treatments, with each study's result on one chart and a " +
      "pooled result per treatment, updated as new studies appear.",
    use: "A fast way to find the studies on a COVID-19 treatment. Its pooled results mix randomized trials with " +
      "observational studies of uneven quality, so read the studies, not only the summary.",
    topics: ["long-covid-persistent-fatigue", "atlas.respiratory-infection.prevention-early-illness-fever"],
    checkedOn: "2026-12-01",
  },
  {
    id: "ipak-live-culture-map",
    name: "Live Culture Evidence Map (IPAK-EDU)",
    url: "https://ipakedu.online/LiveActiveCultureAsMedicine",
    what: "Maps 61 uses of live-culture foods and probiotics from lab findings to everyday practice: for each, the " +
      "key result, what the evidence does and doesn't show, the gaps that stop it, and the study that should come next.",
    use: "A good map of where probiotic and fermented-food research stands. It was published in late November 2026 " +
      "and its verdicts are its authors' own, so check the studies it cites before relying on a result.",
    topics: ["irritable-bowel-syndrome", "bile-acid-diarrhea", "persistent-digestive-symptoms"],
    checkedOn: "2026-12-01",
  },
];

/** The trackers that cover a topic, by its exact key, in the order above. */
export function trackersForTopic(topicKey: string | null | undefined): AtlasTracker[] {
  if (topicKey === null || topicKey === undefined) return [];
  return ATLAS_TRACKERS.filter((tracker) => tracker.topics.includes(topicKey));
}
