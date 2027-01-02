import { createHash } from "node:crypto";

import { XMLParser, XMLValidator } from "fast-xml-parser";
import { z } from "zod";

const ORIGIN = "https://www.govinfo.gov";
const PACKAGE = /^CMR-[A-Z0-9]{1,16}-[0-9]{8}$/u;
const MAX_METADATA_BYTES = 256 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_PAGE = 500;
const MODS_NS = "http://www.loc.gov/mods/v3";

const text = z.string().trim().min(1).max(500);
const mods = z.object({
  mods: z.object({
    "@_xmlns": z.literal(MODS_NS),
    titleInfo: z.object({ title: text }),
    originInfo: z.object({
      publisher: text,
      edition: text.optional(),
    }),
    location: z.object({ url: z.url() }),
  }),
});
const xml = new XMLParser({ ignoreAttributes: false, parseTagValue: false, processEntities: false });
const hash = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

interface Citation {
  packageId: string;
  edition: string;
  page: number;
  passage: string;
  claim: string;
}

interface ResponseFixture {
  url: string;
  bytes: Uint8Array;
}

interface OfflineReaders {
  fixture: (url: string) => Promise<ResponseFixture | undefined>;
  readPdfPage: (bytes: Uint8Array, page: number) => Promise<{ page: number; text: string } | undefined>;
}

type UnresolvedReason = "invalid_request" | "metadata_unavailable" | "wrong_metadata_document" | "edition_unavailable" |
  "edition_mismatch" | "pdf_unavailable" | "wrong_pdf_document" | "page_unavailable" | "passage_not_found";

/** Test-only GovInfo CMR contract. The fixture loader and page reader are required and no production transport is used. */
export async function proveGovInfoCmrFixture(citation: Citation, readers: OfflineReaders) {
  const unresolved = (reason: UnresolvedReason) => ({ status: "unresolved" as const, reason });
  const { packageId, edition, page, passage, claim } = citation;
  if (!PACKAGE.test(packageId) || edition.trim().length === 0 || !Number.isInteger(page) || page < 1 || page > MAX_PAGE ||
      passage.trim().length === 0 || claim.trim().length === 0) {
    return unresolved("invalid_request");
  }

  const metadataUrl = `${ORIGIN}/metadata/pkg/${packageId}/mods.xml`;
  const pdfUrl = `${ORIGIN}/content/pkg/${packageId}/pdf/${packageId}.pdf`;
  const metadata = await readers.fixture(metadataUrl);
  if (metadata === undefined || metadata.bytes.byteLength > MAX_METADATA_BYTES) return unresolved("metadata_unavailable");
  if (metadata.url !== metadataUrl) return unresolved("wrong_metadata_document");
  const metadataText = new TextDecoder().decode(metadata.bytes);
  if (/<!DOCTYPE\b/iu.test(metadataText) || XMLValidator.validate(metadataText) !== true) return unresolved("metadata_unavailable");
  const parsed = mods.safeParse(xml.parse(metadataText));
  if (!parsed.success) return unresolved("metadata_unavailable");
  const { titleInfo, originInfo, location } = parsed.data.mods;
  if (location.url !== pdfUrl) return unresolved("wrong_metadata_document");
  if (originInfo.edition === undefined) return unresolved("edition_unavailable");
  if (originInfo.edition !== edition) return unresolved("edition_mismatch");

  const pdf = await readers.fixture(pdfUrl);
  if (pdf === undefined || pdf.bytes.byteLength > MAX_PDF_BYTES) return unresolved("pdf_unavailable");
  if (pdf.url !== pdfUrl) return unresolved("wrong_pdf_document");
  const read = await readers.readPdfPage(pdf.bytes, page);
  if (read?.page !== page) return unresolved("page_unavailable");
  const start = read.text.indexOf(passage);
  if (start < 0) return unresolved("passage_not_found");

  const proof = {
    provider: "govinfo_cmr" as const,
    packageId,
    title: titleInfo.title,
    publisher: originInfo.publisher,
    edition,
    locator: { url: `${pdfUrl}#page=${page}`, pdfPage: page, startUtf16: start, endUtf16: start + passage.length },
    metadataSha256: hash(metadata.bytes),
    contentSha256: hash(pdf.bytes),
    passageSha256: hash(passage),
    claimSha256: hash(claim),
    evidenceLabel: "Passage matched in a test fixture",
  };
  return { status: "synthetic_passage_matched" as const, proof, proofSha256: hash(JSON.stringify(proof)) };
}
