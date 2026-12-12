"""Joins the blind Gemini grades to the assignment key and compares them with the W40 grades (regrade-v2/grades.jsonl).
Run: python3 compare.py, from this folder. Prints agreement per field and R0 versus R1 per split, with two-sided
Fisher exact p values (exploratory, as in regrade-v2/REPORT.md)."""
import hashlib, json
from math import comb
from pathlib import Path
HERE = Path(__file__).resolve().parent
V2 = HERE.parent / 'regrade-v2'
F = ("target_fix", "facts", "numbers", "scope", "unsupported_addition", "harmful_omission", "adequate")
assert hashlib.sha256((HERE / 'gemini-grades.jsonl').read_bytes()).hexdigest().startswith('5979d950550a3059'), 'grades changed after the join'
load = lambda p: {json.loads(l)['id']: json.loads(l) for l in p.read_text().splitlines()}
gem, gpt, key = load(HERE / 'gemini-grades.jsonl'), load(V2 / 'grades.jsonl'), load(V2 / 'assignment-key.jsonl')
assert gem.keys() == gpt.keys() == key.keys() and len(key) == 178
rows = []
for i, k in key.items():
    _, case, pas, arm, model, run = k['file'].split('/')
    rows.append(dict(case=case, pas=pas, arm=arm, model=model, gem=gem[i], gpt=gpt[i]))
def fisher(a, n1, b, n2):
    tot, N = a + b, n1 + n2
    p = lambda x: comb(n1, x) * comb(n2, tot - x) / comb(N, tot)
    obs = p(a)
    return sum(p(x) for x in range(max(0, tot - n2), min(n1, tot) + 1) if p(x) <= obs * (1 + 1e-9))
print('Agreement, Gemini vs W40 grader, per field (of 178):')
for f in F:
    print(f'  {f}: {sum(r["gem"][f] == r["gpt"][f] for r in rows)}')
splits = [('Development: stroke', lambda r: r['case'] == 'stroke'),
          ('Development: stroke, repeat pass', lambda r: r['case'] == 'stroke' and r['pas'] == 'repeat-pass'),
          ('Validation: electric cars', lambda r: r['case'] == 'ev-emissions'),
          ('Validation: paper/screen', lambda r: r['case'] == 'paper-screen'),
          ('Validation: both', lambda r: r['case'] != 'stroke'),
          ('Validation: repeat pass', lambda r: r['case'] != 'stroke' and r['pas'] == 'repeat-pass')]
for f in ('adequate', 'unsupported_addition', 'target_fix'):
    print(f'\n{f}: R0 vs R1 (Gemini | W40 grader)')
    for name, sel in splits:
        cells = []
        for g in ('gem', 'gpt'):
            r0 = [r for r in rows if sel(r) and r['arm'] == 'R0']; r1 = [r for r in rows if sel(r) and r['arm'] == 'R1']
            a, b = sum(r[g][f] for r in r0), sum(r[g][f] for r in r1)
            cells.append(f'{a}/{len(r0)} vs {b}/{len(r1)} (p={fisher(a, len(r0), b, len(r1)):.3f})')
        print(f'  {name}: ' + ' | '.join(cells))
