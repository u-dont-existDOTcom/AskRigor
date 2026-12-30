#!/usr/bin/env python3
import json,pathlib,secrets,hashlib,argparse
P=pathlib.Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def seal(root,c):
    root=P(root);out=root/'blind'/c;out.mkdir(mode=0o700,exist_ok=False);pairs={
      'live_ordinary':root/'live'/c/'ordinary'/'passing-draft.md',
      'live_targeted':root/'live'/c/'targeted'/'passing-draft.md',
      'replay_ordinary':root/'replay'/c/'ordinary'/'answer.md',
      'replay_retention':root/'replay'/c/'retention'/'answer.md'}
    arms=list(pairs);secrets.SystemRandom().shuffle(arms);mapping={};hashes={}
    for label,arm in zip('ABCD',arms):
      p=out/(label+'.md');p.write_bytes(pairs[arm].read_bytes());p.chmod(0o600);mapping[label]=arm;hashes[label]=sha(p)
    for p,x in ((out/'HASHES.json',hashes),(root/'blind'/f'{c}-private-map.json',mapping)):
      p.write_text(json.dumps(x,indent=2)+'\n');p.chmod(0o600)
    return hashes
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('root',type=P);p.add_argument('case');a=p.parse_args();print(json.dumps(seal(a.root,a.case)))
