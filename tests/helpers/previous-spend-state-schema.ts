import { z } from "zod";

// Exact strict schema immediately before the per-account ceilings retirement.
// A rollback must retain the day's shared USD spend, without retaining an account counter.
export const previousSpendStateSchema = z.strictObject({
  schema_version: z.literal(1),
  utc_day: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/u),
  spent_usd: z.number().nonnegative(),
  account_calls: z.record(z.string().regex(/^[0-9a-f]{16}$/u), z.number().int().nonnegative()),
});
