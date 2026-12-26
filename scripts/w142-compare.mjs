import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
const a=JSON.parse(readFileSync('/tmp/w142-base.json')),b=JSON.parse(readFileSync('/tmp/w142-joined.json'));
const changed=Object.keys(a.snapshots).filter(k=>!isDeepStrictEqual(a.snapshots[k],b.snapshots[k]));
console.log('W142_COMPARE '+JSON.stringify({base:a.off,joined:b.off,compared:Object.keys(a.snapshots).length,different:changed}));
if(!isDeepStrictEqual(a.routes,b.routes)) throw Error('W142_MIXED_SITE_SERVER_ROUTES');
console.log('W142_MIXED_SITE_SERVER_ROUTES '+JSON.stringify(a.routes));
function diff(old,newer,path,rows) {
  if(isDeepStrictEqual(old,newer)) return;
  if(typeof old==='string' && typeof newer==='string') {
    if(old.length+newer.length>5000) {
      // Exact line-level changes of long protocol/result text. Retain unchanged framing via line numbers.
      const ol=old.split('\n'),nl=newer.split('\n');
      let l=0,r=0;
      while(l<ol.length&&l<nl.length&&ol[l]===nl[l])l++;
      while(r<ol.length-l&&r<nl.length-l&&ol[ol.length-1-r]===nl[nl.length-1-r])r++;
      rows.push({path,oldLine:l+1,newLine:l+1,old:ol.slice(l,ol.length-r).join('\n'),new:nl.slice(l,nl.length-r).join('\n')});
      return;
    }
  }
  if(old!==null&&newer!==null&&typeof old==='object'&&typeof newer==='object'&&Array.isArray(old)===Array.isArray(newer)) {
    for(const k of new Set([...Object.keys(old),...Object.keys(newer)]))diff(old[k],newer[k],path+'/'+k,rows);
  } else rows.push({path,old:old??null,new:newer??null});
}
for(const name of changed){
  const rows=[];diff(a.results[name],b.results[name],'',rows);
  for(const row of rows) console.log('W142_RESULT_DIFFERENCE '+JSON.stringify({name,...row}));
}

// The established whole-caller fixture is the same file on each build; actual bytes, call order,
// and the deliberately differing corrective paths are preserved. Strip synthetic signing tokens
// from the *word* comparison only (never from byte counts).
function caller(file) {
  const log=readFileSync(file,"utf8");
  const sizes={},calls={};
  for(const line of log.split("\n")) if(line.startsWith("W101-BYTES ")) {
    const row=JSON.parse(line.slice(11));sizes[row.id]=row;
  }
  const re=/W101-BEGIN (?:JOIN|BASE) ([^\n]+)\n([\s\S]*?)\nW101-END [^\n]+/g;
  for(const match of log.matchAll(re)) calls[match[1]]=JSON.parse(match[2]);
  return {sizes,calls};
}
const c=caller('/tmp/w142-w101-base.log'),d=caller('/tmp/w142-w101-joined.log');
const common=Object.keys(c.calls).filter(id=>Object.hasOwn(d.calls,id));
const onlyBase=Object.keys(c.calls).filter(id=>!Object.hasOwn(d.calls,id));
const onlyJoined=Object.keys(d.calls).filter(id=>!Object.hasOwn(c.calls,id));
if(common.length<80)throw Error('W142_WHOLE_CALLER_CAPTURE_INCOMPLETE');
console.log('W142_CALLER_COMPARE '+JSON.stringify({base:Object.keys(c.calls).length,joined:Object.keys(d.calls).length,paired:common.length,onlyBase,onlyJoined}));
for(const id of common) console.log('W142_CALLER_BYTES '+JSON.stringify({id,base:c.sizes[id],joined:d.sizes[id]}));

const seen=new Set();
const normalize=value=>{
  if(typeof value==='string')return value
    .replace(/\b(?:[A-Za-z0-9_-]{60,}(?:[.][A-Za-z0-9_-]+)*|[a-f0-9]{64})\b/g,'[synthetic signature or digest]')
    .replace(/20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z/g,'[synthetic time]');
  if(Array.isArray(value)) return value.map(normalize);
  if(value!==null&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,normalize(v)]));
  return value;
};
let unique=0,all=0;
for(const id of common){
  const rows=[];
  diff(normalize(c.calls[id]),normalize(d.calls[id]),'',rows);
  for(const row of rows){
    all++;
    const key=JSON.stringify(row);
    if(seen.has(key))continue;
    seen.add(key);unique++;
    console.log('W142_CALLER_DIFFERENCE '+JSON.stringify({id,...row}));
  }
}
console.log('W142_CALLER_DIFF_TOTAL '+JSON.stringify({all,unique,normalization:'Only opaque signatures/digests and synthetic timestamps masked in word comparison; byte counts exact.'}));
