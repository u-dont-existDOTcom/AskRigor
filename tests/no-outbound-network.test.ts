import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
const setupLog = process.env.ASKRIGOR_TEST_BLOCKED_NETWORK_LOG;
const { loopback, socketDestination, httpDestination } = createRequire(import.meta.url)("./helpers/no-outbound-network.cjs") as {
  loopback(host: unknown): boolean; socketDestination(args: unknown[]): string | undefined;
  httpDestination(args: unknown[]): string | undefined;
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
