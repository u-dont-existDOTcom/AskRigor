import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AtlasPagesHandler } from "../../apps/research-mcp/src/atlas/pages-http.js";
import { CHECKS, guidelineSchema, type GuidelineEntry, type Member, type Tie } from "../../apps/research-mcp/src/atlas/guidelines/entry.js";

export const day = "2026-12-12";
export function fixture(): GuidelineEntry {
  const complete = { complete: true, refs: ["record"], reason: "Every named member filed both declarations." };
  const person: Member = { name: "Invented Junia Stell", role: "Patient partner", declarationRead: "yes", chair: false, decided: "yes",
    leftDiscussion: "no", leftDecision: "no", recusal: "Took part in the discussion and decision.", refs: ["record"], ties: [] };
  return guidelineSchema.parse({
    slug: "invented-panel", title: "An invented recommendation", issuer: "Invented Society", topic: "Invented topic",
    country: "Example", edition: "First edition", publicationDate: "2026-10-08", language: "English",
    url: "https://example.org/report", lastSearch: "2026-09-01", wording: "Offer the invented comparison.",
    translation: null, population: "Invented study participants", strength: "Conditional", certainty: "Low", recommendationRefs: ["record"],
    sources: { record: { url: "https://example.org/report", page: "p. 8", quote: "Both partners voted.", memberRecord: "maker", access: "opened", depth: "extract", date: day } },
    checks: Object.fromEntries(Object.keys(CHECKS).map(k => [k, { status: "Documented", reason: "Described in the invented record.", refs: ["record"] }])),
    period: "Two years before the panel meeting", coverage: { roster: complete, money: complete, study: complete,
      wider: complete, funders: complete, threeYears: complete }, people: [person, { ...person, chair: true, name: "Invented Lea Bov" }],
    payers: [{ name: "Invented Society", control: "No editorial role.", direct: "no", indirect: "no", refs: ["record"] }],
    issuerPrior: { status: "no", reason: "First edition", refs: ["record"] }, widerNotes: [], studies: [], gaps: [],
    checked: day, recheckBy: "2027-01-01", minutes: 4, history: [{ date: day, text: "Initial check." }],
  });
}
export const payment: Tie = { kind: "personal", provenance: "guideline declaration", payer: "Invented Co", purpose: "Advice on the studied product.",
  dates: "July 2026", inField: "yes", inPeriod: "yes", inThreeYears: "yes", checkedAgainst: "Person’s form", refs: ["record"] };
export function atStep(n: number) {
  const e = fixture();
  const p = e.people[0]!;
  if (n === 0) e.coverage.roster.complete = false;
  if (n > 0 && n < 5) p.ties.push({ ...payment, kind: n === 3 ? "employer" : "personal" });
  if (n === 4) Object.assign(p, { decided: "no", leftDiscussion: "yes", leftDecision: "yes", recusal: "Left discussion and decision." });
  if (n === 1) p.chair = true;
  return e;
}

export type PageRequest = (path: string, init?: RequestInit) => Promise<Response>;

// Exercise the real routing, form parsing and stores with request bytes in memory.
export function guidelineRequest(handler: AtlasPagesHandler): PageRequest {
  return async (path, init) => {
    const input = new Request(new URL(path, "https://askrigor.com"), init);
    const body = Buffer.from(await input.arrayBuffer());
    const request = Object.assign(Readable.from(body.length ? [body] : []), {
      url: path, method: input.method, headers: Object.fromEntries(input.headers),
    });
    const headers = new Headers();
    let status = 0, result = "";
    const response = {
      setHeader(name: string, value: string) { headers.set(name, value); },
      writeHead(code: number, values: Record<string, string>) {
        status = code;
        for (const [name, value] of Object.entries(values)) headers.set(name, value);
      },
      end(text: string) { result = text; },
    };
    await handler.dispatch(request as IncomingMessage, response as unknown as ServerResponse,
      { pathname: new URL(input.url).pathname, clientIp: "127.0.0.1" });
    return new Response(result, { status, headers });
  };
}

export function paymentsFixture() {
  const e = fixture();
  e.people[0]!.ties = [
    { ...payment, payments: [{ amount: "10.10", currency: "USD" }, { amount: "0.20", currency: "USD" }] },
    { ...payment, payments: [{ amount: "7.65", currency: "EUR" }] },
    { ...payment, payer: "Unnamed amount company" },
    { ...payment, kind: "study" },
  ];
  return e;
}
