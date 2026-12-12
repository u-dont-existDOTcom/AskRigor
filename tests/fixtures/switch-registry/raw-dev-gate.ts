export function enabled(devAccount: boolean, firstLookEnabledFromEnv: () => boolean) {
  return devAccount && firstLookEnabledFromEnv();
}
