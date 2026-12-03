import { undoOrdinaryLogicUniversal } from "./helpers/undo-ordinary-logic-universal.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { getProtocolManifest, loadProtocol, protocolNamedElements } from "@askrigor/protocol";
import { undoPrecautionaryAdviceTradeoff } from "./helpers/undo-precautionary-advice.js";
import { undoRetractionDisputeAudit } from "./helpers/undo-retraction-dispute.js";

describe("claim-specific retraction and author-dispute protocol (ARL-0107)", () => {
  it("preserves every unrelated byte and the canonical manifest is derived from the exact new XML", async () => {
    const current = undoPrecautionaryAdviceTradeoff(await loadProtocol("hrp"));
    const recorded = JSON.parse(await readFile(new URL("./fixtures/protocol-edits/2026-11-30-retraction-dispute.json", import.meta.url), "utf8")).hrp;
    expect(XMLValidator.validate(current)).toBe(true);
    const previous = undoRetractionDisputeAudit(current);
    expect(createHash("sha256").update(previous).digest("hex")).toBe("c599319a6eee7df85363724da2b1cdf09979600124591f0e36d0c1e592f6b525");
    expect(recorded.edits.reduce((text: string, [before, after]: [string, string]) => text.replace(before, after), previous)).toBe(current);
    expect(await getProtocolManifest("hrp")).toEqual({ name: "HRP", version: "20.6.56", revisionDate: "2026-12-03",
      sha256: createHash("sha256").update(await loadProtocol("hrp")).digest("hex") });
    expect(createHash("sha256").update(current).digest("hex")).toBe(recorded.to.sha256);
    const universal = await undoOrdinaryLogicUniversal(await loadProtocol("universal"));
    expect(createHash("sha256").update(universal).digest("hex")).toBe("e313306b09da7e359ea326a44c3850af020acbb2550c30bb2cddf46dc6074d9e");
  });
  it("keeps the grade, dispute audit and explicit countercases together without adding a final-check blocking rule", async () => {
    const text = undoPrecautionaryAdviceTradeoff(await loadProtocol("hrp"));
    expect(protocolNamedElements(text, "RetractionAndAuthorDisputeAudit")).toHaveLength(1);
    const grade = text.match(/<Level id="BCG-4">([^<]+)<\/Level>/u)![1]!;
    expect(grade).not.toContain("misconduct, retraction, fabricated");
    expect(grade).toContain("Publication status alone does not establish this grade");
    for (const concept of ["authors' substantive response", "independent investigations", "usable with stated limits",
      "unresolved", "confirmed fabricated data", "current status", "reinstated"]) expect(text).toContain(concept);
    for (const id of ["AdministrativeRetractionDoesNotInvalidateEveryResult", "SubstantiveAuthorRebuttalRequiresAdjudication",
      "AuthorDenialIsNotVindication", "ConfirmedFabricationExcludesAffectedEffectEstimates", "PartialRetractionRequiresClaimSpecificScope",
      "WithdrawnVersionRepublishedWithValidResults", "CorrigendumIsNotMisconduct"]) expect(text).toContain(`<Case id="${id}">`);
    const previous = undoRetractionDisputeAudit(text);
    expect(text.match(/<FinalSelfCheck[\s\S]*?<\/FinalSelfCheck>/u)![0]).toBe(previous.match(/<FinalSelfCheck[\s\S]*?<\/FinalSelfCheck>/u)![0]);
  });
});
