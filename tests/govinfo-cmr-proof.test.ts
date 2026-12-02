import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it, vi } from "vitest";

import { proveGovInfoCmrFixture } from "./helpers/govinfo-cmr-proof.js";
import { syntheticBody, syntheticPdf } from "./helpers/synthetic-full-text.js";

const PACKAGE = "CMR-Z9-99009900";
const MODS = `https://www.govinfo.gov/metadata/pkg/${PACKAGE}/mods.xml`;
const PDF = `https://www.govinfo.gov/content/pkg/${PACKAGE}/pdf/${PACKAGE}.pdf`;
const TITLE = "Invented Cedar Office reading-room report";
const EDITION = "Second edition";
const PASSAGE = "The Cedar Office recorded the western reading room opening on the first Monday in spring.";
const CITATION = { packageId: PACKAGE, edition: EDITION, page: 2, passage: PASSAGE,
  claim: "The report gives a date for the opening of the western reading room." };

const PAGE_ONE = Array.from({ length: 65 }, (_, i) => i === 0 ? TITLE : `Invented first page line ${i}`);
const PDF_BYTES = syntheticPdf([...PAGE_ONE, "Appendix C", PASSAGE, syntheticBody("archive")].join("\n"));
const metadata = (edition = `<edition>${EDITION}</edition>`, url = PDF) => new TextEncoder().encode(
  `<mods xmlns="http://www.loc.gov/mods/v3">
    <titleInfo><title>${TITLE}</title></titleInfo>
    <originInfo><publisher>Invented Cedar Office</publisher><dateIssued>2026</dateIssued>${edition}</originInfo>
    <location><url>${url}</url></location>
  </mods>`
);

async function readPdfPage(bytes: Uint8Array, page: number) {
  const loader = getDocument({ data: bytes.slice(), useSystemFonts: false, useWasm: false, verbosity: 0 });
  try {
    const doc = await loader.promise;
    if (page > doc.numPages) return undefined;
    const source = await doc.getPage(page);
    const content = await source.getTextContent();
    return {
      page: source.pageNumber,
      text: content.items.flatMap((item) => "str" in item ? [item.str] : []).join(" "),
    };
  } finally {
    await loader.destroy();
  }
}

function fixtures({ xml = metadata(), metadataUrl = MODS, pdfUrl = PDF, bytes = PDF_BYTES } = {}) {
  const fixture = vi.fn(async (url: string) => {
    if (url === MODS) return { url: metadataUrl, bytes: xml };
    if (url === PDF) return { url: pdfUrl, bytes };
    throw new Error("No fixture for this URL");
  });
  return { fixture, readPdfPage: vi.fn(readPdfPage) };
}

describe("offline GovInfo CMR passage proof", () => {
  it("binds the publisher edition, actual PDF page, text, and exact claim in the synthetic proof", async () => {
    const readers = fixtures();
    const matched = await proveGovInfoCmrFixture(CITATION, readers);
    expect(readers.fixture.mock.calls).toEqual([[MODS], [PDF]]);
    expect(matched.status).toBe("synthetic_passage_matched");
    if (matched.status !== "synthetic_passage_matched") throw new Error("Expected the synthetic passage to match");
    expect(matched.proof).toMatchObject({
      packageId: PACKAGE,
      publisher: "Invented Cedar Office",
      edition: EDITION,
      locator: { url: `${PDF}#page=2`, pdfPage: 2 },
      evidenceLabel: "Passage matched in a test fixture",
    });
    expect(matched.proof.locator.endUtf16 - matched.proof.locator.startUtf16).toBe(PASSAGE.length);
    const changedClaim = await proveGovInfoCmrFixture({ ...CITATION, claim: `${CITATION.claim} Changed.` }, fixtures());
    expect(changedClaim.status).toBe("synthetic_passage_matched");
    if (changedClaim.status !== "synthetic_passage_matched") throw new Error("Expected the same text match");
    expect(changedClaim.proof.claimSha256).not.toEqual(matched.proof.claimSha256);
    expect(changedClaim.proofSha256).not.toEqual(matched.proofSha256);
  });

  it.each([
    { name: "missing source edition despite a date and caller edition", xml: metadata(""), reason: "edition_unavailable" },
    { name: "source edition mismatch", xml: metadata("<edition>Third edition</edition>"), reason: "edition_mismatch" },
    { name: "metadata names another package", xml: metadata(undefined, PDF.replaceAll(PACKAGE, "CMR-Z9-99009901")),
      reason: "wrong_metadata_document" },
  ])("does not read the PDF when there is $name", async ({ xml, reason }) => {
    const readers = fixtures({ xml });
    await expect(proveGovInfoCmrFixture(CITATION, readers)).resolves.toEqual({ status: "unresolved", reason });
    expect(readers.fixture.mock.calls).toEqual([[MODS]]);
    expect(readers.readPdfPage).not.toHaveBeenCalled();
  });

  it("rejects a request outside the package grammar without handing an address to the fixture loader", async () => {
    const readers = fixtures();
    await expect(proveGovInfoCmrFixture({ ...CITATION, packageId: "https://reports.example/invented.pdf" }, readers))
      .resolves.toEqual({ status: "unresolved", reason: "invalid_request" });
    expect(readers.fixture).not.toHaveBeenCalled();
  });

  it("requires both final fixture addresses to match the exact package URLs", async () => {
    await expect(proveGovInfoCmrFixture(CITATION, fixtures({ metadataUrl: `${MODS}?wrong=edition` })))
      .resolves.toEqual({ status: "unresolved", reason: "wrong_metadata_document" });
    const readers = fixtures({ pdfUrl: "https://reports.example/invented.pdf" });
    await expect(proveGovInfoCmrFixture(CITATION, readers))
      .resolves.toEqual({ status: "unresolved", reason: "wrong_pdf_document" });
    expect(readers.readPdfPage).not.toHaveBeenCalled();
  });

  it("does not find a quote from another page or a page absent from the exact PDF", async () => {
    await expect(proveGovInfoCmrFixture({ ...CITATION, page: 1 }, fixtures()))
      .resolves.toEqual({ status: "unresolved", reason: "passage_not_found" });
    await expect(proveGovInfoCmrFixture({ ...CITATION, page: 7 }, fixtures()))
      .resolves.toEqual({ status: "unresolved", reason: "page_unavailable" });
  });
});
