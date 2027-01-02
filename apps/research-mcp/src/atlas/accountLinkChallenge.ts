// Cross-service browser handoff. Identical contract on the two servers.
// The raw OAuth request stays inside the AEAD envelope until completion.
// The key is dedicated to this audience and never used for sessions or grants.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export const LINK_ISSUER_ORIGIN="https://askrigor.com";
export const LINK_CONSUMER_ORIGIN="https://mcp.askrigor.com";
export const LINK_CONSENT_PATH="/atlas/account/infoaccess";
export const LINK_START_URL=LINK_ISSUER_ORIGIN+LINK_CONSENT_PATH+"/start";
export const LINK_COMPLETE_URL=LINK_CONSUMER_ORIGIN+"/infoaccess/oauth/link/account-complete";
export const LINK_COOKIE="__Host-askrigor-infoaccess-link";
const DURATIONS=["session","days_7","days_14","days_30","persistent"] as const;
export type LinkDuration=typeof DURATIONS[number];
export const linkDuration=(x:unknown):x is LinkDuration=>typeof x==="string"&&(DURATIONS as readonly string[]).includes(x);
type Details={requestToken:string;clientId:string;clientName:string;callbackOrigin:string;retention:LinkDuration};
export type LinkChallenge=Details & {exp:number;v:1};
const AAD=Buffer.from("infoaccess-account-link-browser-v1|"+LINK_CONSUMER_ORIGIN+"|"+LINK_ISSUER_ORIGIN);
const keyBytes=(s:string):Buffer|null=>{
 if(!/^[A-Za-z0-9_-]{43}$/.test(s))return null;
 const b=Buffer.from(s,"base64url");
 return b.length===32&&b.toString("base64url")===s?b:null;
};
export {keyBytes as accountLinkKeyFromEnv};
function canonicalText(x:unknown,max:number):x is string {
 return typeof x==="string"&&x.length>0&&x.length<=max&&!/[\x00-\x1f\x7f]/.test(x);
}
function callback(x:unknown):boolean {
 if(!canonicalText(x,256))return false;
 try { const u=new URL(x);return (u.protocol==="https:"||u.protocol==="http:")&&u.origin===x; } catch{return false;}
}
function valid(x:LinkChallenge,now:number):boolean {
 return x!==null&&typeof x==="object"&&!Array.isArray(x)&&
 Object.keys(x).sort().join(",")==="callbackOrigin,clientId,clientName,exp,requestToken,retention,v"&&x.v===1&&
 typeof x.requestToken==="string"&&/^[A-Za-z0-9_-]{43}$/.test(x.requestToken)&&
 typeof x.clientId==="string"&&/^[^\x00-\x20\x7f]{1,256}$/.test(x.clientId)&&
 canonicalText(x.clientName,200)&&callback(x.callbackOrigin)&&linkDuration(x.retention)&&
 Number.isSafeInteger(x.exp)&&Number.isSafeInteger(now)&&x.exp>now&&x.exp<=now+600;
}
export function sealLinkChallenge(details:Details,expires:Date,key:Buffer,now:Date):string {
 const data:LinkChallenge={...details,v:1,exp:Math.floor(expires.getTime()/1000)};
 if(key.length!==32||!valid(data,Math.floor(now.getTime()/1000)))throw Error("invalid link handoff");
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
 cipher.setAAD(AAD);
 const body=Buffer.concat([cipher.update(JSON.stringify(data),"utf8"),cipher.final()]);
 const token=Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64url");
 if(token.length>3000)throw Error("link handoff too large");
 return token;
}
export function openLinkChallenge(token:unknown,key:Buffer,now:Date):Readonly<LinkChallenge>|null {
 try{
  if(typeof token!=="string"||token.length>3000||! /^[A-Za-z0-9_-]+$/.test(token)||key.length!==32)return null;
  const b=Buffer.from(token,"base64url");if(b.length<29||b.toString("base64url")!==token)return null;
  const cipher=createDecipheriv("aes-256-gcm",key,b.subarray(0,12));
  cipher.setAAD(AAD);cipher.setAuthTag(b.subarray(12,28));
  const data=JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString("utf8")) as LinkChallenge;
  return valid(data,Math.floor(now.getTime()/1000))?Object.freeze(data):null;
 }catch{return null;}
}
