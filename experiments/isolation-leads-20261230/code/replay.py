#!/usr/bin/env python3
"""Freeze deterministic identical public-source excerpts, deliver in source order, verify capture and timed replay.
Replay is NOT a live AskRigor session or a finalizer call. No test key or answer used in freeze.
"""
import argparse,hashlib,json,pathlib,time,collections
import retention as r
import selective as s
P=pathlib.Path
TOTAL=100000
UNIT_CAP=24000
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rd(p):return json.loads(p.read_text())
def dump(p,x):r.dump(p,x)
def excerpts(text,cap):
    if len(text)<=cap: return text
    # Four equally spread exact windows, not model-chosen; preserve middle tables as well as start/end.
    size=cap//4-50
    starts=[round(i*(len(text)-size)/3) for i in range(4)]
    return "\n[... omitted between deterministic excerpts ...]\n".join(text[i:i+size] for i in starts)
def freeze(live,corpus):
    live=P(live);corpus=P(corpus);corpus.mkdir(mode=0o700,parents=True,exist_ok=False)
    units=collections.OrderedDict()
    for t in r.trace(live):
        if t['kind']!='read':continue
        packet=r.exact(live,t);result=packet['result'];sc=result.get('structuredContent',{})
        if isinstance(sc,str):
            try:sc=json.loads(sc)
            except ValueError:sc={}
        sc=sc or {}
        # Only direct source blocks or external actual open/click calls. Exclude failed access, search, audit and metadata.
        is_block=isinstance(sc.get('blocks'),list) and any(isinstance(b,dict) and b.get('text') for b in sc['blocks'])
        is_external=t['unit'].startswith('external:') and bool(set(packet['args'])&{'open','click','find','screenshot'})
        if not (is_block or is_external):continue
        txt="\n\n".join(r.direct_strings(packet)).strip()
        if not txt:continue
        # Remove exact repetitions from overlapping results, not text fragments within a packet.
        unit=t['unit'].removeprefix('external:')
        d=units.setdefault(unit,[])
        if any(txt==x['text'] for x in d):continue
        d.append({'file':t['file'],'sha256':t['sha256'],'text':txt})
    assert units,'no direct evidence from trace'
    cap=min(UNIT_CAP,TOTAL//len(units))
    manifest=[]
    for i,(unit,ps) in enumerate(units.items(),1):
        cap_piece=max(100,cap//len(ps))
        texts=[{'text':excerpts(p['text'],cap_piece),'origin':p['file']} for p in ps]
        f=corpus/f'{i:02d}.json'
        # Store normalized direct source blocks; note text windows are exact substrings separated by explicit markers.
        dump(f,{'args':{},'result':{'structuredContent':{'blocks':texts}},'unit':unit})
        manifest.append({'unit':unit,'file':f.name,'sha256':sha(f),'origins':[{'file':p['file'],'sha256':p['sha256'],'chars':len(p['text'])} for p in ps],'chars_available':sum(len(p['text']) for p in ps),'chars_delivered':sum(len(t['text']) for t in texts)})
    dump(corpus/'manifest.json',{'method':'direct-read traced block or external open/click/find/screenshot, merge same exact source ID by first appearance, dedup exact packet text, per-source equal cap, 4 deterministic contiguous windows per oversized packet','total_cap':TOTAL,'unit_cap':UNIT_CAP,'packets':manifest})
    return {'packets':len(manifest),'chars':sum(x['chars_delivered'] for x in manifest)}
def start(corpus,arm):
    arm=P(arm);arm.mkdir(mode=0o700,parents=True,exist_ok=False);assert not (arm/'start.json').exists()
    dump(arm/'start.json',{'start_ns':time.monotonic_ns(),'manifest_sha256':sha(P(corpus)/'manifest.json')})
def next_packet(corpus,arm):
    corpus=P(corpus);arm=P(arm);st=rd(arm/'start.json');assert st['manifest_sha256']==sha(corpus/'manifest.json')
    seq=rd(corpus/'manifest.json')['packets'];ts=r.trace(arm) if (arm/'trace.jsonl').exists() else []
    assert len(ts)<len(seq),'no more packets';p=seq[len(ts)];src=corpus/p['file'];assert sha(src)==p['sha256']
    before=time.monotonic_ns();dst=arm/p['file'];assert not dst.exists();dst.write_bytes(src.read_bytes());dst.chmod(0o600)
    after=time.monotonic_ns();t={'file':p['file'],'unit':p['unit'],'kind':'read','phase':'replay','start_ns':before,'end_ns':after,'sha256':sha(dst)}
    with (arm/'trace.jsonl').open('a') as f:f.write(json.dumps(t)+'\n')
    (arm/'trace.jsonl').chmod(0o600)
    print(f"PACKET {len(ts)+1}/{len(seq)} SOURCE {p['unit']} FILE {p['file']}")
    for b in rd(dst)['result']['structuredContent']['blocks']:print(f"ORIGIN {b['origin']}\n{b['text']}\n")
def finish(corpus,arm,mode):
    corpus=P(corpus);arm=P(arm);assert mode in ('ordinary','retention')
    end=time.monotonic_ns();st=rd(arm/'start.json');assert st['manifest_sha256']==sha(corpus/'manifest.json')
    seq=rd(corpus/'manifest.json')['packets'];ts=r.trace(arm)
    assert len(seq)==len(ts) and all((p['unit'],p['file'],p['sha256'])==(t['unit'],t['file'],t['sha256']) and sha(arm/p['file'])==p['sha256'] for p,t in zip(seq,ts))
    assert all(st['start_ns']<=t['start_ns']<=t['end_ns']<=end for t in ts)
    assert all(a['end_ns']<=b['start_ns'] for a,b in zip(ts,ts[1:]))
    a=arm/'answer.md';assert a.stat().st_size>100
    records=0
    if mode=='retention':
        bs=r.events(arm);prior=[];rnd=rd(arm/'render.json')
        for b in bs:
            assert b['captured_ns']<=rnd['render_ns']<=end and all(z['captured_ns']<=b['captured_ns'] for z in prior)
            assert ' Selected: ' in b['note']
            for f in b['findings']:assert any(f"{f['id']}: {t} — " in b['note'] for t in s.TRIGGERS)
            r.validate_batch(arm,ts,prior,{k:v for k,v in b.items() if k!='captured_ns'},b['captured_ns']);prior.append(b)
        assert all(sum(len(b['findings']) for b in bs if b['unit']==u)<=s.CAP for u in {b['unit'] for b in bs})
        records=sum(len(b['findings']) for b in bs);assert records==rnd['record_count'] and sha(arm/'retained-notes.md')==rnd['notes_sha256']
        if records:assert (arm/'retained-notes.md').read_text()==r.format_notes(bs)
        else:assert rnd['zero_exposure']
        assert ts[-1]['end_ns']<=rnd['render_ns']<=end
    else:
        assert not (arm/'findings.jsonl').exists() and not (arm/'retained-notes.md').exists()
    result={'status':'replay_draft_saved','mode':mode,'start_ns':st['start_ns'],'end_ns':end,'elapsed_s':(end-st['start_ns'])/1e9,'manifest_sha256':st['manifest_sha256'],'answer_sha256':sha(a),'packet_hashes':[t['sha256'] for t in ts],'source_units':len(seq),'retained_records':records}
    dump(arm/'summary.json',result);return result
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['freeze','start','next','finish']);p.add_argument('src',type=P);p.add_argument('dst',type=P);p.add_argument('mode',nargs='?');a=p.parse_args()
    if a.action=='next':next_packet(a.src,a.dst)
    elif a.action=='start':start(a.src,a.dst)
    else:print(json.dumps(freeze(a.src,a.dst) if a.action=='freeze' else finish(a.src,a.dst,a.mode)))
