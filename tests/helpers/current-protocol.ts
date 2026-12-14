import { createHash } from "node:crypto";

import { getProtocolManifest, type ProtocolName, type ProtocolSnapshot } from "@askrigor/protocol";
import { expect } from "vitest";

// Check the running manifest against the unmodified text, before any historical edits are undone.
export async function expectCurrentProtocol(
  protocol: ProtocolName,
  source: string | ProtocolSnapshot,
): Promise<void> {
  const manifest = await getProtocolManifest(protocol);
  const text = typeof source === "string" ? source : source.text;
  expect(manifest.name).toBe(protocol === "hrp" ? "HRP" : "AskRigor.com universal saved instructions");
  expect(text).toContain(
    `<Protocol name="${manifest.name}" version="${manifest.version}" revisionDate="${manifest.revisionDate}"`,
  );
  expect(manifest.sha256).toBe(createHash("sha256").update(text, "utf8").digest("hex"));
  if (typeof source !== "string") expect(source.manifest).toEqual(manifest);
}
