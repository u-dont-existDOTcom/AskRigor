// A fake source file for tests/switch-registry.test.ts: a dev-account check with no "// switch:" marker before it.
import { isDevAccount } from "../../../apps/research-mcp/src/research-contributor-access-tool.js";

export function fakeDevOnlyFeature(accountKey: string, devAccountKeys: ReadonlySet<string>): boolean {
  return isDevAccount (accountKey, devAccountKeys);
}
