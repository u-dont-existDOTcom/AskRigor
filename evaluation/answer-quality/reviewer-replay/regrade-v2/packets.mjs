// From any directory: node packets.mjs. No model calls. Neither v1 judgments nor judge IDs enter packets.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { finalTextOf } from '../harness/structure.mjs';
import { CASES } from '../harness/cases.mjs';

const here = import.meta.dirname;
const root = path.dirname(here);
const hash = value => createHash('sha256').update(value).digest('hex');
const seed = 'W40-blind-draw-2026-12-09-v2';
const files = fs.readdirSync(path.join(root, 'raw'), { recursive: true })
  .filter(name => /run-\d+\.json$/.test(name))
  .map(name => 'raw/' + name.split(path.sep).join('/'))
  .sort((a, b) => Buffer.compare(Buffer.from(hash(seed + '\n' + a), 'hex'), Buffer.from(hash(seed + '\n' + b), 'hex')));
assert.equal(files.length, 178);
const packets = [], key = [];
for (const [i, file] of files.entries()) {
  const raw = fs.readFileSync(path.join(root, file));
  const run = JSON.parse(raw), answer = finalTextOf(run);
  assert.ok(answer && !/\b(?:R[01]|claude-(opus|sonnet)-5-5)\b/i.test(answer));
  const id = 'B' + String(i + 1).padStart(3, '0');
  packets.push({ id, case: run.case, question: CASES[run.case].prompt, answer });
  key.push({ id, file, raw_sha256: hash(raw), answer_sha256: hash(answer) });
}
for (const [name, records] of [['packets', packets], ['assignment-key', key]]) {
  fs.writeFileSync(path.join(here, name + '.jsonl'), records.map(row => JSON.stringify(row)).join('\n') + '\n');
}
