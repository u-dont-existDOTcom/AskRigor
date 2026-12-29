/** Recovery stays announced until the owner removes the copy date. */
export function recoveryNotice(): string | undefined {
  const date = process.env.ASKRIGOR_RECOVERY_COPY_DATE;
  if (!date || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(date)) return undefined;
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== date.replace("Z", ".000Z")) return undefined;
  return `AskRigor was restored from a copy made on ${date.slice(0, 10)} at ${date.slice(11, 19)} UTC. If you deleted something, switched something off or took something back after that copy was made, you need to do it again.`;
}
