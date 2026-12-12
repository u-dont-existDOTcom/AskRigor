/**
 * Atlas Release B: the main session's and the owner's list and decisions on claims about named people (design 4.6;
 * Fable's recheck 3 and 4.7), and the list to withdraw before serving an image older than Release B (design 3.3).
 * Run on the server, with the research review role and the pages' reader configured and ASKRIGOR_ATLAS_PERSON_MARK set:
 *
 *   node apps/research-mcp/dist/atlas/person-claims-admin.js queue
 *   node apps/research-mcp/dist/atlas/person-claims-admin.js take-off P-1234 <sentence key> [dispute number] [why]
 *   node apps/research-mcp/dist/atlas/person-claims-admin.js restore P-1234 <sentence key> [dispute number] [why]
 *   node apps/research-mcp/dist/atlas/person-claims-admin.js rollback-list
 *
 * queue prints the open disputes, legal letters and data requests first, one JSON line each; rollback-list prints every
 * publication whose page shows an unverified claim about a person or that isn't read yet: withdraw each (the owner's
 * unpublish_finding) after switching the mark off and before an older image serves.
 */
import { pathToFileURL } from "node:url";

import { PostgresAtlasPageSource, PostgresAtlasPersonClaimStore, type AtlasPageSource, type AtlasPersonClaimStore } from "@askrigor/evidence-repository";

import { livingEvidenceReuseConfigFromEnv, researchContributionReviewConfigFromEnv } from "../config.js";
import { allShown, glanceSubjectOf, loadAtlasFinding, markedFindings, type ShownFinding } from "./page-data.js";
import { personContextKeys, personSentencesOf } from "./person-claims.js";
import { personMarkSinceFromEnv } from "./person-reading.js";

/**
 * What a rollback to an image without Release B must withdraw first: every subject whose marked view is missing
 * (unread) or shows anything but plain or sourced text: publications and the owner's curated rows alike (Codex, B).
 */
export function personRollbackNumbers(raw: readonly ShownFinding[], marked: ReadonlyMap<string, ShownFinding>): string[] {
  return raw.filter((finding) => {
    const shown = marked.get(finding.publicationNumber);
    return shown === undefined || shown.personClaims?.noindex === true ||
      shown.personClaims?.sentences.some(({ verdict }) => verdict !== "plain" && verdict !== "sourced") === true;
  }).map(({ publicationNumber }) => publicationNumber);
}

async function findings(source: AtlasPageSource, raw: boolean): Promise<ShownFinding[]> {
  return await source.read(async (reads) => {
    const all: ShownFinding[] = [];
    for await (const finding of allShown(reads, undefined, true, raw)) all.push(finding);
    return all;
  });
}

type ReportStore = Pick<AtlasPersonClaimStore, "listGuidelineReports" | "changeGuidelineReport">;

export async function runGuidelineReportsAdmin(argv: readonly string[], store: ReportStore, out: (line: string) => void) {
  const [command, slug, id, ...words] = argv;
  if (command === "guideline-list" && argv.length === 1) {
    let after = 0;
    for (;;) {
      const rows = await store.listGuidelineReports(after);
      for (const row of rows) out(JSON.stringify(row));
      if (rows.length < 200) return 0;
      after = rows[rows.length - 1]!.disputeNumber;
    }
  }
  const number = Number(id);
  const reason = words.join(" ").trim();
  if ((command !== "guideline-close" && command !== "guideline-reopen") || !slug || !id ||
      !/^[1-9][0-9]*$/u.test(id) || !Number.isSafeInteger(number) || !reason || reason.length > 500) {
    out("usage: guideline-list | guideline-close <slug> <report number> <public reason> | guideline-reopen <slug> <report number> <public reason>");
    return 2;
  }
  const done = await store.changeGuidelineReport(slug, number, command === "guideline-close", reason);
  out(done ? command + ": done" : command + ": no matching change");
  return done ? 0 : 1;
}

export async function runPersonClaimsAdmin(argv: readonly string[], env: NodeJS.ProcessEnv = process.env,
  out: (line: string) => void = (line) => console.log(line)): Promise<number> {
  const [command, publicationNumber, sentenceKey, dispute, ...why] = argv;
  const since = personMarkSinceFromEnv(env);
  const review = researchContributionReviewConfigFromEnv(env);
  if (command?.startsWith("guideline-")) {
    if (!review) { out("not configured: the research review role is required"); return 2; }
    const store = new PostgresAtlasPersonClaimStore({ connectionString: review.connectionString, schema: review.schema, ssl: review.ssl });
    try { return await runGuidelineReportsAdmin(argv, store, out); }
    finally { await store.close(); }
  }
  const reader = livingEvidenceReuseConfigFromEnv(env);
  if (since === undefined || review === undefined || reader === undefined) {
    out("not configured: ASKRIGOR_ATLAS_PERSON_MARK, the review role and the pages' reader are all needed");
    return 2;
  }
  const store = new PostgresAtlasPersonClaimStore({ connectionString: review.connectionString, schema: review.schema,
    ssl: review.ssl });
  const source = new PostgresAtlasPageSource({ connectionString: reader.connectionString, schema: reader.schema,
    ssl: reader.ssl, personClaimsSince: since });
  try {
    const at = new Date().toISOString();
    if (command === "queue") {
      for (const item of await store.listQueue(200)) out(JSON.stringify(item));
      return 0;
    }
    // The owner's notices not yet acknowledged, with their delivery state; "ack" records his acknowledgement.
    if (command === "notices") {
      for (const notice of await store.listNotices(200)) out(JSON.stringify(notice));
      return 0;
    }
    if (command === "ack" && publicationNumber !== undefined) {
      const notice = Number(publicationNumber);
      const by = (sentenceKey ?? "owner").toLowerCase();
      if (!Number.isSafeInteger(notice) || notice < 1 || !/^[a-z0-9_-]{1,40}$/u.test(by)) {
        out("usage: ack <notice number> [who]");
        return 2;
      }
      const done = await store.recordNotice(notice, "acknowledged", by, at);
      out(done ? "ack: done" : "ack: nothing to change");
      return done ? 0 : 1;
    }
    if (command === "rollback-list") {
      const marked = new Map((await findings(source, false)).map((finding) => [finding.publicationNumber, finding]));
      // Unread, marked, or with a sentence taken off or left out: an older image would show any of them unmarked.
      for (const number of personRollbackNumbers(await findings(source, true), marked)) out(number);
      // The owner's curated rows (G-numbers) too: withdraw each with the glance review before an older image serves.
      for (const id of await source.read(async (reads) => {
        const rows = (await reads.listGlanceRows()).map(glanceSubjectOf);
        const shownRows = new Map((await markedFindings(reads, rows, { leaveOutUnverified: true, hideUnread: true }))
          .map((row) => [row.publicationNumber, row]));
        return personRollbackNumbers(rows, shownRows);
      })) out(id);
      return 0;
    }
    if ((command === "take-off" || command === "restore") && publicationNumber !== undefined && sentenceKey !== undefined) {
      const disputeNumber = dispute === undefined || dispute === "-" ? null : Number(dispute);
      if (disputeNumber !== null && !Number.isSafeInteger(disputeNumber)) { out("the dispute number is not a number"); return 2; }
      const resolution = why.join(" ").slice(0, 500) || `${command} by the main session`;
      let sentence: string | null = null;
      let foldedNames: string[] = [];
      let contextKeys: string[] = [];
      if (command === "take-off") {
        const finding = (await findings(source, true)).find((item) => item.publicationNumber === publicationNumber);
        sentence = finding === undefined ? null
          : personSentencesOf(finding).find(({ key }) => key === sentenceKey)?.text ?? null;
        if (sentence === null) {
          const publicFinding = (await loadAtlasFinding(source, publicationNumber))?.finding;
          const callerSentence = publicFinding?.personClaims?.callerTopicSentences?.find(({ key }) => key === sentenceKey);
          if (callerSentence === undefined) { out("no such sentence on that publication's pages"); return 1; }
          // A caller-only topic removal applies to its exact text and leaves the paid worker's reading in place.
          sentence = callerSentence.text;
        } else {
          contextKeys = personContextKeys(finding!);
          foldedNames = await source.read(async (reads) => (await reads.personClaims!.readReadings([publicationNumber]))[0]
            ?.sentences.find(({ key }) => key === sentenceKey)?.foldedNames ?? []);
        }
      }
      const done = await store.decide({ publicationNumber, sentenceKey,
        action: command === "take-off" ? "take_off" : "restore", sentence, foldedNames, contextKeys, disputeNumber,
        resolution, at });
      out(done ? `${command}: done` : `${command}: nothing to change`);
      return done ? 0 : 1;
    }
    out("commands: guideline-list | guideline-close <slug> <number> <public reason> | guideline-reopen <slug> <number> <public reason> | queue | notices | ack <notice> [who] | take-off P-1234 <sentence key> [dispute] [why] | restore P-1234 <sentence key> [dispute] [why] | rollback-list");
    return 2;
  } finally {
    await store.close();
    await (source as PostgresAtlasPageSource).close();
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void runPersonClaimsAdmin(process.argv.slice(2)).then((code) => { process.exitCode = code; },
    () => { console.error("person claims admin: failed"); process.exitCode = 1; });
}
