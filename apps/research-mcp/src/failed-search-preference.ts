import type { ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { devAccountKeysFromEnv } from "./config.js";
import { isDevAccount } from "./research-contributor-access-tool.js";

export async function keepFailedSearches(
  service: Pick<ResearchContributorAccessService, "failedSearchPreference">,
  accountKey: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean | undefined> {
  const preference = await service.failedSearchPreference(accountKey);
  if (preference === null) return undefined;
  return preference.enabled ?? keepFailedSearchesByDefault(accountKey, env);
}

export function keepFailedSearchesByDefault(accountKey: string, env: NodeJS.ProcessEnv = process.env): boolean {
  // switch: keep-failed-searches-dev
  return isDevAccount(accountKey, devAccountKeysFromEnv(env.ASKRIGOR_DEV_ACCOUNT_KEYS ?? ""));
}
