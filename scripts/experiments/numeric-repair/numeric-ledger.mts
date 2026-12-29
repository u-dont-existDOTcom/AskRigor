/**
 * Optional experimental numeric ledger verification; no runtime/stopping-check integration.
 * Exact text/declared alignment and permitted arithmetic only. This module cannot prove
 * that a model's declared metric, population, timepoint, denominator, or unit is semantically
 * the one intended. Source-wide numeric omission and unsupported claims require review.
 */
export type Field = ["figures", number, 2 | 3] | ["domains", number, 1] | ["claims", number, 0 | 2];
export type RepairField = ["figures", number] | ["domains", number, 1] | ["claims", number, 0 | 2];
export type SourceBlock = { id: string; text: string };
export type SourcePacket = { sources: SourceBlock[]; study?: { primary_identifier?: string; content_sha256?: string } };
type Row = unknown[];
type Audit = Record<string, unknown>;
type Obj = Record<string, unknown>;
type Rational = { n: bigint; d: bigint; quantum: Rational | null };
type Flag = { field: RepairField | null; entry: number | null; kind: "deterministic" | "contextual"; code: string; detail: string };
type Binding = { block: number; blockId: string; token: string; unit: string; value: Rational };
const opNames = new Set(["sum", "difference", "ratio", "percentage"]);
const dimensionNames = new Set(["metric", "group", "unit", "time", "denominator", "row", "column"]);
const own = (x: object, k: PropertyKey): boolean => Object.hasOwn(x, k);
const object = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
const nonempty = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
const integer = (x: unknown): x is number => Number.isInteger(x) && Number(x) >= 0 && Number.isSafeInteger(x);
const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const norm = (s: string): string => s.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
const key = (x: readonly unknown[]): string => JSON.stringify(x);
const exactLabel = (s: unknown): s is string => nonempty(s) && /\p{L}/u.test(s);
function parseField(x: unknown): Field | null {
  if (!Array.isArray(x) || x.length !== 3 || !integer(x[1])) return null;
  if (x[0] === "figures" && (x[2] === 2 || x[2] === 3)) return x as Field;
  if (x[0] === "domains" && x[2] === 1) return x as Field;
  if (x[0] === "claims" && (x[2] === 0 || x[2] === 2)) return x as Field;
  return null;
}
function repairField(f: Field): RepairField {
  if (f[0] === "figures") return ["figures", f[1]];
  return f;
}
function parseRepairField(x: unknown): RepairField | null {
  if (Array.isArray(x) && x.length === 2 && x[0] === "figures" && integer(x[1])) return x as RepairField;
  const f = parseField(x);
  return f && f[0] !== "figures" ? f : null;
}
function row(audit: Audit, f: Field | RepairField): Row | null {
  const rows = audit[f[0]];
  return Array.isArray(rows) && Array.isArray(rows[f[1]]) ? rows[f[1]] as Row : null;
}
function add(a: Rational, b: Rational): Rational { return { n: a.n*b.d+b.n*a.d, d: a.d*b.d, quantum: null }; }
function sub(a: Rational, b: Rational): Rational { return { n: a.n*b.d-b.n*a.d, d: a.d*b.d, quantum: null }; }
function division(a: Rational, b: Rational): Rational | null {
  if (b.n === 0n) return null;
  const sign = b.n < 0n ? -1n : 1n;
  return { n: a.n*b.d*sign, d: a.d*b.n*sign, quantum: null };
}
function equalNum(a: Rational, b: Rational): boolean { return a.n*b.d === b.n*a.d; }
function abs(x: bigint): bigint { return x < 0n ? -x : x; }
/** Single conventional Arabic-decimal numeric token. Unsupported notation is flagged, never guessed. */
function parseToken(token: unknown): Rational | null {
  if (typeof token !== "string" || token.length > 96) return null;
  const m=/^([+\-−]?)(?:(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?|\.(\d+))(?:[eE]([+\-−]?\d+))?(%)?$/u.exec(token);
  if (!m) return null;
  const before=(m[2]||"0").replace(/,/g,""), after=m[3]??m[4]??"";
  const exp=Number((m[5]||"0").replace("−","-"));
  if (before.length+after.length>64 || !Number.isInteger(exp) || Math.abs(exp)>100) return null;
  const value=Number(token.replace(/,/g,"").replace(/−/g,"-").replace(/%$/,""));
  if (!Number.isFinite(value)) return null;
  const power=exp-after.length;
  const factor=10n**BigInt(Math.abs(power));
  const q:Rational={ n:power>=0?factor:1n,d:power>=0?1n:factor,quantum:null };
  const n=BigInt(before+after)*(m[1]==="-"||m[1]==="−"?-1n:1n)*q.n;
  return { n,d:q.d,quantum:q };
}
function displayed(result:Rational, token:Rational, op:string):boolean {
  if (equalNum(result, token)) return true;
  // Sum and subtraction are exact; ratio/percentage may be rounded to displayed precision.
  if (op!=="ratio" && op!=="percentage" || !token.quantum) return false;
  const delta=sub(result,token), q=token.quantum;
  return 2n*abs(delta.n)*q.d <= q.n*delta.d;
}
function occurrences(text:string, token:string):number {
  let cursor=0, count=0;
  if (!token) return 0;
  while (true) {
    const i=text.indexOf(token,cursor); if(i<0)return count;
    const j=i+token.length; cursor=i+1;
    const b=text[i-1]||"", bb=text[i-2]||"", a=text[j]||"", aa=text[j+1]||"";
    // Disallow partial numeric occurrences such as 20 in 120, -20, 20.1, 20%, 20,000 and 20e3.
    if (/\d|[+−-]/u.test(b) || /[.,]/.test(b)&&/\d/.test(bb) ||
      /\d|%/.test(a) || /[.,]/.test(a)&&/\d/.test(aa) ||
      /[eE]/.test(a)&&/[+−\-\d]/u.test(aa)) continue;
    count++;
  }
}
function unique(text:string, sub:string): boolean { const i=text.indexOf(sub); return i>=0 && text.indexOf(sub,i+1)<0; }
function exactLine(text:string, line:string):boolean { return text.split(/\r?\n/).filter(x=>x===line).length===1; }
function checkCell(c:unknown, text:string, quote:string, token:string, label:string,
  fail:(kind:Flag["kind"],code:string,detail:string)=>void):void {
  if(!object(c) || !["|","\t"].includes(String(c.delimiter)) || !nonempty(c.header) ||
      !nonempty(c.row) || !integer(c.column) || !nonempty(c.rowLabel) || !nonempty(c.columnLabel)){
    fail("deterministic","invalid-table-coordinate","Table requires exact row/header lines and a column index.");return;
  }
  if(!exactLine(text,c.header)||!exactLine(text,c.row)){
    fail("deterministic","table-line-not-unique","Declared exact header/row not uniquely present.");return;
  }
  const split=(line:string)=>{
    const trimmed=line.trim(), parts=trimmed.split(String(c.delimiter)).map(x=>x.trim());
    if(c.delimiter==="|"){if(trimmed.startsWith("|"))parts.shift();if(trimmed.endsWith("|"))parts.pop();}
    return parts;
  };
  const cells=split(c.row);
  const headers=split(c.header);
  if(c.column>=cells.length||c.column>=headers.length||cells.length!==headers.length||
    cells[0]!==c.rowLabel||headers[c.column]!==c.columnLabel||
    occurrences(cells[c.column]!,token)!==1){
    fail("deterministic","table-cell-mismatch","Token/row/column labels do not match declared source cell."); return;
  }
  // A source label must bind either exact row or exact column, not an unrelated neighboring cell.
  if(label!==c.rowLabel&&label!==c.columnLabel)fail("deterministic","table-label-mismatch","Source label is not the declared row or column.");
  if(!c.row.includes(quote)&&!quote.includes(c.row))fail("deterministic","table-quote-mismatch","Quote is not the declared row.");
}
export function verifyNumericLedger(audit: Audit, ledger: unknown, packet: SourcePacket){
  const started=performance.now();
  const flags:Flag[]=[], checked:{entry:number;field:Field;sourceBlocks:string[];status:string}[]=[];
  const coverage=new Set<string>();
  const flag=(f:RepairField|null,entry:number|null,kind:Flag["kind"],code:string,detail:string)=>flags.push({field:f,entry,kind,code,detail});
  if (!Array.isArray(packet.sources) || new Set(packet.sources.map(s=>s.id)).size!==packet.sources.length ||
      packet.sources.some(s=>!nonempty(s.id)||typeof s.text!=="string")){
    flag(null,null,"deterministic","invalid-source-packet","Source blocks must have unique stable IDs.");
    return {flags,checked,source:packet.study,elapsedMs:performance.now()-started};
  }
  const entries=Array.isArray(ledger)?ledger:[];
  if(!Array.isArray(ledger))flag(null,null,"deterministic","missing-ledger","Ledger must be an array.");
  entries.forEach((e,index)=>{
    if(!object(e)){flag(null,index,"deterministic","invalid-entry","Ledger entry is not an object.");return;}
    const f=parseField(e.field);
    if(!f){flag(null,index,"deterministic","invalid-field-path","Ledger entry has no repairable exact path.");return;}
    const target=repairField(f), r=row(audit,f);
    const fail=(kind:Flag["kind"],code:string,detail:string)=>flag(target,index,kind,code,detail);
    const first=flags.length, blockIds:string[]=[];
    if(!r||!own(r,f[2])){fail("deterministic","field-absent","Declared target is absent.");return;}
    const value=r[f[2]], label=f[0]==="figures"?r[0]:value;
    const metric=typeof label==="string"?label:"";
    if(!exactLabel(e.label)||!metric.includes(e.label))fail("deterministic","target-label-absent","Declared target label not present in its exact audit field.");
    if(f[0]==="figures"&&typeof e.label==="string"&&norm(metric)!==norm(e.label))
      fail("contextual","partial-figure-label-binding","A label substring does not bind the complete figure label; remaining metric/group/time/unit scope unresolved.");
    if(f[0]!=="figures"&&typeof e.label==="string"&&norm(metric)!==norm(e.label)&&
      (!object(e.dimensions)||Object.keys(e.dimensions).length===0)&&!(object(e.anchor)&&own(e.anchor,"cell")))
      fail("contextual","partial-prose-scope","Prose phrase is only a partial binding and has no declared literal dimensions or table coordinate.");
    const parsed=parseToken(e.token);
    if(!parsed)fail("deterministic","invalid-output-token","Output token must be one supported finite numeric token.");
    const output=e.token as string;
    if(typeof value==="string"){
      if(f[0]==="figures" ? value!==output : typeof output!=="string"||occurrences(value,output)!==1)
        fail("deterministic","target-value-mismatch","Output token not equal to figure value or not uniquely present in prose.");
    }else if(typeof value==="number"&&Number.isFinite(value)&&parsed){
      const val=parseToken(String(value));
      if(!val||!equalNum(val,parsed))fail("deterministic","target-value-mismatch","Ledger token not equal to numeric target.");
    }else fail("deterministic","target-value-mismatch","Numeric audit target is absent or nonfinite.");
    // Covered means an exact field declaration exists; it does not mean success.
    if (f[0]==="figures"&&coverage.has(key(f)))fail("deterministic","duplicate-figure-entry","Figure target declared multiple times.");
    coverage.add(key(f));
    if(e.context!=="exact"&&e.context!=="unresolved")fail("deterministic","invalid-context-status","Explicit exact or unresolved required.");
    if(e.context==="unresolved")fail("contextual","declared-context-unresolved","Model declared semantic/context ambiguity.");
    const anchor=(a:unknown):Binding|null=>{
      if(!object(a)||!integer(a.block)||a.block<1||a.block>packet.sources.length||
        !nonempty(a.quote)||!nonempty(a.token)||!exactLabel(a.label)||!nonempty(a.unit)){
        fail("deterministic","invalid-anchor","Anchor requires source alias, exact quote, token, source label and measurement unit.");return null;
      }
      const b=packet.sources[a.block-1]!;
      blockIds.push(b.id);
      if(!unique(b.text,a.quote))fail("deterministic","quote-not-unique","Exact quote is missing or repeated in declared block.");
      if(!a.quote.includes(a.label))fail("deterministic","source-label-absent","Declared source label not present in exact quote.");
      const numeric=parseToken(a.token);
      if(!numeric||occurrences(a.quote,a.token)!==1){
        fail("deterministic","source-token-not-unique","Single exact finite numeric token missing or ambiguous in quote.");return null;
      }
      if(a.token.endsWith("%")!==(a.unit==="%"))fail("deterministic","token-unit-mismatch","Percent sign and declared unit disagree.");
      if(!a.quote.includes(a.unit))fail("contextual","unit-not-literal","Measurement unit not explicitly repeated in source quote.");
      const numericOccurrences=[...a.quote.matchAll(/[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+−-]?\d+)?%?/gu)];
      if(numericOccurrences.length>1&&!own(a,"cell"))
        fail("contextual","multi-value-source-quote","Quote contains multiple numerical occurrences without an exact table coordinate; contextual token-to-label relation requires review.");
      if(own(a,"cell"))checkCell(a.cell,b.text,a.quote,a.token,a.label,fail);
      return {block:a.block,blockId:b.id,token:a.token,unit:a.unit,value:numeric};
    };
    if(e.kind==="reported"){
      const a=anchor(e.anchor);
      if(a&&a.token!==output)fail("deterministic","reported-value-mismatch","Reported output must be the exact printed source token.");
      if(f[0]==="figures"){
        if(f[2]===3)fail("deterministic","recomputed-is-reported","Recomputed field requires calculation, not an unrelated reported token.");
        if(a&&r[1]!==a.block)fail("deterministic","figure-block-mismatch","Figure's declared source block differs from ledger anchor.");
        if(r[7]!=null)fail("deterministic","reported-worked-out-conflict","Reported value has a derived worked_out declaration.");
      }
      if(object(e.anchor)&&typeof e.anchor.label==="string"&&typeof e.label==="string"&&norm(e.anchor.label)!==norm(e.label))
        fail(e.context==="exact"?"deterministic":"contextual","label-binding-mismatch","Target and source label do not literally align; meaning not decided by code.");
      if(own(e,"dimensions")){
        if(!object(e.dimensions))fail("deterministic","invalid-dimensions","Dimensions must be exact declared source/target literal pairs.");
        else for(const [name,d] of Object.entries(e.dimensions)){
          if(!dimensionNames.has(name)||!object(d)||!nonempty(d.source)||!nonempty(d.target)||
            !object(e.anchor)||typeof e.anchor.quote!=="string"||!e.anchor.quote.includes(d.source)||!metric.includes(d.target))
            fail("deterministic","dimension-anchor-mismatch","Declared dimension source/target literals absent or invalid: "+name);
          else if(norm(d.source)!==norm(d.target))
            fail(e.context==="exact"?"deterministic":"contextual","dimension-binding-mismatch","Declared dimension not literal-equivalent: "+name);
        }
      }
    }else if(e.kind==="derived"){
      if(typeof e.operation!=="string"||!opNames.has(e.operation)||!Array.isArray(e.inputs)||
        e.inputs.length<2||e.inputs.length>12||e.operation!=="sum"&&e.inputs.length!==2||!nonempty(e.unit)){
        fail("deterministic","invalid-calculation","Unsupported operation, number of inputs, or output unit.");
      }else{
        const a=e.inputs.map(anchor);
        if(a.every((x):x is Binding=>x!==null)&&parsed){
          const op=e.operation, unit=e.unit, first=a[0]!;
          if(a.some(x=>norm(x.unit)!==norm(first.unit)||x.token.endsWith("%")!==(x.unit==="%"))||
            ((op==="sum"||op==="difference")&&output.endsWith("%")!==(unit==="%"))||
            ((op==="sum"||op==="difference")&&norm(unit)!==norm(first.unit))||
            (op==="percentage"&&(unit!=="%"||!output.endsWith("%")))||
            (op==="ratio"&&(norm(unit)!=="ratio"||output.endsWith("%"))))
            fail("deterministic","incompatible-units","Declared input/output units incompatible with operation.");
          if(new Set(a.map(x=>key([x.block,x.token,x.unit]))).size!==a.length &&
              new Set((e.inputs as Obj[]).map(x=>key([x.block,x.quote,x.token]))).size!==a.length)
            fail("contextual","duplicate-input-anchor","Multiple inputs reuse the same printed occurrence; independently justify before relying on result.");
          let result:Rational|null=first.value;
          if(op==="sum")for(const x of a.slice(1))result=add(result,x.value);
          if(op==="difference")result=sub(first.value,a[1]!.value);
          if(op==="ratio"||op==="percentage"){
            result=division(first.value,a[1]!.value);
            if(result&&op==="percentage")result={n:100n*result.n,d:result.d,quantum:null};
          }
          if(!result||!displayed(result,parsed,op))
            fail("deterministic","arithmetic-mismatch","Output does not equal the permitted calculation at supported precision (or denominator is zero).");
          if(f[0]==="figures"&&f[2]===2){
            const work=r[7];
            if(!Array.isArray(work)||work[0]!==op||!equal(work[1],a.map(x=>[x.block,x.token]))||!a.some(x=>x.block===r[1]))
              fail("deterministic","worked-out-mismatch","Derived figure's structured operation/inputs and source block differ from ledger.");
          }
          if(f[0]==="figures"&&f[2]===3&&r[7]!=null){
            const work=r[7];
            if(!Array.isArray(work)||work[0]!==op||!equal(work[1],a.map(x=>[x.block,x.token])))
              fail("deterministic","worked-out-mismatch","Recomputed field conflicts with structured derivation.");
          }
        }
      }
    }else fail("deterministic","invalid-kind","Kind must distinguish reported and derived.");
    checked.push({entry:index,field:f,sourceBlocks:[...new Set(blockIds)],status:flags.length===first?"literal_and_arithmetic_checks_passed_not_semantic_certification":"flagged"});
  });
  if(Array.isArray(audit.figures))audit.figures.forEach((r,i)=>{
    for(const slot of [2,3] as const){
      if(!Array.isArray(r)||slot===3&&r[slot]==null)continue;
      if(!coverage.has(key(["figures",i,slot])))flag(["figures",i],null,"deterministic","missing-figure-ledger","Figure slot "+slot+" lacks an exact ledger declaration.");
    }
  });
  // Uncovered prose tokens are diagnostics only. A ledger is not a source-wide completeness test.
  const uncoveredProse:{field:Field;token:string}[]=[];
  for(const collection of ["domains","claims"] as const){
    const rows=audit[collection];
    if(!Array.isArray(rows))continue;
    rows.forEach((r,i)=>{
      if(!Array.isArray(r))return;
      for(const s of collection==="domains"?[1]:[0,2]){
        if(typeof r[s]!=="string")continue;
        const f=[collection,i,s] as Field;
        const covered=entries.filter(e=>object(e)&&equal(e.field,f)).map(e=>(e as Obj).token);
        for(const match of (r[s] as string).matchAll(/[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+−-]?\d+)?%?/gu))
          if(!covered.includes(match[0]))uncoveredProse.push({field:f,token:match[0]});
      }
    });
  }
  return {source:packet.study,flags,checked,uncoveredProse,elapsedMs:performance.now()-started};
}
/** Apply exactly one model response (one attempt enforced by caller), atomically. Only existing
 * flagged figure rows or prose fields may change; other audit fields and ledger entries are untouched.
 */
export function applyTargetedRepair(audit:Audit, ledger:unknown, flags:readonly Flag[], patches:unknown){
  if(!Array.isArray(ledger)||!Array.isArray(patches))throw Error("Expected ledger and patch arrays");
  const allowed=new Set(flags.flatMap(f=>f.field?[key(f.field)]:[])), seen=new Set<string>();
  const next=structuredClone(audit), nextLedger=structuredClone(ledger);
  const applied:RepairField[]=[];
  for(const patch of patches){
    if(!object(patch)||Object.keys(patch).sort().join(",")!=="field,ledger,replacement")
      throw Error("Patch must contain field, ledger and replacement only");
    const field=parseRepairField(patch.field);
    if(!field||!allowed.has(key(field))||seen.has(key(field)))throw Error("Unflagged, duplicate or invalid repair target");
    seen.add(key(field));
    const original=row(next,field);
    if(!original||!Array.isArray(patch.ledger))throw Error("Absent target or invalid replacement ledger");
    if(field[0]==="figures"){
      if(!Array.isArray(patch.replacement)||patch.replacement.length!==original.length)
        throw Error("Figure row replacement must preserve row shape");
      (next.figures as unknown[])[field[1]]=structuredClone(patch.replacement);
    } else {
      if(typeof patch.replacement!=="string"||typeof original[field[2]]!=="string")
        throw Error("Prose field replacement must preserve string shape");
      original[field[2]]=patch.replacement;
    }
    const same=(entry:unknown)=>{
      if(!object(entry))return false;const f=parseField(entry.field);
      return f!==null&&equal(repairField(f),field);
    };
    if(!patch.ledger.every(same))throw Error("Replacement ledger escapes flagged field");
    const oldEntries=ledger.filter(same);
    if(patch.ledger.length<oldEntries.length)throw Error("Repair cannot erase an existing ledger declaration");
    const flaggedEntries=new Set(flags.flatMap(x=>x.entry!==null?[x.entry]:[]));
    // A repair to a multi-number prose field must not silently change an unflagged binding.
    for(const [i,entry] of ledger.entries())if(same(entry)&&!flaggedEntries.has(i)&&
      !patch.ledger.some(candidate=>equal(candidate,entry)))throw Error("Repair changed an unflagged ledger declaration");
    // Retain order and contents of every unflagged ledger entry; insert replacements at first old entry.
    const index=nextLedger.findIndex(same);
    for(let i=nextLedger.length-1;i>=0;i--)if(same(nextLedger[i]))nextLedger.splice(i,1);
    nextLedger.splice(index<0?nextLedger.length:index,0,...structuredClone(patch.ledger));
    applied.push(field);
  }
  return {audit:next,ledger:nextLedger,applied};
}
