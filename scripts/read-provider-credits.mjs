import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const providers = Object.freeze({
  openalex: {
    url: "https://api.openalex.org/rate-limit",
    credential: "ASKRIGOR_CREDIT_READ_OPENALEX_KEY",
  },
  venice: {
    url: "https://api.venice.ai/api/v1/api_keys/rate_limits",
    credential: "ASKRIGOR_CREDIT_READ_VENICE_KEY",
  },
});
const MAX_BYTES = 512 * 1024;
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
const amount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const bool = (value) => typeof value === "boolean" ? value : null;
function timestamp(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const normalized = value.length === 20 ? value.replace("Z", ".000Z") : value;
  return date.toISOString() === normalized ? normalized : null;
}

// A masked echo is a consistency check. It cannot prove which account the runtime uses.
function matchesEcho(value, key) {
  if (typeof value !== "string") return false;
  if (value === key) return true;
  const pieces = value.split("...");
  if (pieces.length !== 2) return false;
  const [first, last] = pieces;
  return first.length >= 3 && last.length >= 3 && first.length + last.length < key.length &&
    key.startsWith(first) && key.endsWith(last);
}

function project(provider, payload, key) {
  if (provider === "openalex") {
    // A keyless response must not masquerade as an authenticated account.
    const root = object(payload);
    if (!root || !matchesEcho(root.api_key, key)) return null;
    const row = object(root.rate_limit);
    if (!row) return null;
    return {
      dailyBudgetUsd: amount(row.daily_budget_usd),
      dailyUsedUsd: amount(row.daily_used_usd),
      dailyRemainingUsd: amount(row.daily_remaining_usd),
      prepaidBalanceUsd: amount(row.prepaid_balance_usd),
      resetsAt: timestamp(row.resets_at),
    };
  }
  const row = object(object(payload)?.data);
  if (!row) return null;
  const balances = object(row.balances);
  return {
    accessPermitted: bool(row.accessPermitted),
    balanceUsd: amount(balances?.USD),
    balanceDiem: amount(balances?.DIEM),
    nextEpochBegins: timestamp(row.nextEpochBegins),
    // Only these documented values are projected; never sum USD and DIEM.
  };
}

async function readJson(response) {
  if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) {
    if (response.body) void response.body.cancel().catch(() => {});
    throw new Error();
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  let done = false;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) { done = true; break; }
      size += result.value.byteLength;
      if (size > MAX_BYTES) throw new Error();
      text += decoder.decode(result.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode(), (_key, value, context) => {
      if (typeof value !== "number") return value;
      // Node 24 supplies the original number token, even if it rounded to zero.
      if (value === 0 && /[1-9]/.test(context.source.split(/[eE]/, 1)[0])) return null;
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) return null;
      return value;
    });
  } finally {
    if (!done) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Single opt-in balance read. Not a runtime account assertion or a payment API. */
export async function readProviderCredits(provider, { read = false, env = process.env, fetcher = fetch } = {}) {
  if (typeof provider !== "string" || !Object.hasOwn(providers, provider)) throw new Error("Unsupported provider");
  const definition = providers[provider];
  const base = { schemaVersion: 1, provider, scope: "credential_only_not_runtime_verified",
    source: definition.url, checkedAt: new Date().toISOString() };
  const unknown = (reason) => ({ ...base, status: "unknown", reason, observedAt: null, values: null });
  if (read !== true) return unknown("read_not_requested");
  const key = env[definition.credential];
  if (typeof key !== "string" || !key.trim()) return unknown("credential_unavailable");
  // Reject malformed values before ever starting a request; do not echo them.
  if (key !== key.trim() || /[\x00-\x20\x7f]/.test(key)) return unknown("credential_invalid");
  try {
    const response = await fetcher(definition.url, {
      method: "GET",
      headers: { Authorization: "Bearer " + key, Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      if (response.body) void response.body.cancel().catch(() => {});
      return unknown(response.status === 401 || response.status === 403 ? "access_denied" : "provider_unavailable");
    }
    const values = project(provider, await readJson(response), key);
    if (!values || Object.values(values).every((value) => value === null)) return unknown("unrecognized_response");
    return { ...base, status: Object.values(values).some((value) => value === null) ? "partial" : "observed",
      observedAt: new Date().toISOString(), values };
  } catch {
    return unknown("read_failed");
  }
}

export async function main(args) {
  if ((args.length !== 2 && args.length !== 3) || args[0] !== "--provider" ||
      typeof args[1] !== "string" || !Object.hasOwn(providers, args[1]) || (args.length === 3 && args[2] !== "--read")) {
    console.error("Usage: node scripts/read-provider-credits.mjs --provider openalex|venice [--read]");
    return 2;
  }
  const result = await readProviderCredits(args[1], { read: args[2] === "--read" });
  console.log(JSON.stringify(result));
  return args[2] === "--read" && result.status !== "observed" ? 1 : 0;
}

function invokedAsMain() {
  try {
    return Boolean(process.argv[1]) &&
      realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    // An importer may have no corresponding on-disk argv[1].
    return false;
  }
}

if (invokedAsMain()) {
  process.exitCode = await main(process.argv.slice(2));
}
