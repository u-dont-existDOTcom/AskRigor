// Account-link grant contract shared with the InfoAccess OAuth consumer.
// AskRigor signs only after its existing authenticated account session has
// resolved the stable account key. InfoAccess holds the public key only.
import { sign, verify, randomUUID, createHash, type KeyObject } from "node:crypto";
import { linkDuration as isRetention, type LinkDuration as Retention } from "./accountLinkChallenge.js";

const issuer="askrigor-account-link-v1";
const audience="infoaccess-oauth";
const purpose="create_account_bound_connection";
const MAX_SECONDS=120;
const accountKey=/^[a-f0-9]{64}$/;
const requestHash=/^[a-f0-9]{64}$/;
const grantId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const clientId=/^[^\x00-\x20\x7f]{1,256}$/;
type Binding={accountKey:string;requestHash:string;clientId:string;retention:Retention};
type Claim=Binding & {iss:typeof issuer;aud:typeof audience;purpose:typeof purpose;jti:string;iat:number;exp:number};
/** Canonical digest shared by the issuer and the InfoAccess OAuth consumer.
 * The raw request token must remain in the browser/OAuth flow, not the grant. */
export function accountLinkRequestHash(requestToken:string):string {
  if(!/^[A-Za-z0-9_-]{43}$/.test(requestToken))throw Error("invalid OAuth request token");
  return createHash("sha256").update(requestToken,"utf8").digest("hex");
}
function validBinding(x:Binding):boolean {
  return typeof x.accountKey==="string"&&accountKey.test(x.accountKey)&&typeof x.requestHash==="string"&&requestHash.test(x.requestHash)&&typeof x.clientId==="string"&&clientId.test(x.clientId)&&isRetention(x.retention);
}
function seconds(now:Date):number {
  const n=Math.floor(now.getTime()/1000);
  if(!Number.isSafeInteger(n)||n<=0)throw Error("invalid clock");
  return n;
}
function encode(x:Buffer):string{return x.toString("base64url")}
function decode(s:string):Buffer {
  if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error("invalid encoding");
  const b=Buffer.from(s,"base64url");
  if(encode(b)!==s)throw Error("noncanonical encoding");
  return b;
}

/** The caller must supply identity derived from the authenticated server session,
 * never a browser-provided accountKey or a shared InfoAccess credential. */
export function issueAccountLinkGrant(binding:Binding,privateKey:KeyObject,now:Date):string {
  if(!validBinding(binding)||privateKey.type!=="private"||privateKey.asymmetricKeyType!=="ed25519")throw Error("invalid issuance");
  const iat=seconds(now);
  const claim:Claim={iss:issuer,aud:audience,purpose,jti:randomUUID(),iat,exp:iat+MAX_SECONDS,
    accountKey:binding.accountKey,requestHash:binding.requestHash,clientId:binding.clientId,retention:binding.retention};
  const payload=encode(Buffer.from(JSON.stringify(claim),"utf8"));
  return payload+"."+encode(sign(null,Buffer.from(payload,"ascii"),privateKey));
}

/** Validate exact request/client/consented-retention binding and pinned issuer public key. No
 * browser-supplied role, wallet amount, external redirect, or executable data. */
export function verifyAccountLinkGrant(token:string,expected:Pick<Binding,"requestHash"|"clientId"|"retention">,publicKey:KeyObject,now:Date):Readonly<Claim>|null {
  try{
    if(typeof token!=="string"||token.length>2048||publicKey.type!=="public"||publicKey.asymmetricKeyType!=="ed25519")return null;
    const parts=token.split(".");
    if(parts.length!==2)return null;
    const [payload,signature]=parts as [string,string];
    if(!verify(null,Buffer.from(payload,"ascii"),publicKey,decode(signature)))return null;
    const x=JSON.parse(decode(payload).toString("utf8")) as Claim;
    if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).sort().join(",")!=="accountKey,aud,clientId,exp,iat,iss,jti,purpose,requestHash,retention")return null;
    const time=seconds(now);
    if(x.iss!==issuer||x.aud!==audience||x.purpose!==purpose||!validBinding(x)||
       typeof x.jti!=="string"||!grantId.test(x.jti)||!Number.isSafeInteger(x.iat)||!Number.isSafeInteger(x.exp)||
       x.iat>time||x.exp<=time||x.exp-x.iat!==MAX_SECONDS||
       x.requestHash!==expected.requestHash||x.clientId!==expected.clientId||x.retention!==expected.retention)return null;
    return Object.freeze(x);
  }catch{return null;}
}
