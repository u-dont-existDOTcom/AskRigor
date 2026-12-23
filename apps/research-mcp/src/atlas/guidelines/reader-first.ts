import type { GuidelineEntry, Member, Tie } from "./entry.js";
import { derive, isEarlierStance, tieLevel, stepLinks, possibleLevels, dateAssumptionApplies, effectivePeriod, countedByDate, countedByVagueness, money, decisionGroup, participated } from "./derive.js";
import { guidelineView, type Line } from "./view.js";
import { SCALE, SCALE_INTRO, LINK_NOTE, OUTCOME, timingRuleCopy, ownershipRuleCopy, REPORTING_YEARS, methodNote } from "./reader-copy.js";

// Reader-facing facts are assembled from entry fields; the long record remains available in full.
const line = (text: string, refs: string[] = []): Line => ({ text, refs: [...new Set(refs)] });
const sentence = (text: string) => /[.!?]$/u.test(text) ? text : text + ".";
const count = (n: number, singular: string, plural = singular + "s") => n + " " + (n === 1 ? singular : plural);
const list = (values: string[]) => new Intl.ListFormat("en", {type: "conjunction"}).format([...new Set(values)]);
export const readerTitle = (e: GuidelineEntry) => e.title;
