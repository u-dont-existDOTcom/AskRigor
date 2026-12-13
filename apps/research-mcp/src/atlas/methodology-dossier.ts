/** Editorial, cross-topic research collections. These are not accepted Atlas findings. */
export const METHODOLOGY_TOPICS = [
  { key: "statistical-evaluation-of-data", label: "Statistical evaluation of data" },
  { key: "steve-kirsch", label: "Steve Kirsch — KCOR" },
] as const;

export function methodologyTopic(key: string) {
  return METHODOLOGY_TOPICS.find((topic) => topic.key === key);
}

export const KCOR_EVIDENCE_COMMIT = "6ee47f6de5cfc7f8d0c0464b9c273fdd096e0327";
export const KCOR_AUTHOR_COMMIT = "13fea2f962ef7da41b299e45a5c0c58c472f0c31";
export const KCOR_ARCHIVE = "https://github.com/u-dont-existDOTcom/AskRigor/tree/" + KCOR_EVIDENCE_COMMIT + "/docs/research/kcor";
export const KCOR_AUTHOR = "https://github.com/skirsch/KCOR/tree/" + KCOR_AUTHOR_COMMIT;
export const KCOR_NULL_RESULTS = [
  { model: "Gamma frailty", generated: 120, accepted: 107, covered: 21, above: 48, below: 38 },
  { model: "Heterogeneous health", generated: 120, accepted: 101, covered: 6, above: 52, below: 43 },
] as const;
