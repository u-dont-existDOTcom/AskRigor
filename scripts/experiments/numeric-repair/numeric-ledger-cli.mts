import {readFileSync,writeFileSync} from "node:fs";
import {verifyNumericLedger,applyTargetedRepair} from "./numeric-ledger.mts";
const [mode,input,output]=process.argv.slice(2);
if(!input||!output||!["verify","repair"].includes(mode||""))throw Error("usage: numeric-ledger-cli.mts verify|repair INPUT_JSON OUTPUT_JSON");
const x=JSON.parse(readFileSync(input,"utf8"));
const result=mode==="verify"?verifyNumericLedger(x.audit,x.ledger,x.packet):
 applyTargetedRepair(x.audit,x.ledger,x.flags,x.patches);
writeFileSync(output,JSON.stringify(result,null,2)+"\n",{mode:0o600});
