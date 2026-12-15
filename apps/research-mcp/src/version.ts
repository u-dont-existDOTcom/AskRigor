import { getProtocolManifest, type ProtocolManifest } from "@askrigor/protocol";
import { z } from "zod";

import { SERVICE_NAME, SERVICE_VERSION, askrigorBuildCommitFromEnv } from "./config.js";

/**
 * GET /version answers which AskRigor is running, so anyone can compare it with
 * the latest release: the deployed build (ASKRIGOR_BUILD_COMMIT) and the exact
 * protocol versions and SHA-256s get_protocol_manifest reports. It carries no
 * user data and nothing secret, and needs no sign-in.
 */
export const VERSION_PATH = "/version";

export interface VersionPayload {
  service: string;
  version: string;
  /** The deployed build's commit, or "unknown" when the deployment did not set it. */
  build: string;
  protocols: {
    hrp: ProtocolIdentity;
    universal: ProtocolIdentity;
  };
}

interface ProtocolIdentity {
  version: string;
  revision_date: string;
  sha256: string;
}

// The protocol files never change inside one image, so they are read once.
let protocolIdentities: Promise<VersionPayload["protocols"]> | undefined;

export async function versionPayload(build = askrigorBuildCommitFromEnv()): Promise<VersionPayload> {
  protocolIdentities ??= readProtocolIdentities();
  let protocols: VersionPayload["protocols"];
  try {
    protocols = await protocolIdentities;
  } catch (error) {
    // A failed read is retried on the next request instead of being remembered.
    protocolIdentities = undefined;
    throw error;
  }
  return { service: SERVICE_NAME, version: SERVICE_VERSION, build, protocols };
}

async function readProtocolIdentities(): Promise<VersionPayload["protocols"]> {
  const [hrp, universal] = await Promise.all([
    getProtocolManifest("hrp"),
    getProtocolManifest("universal"),
  ]);
  return { hrp: identity(hrp), universal: identity(universal) };
}

/** Versions reported in the MCP handshake's version field and get_protocol_manifest's result. */
export interface RunningVersions {
  hrp: string;
  universal: string;
  /** The deployed build's commit, or "unknown". */
  build: string;
}

export function runningVersionsOf(payload: VersionPayload): RunningVersions {
  return { hrp: payload.protocols.hrp.version, universal: payload.protocols.universal.version, build: payload.build };
}

export const reportedExecutionSchema = z.object({
  runner_used: z.boolean().optional(),
  runner_version: z.string().regex(/^(?:[vV]?[0-9]+(?:\.[0-9]+){1,3}(?:-[A-Za-z0-9.-]{1,24})?|[A-Fa-f0-9]{7,40})$/u).optional(),
  reasoning: z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9 ._-]{0,38}[A-Za-z0-9])?$/u).optional(),
}).strict();

export function checkedAnswerProvenance(
  versions: RunningVersions | undefined,
  model?: string,
  execution?: z.output<typeof reportedExecutionSchema>,
  supplied?: { model: unknown; execution: unknown },
): string {
  const server = versions === undefined ? "The server did not provide protocol versions or a build."
    : `HRP ${versions.hrp}, Universal ${versions.universal}, ${versions.build === "unknown"
      ? "server build unavailable" : `server build ${versions.build}`}.`;
  const reported = [
    model === undefined ? undefined : `model ${model}`,
    execution?.reasoning === undefined ? undefined : `reasoning ${execution.reasoning}`,
    execution?.runner_version === undefined ? undefined : `runner ${execution.runner_version}`,
  ].filter((detail): detail is string => detail !== undefined);
  const run = supplied?.execution;
  const runFields = run !== null && typeof run === "object" && !Array.isArray(run)
    ? run as Record<string, unknown> : undefined;
  const malformedRun = run !== undefined && runFields === undefined;
  const fields = [
    { label: "a model", accepted: model, provided: supplied?.model, expected: true },
    { label: "a reasoning setting", accepted: execution?.reasoning, provided: runFields?.reasoning, expected: !malformedRun },
    { label: "a runner version", accepted: execution?.runner_version, provided: runFields?.runner_version,
      expected: execution?.runner_used === true },
    { label: "a runner-use setting", accepted: execution?.runner_used, provided: runFields?.runner_used, expected: false },
  ];
  const missing = fields.filter(({ accepted, provided, expected }) => accepted === undefined && provided === undefined && expected)
    .map(({ label }) => label);
  const rejected = fields.filter(({ accepted, provided }) => accepted === undefined && provided !== undefined)
    .map(({ label }) => label);
  if (malformedRun) rejected.push("run details");
  const asList = (values: string[], conjunction = "and") => values.length <= 1 ? values.join("")
    : `${values.slice(0, -1).join(", ")} ${conjunction} ${values.at(-1)}`;
  return [server,
    ...(reported.length === 0 ? [] : [`The surface reported ${asList(reported)}.`]),
    ...(rejected.length === 0 ? [] : [`The surface provided ${asList(rejected)}, which AskRigor did not accept.`]),
    ...(missing.length === 0 ? [] : [`The surface did not provide ${asList(missing, "or")}.`]),
  ].join(" ");
}

function identity(manifest: ProtocolManifest): ProtocolIdentity {
  return { version: manifest.version, revision_date: manifest.revisionDate, sha256: manifest.sha256 };
}
