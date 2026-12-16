#!/usr/bin/env node
// Сравнява сглобения сайт (режим --preview) с еталон (копие на частния линк), файл по файл.
//   node tools/compare.mjs <еталон> [сглобен=dist-preview]
// Изход: ИДЕНТИЧНИ / РАЗЛИКИ / ЛИПСВАТ / ИЗЛИШНИ и първата разлика за всеки файл.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [ref, built = 'dist-preview'] = process.argv.slice(2);
if (!ref) { console.error('Употреба: node tools/compare.mjs <еталон> [dist-preview]'); process.exit(2); }
const list = (d) => {
  const out = [];
  const walk = (p, rel) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(p, e.name), rel + e.name + '/'); else out.push(rel + e.name); } };
  walk(d, ''); return out.sort();
};
const IGNORE = new Set((process.env.COMPARE_IGNORE || '').split(',').filter(Boolean));
const a = list(ref).filter((f) => !IGNORE.has(f)), b = new Set(list(built));
const h = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
let same = 0; const diff = [], missing = [];
for (const f of a) {
  if (!b.has(f)) { missing.push(f); continue; }
  b.delete(f);
  const x = fs.readFileSync(path.join(ref, f)), y = fs.readFileSync(path.join(built, f));
  if (x.equals(y)) { same++; continue; }
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  const ctxA = x.subarray(Math.max(0, i - 60), i + 80).toString('utf8');
  const ctxB = y.subarray(Math.max(0, i - 60), i + 80).toString('utf8');
  diff.push({ f, i, ctxA, ctxB });
}
console.log(`ИДЕНТИЧНИ: ${same}/${a.length}`);
if (diff.length) { console.log(`РАЗЛИКИ: ${diff.length}`); for (const d of diff) console.log(`  ${d.f} @${d.i}\n    еталон:  ${JSON.stringify(d.ctxA)}\n    сглобен: ${JSON.stringify(d.ctxB)}`); }
if (missing.length) console.log(`ЛИПСВАТ: ${missing.length}\n  ` + missing.join('\n  '));
if (b.size) console.log(`ИЗЛИШНИ: ${b.size}\n  ` + [...b].join('\n  '));
process.exit(diff.length || missing.length ? 1 : 0);
