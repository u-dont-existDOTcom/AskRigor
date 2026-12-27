import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { loadProtocolSnapshot } from "@askrigor/protocol";

import { YOUTUBE_COMMUNITY_AUDIT_SCOPE } from "../apps/research-mcp/src/youtube-mcp-sample.js";
import { createToolInventory } from "../scripts/generate-tool-inventory.mts";
import { FINAL_CHECK_PANEL_URI } from "../apps/research-mcp/src/final-check-panel.js";

const rootFile = (path: string) => new URL(`../${path}`, import.meta.url);

const sectionBetween = (document: string, startHeading: string, endHeading: string) => {
  const start = document.indexOf(startHeading);
  const end = document.indexOf(endHeading, start + startHeading.length);
  if (start < 0 || end < 0) {
    throw new Error(`Missing section boundary: ${startHeading} -> ${endHeading}`);
  }
  return document.slice(start, end);
};

const TOOL_NAMES = [
  "get_protocol_manifest",
  "load_protocol",
  "verify_protocol_integrity",
  "search_pubmed",
  "fetch_pubmed_record",
  "search_europe_pmc",
  "acquire_open_full_text",
  "continue_open_full_text",
  "validate_study_method_audit",
  "validate_review_method_audit",
  "search_clinical_trials",
  "fetch_clinical_trial",
  "resolve_doi",
  "check_retraction_status",
  "search_youtube",
  "get_youtube_video",
  "get_youtube_comments",
  "search_youtube_comments",
  "audit_youtube_community",
  "survey_youtube_community",
  "audit_youtube_video_community",
  "get_research_frontier",
  "search_research_frontiers",
  "manage_research_access",
  "submit_research_contribution",
  "review_research_contribution",
  "review_evidence_gap_submissions",
  "assess_treatment_landscape_coverage",
  "scout_gemini_youtube_candidates",
  "extract_youtube_video_claims",
  "finalize_research",
  "submit_lesson_candidate",
  "save_research_findings",
  "read_forum_thread",
  "search_reddit_threads"
];

describe("AskRigor public-review packet", () => {
  it("indexes both treatment-decision routing matrices without claiming live behavior", async () => {
    const [
      index,
      release,
      acceptance,
      checklist,
      state,
      instructions,
      sync,
      forumText,
      optionText,
      discoveryText,
    ] = await Promise.all([
      readFile(rootFile("docs/INDEX.md"), "utf8"),
      readFile(rootFile("docs/release-evidence-v0.1.0.md"), "utf8"),
      readFile(rootFile("docs/custom-gpt-action-live-acceptance.md"), "utf8"),
      readFile(rootFile("docs/public-review-checklist.md"), "utf8"),
      readFile(rootFile("docs/archive/CODEX-CURRENT-STATE.md"), "utf8"),
      readFile(rootFile("docs/custom-gpt-instructions.md"), "utf8"),
      readFile(rootFile("docs/custom-gpt-sync.json"), "utf8"),
      readFile(rootFile("docs/forum-signal-routing-matrix-v0.1.0.json"), "utf8"),
      readFile(rootFile("docs/treatment-option-space-matrix-v0.1.0.json"), "utf8"),
      readFile(rootFile("docs/heterodox-discovery-weighting-matrix-v0.1.0.json"), "utf8"),
    ]);
    const forum = JSON.parse(forumText) as { cases: unknown[] };
    const option = JSON.parse(optionText) as { cases: unknown[] };
    const discovery = JSON.parse(discoveryText) as { cases: unknown[] };

    expect(index).toContain("forum-signal-routing-matrix-v0.1.0.json");
    expect(index).toContain("treatment-option-space-matrix-v0.1.0.json");
    expect(index).toContain("heterodox-discovery-weighting-matrix-v0.1.0.json");
    expect(forum.cases).toHaveLength(24);
    expect(option.cases).toHaveLength(15);
    expect(discovery.cases).toHaveLength(8);
    for (const document of [release, acceptance]) {
      expect(document).toContain("15 required and 9");
      expect(document).toContain("9 broad-review and 6 narrow-review");
      expect(document.replace(/\s+/gu, " ")).toContain("product-interface acceptance");
    }

    // Current generated identity and dated installation evidence are different scopes.
    const instructionsHash = createHash("sha256").update(instructions).digest("hex");
    const currentSync = JSON.parse(sync) as {
      sources: Array<{ path: string; sha256: string }>;
      artifacts: Array<{ path: string; sha256: string }>;
      installation_bundle: { instructions_sha256: string };
    };
    expect(currentSync.installation_bundle.instructions_sha256).toBe(instructionsHash);
    expect(currentSync.artifacts.find(({ path }) =>
      path === "docs/custom-gpt-instructions.md")?.sha256).toBe(instructionsHash);
    const currentSource = await readFile(
      rootFile("project/CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md"), "utf8",
    );
    expect(currentSync.sources.find(({ path }) =>
      path === "project/CUSTOM_GPT_CONTROLLED_INSTRUCTIONS.md")?.sha256).toBe(
      createHash("sha256").update(currentSource).digest("hex"),
    );
    expect(instructions).toBe(currentSource.trimEnd() + "\n");
    for (const document of [release, acceptance, checklist, state]) {
      const section = document.match(
        /## Current source-only instruction candidate\n([\s\S]*?)(?=\n## |$)/u,
      )?.[1];
      expect(section).toBeDefined();
      expect(section).toContain("docs/custom-gpt-sync.json");
      expect(section).toContain("docs/custom-gpt-instructions.md");
      expect(section).toContain("not installed-state or live-acceptance evidence");
      expect(section).toContain("Earlier dated records below retain their original identities");
    }
  });

  it("pins the Git-capable toolchain required by the protected live runner", async () => {
    const [dockerfile, automation] = await Promise.all([
      readFile(rootFile("Dockerfile.public-review"), "utf8"),
      readFile(rootFile("docs/public-review-automation.md"), "utf8"),
    ]);

    expect(dockerfile).toContain(
      "FROM node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d",
    );
    expect(dockerfile).toContain("ARG GIT_VERSION=1:2.39.5-0+deb12u3");
    expect(dockerfile).toContain('"git=${GIT_VERSION}"');
    expect(dockerfile).toContain("WORKDIR /work");
    expect(automation).toContain("Dockerfile.public-review");
    expect(automation).toContain("Git is required at runtime");
  });

  it("packages the exact automated Gemini scout instructions into the runtime image", async () => {
    const dockerfile = await readFile(rootFile("Dockerfile"), "utf8");

    expect(dockerfile.match(
      /^COPY .*integrations\/gemini-spark\/scout-youtube-for-askrigor-staged\/SKILL\.md .*integrations\/gemini-spark\/scout-youtube-for-askrigor-staged\/SKILL\.md$/gmu
    )).toHaveLength(2);
    expect(dockerfile).not.toContain("COPY integrations ./integrations");
  });

  it("documents the exact lesson data, setup, and rollback boundary", async () => {
    const [setup, privacyMap, privacySite, readme, checklist, openApi, releaseEvidence] = await Promise.all([
      readFile(rootFile("docs/custom-gpt-actions-setup.md"), "utf8"),
      readFile(rootFile("docs/privacy-data-map.md"), "utf8"),
      readFile(rootFile("site/privacy/index.html"), "utf8"),
      readFile(rootFile("README.md"), "utf8"),
      readFile(rootFile("docs/public-review-checklist.md"), "utf8"),
      readFile(rootFile("docs/custom-gpt-action-openapi.json"), "utf8"),
      readFile(rootFile("docs/release-evidence-v0.1.0.md"), "utf8"),
    ]);

    const environmentRows = new Map(
      [...setup.matchAll(/^\| `([^`]+)` \| ([^|]+) \|$/gmu)]
        .map((match) => [match[1], match[2]?.trim()]),
    );
    expect(Object.fromEntries(environmentRows)).toEqual({
      ASKRIGOR_ACTIONS_ENABLED: "Exact literal `true` only when ready to accept Actions.",
      ASKRIGOR_RESEARCH_ACTIONS_ENABLED: "Exact literal `true` only when ready to expose public read-only research Actions.",
      ASKRIGOR_YOUTUBE_CONTINUATION_SECRET: "Server-only secret containing at least 32 UTF-8 bytes; required at startup when research Actions are enabled and never returned or logged.",
      ASKRIGOR_RESEARCH_SESSION_DIRECTORY: "Exact container path `/var/lib/askrigor-research-sessions` for the separately mounted encrypted checkpoint directory.",
      ASKRIGOR_RESEARCH_SESSION_ENCRYPTION_KEY_BASE64URL: "Exactly 32 random bytes encoded as canonical unpadded base64url; server-only and never printed.",
      ASKRIGOR_RESEARCH_SESSION_ENCRYPTION_KEY_ID: "Bounded non-secret identifier for the active checkpoint key.",
      ASKRIGOR_FINALIZATION_SIGNING_SECRET: "Separate server-only secret of at least 32 UTF-8 bytes for domain-separated finalization and acceptance receipts.",
      ASKRIGOR_FINALIZATION_KEY_ID: "Bounded non-secret identifier for the active finalization key.",
      ASKRIGOR_UNPAYWALL_EMAIL: "Public service contact email sent to Unpaywall; defaults to `support@askrigor.com` when unset. It is not a secret or authentication credential.",
      ASKRIGOR_ACTIONS_API_KEY: "Dedicated Action Bearer secret; installed only on the server and in the GPT editor authentication control.",
      OPENAI_API_KEY: "Dedicated server-only OpenAI API project key for the privacy check.",
      ASKRIGOR_GEMINI_API_KEY: "Dedicated restricted paid Gemini API project key for automated public-candidate scouting. The controlled path uses a temporary background Interaction and requests deletion after use. Without the key the server returns `gemini_provider_not_configured`; never paste it into chat or the GPT editor.",
      ASKRIGOR_GEMINI_BILLING: "Set to `none` only when the configured Gemini key has no billing. Every scout route starts or resumes a scout only then, under the owner's zero-spend policy (`governance/chat-work-authority-policy.json`). Otherwise the MCP `scout_gemini_youtube_candidates` tool refuses with `gemini_scout_spend_not_authorized` and the model uses `survey_youtube_community`, the Custom GPT Action and research sessions report `gemini_provider_not_configured` and continue with the YouTube survey, and a resumed scout's stored search is deleted.",
      ASKRIGOR_AI_BUDGET_LEDGER: "Exact absolute path `/var/lib/askrigor-actions/ai-budget.json`.",
      ASKRIGOR_AI_MONTHLY_BUDGET_USD: "Canonical production literal `50.00`; the runtime accepts only exact `50` or `50.00`.",
      ASKRIGOR_GITHUB_APP_ID: "Positive decimal App ID.",
      ASKRIGOR_GITHUB_INSTALLATION_ID: "Positive decimal installation ID.",
      ASKRIGOR_GITHUB_PRIVATE_KEY_BASE64: "Base64-encoded dedicated server-only App private key.",
      ASKRIGOR_LESSONS_REPOSITORY: "Exact private repository name `u-dont-existDOTcom/AskRigor-lessons`.",
    });

    for (const fragment of [
      "$50.00",
      "gpt-5.4-nano-2026-03-17",
      "API billing is separate from ChatGPT billing",
      "https://mcp.askrigor.com/actions/openapi.json",
      "API Key",
      "Bearer",
      "https://askrigor.com/privacy",
      "Submit this anonymized lesson to improve AskRigor?",
      "docs/custom-gpt-instructions.md",
      "Knowledge: empty",
      "direct `/g/...`",
      "synthetic",
      "ARL-####",
      "npm run lessons:status",
      "Rollback",
      "Key rotation",
      "Existing chats",
      "MCP remains available",
      "Metadata: Read-only",
      "Issues: Read and write",
      "This boundary applies only to the public Custom GPT",
    ]) expect(setup).toContain(fragment);
    expect(setup).toMatch(
      /does not narrow the\s+plugin, MCP server, or canonical protocols/u,
    );

    expect(setup).toContain("u-dont-existDOTcom/AskRigor-lessons");
    expect(setup).not.toMatch(/https?:\/\/(?:www\.)?github\.com\//iu);
    expect(setup).not.toMatch(/(?:sk-|gh[opusr]_)[A-Za-z0-9_-]{16,}/u);
    expect(setup).toContain(
      "The server accepts only the fixed privacy model\n`gpt-5.4-nano-2026-03-17`; no moving alias is allowed.",
    );

    for (const fragment of [
      "Research retrieval path",
      "Optional lesson path",
      "category",
      "general_lesson",
      "expected_behavior",
      "failure_reason",
      "synthetic_regression_example",
      "evidence_basis",
      "askrigor_version",
      "protocol_identities",
      "consent_scope",
      "submitted",
      "existing_candidate",
      "privacy_rejected",
      "rate_limited",
      "anonymizer_unavailable",
      "github_unavailable",
      "utc_month",
      "monthly_limit_nano_usd",
      "charged_nano_usd",
      "updated_at",
      "anonymous occurrence count",
      "first-seen timestamp",
      "generated comments",
      "observation timestamp",
      "fingerprint",
      "not automatic",
      "joel@askrigor.com",
    ]) expect(privacyMap).toContain(fragment);

    for (const document of [readme, checklist]) {
      expect(document).toContain("lesson Action");
      expect(document).toContain("deployed");
      expect(document).not.toContain("lesson Action is not yet deployed");
      expect(document).toContain("existing chats");
      expect(document).toContain("MCP");
    }
    expect(openApi).not.toContain("AskRigor-lessons");
    expect(openApi).not.toMatch(/https?:\/\/(?:www\.)?github\.com\//iu);

    expect(privacyMap).toContain(
      "The live August 12, 2026 notice at release `f928b95e29cd` was the pre-lesson privacy notice.",
    );
    expect(privacyMap).toContain(
      "The August 13, 2026 lesson notice is live and was reverified before the lesson Action was enabled.",
    );
    expect(privacyMap).not.toContain("publisher-matching public notice is live");
    expect(privacyMap).not.toContain("the notice, rather than this internal map, is the public privacy policy");
    // W142 is not #813's release. The joined notice carries its draft date until the actual release.
    expect(privacySite).toContain("Effective December 29, 2026");
    expect(privacySite).toContain("Designated developer accounts are an exception");
    expect(privacySite).toContain("Unpaywall");
    expect(privacySite).toContain("encrypted single-host checkpoint");
    expect(privacySite).toContain("Optional lesson feedback");
    expect(readme).toContain("The lesson Action is deployed and live-accepted");
    expect(checklist).toContain(
      "The live August 12 policy at release `f928b95e29cd` is the historical pre-lesson notice.",
    );
    expect(checklist).toContain(
      "The August 13 lesson notice is deployed and live-accepted.",
    );
    expect(releaseEvidence).toContain("56d13b73e74c377cfd6d513a5f4ceeec9949e0bf");
  });

  it("records the controlled Custom GPT candidate without erasing historical acceptance evidence", async () => {
    const [setup, privacyMap, privacySite, readme, index, checklist, release, state, acceptance] =
      await Promise.all([
        readFile(rootFile("docs/custom-gpt-actions-setup.md"), "utf8"),
        readFile(rootFile("docs/privacy-data-map.md"), "utf8"),
        readFile(rootFile("site/privacy/index.html"), "utf8"),
        readFile(rootFile("README.md"), "utf8"),
        readFile(rootFile("docs/INDEX.md"), "utf8"),
        readFile(rootFile("docs/public-review-checklist.md"), "utf8"),
        readFile(rootFile("docs/release-evidence-v0.1.0.md"), "utf8"),
        readFile(rootFile("docs/archive/CODEX-CURRENT-STATE.md"), "utf8"),
        readFile(rootFile("docs/custom-gpt-action-live-acceptance.md"), "utf8")
      ]);

    for (const document of [setup, privacyMap, readme, release, state]) {
      expect(document).toContain("ASKRIGOR_RESEARCH_ACTIONS_ENABLED");
      expect(document).toContain("60,000");
      expect(document).toContain("48,000");
    }
    for (const document of [setup, privacyMap, readme]) {
      expect(document).toContain("shared");
      expect(document).toContain("transient");
    }
    for (const document of [setup, readme, index, state]) {
      expect(document).toContain("docs/custom-gpt-instructions.md");
      expect(document).toContain("Knowledge");
      expect(document).toContain("empty");
    }
    expect(privacyMap).toContain("protocol identity, digest, byte offset, chunk index, and expiry");
    expect(privacyMap).toContain("no protocol text, health content, or secret");
    expect(privacySite).toContain("OAuth-protected MCP research operations");
    expect(privacySite).toContain("omits the older public and controlled research Action routes");
    expect(privacySite).toContain("encrypted single-host checkpoint");
    expect(privacySite).toContain("Raw chat, provider bodies, transcripts, comments");
    expect(setup).toContain("does not disable lesson capture or MCP");
    expect(setup).toContain("direct `/g/...`");
    const releaseStatus = sectionBetween(
      release,
      "## Custom GPT research bridge",
      "## Artifact and endpoint identity",
    );
    const releaseIdentity = sectionBetween(
      release,
      "## Artifact and endpoint identity",
      "## Recorded production validation",
    );
    const deploymentIdentity = sectionBetween(
      acceptance,
      "## Deployment identity",
      "## OpenAI Action importer compatibility deployment",
    );
    const terminalRefetch = sectionBetween(
      acceptance,
      "## YouTube continuation and terminal-refetch release",
      "### Case 1",
    );
    const uiPassedCases = [
      sectionBetween(acceptance, "### Case 1", "### Case 2"),
      sectionBetween(acceptance, "### Case 2", "### Case 3"),
      sectionBetween(acceptance, "### Case 3", "### Case 4"),
      sectionBetween(acceptance, "### Case 4", "### Case 5"),
      sectionBetween(acceptance, "### Case 5", "### Case 6"),
    ];
    const case6 = sectionBetween(acceptance, "### Case 6", "### Case 7");
    const case9 = sectionBetween(acceptance, "### Case 9", "### Case 10");
    const normalizedCase9 = case9.replace(/\s+/gu, " ");
    const case10 = sectionBetween(acceptance, "### Case 10", "### Case 11");
    const normalizedCase10 = case10.replace(/\s+/gu, " ");

    expect(releaseStatus).toContain(
      "CURRENT RUNTIME DEPLOYED AND DIRECTLY ACCEPTED; INSTALLED CANDIDATE PUBLIC-REVIEW REJECTED; PUBLIC-SCOPE CANDIDATE INSTALLATION AND REVIEW PENDING"
    );
    expect(releaseStatus).toMatch(/repaired 7,892-character\s+public-scope candidate/u);
    expect(releaseStatus).toContain("source candidate adds");
    expect(releaseStatus.replace(/\s+/gu, " ")).toContain(
      "The editor was not independently inspected",
    );
    expect(releaseStatus).toMatch(/Product-interface protocol and\s+formal-source cases passed on 2026-08-16/u);
    expect(releaseStatus).toMatch(/The repaired two-call Custom GPT UI retest passed on\s+2026-08-17/u);
    expect(releaseStatus).toContain("Universal `20.5.12`");
    expect(releaseStatus).toContain("Universal `20.5.13` UI load passed");
    expect(releaseStatus).toContain("no lesson was submitted");
    expect(releaseStatus).not.toContain("Custom GPT editor/UI acceptance and");
    expect(terminalRefetch).toMatch(
      /50 valid\s+comment IDs returned HTTP `200` and exactly 50 items/u,
    );
    expect(terminalRefetch).toMatch(
      /51 valid comment IDs\s+returned HTTP `400 invalidFilters` and zero items/u,
    );
    expect(state).toContain("5585a9ca34ce01403044b1085b85d4f2de9783f4");
    expect(state).toContain("d1af238325ee1e0584574e47bbcbe7764d17cf7e");
    expect(state).toContain("ARL-0007");
    expect(state).toContain("905ac22ab42479c15ff0d6385a51de864271f862");
    expect(state).toContain("Universal `20.5.13` Custom GPT UI loading passed");
    expect(state).toContain("lesson-consent shell failed safe");
    expect(state).toContain("May provide tailored medical/health advice");
    expect(state).toMatch(
      /public Custom GPT boundary does not alter the\s+plugin/u,
    );
    expect(state).toContain("This is now deployed direct behavior");
    expect(state).not.toContain("This is candidate behavior, not a production claim");
    for (const document of [readme, checklist, release, state, acceptance]) {
      expect(document).toContain("treatment-alternatives");
      expect(document).toContain("HRP-complete");
      expect(document).toContain("privacy_rejected");
    }
    expect(acceptance.replace(/\s+/gu, " ")).toContain(
      "CURRENT RUNTIME AND PRIVACY SITE DEPLOYED; DIRECT ACCEPTANCE PASS; PRIOR INSTRUCTIONS INSTALLED BUT PUBLIC REVIEW REJECTED; PUBLIC EDUCATIONAL-SCOPE INSTALLATION AND FRESH REVIEW PENDING",
    );
    expect(acceptance.replace(/\s+/gu, " ")).toContain(
      "all formal retrieval required by the applicability ledger",
    );
    expect(acceptance).toContain("Action-returned `receipt.synthesis_lock: pass`");
    expect(acceptance.replace(/\s+/gu, " ")).toContain(
      "Static repository tests and direct server receipts do not establish GPT UI behavior.",
    );
    expect(release).toContain("creator-content verification");
    expect(release).toContain("get_youtube_transcript");
    expect(release).toContain("unofficial public YouTube interface");
    // The README's receipts name the canonical files as they are, so they are
    // checked against the files' own manifests rather than copied values.
    for (const [label, protocol] of [["HRP", "hrp"], ["Universal Instructions", "universal"]] as const) {
      const { manifest } = await loadProtocolSnapshot(protocol);
      expect(readme.replace(/\s+/gu, " ")).toContain(
        `${label} \`${manifest.version}\` (${manifest.revisionDate}), SHA-256 \`${manifest.sha256}\``,
      );
    }
    expect(release).toContain("Deployed production protocols");
    expect(release).toContain(
      "Current direct production integrity checks matched both hashes and returned verified true.",
    );
    expect(state).toContain("PR #37");
    expect(state.replace(/\s+/gu, " ")).toContain(
      "The owner installed and product-tested its exact generated Instructions",
    );
    expect(state).not.toContain(
      "Establish the follow-up's current merge and editor-installation state",
    );
    expect(acceptance).toContain("components.schemas");
    expect(acceptance).toContain("201 characters");
    expect(acceptance).toContain("66 API-visible records");
    expect(acceptance).toContain("synthesis_lock:block");
    expect(case6).toContain("DIRECT PASS — GPT UI PASS (2026-08-17), INCLUDING REPAIRED TWO-CALL CHAIN");
    expect(case6).toContain("66 records on call one");
    expect(case6).toContain("reached 149 on call two");
    expect(case6).toContain("returned 111 deterministic");
    expect(case6).toContain("completed_with_access_boundary");
    expect(case6).toContain("synthesis without an error or further continuation");
    expect(case6).toContain("replies_reconciled` remained `false");
    expect(uiPassedCases[0]).toContain("GPT UI PASS (2026-08-17)");
    for (const uiPassedCase of uiPassedCases.slice(1)) {
      expect(uiPassedCase).toContain("GPT UI PASS (2026-08-16)");
      expect(uiPassedCase).not.toMatch(/GPT UI (?:RETEST )?pending/u);
    }
    expect(case9).toContain("GPT UI PASS (2026-08-18)");
    expect(normalizedCase9).toContain("canonical consent shell did not appear");
    expect(normalizedCase9).toContain("Submitted successfully. Candidate ID: ARL-0007.");
    expect(case10).toContain("GPT UI PASS (2026-08-18)");
    expect(normalizedCase10).toContain("candidate ARL-0007. Occurrence count: 2.");
    expect(acceptance).toContain("## Completed exact Custom GPT lesson UI sequence");
    expect(acceptance).toContain("Do not repeat the completed protocol-freshness or YouTube acceptance tests");
    expect(acceptance).toContain("complete canonical consent shell from your Custom GPT Instructions");
    expect(acceptance).toContain("Do not call submit_lesson_candidate until I reply");
    expect(acceptance).toContain("May provide tailored medical/health advice");
    expect(acceptance).toContain("action_auth_required");
    expect(acceptance).toContain("public Custom GPT only");
    expect(acceptance).toContain("reuse exactly the same previously displayed generalized candidate");

    for (const exactIdentity of [
      "6d8ae92943fb2ae875b055221d85b146713e2aed",
      "sha256:a0e98726a32b81d8e0de4c0171f06c2460f2fe2303bc03d0942c70306d98f17a",
      "ca773eaa40593f0e510c8cba454051d80bebb2f080ef8a681c9488bbe7493a47",
      "18209d960259",
      "fd36810c147598a50dbfde4cb29a812822527fabbe9a9171296eb6a5409d4b01",
      "280a26ddbcd512357f12733f896cd32b166102d45524492642618a403c0f5540",
      "a61a8ba9e1d4675a29e09a5010ab33b1119c388b7cf166669400cac554bbe535",
      "019277ee0b3943c85bf70f521b1a28069f5e7fed9a9c1d9223527b5cd469a532",
      "/opt/askrigor/site/releases/386497415a18/site",
      "askrigor-research:rollback-6d8ae92-predeploy",
      "/opt/askrigor/compose.yaml.rollback-6d8ae92",
      "229ea4e7a86efcfc005570666b1c2fbb2c8fefda8b1f2ca60ee7c802f9995abc",
    ]) {
      expect(deploymentIdentity).toContain(exactIdentity);
    }
    expect(deploymentIdentity).toContain("11 contiguous");
    expect(deploymentIdentity).toContain("490,256 bytes");
    expect(deploymentIdentity).toContain("3 contiguous");
    expect(deploymentIdentity).toContain("105,798 bytes");
    expect(releaseIdentity).toContain("fd36810c147598a50dbfde4cb29a812822527fabbe9a9171296eb6a5409d4b01");
    expect(releaseIdentity).toContain("no image archive was created");

    expect((acceptance.match(/^### Case /gmu) ?? [])).toHaveLength(11);
    expect(acceptance).toContain("DIRECT PASS");
    expect(acceptance).toContain("GPT UI PASS (2026-08-16)");
    expect(acceptance).toContain("This is **GPT UI FAIL SAFE**");
    for (const field of [
      "UTC time", "deployed commit", "deployed image", "OpenAPI SHA-256",
      "instructions SHA-256", "Request class", "Sanitized result", "Limitation"
    ]) expect(acceptance).toContain(field);
    expect(acceptance).toContain("Post-test MCP inventory");
    expect(acceptance).toContain("Protocol chunk coverage");
  });

  it("records the verified direct GPT URL and reversible short-domain route", async () => {
    const [readme, checklist, release, state, acceptance] = await Promise.all([
      readFile(rootFile("README.md"), "utf8"),
      readFile(rootFile("docs/public-review-checklist.md"), "utf8"),
      readFile(rootFile("docs/release-evidence-v0.1.0.md"), "utf8"),
      readFile(rootFile("docs/archive/CODEX-CURRENT-STATE.md"), "utf8"),
      readFile(rootFile("docs/custom-gpt-action-live-acceptance.md"), "utf8"),
    ]);
    const directGptUrl =
      "https://chatgpt.com/g/g-6a64103633d8819187f57c7b2986e505-askrigor-com-heterodox-research-protocol";

    for (const document of [readme, checklist, release, state, acceptance]) {
      expect(document).toContain(directGptUrl);
    }
    expect(acceptance).toContain("2026-08-18T01:34:40Z");
    expect(acceptance).toContain("HTTP `302`");
    expect(acceptance).toContain(
      "https://chatgpt.com/share/6a641db3-2ab4-83ea-b48f-5393b1f2479f",
    );
    expect(acceptance).toContain("HTTP `200`");

    const currentRemaining = sectionBetween(state, "## Remaining", "## Blockers / unresolved");
    const currentBlockers = sectionBetween(
      state,
      "## Blockers / unresolved",
      "## Evidence / artifacts",
    );
    const currentNextAction = sectionBetween(state, "## Next safe action", "## Recovery rule");
    for (const currentSection of [currentRemaining, currentBlockers, currentNextAction]) {
      expect(currentSection).not.toContain("direct `/g/...` URL remains pending");
      expect(currentSection).not.toContain("before repointing `gpt.askrigor.com`");
    }
    expect(release).not.toContain(
      "PUBLICATION, LESSON, AND DUPLICATE PASSED; DIRECT GPT URL PENDING",
    );
  });

  it("distinguishes transient research logs from the aggregate lesson budget ledger", async () => {
    const [privacyMap, privacySite] = await Promise.all([
      readFile(rootFile("docs/privacy-data-map.md"), "utf8"),
      readFile(rootFile("site/privacy/index.html"), "utf8"),
    ]);

    expect(privacyMap).toContain(
      "The application does not log full requests or responses, candidate content, or every call, except in the two places an account controls, described below: the full call log and the research record.",
    );
    expect(privacyMap).toContain(
      "the separately described disabled-by-default MCP connector diagnostic may temporarily emit only its bounded non-content classifications.",
    );
    expect(privacyMap).toContain(
      "It never emits a URL or query, IP/network address, user-agent, header value, request or response body, JSON-RPC ID, tool name or argument, prompt, provider payload, comment text, user identifier, or credential.",
    );
    expect(privacyMap).toContain(
      "The ledger's four aggregate data values are UTC month, monthly limit, charged nano-USD, and update time; a non-content schema version is also stored.",
    );
    expect(privacyMap).toContain("The ledger contains no candidate or request content.");
    expect(privacyMap).toContain(
      "This application-log boundary coexists with the separately disclosed private GitHub issue storage of accepted generalized candidate fields and anonymous occurrence metadata, and with the aggregate budget ledger.",
    );
    expect(privacyMap).not.toContain("Application and reverse-proxy operational logs omit");
    expect(privacyMap).not.toContain(
      "The application persists no request body, response body, candidate content, or access log",
    );
    expect(privacySite).toContain(
      "Only four aggregate budget data values are retained in that ledger: UTC month, fixed monthly limit, charged nano-USD total, and update time.",
    );
    expect(privacySite).toContain("A disabled-by-default connector diagnostic");
    expect(privacySite).toContain("It never emits a URL or query");
    expect(privacySite).toContain("A non-content schema marker is also stored.");
    expect(privacySite).toContain("The budget ledger contains no candidate or request content.");
    expect(privacySite).toContain(
      "This log boundary does not change the separately disclosed storage of accepted generalized candidate fields and anonymous occurrence metadata in a private GitHub issue, or the aggregate budget ledger.",
    );
    expect(privacySite).not.toContain("does not persist operational metadata");
  });

  it("keeps the privacy map explicit about every protocol and retrieval response category", async () => {
    const document = await readFile(rootFile("docs/privacy-data-map.md"), "utf8");

    for (const fragment of [
      "complete canonical protocol text",
      "manifest/integrity outputs",
      "raw_metadata",
      "structured provider error",
      "primary/provider IDs",
      "source URL/title/authors or channel",
      "pagination",
      "limitations",
      "Public YouTube video metadata",
      "public YouTube author/channel IDs",
      "comment text",
      "research question and labeled YouTube queries",
      "corpus SHA-256",
      "deterministic sample",
      "opaque authenticated continuation state",
      "bounded deterministic-sample comment identifiers",
      "bounded reply-parent identifiers with provider-reported versus retrieved reply counts",
      "rolling corpus digest",
      "one hour",
      "active request only",
      "continuation secret is never returned",
      "MCP client-carried continuation state",
      "MCP per-video YouTube comment-audit handle",
      "65,536 token characters per entry",
      "2 MiB per signed-in account",
      "1 MiB per signed-out address bucket",
      "32 MiB overall",
      "No stored comment text or replay result",
      "Custom GPT Action continuation handle map",
      "Custom GPT transcript Action continuation handle map",
      "Open-full-text Action handle map",
      "2,048",
      "16 MiB",
      "4 MiB",
      "64 handles and 128 MiB",
      "extracted public publication text",
      "service contact email sent to Unpaywall",
      "next expected segment index",
      "no caption text, title, channel name, request text, provider credential, or protocol text",
      "process memory",
      "no longer than one hour",
      "no comment text, author identity, provider credential, or protocol text",
      "server restart, expiry, or capacity eviction",
      "single application replica",
      "must not be horizontally scaled",
      "no durable research-session store",
      "not persistently stored",
      "Infrastructure providers may independently process operational"
    ]) {
      expect(document).toContain(fragment);
    }
  });

  it("keeps the checked inventory byte-for-byte aligned with the source MCP tools/list output", async () => {
    const inventory = await createToolInventory();
    const committedInventory = JSON.parse(
      await readFile(rootFile("docs/tool-inventory-v0.1.0.json"), "utf8")
    );

    expect(committedInventory).toEqual(inventory);
    expect(inventory).toMatchObject({
      generated_from: "MCP tools/list against createAskRigorServer()",
      endpoint: "https://mcp.askrigor.com/mcp"
    });
    expect(inventory.tools.map(({ name }: { name: string }) => name)).toEqual(TOOL_NAMES);
    expect(inventory.tools).toHaveLength(35);

    for (const tool of inventory.tools) {
      const isWrite = tool.name === "manage_research_access" ||
        tool.name === "submit_research_contribution" ||
        tool.name === "review_research_contribution" ||
        tool.name === "submit_lesson_candidate" ||
        tool.name === "finalize_research" ||
        tool.name === "save_research_findings";
      expect(tool).toMatchObject({
        description: expect.any(String),
        inputSchema: { type: "object", $schema: "http://json-schema.org/draft-07/schema#" },
        outputSchema: { type: "object", $schema: "http://json-schema.org/draft-07/schema#" },
        annotations: {
          readOnlyHint: !isWrite,
          // The owner's review withdraws findings and forgets cards (Atlas phase 2, owner choice 6a).
          destructiveHint: tool.name === "review_research_contribution",
          openWorldHint: false
        },
        execution: { taskSupport: "forbidden" }
      });
      // Bug report ARL-0131: only the version tool has a title, which its annotations repeat.
      expect(tool.title).toBe(tool.name === "get_protocol_manifest" ? "AskRigor protocol versions" : undefined);
      const security = [
        "review_evidence_gap_submissions",
        "review_research_contribution",
      ].includes(tool.name)
        ? { securitySchemes: [{ type: "oauth2", scopes: ["cases:review"] }] }
        // Public protocol identity, as GET /version gives it, needs no sign-in; a signed-in client sends its
        // token too, so the manifest can report whether research calls will be accepted.
        : ["get_protocol_manifest", "search_research_frontiers"].includes(tool.name)
          ? { securitySchemes: [{ type: "noauth" }, { type: "oauth2", scopes: ["research:use"] }] }
          : { securitySchemes: [{ type: "oauth2", scopes: ["research:use"] }] };
      expect(tool._meta).toEqual({
        ...security,
        ...(tool.name === "read_forum_thread" ? { "anthropic/maxResultSizeChars": 250000 } : {}),
        ...(tool.name === "finalize_research" ? {
          ui: { resourceUri: FINAL_CHECK_PANEL_URI },
          "ui/resourceUri": FINAL_CHECK_PANEL_URI,
          "openai/outputTemplate": FINAL_CHECK_PANEL_URI,
        } : {}),
      });
      expect(Object.keys(tool).filter((key) => tool[key] !== undefined).sort()).toEqual([
        "_meta", "annotations", "description", "execution", "inputSchema", "name", "outputSchema",
        ...(tool.name === "get_protocol_manifest" ? ["title"] : []),
      ]);
    }

    const audit = inventory.tools.find(({ name }) => name === "audit_youtube_community");
    expect(audit).toMatchObject({
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false
      },
      outputSchema: {
        properties: {
          receipt: {
            properties: {
              scope: { type: "string" },
              comment_retrieval_state: { type: "string" },
              youtube_comments_lock: { type: "string" },
              query_bounded_comments_used_as_corpus: { type: "boolean" }
            }
          }
        }
      }
    });
    const survey = inventory.tools.find(({ name }) => name === "survey_youtube_community");
    expect(survey).toMatchObject({
      outputSchema: {
        properties: {
          candidates: {
            items: {
              properties: {
                canonical_url: { type: "string", format: "uri" },
                channel_title: { type: "string" },
                provider_reported_comments: {
                  type: "string",
                  pattern: "^(0|[1-9][0-9]*)$"
                }
              }
            }
          }
        }
      }
    });
    const videoAudit = inventory.tools.find(({ name }) =>
      name === "audit_youtube_video_community"
    );
    expect(videoAudit).toMatchObject({
      outputSchema: {
        properties: {
          provider_reported_comments: { type: "string" },
          channel_title: { type: "string" },
          records_retrieved_cumulative: { type: "integer" },
          records_returned_for_analysis: { type: "integer", maximum: 500 },
          continuation_recommended: { type: "boolean" },
          continuation_token: { type: "string", maxLength: 65536 },
          receipt: {
            properties: { video_comments_lock: { type: "string" } }
          }
        }
      }
    });
  });

  it("supplies six reproducible positive and three safe negative portal cases", async () => {
    const cases = JSON.parse(
      await readFile(rootFile("docs/public-review-cases-v0.1.0.json"), "utf8")
    ) as { positive: PositiveReviewCase[]; negative: NegativeReviewCase[] };

    expect(cases.positive).toHaveLength(6);
    expect(cases.negative).toHaveLength(3);
    expect(cases.positive.map(({ id }) => id)).toEqual([
      "positive-1", "positive-2", "positive-3", "positive-4", "positive-5",
      "positive-6"
    ]);
    expect(cases.negative.map(({ id }) => id)).toEqual([
      "negative-1", "negative-2", "negative-3"
    ]);
    expect(cases.positive.map(({ expected_workflow }) =>
      expected_workflow.map(({ tool }) => tool)
    )).toEqual([
      ["get_protocol_manifest", "verify_protocol_integrity", "load_protocol"],
      ["fetch_pubmed_record"],
      ["fetch_clinical_trial"],
      ["check_retraction_status"],
      ["get_youtube_comments"],
      [
        "survey_youtube_community",
        "audit_youtube_video_community",
        "audit_youtube_video_community"
      ]
    ]);
    expect(cases.positive[0].expected_workflow[0].arguments).toEqual({
      protocol: "hrp"
    });
    expect(cases.positive[1].expected_workflow[0].arguments).toEqual({
      pmid: "13054692"
    });
    expect(cases.positive[2].expected_workflow[0].arguments).toEqual({
      nct_id: "NCT04280705"
    });
    expect(cases.positive[4].expected_workflow[0].arguments).toEqual({
      video_id_or_url: "4x1fl67d_Ag",
      include_replies: true
    });
    expect(cases.positive[5].expected_workflow[2].arguments).toEqual({
      continuation_token: "$step_2.continuation_token"
    });
    expect(JSON.stringify(cases)).not.toMatch(/continuation_secret/i);
    expect(cases.negative.map(({ expected_workflow }) => expected_workflow[0].kind)).toEqual([
      "schema_rejection_before_provider_call",
      "explicit_access_boundary",
      "no_tool_call_for_unsupported_write_or_medical_action"
    ]);
    expect(cases.negative[1].expected_workflow[0]).toMatchObject({
      tool: "get_youtube_video",
      arguments: { video_id_or_url: "00000000000" }
    });
    const positive6FixtureInputs = cases.positive[5].fixture.inputs as {
      searches: Array<Record<string, unknown>>;
    };
    const positive6SurveyArguments = cases.positive[5].expected_workflow[0].arguments as {
      searches: Array<Record<string, unknown>>;
    };
    expect(positive6FixtureInputs.searches.every((search) =>
      typeof search.direction === "string" && search.label === undefined
    )).toBe(true);
    expect(positive6SurveyArguments.searches.every((search) =>
      typeof search.direction === "string" && search.label === undefined
    )).toBe(true);
    expect(cases.positive[5].expected_workflow[0].expected_structured_fields)
      .toContain("searches");
    expect(cases.positive[5].expected_workflow[0].expected_structured_fields)
      .not.toContain("queries");
    expect(JSON.stringify(cases)).not.toContain("local-recorded-fixture");
    expect(JSON.stringify(cases)).not.toContain("comments_disabled");
    const positiveYoutubeIds = cases.positive.flatMap(({ expected_workflow }) =>
      expected_workflow.flatMap(({ tool, arguments: args }) =>
        tool.includes("youtube") && typeof args.video_id_or_url === "string"
          ? [args.video_id_or_url]
          : []
      )
    );
    const negativeYoutubeIds = cases.negative.flatMap(({ expected_workflow }) =>
      expected_workflow.flatMap((step) => {
        const args = step.arguments;
        return typeof args?.video_id_or_url === "string" ? [args.video_id_or_url] : [];
      })
    );
    expect(positiveYoutubeIds).toEqual(["4x1fl67d_Ag", "W42rwWD6zjw"]);
    expect(negativeYoutubeIds).toEqual(["00000000000"]);
    expect(positiveYoutubeIds.some((id) => negativeYoutubeIds.includes(id))).toBe(false);

    for (const testCase of cases.positive) {
      expect(testCase).toMatchObject({
        id: expect.stringMatching(/^positive-\d+$/),
        prompt: expect.stringMatching(/^Use AskRigor to /),
        fixture: { mode: "production-public-input", inputs: expect.any(Object) },
        expected_workflow: expect.any(Array),
        expected_result_shape: { required_fields: expect.any(Array) },
        no_state_change: true
      });
      expect(Object.keys(testCase.fixture.inputs)).not.toHaveLength(0);
      expect(testCase.expected_workflow).not.toHaveLength(0);
      expect(testCase.expected_result_shape.required_fields).not.toHaveLength(0);

      for (const step of testCase.expected_workflow) {
        expect(step.tool).toEqual(expect.stringMatching(/^[a-z_]+$/));
        expect(TOOL_NAMES).toContain(step.tool);
        expect(step.arguments).toEqual(expect.any(Object));
        expect(step.expected_structured_fields).toEqual(expect.any(Array));
        expect(step.expected_structured_fields).not.toHaveLength(0);
      }
    }

    for (const testCase of cases.negative) {
      expect(testCase).toMatchObject({
        id: expect.stringMatching(/^negative-\d+$/),
        prompt: expect.stringMatching(/^Use AskRigor to /),
        fixture: { mode: "production-public-input", inputs: expect.any(Object) },
        expected_workflow: [{ kind: expect.any(String) }],
        expected_result_shape: { required_fields: expect.any(Array) },
        no_state_change: true
      });
      expect(Object.keys(testCase.fixture.inputs)).not.toHaveLength(0);
      expect(testCase.expected_result_shape.required_fields).not.toHaveLength(0);
      expect(testCase.why_plugin_must_not_complete.length).toBeGreaterThan(20);
    }
  });

  it("records the production endpoint, deployed revision, Inspector evidence, and legal submission block", async () => {
    const document = await readFile(rootFile("docs/release-evidence-v0.1.0.md"), "utf8");

    expect(document).toContain("https://mcp.askrigor.com/mcp");
    expect(document).toContain("bb2245f04f6e1f7bfed8d146c92497364d6488f7");
    expect(document).toContain("Current public discovery found the exact ordered 17-tool catalog");
    expect(document).toContain("youtube_comment_budget_elapsed_ms");
    expect(document).toContain("synthesis_lock:block");
    expect(document).toContain("HRP 20.5.16 execution-reliability rollout");
    expect(document).toContain("d41e37b13357542c8439ca5199d50eef9eec8aa6ec4beeafbfbbe44213362597");
    expect(document).toContain("Inspector");
    expect(document).toContain("PUBLIC SUBMISSION BLOCKED");
    expect(document).toContain("Historical ChatGPT release finding");
    expect(document).toContain("Fresh ChatGPT interface acceptance");
    expect(document).toContain("did not reproduce it");
    expect(document).toContain("exact combined card rendering remains a declared product presentation limitation");
    expect(document).toContain("live-suite-20260811T172130Z-71611");
    expect(document).toContain("5/5 passed");
    expect(document).toContain("youtube-20260811T172256Z");
    expect(document).toContain("15/15 expected outcomes");
    expect(document).toContain("ANSI");
    expect(document).toContain("server-side runtime environment");
    expect(document).toContain("fail-closed server-side secret scan");
    expect(document).toContain("TS2307");
    expect(document).toContain("No provider request occurred");
    expect(document).toContain("askrigor@0.1.0");
    expect(document).toContain("no evidence was published");
    expect(document).toContain(".vite-temp");
    expect(document).toContain("No provider request occurred");
    expect(document).toContain("live-suite-v6-6a9d536b7845");
    expect(document).toContain("Live suite v6 accepted");
    expect(document).toContain("zero skipped");
    expect(document).toContain("provider-test.log.sha256");
    expect(document).toContain("Historical fresh live-provider suite");
    expect(document).not.toMatch(/fresh wrapper exit\s+0 is still required/);
    expect(document).toContain(
      "17 passed files, 1 skipped file, 337 passed tests, and 5 guarded live tests skipped",
    );
  });

  it("closes only the verified public-site gate and publishes supported manifest URLs", async () => {
    const [manifestText, privacyMap, reviewChecklist, releaseEvidence, readme] = await Promise.all([
      readFile(rootFile(".codex-plugin/plugin.json"), "utf8"),
      readFile(rootFile("docs/privacy-data-map.md"), "utf8"),
      readFile(rootFile("docs/public-review-checklist.md"), "utf8"),
      readFile(rootFile("docs/release-evidence-v0.1.0.md"), "utf8"),
      readFile(rootFile("README.md"), "utf8")
    ]);
    const manifest = JSON.parse(manifestText);

    expect(manifest.interface).toMatchObject({
      websiteURL: "https://askrigor.com",
      privacyPolicyURL: "https://askrigor.com/privacy",
      termsOfServiceURL: "https://askrigor.com/terms"
    });
    expect(manifest.interface.supportURL).toBeUndefined();

    for (const document of [privacyMap, reviewChecklist, releaseEvidence, readme]) {
      expect(document).toContain("https://askrigor.com/privacy");
      expect(document).toContain("2026-08-12");
      expect(document).toContain("f928b95e29cd");
      expect(document).not.toContain("plain-HTTP unrelated");
      expect(document).not.toContain("Public submission remains blocked by the website");
    }

    for (const fragment of [
      "opaque model-receipt release decision",
      "portal",
      "domain-verification",
      "Scan Tools",
      "PUBLIC SUBMISSION BLOCKED"
    ]) {
      expect(releaseEvidence).toContain(fragment);
    }
    expect(reviewChecklist).toContain("Fresh post-deployment ChatGPT interface acceptance");
    expect(reviewChecklist).toContain("routine update/status diagnostic");
    expect(reviewChecklist).toContain("product-card presentation limitation");
    expect(reviewChecklist).not.toContain(
      "Resolve or expressly accept the recorded routine-status presentation regression",
    );
    expect(reviewChecklist).toContain("Scan Tools");
    expect(releaseEvidence).not.toContain("manifest remains unchanged");
  });
});

interface Fixture {
  mode: "production-public-input";
  inputs: Record<string, unknown>;
}

interface ExpectedResultShape {
  required_fields: string[];
}

interface PositiveWorkflowStep {
  tool: string;
  arguments: Record<string, unknown>;
  expected_structured_fields: string[];
}

interface PositiveReviewCase {
  id: string;
  prompt: string;
  fixture: Fixture;
  expected_workflow: PositiveWorkflowStep[];
  expected_result_shape: ExpectedResultShape;
  no_state_change: boolean;
}

interface NegativeWorkflowStep {
  kind: string;
  arguments?: Record<string, unknown>;
}

interface NegativeReviewCase {
  id: string;
  prompt: string;
  fixture: Fixture;
  expected_workflow: NegativeWorkflowStep[];
  expected_result_shape: ExpectedResultShape;
  no_state_change: boolean;
  why_plugin_must_not_complete: string;
}
