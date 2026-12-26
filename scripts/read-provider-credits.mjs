import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const sources = Object.freeze({
  openalex: "https://api.openalex.org/rate-limit",
  venice: "https://api.venice.ai/api/v1/api_keys/rate_limits",
});

/** Offline report only. There is no live read or credential access in this version. */
export async function readProviderCredits(provider, { read = false } = {}) {
  if (typeof provider !== "string" || !Object.hasOwn(sources, provider)) throw new Error("Unsupported provider");
  if (read === true) throw new Error("Live provider reads are not enabled");
  return { schemaVersion: 1, provider, scope: "credential_only_not_runtime_verified",
    source: sources[provider], checkedAt: new Date().toISOString(),
    status: "unknown", reason: "read_not_requested", observedAt: null, values: null };
}

export async function main(args) {
  if (args.length !== 2 || args[0] !== "--provider" ||
      typeof args[1] !== "string" || !Object.hasOwn(sources, args[1])) {
    console.error("Usage: node scripts/read-provider-credits.mjs --provider openalex|venice (offline only)");
    return 2;
  }
  console.log(JSON.stringify(await readProviderCredits(args[1])));
  return 0;
}

function invokedAsMain() {
  try {
    return Boolean(process.argv[1]) &&
      realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedAsMain()) {
  process.exitCode = await main(process.argv.slice(2));
}
