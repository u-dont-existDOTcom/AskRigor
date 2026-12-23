/** Fake-only parser of documented Apify GET cost responses. Never pass raw bodies to the DB. */
export type ApifyRunCost={run:string;actor:string;starter:string;status:string;startedAt:number;finishedAt:number|null;cost:string|null};
export type ApifyMonthlyCost={start:number;end:number;cost:string|null};
class NumericSource {constructor(readonly source:string){}}
function read(raw:string){
  if(typeof raw!=="string"||raw.length>65536)throw Error("invalid provider response");
  // Node 24 JSON.parse supplies the original numeric lexeme, before IEEE-754 conversion.
  const parsed = JSON.parse(raw,(_k,v,...context:unknown[])=>{
    if(typeof v!=="number")return v;
    const c=context[0] as {source?:unknown}|undefined;
    if(typeof c?.source!=="string")throw Error("missing exact numeric source");
    return new NumericSource(c.source);
  }) as unknown;
  // JSON.parse has validated syntax; scan lexical strings and object boundaries to
  // reject duplicate decoded member names (including escaped equivalents).
  const objects:Set<string>[]=[];
  for(const match of raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}]/g)){
    const token=match[0];
    if(token==="{")objects.push(new Set());
    else if(token==="}")objects.pop();
    else if(/^\s*:/.test(raw.slice(match.index!+token.length))){
      const key=JSON.parse(token) as string,keys=objects.at(-1)!;
      if(keys.has(key))throw Error("ambiguous duplicate provider key");
      keys.add(key);
    }
  }
  return parsed;
}
function object(x:unknown):Record<string,unknown>{
  if(!x||typeof x!=="object"||Array.isArray(x)||x instanceof NumericSource)throw Error("invalid provider object");
  return x as Record<string,unknown>;
}
function id(x:unknown):string{
  if(typeof x!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(x))throw Error("invalid provider identity");
  return x;
}
function instant(x:unknown):number{
  if(typeof x!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(x))throw Error("invalid UTC time");
  const v=Date.parse(x);
  if(!Number.isSafeInteger(v)||v<0||new Date(v).toISOString()!==(x.length===20?x.slice(0,-1)+".000Z":x))throw Error("invalid UTC time");
  return v;
}
function decimal(x:unknown):string|null{
  if(x===null||x===undefined)return null;
  if(!(x instanceof NumericSource)||x.source.length>100)throw Error("invalid USD amount");
  const m=/^(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(x.source);
  if(!m)throw Error("invalid USD amount");
  const e=Number(m[3]??0);
  if(!Number.isSafeInteger(e)||Math.abs(e)>40)throw Error("USD magnitude out of fixture range");
  const digits=m[1]+(m[2]??""), point=m[1].length+e;
  let whole=(point<=0?"0":digits.slice(0,point).padEnd(point,"0")).replace(/^0+(?=\d)/,"");
  const frac=(point<=0?"0".repeat(-point)+digits:digits.slice(point)).replace(/0+$/,"");
  if(whole.length>12||frac.length>40)throw Error("USD precision out of fixture range");
  return whole+(frac?"."+frac:"");
}
const terminal=new Set(["SUCCEEDED","FAILED","TIMED-OUT","ABORTED"]);
const statuses=new Set([...terminal,"READY","RUNNING","TIMING-OUT","ABORTING"]);
export function parseApifyRunCost(raw:string):ApifyRunCost{
  const d=object(object(read(raw)).data);
  const status=d.status;
  if(typeof status!=="string"||!statuses.has(status))throw Error("invalid run status");
  const startedAt=instant(d.startedAt),finishedAt=d.finishedAt===null||d.finishedAt===undefined?null:instant(d.finishedAt);
  if((terminal.has(status)&&finishedAt===null)||(finishedAt!==null&&finishedAt<startedAt))throw Error("incoherent run time");
  return {run:id(d.id),actor:id(d.actId),starter:id(d.userId),status,startedAt,finishedAt,cost:decimal(d.usageTotalUsd)};
}
export function parseApifyMonthlyCost(raw:string):ApifyMonthlyCost{
  const d=object(object(read(raw)).data),c=object(d.usageCycle),start=instant(c.startAt),end=instant(c.endAt);
  if(end<=start)throw Error("incoherent usage cycle");
  return {start,end,cost:decimal(d.totalUsageCreditsUsdAfterVolumeDiscount)};
}

export type ApifyLimits={start:number;end:number;cap:string|null;used:string|null};
export function parseApifyIdentity(raw:string):string{
  return id(object(object(read(raw)).data).id);
}
export function parseApifyLimits(raw:string):ApifyLimits{
  const d=object(object(read(raw)).data),c=object(d.monthlyUsageCycle),start=instant(c.startAt),end=instant(c.endAt);
  if(end<=start)throw Error("incoherent usage cycle");
  return {start,end,cap:decimal(object(d.limits).maxMonthlyUsageUsd),used:decimal(object(d.current).monthlyUsageUsd)};
}
