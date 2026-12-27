import { afterAll, afterEach } from "vitest";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const path = fileURLToPath(new URL("./helpers/no-outbound-network.cjs", import.meta.url));
const { takeAttempts, installFetchFence } = createRequire(import.meta.url)(path) as {
  takeAttempts(): string[]; installFetchFence(): void;
};
// Recheck the global entry point after the worker environment has been initialized.
installFetchFence();
const directory = mkdtempSync(join(tmpdir(), "askrigor-no-outbound-"));
const log = join(directory, "attempts");
writeFileSync(log, "");
process.env.ASKRIGOR_TEST_BLOCKED_NETWORK_LOG = log;
// Child Node scripts inherit the same fence. This is set inside a test worker, not for npm install or CI setup.
const preload = `--require=${JSON.stringify(path)}`;
if (!process.env.NODE_OPTIONS?.includes(preload)) {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, preload].filter(Boolean).join(" ");
}

function assertNoOutbound() {
  const attempts = new Set([...takeAttempts(), ...readFileSync(log, "utf8").split("\n").filter(Boolean)]);
  writeFileSync(log, "");
  if (attempts.size) throw new Error([...attempts].join("\n") + "\nInject an offline stand-in for the test.");
}

// The provider adapter may deliberately convert transport failures into a normal result.
// Checking after the test prevents that error handling from concealing an attempted request.
afterEach(assertNoOutbound);
afterAll(() => {
  try { assertNoOutbound(); }
  finally {
    delete process.env.ASKRIGOR_TEST_BLOCKED_NETWORK_LOG;
    rmSync(directory, { recursive: true, force: true });
  }
});
