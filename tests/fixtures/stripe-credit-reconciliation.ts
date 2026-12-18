/** Offline contract only. Uses Stripe's actual signature library; no API client, credentials, endpoint or external calls. */
import Stripe from "stripe";
export type SignedEvent={raw:Buffer;header:string};
type Intent={id:string;livemode:boolean;amount:number;amount_received:number;currency:string;status:string;latest_charge:string|null};
type Charge={id:string;payment_intent:string;livemode:boolean;amount:number;amount_captured:number;amount_refunded:number;currency:string;paid:boolean;captured:boolean;disputed:boolean};
type Adjustment={id:string;payment_intent:string;charge:string;currency:string;amount:number;status:string};
export type Snapshot={intent:Intent;charge:Charge|null;refunds:Adjustment[];refundsComplete:boolean;disputes:Adjustment[];disputesComplete:boolean};
export type ProcessorSnapshot={event:string;intent:string;currency:string;amount:number;received:number;paid:boolean;refundedMinor:number;charge:string|null;review:boolean};
const eventKinds:Record<string,string>={
  "payment_intent.succeeded":"payment_intent","payment_intent.processing":"payment_intent","payment_intent.payment_failed":"payment_intent","payment_intent.canceled":"payment_intent",
  "charge.refunded":"charge","refund.created":"refund","refund.updated":"refund","refund.failed":"refund",
  "charge.dispute.created":"dispute","charge.dispute.updated":"dispute","charge.dispute.closed":"dispute","charge.dispute.funds_withdrawn":"dispute","charge.dispute.funds_reinstated":"dispute"
};
const pendingStatuses=new Set(["requires_payment_method","requires_confirmation","requires_action","processing","requires_capture","canceled"]);
const refundStatuses=new Set(["pending","requires_action","succeeded","failed","canceled"]);
const disputeStatuses=new Set(["warning_needs_response","warning_under_review","warning_closed","needs_response","under_review","appeal_needs_response","appeal_under_review","won","lost","prevented"]);
const resolvedDisputes=new Set(["won","prevented","warning_closed"]);
function nat(x:unknown):x is number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;}
function positive(x:unknown):x is number{return nat(x)&&x>0;}
function id(x:unknown,prefix:string):x is string{return typeof x==="string"&&x.startsWith(prefix)&&x.length<=100&&/^[a-zA-Z0-9_]+$/.test(x)&&x.length>prefix.length;}
function object(x:unknown):Record<string,unknown>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("malformed processor object");return x as Record<string,unknown>;}
export type VerifiedNotice={event:string;intent:string;kind:string;objectId:string;hintMinor:number|null;hintStatus:string|null};
export function verifyNotification(e:SignedEvent,secret:string,now:number):VerifiedNotice{
  if(!Buffer.isBuffer(e.raw)||e.raw.length===0||e.raw.length>128*1024||typeof e.header!=="string"||e.header.length>4096||!positive(now)||now>Math.floor(Number.MAX_SAFE_INTEGER/1000))throw Error("invalid notification");
  // SDK authenticates the raw bytes. Its age tolerance checks old timestamps; the fixture also rejects far-future and ambiguous timestamps.
  const times=e.header.split(",").filter(x=>x.startsWith("t=")).map(x=>x.slice(2));
  if(times.length!==1||!/^[0-9]+$/.test(times[0])||!positive(Number(times[0]))||Math.abs(now-Number(times[0]))>300)throw Error("invalid signature time");
  const value=object(Stripe.webhooks.constructEvent(e.raw,e.header,secret,300,undefined,now*1000));
  if(value.object!=="event"||!id(value.id,"evt_")||value.livemode!==false||value.account!=null||value.context!=null||typeof value.type!=="string"||!Object.hasOwn(eventKinds,value.type))throw Error("unsupported notification");
  const kind=eventKinds[value.type],data=object(object(value.data).object);
  if(data.object!==kind||!id(data.id,kind==="payment_intent"?"pi_":kind==="charge"?"ch_":kind==="refund"?"re_":"du_"))throw Error("invalid signed object");
  const intent=kind==="payment_intent"?data.id:data.payment_intent;
  if(!id(intent,"pi_"))throw Error("notification lacks bound payment intent");
  // Never use the event payload's status, amount, timestamp or metadata as a payment receipt.
  return {event:value.id,intent,kind:value.type,objectId:data.id as string,
    hintMinor:kind==="charge"&&positive(data.amount_refunded)?data.amount_refunded:null,
    hintStatus:kind==="refund"&&typeof data.status==="string"&&refundStatuses.has(data.status)?data.status:null};
}
export function canonical(s:Snapshot,notice:{event:string;intent:string}):ProcessorSnapshot{
  const i=s?.intent;
  if(!i||i.id!==notice.intent||i.livemode!==false||!positive(i.amount)||!nat(i.amount_received)||i.amount_received>i.amount||typeof i.currency!=="string"||!/^[a-z]{3}$/.test(i.currency)||
    s.refundsComplete!==true||s.disputesComplete!==true||!Array.isArray(s.refunds)||!Array.isArray(s.disputes))throw Error("invalid canonical intent or incomplete adjustment lists");
  const common={event:notice.event,intent:notice.intent,currency:i.currency.toUpperCase(),amount:i.amount,received:i.amount_received};
  if(i.status!=="succeeded"){
    if(!pendingStatuses.has(i.status))throw Error("unsupported intent status");
    return {...common,paid:false,refundedMinor:0,charge:null,review:false};
  }
  const c=s.charge;
  if(i.amount_received!==i.amount||!c||!id(c.id,"ch_")||c.id!==i.latest_charge||c.payment_intent!==i.id||c.livemode!==false||
    c.paid!==true||c.captured!==true||c.amount!==i.amount||c.amount_captured!==i.amount||c.currency!==i.currency||!nat(c.amount_refunded)||c.amount_refunded>i.amount||typeof c.disputed!=="boolean")throw Error("incomplete or mismatched captured charge");
  let refunded=0n,review=false;
  const seen=new Set<string>();
  const validateAdjustment=(x:Adjustment,prefix:string,statuses:Set<string>)=>{
    if(!x||!id(x.id,prefix)||seen.has(x.id)||x.payment_intent!==i.id||x.charge!==c.id||x.currency!==i.currency||!positive(x.amount)||x.amount>i.amount||!statuses.has(x.status))throw Error("invalid canonical adjustment");
    seen.add(x.id);
  };
  for(const x of s.refunds){validateAdjustment(x,"re_",refundStatuses);if(x.status==="succeeded")refunded+=BigInt(x.amount);}
  // A pending refund can make the aggregate ambiguous. Do not infer that money has actually returned.
  if(refunded!==BigInt(c.amount_refunded)||refunded>BigInt(i.amount))throw Error("refund receipt totals not reconciled");
  for(const x of s.disputes){validateAdjustment(x,"du_",disputeStatuses);if(!resolvedDisputes.has(x.status))review=true;}
  if(c.disputed&&!s.disputes.length)throw Error("missing dispute receipt");
  return {...common,paid:true,refundedMinor:Number(refunded),charge:c.id,review};
}
export async function reconcileStripeFixture<T>(e:SignedEvent,secret:string,now:number,lookup:(intent:string)=>Promise<Snapshot>,write:(snapshot:ProcessorSnapshot)=>Promise<T>):Promise<T>{
  const notice=verifyNotification(e,secret,now);
  return write(canonical(await lookup(notice.intent),notice));
}
