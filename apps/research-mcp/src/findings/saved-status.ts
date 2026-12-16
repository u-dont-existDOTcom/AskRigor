import type { AtlasPageSource } from "@askrigor/evidence-repository";

import { savedFindingPages } from "../atlas/page-data.js";
import { atlasPageUrl } from "../atlas/reuse.js";
import type { SavedFindingStatus } from "./card.js";
import type { SavedPublication } from "./service.js";

/**
 * One observer per final check, with no cross-account cache. Publication, and then page screening, may
 * finish while the rest of the check runs. Do not delay an answer for either or change an answer already given.
 */
export function savedFindingReport(source: AtlasPageSource | undefined, origin: string) {
  let closed = false;
  let card: string | undefined;
  const statuses = new Map<number, SavedFindingStatus>();
  function omit(cardId: string, positions: readonly number[]) {
    if (closed) return;
    card = cardId;
    for (const position of positions) statuses.set(position, "omitted");
  }
  function observe(cardId: string, rows: readonly SavedPublication[]) {
    if (closed || (card !== undefined && card !== cardId)) return;
    card = cardId;
    const candidates: Extract<SavedPublication, { publicationNumber: string }>[] = [];
    for (const row of rows) {
      if (row.state === "not_published") {
        statuses.set(row.position, { visibility: "not_published", reason: row.reason,
          review: row.reason === "supervisor_review_required" ? "unchecked" : row.reason === "rejected" ? "rejected" : "unknown" });
        continue;
      }
      const { position, state, publicationNumber } = row;
      if (state === "held" || state === "withdrawn" || state === "rejected") {
        statuses.set(position, { visibility: "hidden", review: state === "held" ? "unchecked"
          : state === "rejected" ? "rejected" : "unknown" });
        continue;
      }
      statuses.set(position, { visibility: "unknown", review: state === "unreviewed" ? "unchecked" : "checked" });
      if (/^P-[1-9][0-9]{3,}$/u.test(publicationNumber)) candidates.push(row);
    }
    if (source === undefined || candidates.length === 0) return;
    void savedFindingPages(source, candidates.map(({ publicationNumber }) => publicationNumber)).then((pages) => {
      if (closed) return;
      for (const { position, publicationNumber, state } of candidates) {
        const page = pages.get(publicationNumber);
        if (page === "waiting_for_reading") {
          statuses.set(position, { visibility: "waiting_for_reading", review: state === "unreviewed" ? "unchecked" : "checked" });
          continue;
        }
        if (page === undefined) {
          statuses.set(position, { visibility: "hidden", review: state === "unreviewed" ? "unchecked" : "checked" });
          continue;
        }
        statuses.set(position, { visibility: "public", url: atlasPageUrl(publicationNumber, origin),
          kept: page.kept, review: page.checked ? "checked" : "unchecked" });
      }
    }).catch(() => { /* A failed page read leaves visibility unconfirmed. */ });
  }
  function finish(cardId: string | undefined, count: number) {
    closed = true;
    return Array.from({ length: count }, (_, index) => cardId === card ? statuses.get(index + 1) : undefined);
  }
  return { observe, omit, finish };
}
