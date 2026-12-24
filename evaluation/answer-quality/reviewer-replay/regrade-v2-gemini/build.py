"""Blind Gemini re-grade of draft 655's 178 replay replies: the pilot grader's instructions and the frozen rubric v2
(sha256 2ff4cd92...), the masked packets B001-B178 from regrade-v2/packets.jsonl (sha256 b8e6fc9f...), grouped by case
in ID order, 12 answers per call. Gemini sees no arm, model, pass or earlier grade."""
import hashlib, json, os, sys
D = '<work>/regrade-655-gemini'
R = '<work>/answer-quality-655/evaluation/answer-quality/reviewer-replay'
PILOT = '~/claude-work/owner-pages/askrigor/runs/20261209-655-gpt-pilot/gemini/grade-stroke.prompt.txt'
sha = lambda b: hashlib.sha256(b).hexdigest()
rub = open(f'{R}/rubric-v2.md', 'rb').read(); assert sha(rub).startswith('2ff4cd92684a3f69'), sha(rub)
pk = open(f'{R}/regrade-v2/packets.jsonl', 'rb').read(); assert sha(pk).startswith('b8e6fc9f373757657b'), sha(pk)
head = open(PILOT, encoding='utf-8').read().split('=== THE GRADING KEY ===')[0].replace('"id":"P.."', '"id":"B.."')
assert '"id":"B.."' in head
packets = [json.loads(l) for l in pk.decode().splitlines()]
names = {'stroke': 'stroke', 'ev-emissions': 'ev', 'paper-screen': 'paper'}
manifest = []
for case in ('stroke', 'ev-emissions', 'paper-screen'):
    items = sorted((p for p in packets if p['case'] == case), key=lambda p: p['id'])
    for n in range(0, len(items), 12):
        batch = items[n:n + 12]
        body = head + '=== THE GRADING KEY ===\n' + rub.decode() + f'\n=== THE ANSWERS TO GRADE (case: {case}) ===\n'
        for p in batch:
            body += f"\n--- Answer {p['id']} ---\nQuestion: {p['question']}\n\nAnswer:\n{p['answer']}\n"
        f = f"grade-{names[case]}-{n // 12 + 1:02d}.prompt.txt"
        open(f'{D}/prompts/{f}', 'w', encoding='utf-8').write(body)
        manifest.append(dict(case=case, file=f, ids=[p['id'] for p in batch], bytes=len(body.encode()),
                             sha256=sha(body.encode())))
json.dump(manifest, open(f'{D}/prompts/manifest.json', 'w'), indent=1)
print(len(manifest), 'packets', sum(len(m['ids']) for m in manifest), 'answers', max(m['bytes'] for m in manifest), 'max bytes')
