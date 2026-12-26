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
