/** Test-only single logical supplier adapter. No live SDK, provider selection, credential or request payload. */
export type SupplierLease={op:string;key:string;generation:number;send:boolean};
// A successful lookup must be an authoritative terminal, immutable cost receipt for this key:
// no later execution/charge can arise for the same key. A current zero/404/pending is NOT terminal;
// return null for uncertain state. This is only a synthetic contract, not a claim about any real supplier.
// A paused first worker could otherwise send after a false zero-cost settlement.
export type SupplierReceipt={key:string;receipt:string;usable:boolean;actual:Record<string,number>};
export type SupplierFailure="unknown_receipt"|"lookup_unavailable"|"invalid_receipt"|"apply_rejected";
export type SupplierAdapter={
  send:(key:string,signal:AbortSignal)=>Promise<void>;
  lookup:(key:string,signal:AbortSignal)=>Promise<unknown>;
};
type SupplierPort={
  claimSupplier(now:number,op?:string):Promise<SupplierLease|null>;
  failSupplier(lease:SupplierLease,reason:SupplierFailure,now:number):Promise<string>;
  finishSupplier(lease:SupplierLease,receipt:SupplierReceipt,now:number):Promise<string>;
};
const id=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
function canonical(value:unknown,key:string):SupplierReceipt{
  if(!value||typeof value!=="object"||Array.isArray(value))throw Error("invalid supplier receipt");
  const r=value as Partial<SupplierReceipt>;
  if(Object.keys(r).sort().join(",")!=="actual,key,receipt,usable"||r.key!==key||!id(r.receipt)||typeof r.usable!=="boolean"||!r.actual||typeof r.actual!=="object"||Array.isArray(r.actual)||
    Object.keys(r.actual).length===0||!Object.entries(r.actual).every(([pool,amount])=>id(pool)&&typeof amount==="number"&&Number.isSafeInteger(amount)&&amount>=0))throw Error("invalid supplier receipt");
  return {key,receipt:r.receipt,usable:r.usable,actual:{...r.actual}};
}
async function bounded<T>(call:(signal:AbortSignal)=>Promise<T>,ms:number):Promise<T>{
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([Promise.resolve().then(()=>call(controller.signal)),new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>{controller.abort();reject(Error("supplier deadline"));},ms);
  })]);}finally{if(timer!==undefined)clearTimeout(timer);}
}
export async function processSupplierOnce(db:SupplierPort,adapter:SupplierAdapter,clock:()=>number,op?:string,timeoutMs=10000){
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw Error("invalid supplier deadline");
  const lease=await db.claimSupplier(clock(),op);
  if(!lease)return "empty";
  // A send reply is not monetary authority. Even if the send throws or times out, look up the same opaque key.
  // The DB will never authorize a second send. No assumption that abort means the supplier did not execute.
  if(lease.send)try{await bounded(signal=>adapter.send(lease.key,signal),timeoutMs);}catch{/* uncertain; lookup only */}
  let raw:unknown;
  try{raw=await bounded(signal=>adapter.lookup(lease.key,signal),timeoutMs);}
  catch{return db.failSupplier(lease,"lookup_unavailable",clock());}
  if(raw===null)return db.failSupplier(lease,"unknown_receipt",clock());
  let receipt:SupplierReceipt;
  try{receipt=canonical(raw,lease.key);}catch{return db.failSupplier(lease,"invalid_receipt",clock());}
  try{return await db.finishSupplier(lease,receipt,clock());}
  catch{return db.failSupplier(lease,"apply_rejected",clock());}
}
