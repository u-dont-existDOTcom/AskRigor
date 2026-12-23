// Test-only transport fence. No production imports and no real request is forwarded.
// Also loaded via NODE_OPTIONS for Node subprocesses spawned by the tests.
const net = require("node:net");
const dns = require("node:dns");
const dgram = require("node:dgram");
const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const { syncBuiltinESMExports } = require("node:module");

function loopback(host) {
  if (host == null || host === "") return true; // Node defaults to localhost.
  if (typeof host !== "string") return false;
  if (host.toLowerCase() === "localhost") return true;
  const bare = host.replace(/^\[(.*)\]$/, "$1");
  if (net.isIP(bare) === 4) return bare.startsWith("127.");
  if (net.isIP(bare) !== 6) return false;
  let canonical;
  try { canonical = new URL(`http://[${bare}]`).hostname; } catch { return false; }
  return canonical === "[::1]" || /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}\]$/u.test(canonical);
}

function socketDestination(args) {
  // net.createConnection and TLS may pass an already normalized [options, callback].
  const list = Array.isArray(args[0]) ? args[0] : args;
  const first = list[0];
  if (first != null && typeof first === "object") {
    if (first.path != null && first.port == null) return undefined; // Unix-domain IPC.
    return first.host ?? first.hostname ?? "localhost";
  }
  if (typeof first === "string" && !(Number(first) >= 0)) return undefined; // Unix-domain IPC.
  return typeof list[1] === "string" ? list[1] : "localhost";
}

function httpDestination(args) {
  const first = args[0];
  const url = typeof first === "string" || first instanceof URL ? new URL(first) : undefined;
  const options = (url ? args[1] : first) ?? {};
  if (options.socketPath) return undefined;
  return options.hostname ?? options.host ?? url?.hostname ?? "localhost";
}

// One installation per process even when Vitest isolates module caches between files.
const key = Symbol.for("askrigor.tests.no-outbound-network");
const state = net.Socket.prototype[key] ?? { attempts: [] };

function reject(kind, host) {
  const message = `Blocked non-loopback test network request (${kind}): ${String(host)}`;
  state.attempts.push(message);
  // The parent setup checks this file even when a spawned script handles its own error.
  const report = process.env.ASKRIGOR_TEST_BLOCKED_NETWORK_LOG;
  if (report) fs.appendFileSync(report, message + "\n");
  throw new Error(message);
}

function protect(target, name, destination, shouldBlock = host => !loopback(host)) {
  const original = target[name];
  if (typeof original !== "function") return;
  target[name] = function (...args) {
    const host = destination(args);
    if (shouldBlock(host)) reject(name, host);
    return Reflect.apply(original, this, args);
  };
}

if (!net.Socket.prototype[key]) {
  Object.defineProperty(net.Socket.prototype, key, { value: state });
  protect(net.Socket.prototype, "connect", socketDestination);
  for (const target of [http, https]) {
    protect(target, "request", httpDestination);
    protect(target, "get", httpDestination);
  }
  // Discovered-document retrieval can resolve a hostname before attempting a TCP connection.
  // Looking up a numeric literal does not issue a DNS request; the socket still checks it.
  for (const target of [dns, dns.promises]) {
    protect(target, "lookup", args => args[0], host => !loopback(host) && net.isIP(host) === 0);
    for (const method of ["resolve", "resolve4", "resolve6", "resolveAny", "resolveCaa", "resolveCname",
      "resolveMx", "resolveNaptr", "resolveNs", "resolvePtr", "resolveSoa", "resolveSrv", "resolveTxt", "reverse"]) {
      protect(target, method, args => args[0]);
      protect(target.Resolver?.prototype ?? {}, method, args => args[0]);
    }
  }
  protect(dgram.Socket.prototype, "connect", args => typeof args[1] === "string" ? args[1] : undefined);
  protect(dgram.Socket.prototype, "send", args => typeof args[4] === "string" ? args[4] :
    typeof args[2] === "string" ? args[2] : undefined);
  syncBuiltinESMExports();
  // For child Node scripts with no Vitest hooks, a swallowed network refusal still fails the process.
  process.on("exit", () => {
    if (state.attempts.length) {
      fs.writeSync(2, state.attempts.join("\n") + "\n");
      process.exitCode = 1;
    }
  });
}

// Fetch may be provided by the test host rather than by node:net (or delegate to
// a dispatcher). Check the original fetch entry point too, before that host can
// forward the request. Test stubs replace this wrapper; they never forward to it.
const fetchKey = Symbol.for("askrigor.tests.original-fetch-fence");
function installFetchFence() {
  if (typeof globalThis.fetch === "function" && !globalThis.fetch[fetchKey]) {
    const original = globalThis.fetch;
    const guarded = async function (input, init) {
      let url;
      try { url = new URL(typeof input === "string" || input instanceof URL ? input : input.url); } catch {}
      if (url && (url.protocol === "http:" || url.protocol === "https:") && !loopback(url.hostname)) {
        reject("fetch", url.hostname);
      }
      return Reflect.apply(original, this, [input, init]);
    };
    Object.defineProperty(guarded, fetchKey, { value: true });
    globalThis.fetch = guarded;
  }
}

installFetchFence();

function takeAttempts() {
  return state.attempts.splice(0);
}

module.exports = { loopback, socketDestination, httpDestination, installFetchFence, takeAttempts };
