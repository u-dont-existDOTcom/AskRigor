// Actual exported validator against already acquired exact source, NOT a fresh MCP receipt.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const [sourceDir,packetPath,auditPath,type,runtimeDist,output]=process.argv.slice(2);
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const data=p=>read(p).result.structuredContent;
const first=data(join(sourceDir,'acquire.json')),packet=read(packetPath),audit=read(auditPath);
check(first.status==='full_text_available','Original source not full text');
const chunks=[first,...readdirSync(sourceDir).filter(n=>/^continue\d+\.json$/.test(n))
.sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0])).map(n=>data(join(sourceDir,n)))];
const cov=chunks.at(-1).coverage_receipt,source=first.source;
check(cov.exhausted&&cov.source_segments_retrieved_cumulative===cov.source_segment_count,'Original source not exhausted');
check(cov.source_content_sha256===source.content_sha256&&packet.study.content_sha256===source.content_sha256&&packet.study.primary_identifier===source.primary_identifier,'Original source identity mismatch');
const raw=chunks.flatMap(c=>c.blocks);check(raw.length===cov.source_segment_count,'Original segment count mismatch');
const groups=new Map();
for(const b of raw){const prev=groups.get(b.block_id)||[];prev.push(b);groups.set(b.block_id,prev)}
const blocks=[...groups.values()].map(parts=>{
 parts.sort((a,b)=>a.segment_number-b.segment_number);const p=parts[0],text=parts.map(x=>x.text).join(''),hash=sha(text);
 check(parts.every((x,i)=>x.segment_number===i+1&&x.segment_count===parts.length&&x.source_block_text_sha256===hash&&x.block_id===p.block_id&&x.kind===p.kind&&JSON.stringify(x.section_path)===JSON.stringify(p.section_path)&&x.page_number===p.page_number),'Original segment sequence/hash/metadata mismatch');
 return {block_id:p.block_id,kind:p.kind,section_path:p.section_path,...(p.page_number!==undefined?{page_number:p.page_number}:{}),text,text_sha256:hash};
});
check(blocks.length===cov.source_block_count&&JSON.stringify(blocks.map(b=>({id:b.block_id,text:b.text})))===JSON.stringify(packet.sources),'Frozen exact block list differs');
const section_paths=[...new Map(blocks.map(b=>[JSON.stringify(b.section_path),b.section_path])).values()];
// Actual source route emits this exact boundary iff pdf_body_review=true.
const pdfBody=source.format==='pdf_text'&&first.access_boundary?.startsWith('The verified PDF uses an unconventional section layout.');
const index={source,blocks,section_paths,...(pdfBody?{pdf_body_review:true}:{})};
const module=await import(pathToFileURL(join(runtimeDist,'actions',type==='study'?'study-method-audit.js':'review-method-audit.js')).href);
const validate=type==='study'?module.validateStudyMethodAudit:module.validateReviewMethodAudit;
const start=performance.now();let result;
try{
 const receipt=validate(index,audit);
 result={status:'exported_validator_accepted_frozen_context_NOT_fresh_MCP_receipt',elapsed_ms:performance.now()-start,source_content_sha256:source.content_sha256,source_block_count:blocks.length,exact_frozen_block_match:true,audit_status:receipt.audit_status,reported_figures_check:receipt.reported_figures_check,receipt};
}catch(e){
 result={status:'exported_validator_rejected_frozen_context_NOT_fresh_MCP_receipt',elapsed_ms:performance.now()-start,source_content_sha256:source.content_sha256,source_block_count:blocks.length,exact_frozen_block_match:true,error_name:e.name,error_detail:String(e).slice(0,5000)};process.exitCode=1;
}
writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({status:result.status,elapsed_ms:result.elapsed_ms,source_block_count:result.source_block_count}));
