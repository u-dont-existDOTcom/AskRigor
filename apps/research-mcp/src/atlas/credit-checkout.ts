/** Offline account checkout preview. No environment activation, live processor, or merchant configuration. */
import { randomUUID } from "node:crypto";
import { html, page, ACCOUNT_PATH, type AtlasPageReader } from "./pages.js";
import { csrfToken, validCsrfToken, type AtlasParticipationSettings, type AtlasSession } from "./participation.js";

export const CREDIT_CHECKOUT_PATH="/atlas/account/credits";
const OFFER_LIFETIME_MS=10*60*1000;
export type CreditOffer={id:string;units:number;amountMinor:number;currency:"USD"};
export type CreditPurchase={reference:string;units:number;amountMinor:number;currency:"USD";status:"pending"|"credited"|"partially_refunded"|"refunded"|"review"};
export type CreditCheckoutView={available:number;offers:readonly CreditOffer[];orders:readonly CreditPurchase[]};
export interface SandboxCreditCheckout {
  readonly mode:"sandbox";
  view(accountKey:string):Promise<CreditCheckoutView>;
  start(accountKey:string,request:string,offer:CreditOffer):Promise<"created"|"duplicate"|"invalid_offer"|"conflict">;
}
type OfferForm={offer:CreditOffer;request:string;expires:number;csrf:string};
function purpose(request:string,expires:number,offer:CreditOffer):string{
  return ["credit-checkout",request,expires,offer.id,offer.currency,offer.amountMinor,offer.units].join(":");
}
function price(minor:number):string{
  const value=BigInt(minor);
  return "USD "+(value/100n).toString()+"."+(value%100n).toString().padStart(2,"0");
}
const statuses:Record<CreditPurchase["status"],string>={
  pending:"Awaiting test payment",credited:"Credits added",partially_refunded:"Partially refunded",refunded:"Refunded",review:"Needs review"
};
function issue(settings:AtlasParticipationSettings,session:AtlasSession,offer:CreditOffer,now:Date):OfferForm{
  const request=randomUUID(),expires=now.getTime()+OFFER_LIFETIME_MS;
  return {offer,request,expires,csrf:csrfToken(settings,session,purpose(request,expires,offer))};
}
export function renderCreditCheckout(view:CreditCheckoutView,reader:AtlasPageReader,settings:AtlasParticipationSettings,session:AtlasSession,now:Date):string{
  const forms=view.offers.map(offer=>issue(settings,session,offer,now));
  return page({path:null,noindex:true,noReferrer:true,current:"account",reader,title:"AskRigor credits | Test checkout",description:"Test-only AskRigor credit checkout.",
    body:html`<h1>AskRigor credits</h1>
<p><strong>Test checkout only.</strong> No real payment is made. Ordinary research remains free.</p>
<p>Available credits: <strong>${view.available}</strong></p>
<h2>Test credit packs</h2>
${forms.map(({offer,request,expires,csrf})=>html`<form method="post" action="${CREDIT_CHECKOUT_PATH}" class="finding">
<p><strong>${offer.units} credits</strong> · ${price(offer.amountMinor)} (simulated)</p>
<input type="hidden" name="offer" value="${offer.id}">
<input type="hidden" name="request" value="${request}">
<input type="hidden" name="expires" value="${expires}">
<input type="hidden" name="price" value="${offer.amountMinor}">
<input type="hidden" name="currency" value="${offer.currency}">
<input type="hidden" name="units" value="${offer.units}">
<input type="hidden" name="csrf" value="${csrf}">
<button type="submit">Start test checkout</button>
</form>`)}
<h2>Purchases</h2>
${view.orders.length===0?html`<p>No test purchases yet.</p>`:html`<ul class="finding-list">${view.orders.map(order=>html`<li class="finding"><strong>${order.units} credits</strong> · ${price(order.amountMinor)}
<p>${statuses[order.status]}</p><p>Reference: ${order.reference}</p></li>`)}</ul>`}
<p><a href="${ACCOUNT_PATH}">Back to your account</a></p>`});
}
export function readCreditOffer(form:URLSearchParams,settings:AtlasParticipationSettings,session:AtlasSession,now:Date):
  {state:"ok";request:string;offer:CreditOffer}|{state:"bad"|"expired"}{
  const fields=["offer","request","expires","price","currency","units","csrf"];
  if([...form.keys()].length!==fields.length||fields.some(field=>form.getAll(field).length!==1))return {state:"bad"};
  const request=form.get("request")!,id=form.get("offer")!,expiresText=form.get("expires")!,minor=form.get("price")!,unitsText=form.get("units")!;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(request)||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(id)||form.get("currency")!=="USD"||
    ![expiresText,minor,unitsText].every(value=>/^[1-9][0-9]{0,15}$/.test(value)&&Number.isSafeInteger(Number(value))))return {state:"bad"};
  const expires=Number(expiresText),offer:CreditOffer={id,currency:"USD",amountMinor:Number(minor),units:Number(unitsText)};
  if(expires<=now.getTime()||expires>now.getTime()+OFFER_LIFETIME_MS||!validCsrfToken(settings,session,purpose(request,expires,offer),form.get("csrf")))return {state:"expired"};
  return {state:"ok",request,offer};
}
