import {readFileSync,writeFileSync} from 'node:fs';
import {assess,apply} from './materiality-gate.mts';
const [mode,source,destination]=process.argv.slice(2);
if(!source||!destination||!['assess','apply'].includes(mode||''))throw Error('usage: node materiality-cli.mts assess|apply INPUT_JSON OUTPUT_JSON');
const d=JSON.parse(readFileSync(source,'utf8'));
const result=mode==='assess'?assess(d):apply(d.input,d.patches);
writeFileSync(destination,JSON.stringify(result,null,2)+'\n',{mode:0o600});
