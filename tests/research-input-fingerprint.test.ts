import { expect, it } from "vitest";
import { researchInputFingerprint, researchInputFingerprintSecret } from "../packages/evidence-repository/src/research-input-fingerprint.js";

it("derives a stable, kind/version-separated fingerprint from the existing secret and account, not the account alone", () => {
  const secret = Buffer.from("synthetic-only-identity-secret-at-least-32-bytes");
  const a = "a".repeat(64), b = "b".repeat(64);
  const first = researchInputFingerprint(secret, a);
  const fp = first("video_id", "invented-id");
  expect(fp).toMatch(/^video_id:v1:[a-f0-9]{64}$/u);
  expect(researchInputFingerprint(secret, a)("video_id", "invented-id")).toBe(fp);
  expect(first("address", "invented-id").split(":").at(-1)).not.toBe(fp.split(":").at(-1));
  expect(first("video_id", "invented-id ")).not.toBe(fp);
  expect(researchInputFingerprint(secret, b)("video_id", "invented-id")).not.toBe(fp);
  expect(researchInputFingerprint(Buffer.alloc(32, 7), a)("video_id", "invented-id")).not.toBe(fp);
  expect(() => researchInputFingerprint(Buffer.alloc(31), a)).toThrow("KEY_UNAVAILABLE");
  expect(() => researchInputFingerprint(secret, "not an account")).toThrow("KEY_UNAVAILABLE");
  expect(researchInputFingerprintSecret({ ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: secret.toString("base64url") })).toEqual(secret);
  expect(() => researchInputFingerprintSecret({})).toThrow("KEY_UNAVAILABLE");
  expect(() => researchInputFingerprintSecret({ ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: "invalid" })).toThrow("KEY_UNAVAILABLE");
});
