#!/usr/bin/env python3
"""Freeze anonymous paired answer packet using exact archived draft and candidate bytes."""
import argparse,json,hashlib,random,shutil,os
from pathlib import Path
from numeric_anchor import sha

def main(root):
 root=Path(root)
 manifest=json.loads((root/'corpus/manifest.json').read_text())
 p=root/'blind';p.mkdir(exist_ok=True,mode=0o700);sealed=root/'sealed';sealed.mkdir(exist_ok=True,mode=0o700)
 rng=random.SystemRandom()
 for c in manifest['cases']:
  case=c['case'];b=root/'corpus/cases'/case;d=root/'checks'/case;out=p/case
  if not (d/'summary.json').is_file() or (sealed/f'{case}.json').is_file():continue
  out.mkdir(exist_ok=True,mode=0o700)
  summary=json.loads((d/'summary.json').read_text());base=(d/'baseline.md').read_bytes();cand=(d/'candidate.md').read_bytes()
  assert sha(base)==summary['baseline_sha256']==c['baseline_draft_sha256']==sha((b/'passing-draft.md').read_bytes())
  assert sha(cand)==summary['candidate_sha256']
  assert not (sealed/f'{case}.json').exists()
  labels=['U','V'];rng.shuffle(labels);bl,cl=labels
  for label,by in [(bl,base),(cl,cand)]:
   (out/f'{label}.md').write_bytes(by);(out/f'{label}.md').chmod(0o600)
  key=root/'corpus/private'/case/'key.md'; assert key.is_file();shutil.copyfile(key,out/'key.md');(out/'key.md').chmod(0o600)
  ksha=sha((out/'key.md').read_bytes())
  mapping={'case':case,'baseline_label':bl,'candidate_label':cl,'U_sha256':sha((out/'U.md').read_bytes()),'V_sha256':sha((out/'V.md').read_bytes()),'key_sha256':ksha}
  (sealed/f'{case}.json').write_text(json.dumps(mapping,indent=2)+'\n');(sealed/f'{case}.json').chmod(0o600)
  (out/'hashes.json').write_text(json.dumps({k:v for k,v in mapping.items() if k not in ('baseline_label','candidate_label')},indent=2)+'\n');(out/'hashes.json').chmod(0o600)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=Path);main(p.parse_args().root)
