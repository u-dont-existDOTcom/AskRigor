import { createHash } from "node:crypto";
import type { CheckedAtlasRecordCitation } from "@askrigor/evidence-repository";
import { type ForumPage } from "@askrigor/sources";

import { exactForumReadUrlDigest } from "../forum-thread-links.js";
import { NEWS_PAGE_LIMIT, readSignedWebPage } from "../news/web-page.js";
import { verifyResearchReceipt } from "../research-receipts.js";
import { quoteTooShort, recordPageLineMatch } from "../source-lines.js";
import type { SubmittedRecordCitation } from "./card.js";

export const RECORD_CITATION_GUIDANCE =
  "For an official report, book or archival record, add later_inputs.findings_card.findings[].record_citations. " +
  "Each entry takes kind (official_report, book or archival_record), identifier, edition_or_version, optional issuer, " +
  "locator, passage, and claim. When read_forum_thread itself read a public page, give its url and exact " +
  "read_receipt (research_receipt from that call). Also send that receipt with finalize_research as usual if it " +
  "backs a key source. Use the source’s own identifier, edition or version, and an exact passage locator. " +
  "Say what you read and what it supports. Include the passage that supports the claim. " +
  "Copy one or more whole sentences exactly as the page has them. For a record laid out in lines, copy one or more complete lines. " +
  "Use exactly the URL passed to read_forum_thread.";

export async function checkRecordCitations(
  findings: ReadonlyArray<{ record_citations?: SubmittedRecordCitation[] | undefined }>,
  secret: string,
  now: Date,
  read?: (url: string) => Promise<ForumPage>,
): Promise<CheckedAtlasRecordCitation[][]> {
  const pages = new Map<string, {
    url: string;
    texts: Set<string>;
    reading?: ReturnType<typeof readSignedWebPage>;
  }>();
  const checks = findings.map(({ record_citations }) => (record_citations ?? []).map(
    ({ url, read_receipt, ...citation }) => {
      const unread = { ...citation, evidence: { passage: "unread" } } satisfies CheckedAtlasRecordCitation;
      if (url === undefined || read_receipt === undefined) return { citation: unread };
      const address = new URL(url);
      if (!["http:", "https:"].includes(address.protocol) || address.username !== "" || address.password !== "") {
        return { citation: unread };
      }
      const signed = verifyResearchReceipt(read_receipt, { secret, now: () => now });
      if (!signed.ok || signed.kind !== "forum_thread_read" || signed.claims.v !== "page" ||
          signed.claims.wu !== exactForumReadUrlDigest(url) || typeof signed.claims.tx !== "string" ||
          !/^[a-f0-9]{32}$/u.test(signed.claims.tx) || typeof signed.claims.w !== "string" ||
          !/^[a-f0-9]{16}$/u.test(signed.claims.w)) {
        return { citation: unread };
      }
      const textDigest = signed.claims.tx;
      const receipt = {
        receipt_sha256: createHash("sha256").update(read_receipt).digest("hex"),
        page_digest: signed.claims.w,
        text_digest: textDigest,
      };
      // Group identical requested URLs only. Each citation must match its own signed text digest.
      if (!pages.has(url) && pages.size < NEWS_PAGE_LIMIT) pages.set(url, { url, texts: new Set() });
      pages.get(url)?.texts.add(textDigest);
      return { citation, url, receipt };
    }
  ));
  for (const page of pages.values()) {
    page.reading = readSignedWebPage({ url: page.url, texts: [...page.texts] }, read);
  }
  return Promise.all(checks.map((entries) => Promise.all(entries.map(async (entry): Promise<CheckedAtlasRecordCitation> => {
    const { citation, url, receipt } = entry;
    if (receipt === undefined) return citation;
    const page = await (pages.get(url)?.reading ?? "text_unavailable");
    if (page === "text_changed" || (typeof page !== "string" && page.digest !== receipt.text_digest)) {
      return { ...citation, evidence: { passage: "page_changed", receipt } };
    }
    if (page === "text_unavailable" || quoteTooShort(citation.passage)) {
      return { ...citation, evidence: { passage: "read_not_confirmed", receipt } };
    }
    const match = page.find(citation.passage);
    if (!match.found && !recordPageLineMatch(page.lines, citation.passage, page.cut)) {
      return { ...citation, evidence: { passage: page.cut ? "read_not_confirmed" : "not_found", receipt } };
    }
    return { ...citation, evidence: {
      passage: "found",
      // These comparisons describe only text this page states, never the authority or identity of its issuer.
      edition_as_stated_on_page: page.lines.some((line) =>
        line.trim() === citation.edition_or_version || line.trim() === citation.edition_or_version + "."),
      locator_matches_section: match.section === citation.locator,
      receipt,
    } };
  }))));
}
