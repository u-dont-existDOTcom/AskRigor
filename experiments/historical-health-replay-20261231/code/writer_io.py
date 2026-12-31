"""Start/read or finish a single assigned writer; never retrieve evidence."""
import argparse, json, hashlib
from pathlib import Path
from datetime import datetime, timezone
ROOT=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def now():return datetime.now(timezone.utc).isoformat()
p=argparse.ArgumentParser();p.add_argument('op',choices=['read','finish']);p.add_argument('case',choices=['C1','C2','C3']);p.add_argument('arm',choices=['ordinary','first_use']);a=p.parse_args()
c=ROOT/a.case;d=c/a.arm
q=c/'question.txt';packet=c/'packet.txt';common=ROOT/'common.txt';extra=ROOT/'first-use.txt'
if a.op=='read':
    d.mkdir(exist_ok=False)
    state={'started_utc':now(),'packet_sha256':sha(packet),'question_sha256':sha(q),'common_sha256':sha(common),'supplement_sha256':sha(extra) if a.arm=='first_use' else None,'model':'gpt-6.2-sol','reasoning_effort':'high','external_retrieval_calls':0}
    (d/'start.json').write_text(json.dumps(state,indent=2)+'\n')
    print(common.read_text())
    if a.arm=='first_use':print(extra.read_text())
    print('QUESTION:\n'+q.read_text()+'\nEVIDENCE:\n'+packet.read_text())
else:
    state=json.loads((d/'start.json').read_text());f=d/'answer.md';end=now()
    state.update(finished_utc=end,elapsed_seconds=(datetime.fromisoformat(end)-datetime.fromisoformat(state['started_utc'])).total_seconds(),answer_sha256=sha(f),word_count=len(f.read_text().split()))
    assert not (d/'receipt.json').exists()
    (d/'receipt.json').write_text(json.dumps(state,indent=2)+'\n'); print(json.dumps(state,indent=2))
