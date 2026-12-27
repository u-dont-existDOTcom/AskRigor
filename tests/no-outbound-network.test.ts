import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer, get as httpGet } from "node:http";
import { request as httpsRequest, get as httpsGet } from "node:https";
import { connect as netConnect, createConnection } from "node:net";
import { connect as tlsConnect } from "node:tls";
import { connect as http2Connect } from "node:http2";
import { lookup, promises as dnsPromises, resolve4, Resolver } from "node:dns";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { describe, expect, it } from "vitest";
const setupLog = process.env.ASKRIGOR_TEST_BLOCKED_NETWORK_LOG;
const { loopback, socketDestination, httpDestination, takeAttempts } = createRequire(import.meta.url)("./helpers/no-outbound-network.cjs") as {
  loopback(host: unknown): boolean; socketDestination(args: unknown[]): string | undefined;
  httpDestination(args: unknown[]): string | undefined; takeAttempts(): string[];
};

describe("the shared offline test boundary", () => {
  it("loads the shared setup before the test and gives child processes its log", () => {
    expect(setupLog).toEqual(expect.any(String));
    expect(process.env.NODE_OPTIONS).toContain("no-outbound-network.cjs");
    expect(Object.hasOwn(globalThis.fetch, Symbol.for("askrigor.tests.original-fetch-fence"))).toBe(true);
  });
  it.each(["localhost", "LOCALHOST", "127.0.0.1", "127.4.3.2", "::1", "[::1]", "::ffff:127.0.0.1", "0:0:0:0:0:0:0:1"])(
    "allows loopback %s", host => expect(loopback(host)).toBe(true));
  it.each(["example.invalid", "localhost.example.invalid", "127.0.0.1.example.invalid", "0.0.0.0", "192.0.2.1", "10.0.0.1", "::", "::ffff:192.0.2.1"])(
    "rejects non-loopback %s", host => expect(loopback(host)).toBe(false));
  it("checks options, normalized options and positional hosts without banning Unix IPC", () => {
    expect(socketDestination([{ port: 443, host: "example.invalid" }])).toBe("example.invalid");
    expect(socketDestination([[{ port: 443, host: "example.invalid" }, undefined]])).toBe("example.invalid");
    expect(socketDestination([443, "example.invalid"])).toBe("example.invalid");
    expect(socketDestination(["443", "example.invalid"])).toBe("example.invalid");
    expect(socketDestination([5432])).toBe("localhost");
    expect(socketDestination([{ path: "/tmp/test.sock" }])).toBeUndefined();
    expect(socketDestination(["/tmp/test.sock"])).toBeUndefined();
    expect(httpDestination(["https://example.invalid/path"])).toBe("example.invalid");
    expect(httpDestination([new URL("https://example.invalid/path"), { hostname: "127.0.0.1" }])).toBe("127.0.0.1");
    expect(httpDestination([{ socketPath: "/tmp/test.sock" }])).toBeUndefined();

  });
});


// Reserved documentation targets, never a real provider. The shared hooks still
// handle all other tests; these intentional negative controls consume only
// their own recorded attempts and verify both the in-memory and child-log paths.
const host = "example.invalid";
const ip = "192.0.2.1";
function drain() {
  const memory = takeAttempts();
  const log = readFileSync(setupLog!, "utf8").split("\n").filter(Boolean);
  writeFileSync(setupLog!, "");
  return { memory, log };
}
function messages(error: unknown): string {
  if (error instanceof Error) return error.message + (error.cause ? "\n" + messages(error.cause) : "");
  return String(error);
}
async function blocked(kind: string, destination: string, attempt: () => unknown) {
  const expected = `Blocked non-loopback test network request (${kind}): ${destination}`;
  let error: unknown;
  try { await attempt(); } catch (caught) { error = caught; }
  finally {
    const observed = drain();
    expect(observed.memory).toEqual([expected]);
    expect(observed.log).toEqual([expected]);
  }
  expect(messages(error)).toContain(expected);
}

describe("the fence blocks real transport entry points before forwarding", () => {
  const cases: [string, string, string, () => unknown][] = [
    ["fetch URL", "fetch", host, () => fetch(`https://${host}/`)],
    ["fetch Request", "fetch", host, () => fetch(new Request(`https://${host}/`))],
    ["fetch numeric host", "fetch", ip, () => fetch("http://3221225985/")],
    ["HTTP get", "get", host, () => httpGet(`http://${host}/`)],
    ["HTTPS request", "request", host, () => httpsRequest({ hostname: host, port: 443 })],
    ["HTTPS get through ESM", "get", host, () => httpsGet(`https://${host}/`)],
    ["TCP positional", "connect", ip, () => netConnect(443, ip)],
    ["TCP options", "connect", ip, () => netConnect({ port: 443, host: ip })],
    ["TCP named import", "connect", ip, () => createConnection({ port: 443, host: ip })],
    ["TLS", "connect", ip, () => tlsConnect({ port: 443, host: ip })],
    ["HTTP/2", "connect", ip, () => http2Connect(`https://${ip}`)],
    ["DNS lookup", "lookup", host, () => lookup(host, () => {})],
    ["DNS promises lookup", "lookup", host, () => dnsPromises.lookup(host)],
    ["DNS resolve4", "resolve4", host, () => resolve4(host, () => {})],
    ["DNS Resolver", "resolve4", host, () => new Resolver().resolve4(host, () => {})],
    ["UDP send", "send", ip, () => {
      const socket = createSocket("udp4");
      try { return socket.send(Buffer.from("fixture"), 9, ip); } finally { socket.close(); }
    }],
  ];
  it.each(cases)("%s blocks and records", async (_name, kind, destination, attempt) => {
    await blocked(kind, destination, attempt);
  });
  it("blocks WebSocket and records its socket attempt", async () => {
    const expected = `Blocked non-loopback test network request (connect): ${ip}`;
    try {
      const socket = new WebSocket(`ws://${ip}:443/`);
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener("error", () => resolve(), { once: true });
        socket.addEventListener("open", () => { socket.close(); reject(new Error("WebSocket opened outside loopback")); }, { once: true });
      });
    } finally {
      expect(drain()).toEqual({ memory: [expected], log: [expected] });
    }
  });
  it("permits loopback but blocks a fetch redirect before its outside socket", async () => {
    const server = createServer((_request, response) => {
      response.writeHead(302, { location: `http://${ip}/` }).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected loopback server");
    try { await blocked("connect", ip, () => fetch(`http://127.0.0.1:${address.port}/`)); }
    finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
  });
  it("allows an ordinary loopback connection by address and name, and a closed loopback port", async () => {
    const server = createServer((_request, response) => response.end("offline fixture"));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected loopback server");
    try {
      for (const name of ["127.0.0.1", "localhost"]) {
        expect(await (await fetch(`http://${name}:${address.port}/`)).text()).toBe("offline fixture");
      }
    } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
    const refused = netConnect(address.port, "127.0.0.1");
    const [error] = await once(refused, "error");
    expect(error).toMatchObject({ code: "ECONNREFUSED" });
    expect(drain()).toEqual({ memory: [], log: [] });
  });
  it("fails a child that swallows its refusal and records the attempt for the parent", () => {
    const code = `try { require("node:net").connect(443, "${ip}"); } catch { /* swallowed */ }`;
    const result = spawnSync(process.execPath, ["-e", code], { encoding: "utf8", timeout: 5000 });
    const expected = `Blocked non-loopback test network request (connect): ${ip}`;
    const observed = drain();
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(expected);
    expect(observed).toEqual({ memory: [], log: [expected] });
  });
});
