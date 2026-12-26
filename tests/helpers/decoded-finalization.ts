import { expect } from "vitest";
import { verifyCarriedState } from "../../apps/research-mcp/src/carried-state.js";
import { verifyResearchReceipt } from "../../apps/research-mcp/src/research-receipts.js";

/** Inspect the actual contents, not random characters in encoded payloads or HMACs.
 * A negative privacy assertion must still fail on visible text or decoded private words.
 */
export function decodedFinalization<T extends {
  carry_forward?: string; finalization_receipt?: string; round_token?: string;
}>(result: T, secret: string) {
  const { carry_forward, finalization_receipt, round_token, ...visible } = result;
  const carried = carry_forward === undefined ? undefined : verifyCarriedState(carry_forward, { secret });
  const receipt = finalization_receipt === undefined ? undefined : verifyResearchReceipt(finalization_receipt, { secret });
  if (carried !== undefined) expect(carried.ok).toBe(true);
  if (receipt !== undefined) expect(receipt.ok).toBe(true);
  // The round token's public reader also checks the account/turn binding. Here only inspect its JSON body.
  const round = round_token === undefined ? undefined : JSON.parse(Buffer.from(round_token.split("~")[1]!, "base64url").toString("utf8"));
  return { visible, carried, receipt, round };
}
