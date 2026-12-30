#!/usr/bin/env python3
"""Freeze source-only excerpts from archived baseline call results, without key or answer reads."""
import argparse, hashlib, json, re
from pathlib import Path

sha=lambda b: hashlib.sha256(b).hexdigest()
CITE=re.compile(r'(?m)^<Cite ref=.*$')
DIRECT=re.compile(r'\bSource: (?:open|find|click)\(')
URL=re.compile(r'\((https?://[^\n]+)\)\s*$')

def extract(directory):
    groups={}; seen=set()
    def add(source,title,entry):
        identity=(source,sha(entry['text'].encode()))
        if identity in seen:return
        seen.add(identity)
        groups.setdefault(source,{'source':source,'title':title,'excerpts':[]})['excerpts'].append(entry)
    for p in sorted(directory.glob('[0-9][0-9]-*.json')):
        # Do not open finalizer, audit or draft artifacts; only public reading/acquisition files.
        if any(k in p.name.lower() for k in ('protocol','hrp','final','audit','plan','register','inspect','draft','answer','metrics')):continue
        x=json.loads(p.read_text()); name=x.get('tool',x.get('name','')); v=x.get('result',{}); s=v.get('structuredContent') or {}
        if name.endswith(('acquire_open_full_text','continue_open_full_text')) or (s.get('source') and 'blocks' in s):
            src=s.get('source') or {}; url=src.get('canonical_url'); title=src.get('title','')
            if not url: continue
            for b in s.get('blocks',[]):
                txt=b.get('text','')
                if not txt:continue
                add(url,title,{'packet':p.name,'kind':'admitted_source_block','block_id':b.get('block_id'),'segment_number':b.get('segment_number'),'section_path':b.get('section_path'),'text':txt})
        elif name.endswith('chat_search_web_run') or any(k in x.get('args',{}) for k in ('open','find','click')):
            a=x.get('args',{})
            if not any(k in a for k in ('open','find','click')):continue
            for c in v.get('content',[]):
                if c.get('type')!='text':continue
                txt=c.get('text',''); ms=list(CITE.finditer(txt))
                # Each citation header is immediately preceded by title+URL on a line. Split this way so search snippets are excluded.
                starts=[txt.rfind('\n',0,max(0,m.start()-1))+1 for m in ms]
                for i,m in enumerate(ms):
                    if not DIRECT.search(m.group()):continue
                    hdr=txt[starts[i]:m.start()].strip(); match=URL.search(hdr)
                    if not match or hdr.startswith('Internal Error') or 'reCAPTCHA' in hdr or 'Checking your browser' in hdr:continue
                    url=match.group(1); title=hdr[:match.start()].strip()
                    end=starts[i+1] if i+1<len(starts) else len(txt)
                    excerpt=txt[m.end():end].strip()
                    if len(excerpt)<100 or re.match(r'^(?:URL |Failed |Internal Error)',excerpt):continue
                    add(url,title,{'packet':p.name,'kind':'direct_web_excerpt','locator':m.group(),'text':excerpt})
        elif isinstance(x.get('args',{}).get('urls'),list) and ('maxCharacters' in x['args'] or 'offset' in x['args']):
            for c in v.get('content',[]):
                if c.get('type')!='text':continue
                txt=c.get('text',''); matches=list(re.finditer(r'(?m)^URL: (https?://[^\n]+)$',txt))
                starts=[txt.rfind('\n',0,max(0,m.start()-1))+1 for m in matches]
                for i,m in enumerate(matches):
                    url=m.group(1); title=txt[starts[i]:m.start()].strip().lstrip('# ')
                    end=starts[i+1] if i+1<len(matches) else len(txt)
                    text=txt[m.end():end].strip()
                    if len(text)>=100:add(url,title,{'packet':p.name,'kind':'direct_exa_excerpt','text':text})
    return list(groups.values())

def mechanically_excerpt(group, cap=16000):
    """Match a fixed-size corpus, mechanically distributed without inspecting findings."""
    records=group['excerpts']; total=sum(len(e['text']) for e in records)
    if total<=cap:return group
    # Eight equal-width windows at evenly spaced positions in the read text. Each is
    # intersected with its original block/excerpt, preserving the exact characters and locator.
    width=cap//8
    starts=[round((total-width)*i/7) for i in range(8)]
    out=[]; offset=0
    for e in records:
        t=e['text']; end=offset+len(t)
        for start in starts:
            a=max(start,offset); z=min(start+width,end)
            if a<z:
                out.append({**e,'text':t[a-offset:z-offset],'original_character_range':[a-offset,z-offset],'original_character_count':len(t)})
        offset=end
    return {**group,'original_characters':total,'excerpts':out}

def freeze(inp,out):
    if out.exists(): raise FileExistsError(f'already frozen: {out}')
    groups=[mechanically_excerpt(g) for g in extract(inp)]; out.mkdir(parents=True)
    records=[]
    for i,g in enumerate(groups,1):
        data=(json.dumps(g,ensure_ascii=False,indent=2)+'\n').encode(); file=f'{i:02d}.json'; (out/file).write_bytes(data)
        records.append({'name':file,'sha256':sha(data),'bytes':len(data),'excerpts':len(g['excerpts']),'characters':sum(len(e['text']) for e in g['excerpts'])})
    manifest={'method':'source-only direct packets, grouped in first-source-seen order, within-source read order; exact text; duplicate exact text removed; per source URL <=16000 characters, 8 evenly spaced windows if capped, original character offsets recorded; search-only results, instructions, method audits, finalizers and answers excluded','packets':records,'source_count':len(records),'characters':sum(r['characters'] for r in records)}
    raw=(json.dumps(manifest,indent=2)+'\n').encode(); (out/'manifest.json').write_bytes(raw); (out/'manifest.sha256').write_text(sha(raw)+'\n'); return manifest

def verify(out):
    raw=(out/'manifest.json').read_bytes(); assert sha(raw)==(out/'manifest.sha256').read_text().strip()
    m=json.loads(raw); expected={'manifest.json','manifest.sha256'}|{r['name'] for r in m['packets']}; assert {p.name for p in out.iterdir()}==expected
    for r in m['packets']:
        data=(out/r['name']).read_bytes(); assert sha(data)==r['sha256'] and len(data)==r['bytes']
    return m

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('baseline',type=Path); p.add_argument('output',type=Path); p.add_argument('--verify',action='store_true'); a=p.parse_args()
    print(json.dumps(verify(a.output) if a.verify else freeze(a.baseline,a.output),indent=2))
