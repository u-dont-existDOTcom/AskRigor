import { createHmac } from "node:crypto";

export type ResearchInputFingerprint = (kind: string, raw: string) => string;

/** Use the existing research identity secret, not the account key itself as a secret.
 * Distinct domains protect the identity mapping, the per-account key and each kind.
 * No public fallback key. A changed identity secret changes new fingerprints; old
 * fingerprints are historical markers, not inputs that can be re-keyed. */
export function researchInputFingerprint(secret: Uint8Array, accountKey: string): ResearchInputFingerprint {
  if (secret.byteLength < 32 || !/^[a-f0-9]{64}$/u.test(accountKey)) {
    throw new Error("RESEARCH_INPUT_FINGERPRINT_KEY_UNAVAILABLE");
  }
  const key = createHmac("sha256", secret).update(JSON.stringify(["askrigor:stored-research-input-account:v1", accountKey])).digest();
  return (kind, raw) => {
    if (!/^[a-z_]+$/u.test(kind)) throw new Error("RESEARCH_INPUT_FINGERPRINT_KIND_INVALID");
    return kind + ":v1:" + createHmac("sha256", key)
      .update(JSON.stringify(["askrigor:stored-research-input:v1", kind, raw])).digest("hex");
  };
}

/** Only scripts with the existing identity secret may derive historical fingerprints. */
export function researchInputFingerprintSecret(env: Readonly<Record<string, string | undefined>>): Uint8Array {
  const encoded = env.ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL?.trim();
  if (encoded === undefined) throw new Error("RESEARCH_INPUT_FINGERPRINT_KEY_UNAVAILABLE");
  const bytes = Buffer.from(encoded, "base64url");
  if (bytes.byteLength < 32 || bytes.toString("base64url") !== encoded) {
    throw new Error("RESEARCH_INPUT_FINGERPRINT_KEY_UNAVAILABLE");
  }
  return bytes;
}
