import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SIZEINCONTEXTOFALTERNATIVES, NAMEDSELLERRECORDCHECK } from "../apps/research-mcp/src/context-and-seller-rules.js";

describe("approved context and seller trial rules", () => {
  it("preserves the exact XML bytes of the two approved draft blocks", () => {
    const hash = (s: string) => createHash("sha256").update(s).digest("hex");
    expect(hash(SIZEINCONTEXTOFALTERNATIVES)).toBe("4ca5191eca88c6547864490d16ff71b7fcee448ad920e7f10ff49b88b15a2515");
    expect(hash(NAMEDSELLERRECORDCHECK)).toBe("c027da5d54fbf9d77fb693b48ebfb9b2ddbcfae56af80fa231e1066621aabec9");
  });
});
