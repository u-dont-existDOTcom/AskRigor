/** Test-only durable notification ingress and reconciliation worker. No live endpoint or processor API. */
import { verifyNotification, canonical, type SignedEvent, type VerifiedNotice, type Snapshot, type ProcessorSnapshot } from "./stripe-credit-reconciliation.js";
export type InboxLease=VerifiedNotice&{generation:number};
export type InboxFailure="lookup_unavailable"|"invalid_receipt"|"awaiting_canonical"|"apply_rejected";
type InboxPort={
  enqueueInbox(v:VerifiedNotice,now:number):Promise<string>;
  claimInbox(now:number):Promise<InboxLease|null>;
  failInbox(lease:InboxLease,reason:InboxFailure,now:number):Promise<string>;
  finishInbox(lease:InboxLease,p:ProcessorSnapshot,now:number):Promise<string>;
};
export async function acceptStripeNotice(e:SignedEvent,secret:string,now:number,db:Pick<InboxPort,"enqueueInbox">){
  // Return acknowledgement only after the committed minimal receipt. Do not persist event body/signature or log provider data.
  return db.enqueueInbox(verifyNotification(e,secret,now),now);
}
export async function processStripeInboxOnce(db:InboxPort,lookup:(intent:string,signal:AbortSignal)=>Promise<Snapshot>,clock:()=>number,timeoutMs=15000){
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw Error("invalid lookup deadline");
  const lease=await db.claimInbox(clock());
  if(!lease)return "empty";
  let raw:Snapshot,p:ProcessorSnapshot;
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    raw=await Promise.race([lookup(lease.intent,controller.signal),new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>{controller.abort();reject(Error("lookup deadline"));},timeoutMs);
    })]);
  }catch{return db.failInbox(lease,"lookup_unavailable",clock());}
  finally{if(timer!==undefined)clearTimeout(timer);}
  try{p=canonical(raw,lease);}catch{return db.failInbox(lease,"invalid_receipt",clock());}
  // Event kinds are evidence of what must be retrieved, never evidence of financial state.
  if((lease.kind==="payment_intent.succeeded"&&!p.paid)||
     (lease.kind==="charge.refunded"&&(!p.paid||p.charge!==lease.objectId||lease.hintMinor===null||p.refundedMinor<lease.hintMinor))||
     (lease.kind.startsWith("refund.")&&(!p.paid||!raw.refunds.some(x=>x.id===lease.objectId&&(!["succeeded","failed","canceled"].includes(lease.hintStatus??"")||x.status===lease.hintStatus))))||
     (lease.kind.startsWith("charge.dispute.")&&(!p.paid||!raw.disputes.some(x=>x.id===lease.objectId)))){
    return db.failInbox(lease,"awaiting_canonical",clock());
  }
  try{return await db.finishInbox(lease,p,clock());}
  catch{
    // A failed transaction leaves the lease retryable; a lost acknowledgement cannot undo a committed grant.
    return db.failInbox(lease,"apply_rejected",clock());
  }
}
