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
  runner_version: z.string().regex(/^(?:[vV]?\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]{1,24})?|[A-Fa-f0-9]{7,40})$/u).optional(),
  reasoning: z.enum(["minimal", "low", "medium", "high", "xhigh", "max", "ultra", "extended", "default"]).optional(),
}).strict();

export function checkedAnswerProvenance(
  versions: RunningVersions | undefined,
  model?: string,
  execution?: z.output<typeof reportedExecutionSchema>,
): string {
  const server = versions === undefined ? "The server did not provide protocol versions or a build."
    : `HRP ${versions.hrp}, Universal ${versions.universal}, ${versions.build === "unknown"
      ? "server build unavailable" : `server build ${versions.build}`}.`;
  const reported = [
    model === undefined ? undefined : `model ${model}`,
    execution?.reasoning === undefined ? undefined : `reasoning ${execution.reasoning}`,
    execution?.runner_version === undefined ? undefined : `runner ${execution.runner_version}`,
  ].filter((detail): detail is string => detail !== undefined);
  const missing = [
    ...(model === undefined ? ["a model"] : []),
    ...(execution?.reasoning === undefined ? ["a reasoning setting"] : []),
    ...(execution?.runner_version === undefined && execution?.runner_used === true ? ["a runner version"] : []),
  ];
  const asList = (values: string[], conjunction = "and") => values.length <= 1 ? values.join("")
    : `${values.slice(0, -1).join(", ")} ${conjunction} ${values.at(-1)}`;
  return [server,
    ...(reported.length === 0 ? [] : [`The surface reported ${asList(reported)}.`]),
    ...(missing.length === 0 ? [] : [`The surface did not provide ${asList(missing, "or")}.`]),
  ].join(" ");
}

function identity(manifest: ProtocolManifest): ProtocolIdentity {
  return { version: manifest.version, revision_date: manifest.revisionDate, sha256: manifest.sha256 };
}
