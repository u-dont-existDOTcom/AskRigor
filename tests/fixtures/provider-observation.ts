/** Fake-only projections of public provider documentation; no credentials or HTTP. */
export type Provider = "apify" | "venice" | "openalex";
type Bucket = { kind: "usage-cap" | "balance" | "daily-allowance" | "prepaid"; unit: string;
  remaining: number | null; limit?: number; used?: number; resetAt?: string };
type Observation = { state:"unknown" } | { state:"current"; provider:Provider; observedAt:string;
  buckets:Bucket[]; accessPermitted?:boolean };
const unknown = {state:"unknown"} as const;
const obj = (x:unknown): Record<string,unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x) ? x as Record<string,unknown> : {};
const amount = (x:unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
const timestamp = (x:unknown) => typeof x === "string" ? Date.parse(x) : NaN;
const iso = (t:number) => new Date(t).toISOString();
/** The 15-minute age is a proposed display freshness default, not provider billing truth. */
export function providerObservation(provider:Provider, value:unknown, observedAt:string, now:string):Observation {
  const observed=timestamp(observedAt), current=timestamp(now);
  if (!Number.isFinite(observed) || !Number.isFinite(current) || observed > current ||
    current-observed > 15*60_000) return unknown;
  const read = obj(value);
  const common = {state:"current",provider,observedAt:iso(observed)} as const;
  if (provider === "apify") {
    const data=obj(read.data), cycle=obj(data.monthlyUsageCycle);
    const cap=obj(data.limits).maxMonthlyUsageUsd, used=obj(data.current).monthlyUsageUsd;
    const start=timestamp(cycle.startAt), end=timestamp(cycle.endAt);
    if (!amount(cap) || !amount(used) || !Number.isFinite(start) || !Number.isFinite(end) ||
      start > observed || end <= current) return unknown;
    return {...common,buckets:[{kind:"usage-cap",unit:"USD",limit:cap,used,
      remaining:Math.max(0,cap-used),resetAt:iso(end)}]};
  }
  if (provider === "venice") {
    const data=obj(read.data), balances=obj(data.balances);
    const units=["USD","DIEM","BUNDLED_CREDITS"];
    if (typeof data.accessPermitted !== "boolean" || !units.some(u=>amount(balances[u]))) return unknown;
    return {...common,accessPermitted:data.accessPermitted,buckets:units.map(unit=>({
      kind:"balance",unit,remaining:amount(balances[unit])?balances[unit] as number:null}))};
  }
  const limit=obj(read.rate_limit);
  const cap=limit.daily_budget_usd, used=limit.daily_used_usd, left=limit.daily_remaining_usd;
  const prepaid=limit.prepaid_balance_usd, reset=timestamp(limit.resets_at);
  if (!amount(cap) || !amount(used) || !amount(left) || left>cap || !Number.isFinite(reset) ||
    reset<=current) return unknown;
  return {...common,buckets:[{kind:"daily-allowance",unit:"USD",limit:cap,used,remaining:left,resetAt:iso(reset)},
    {kind:"prepaid",unit:"USD",remaining:amount(prepaid)?prepaid:null}]};
}
