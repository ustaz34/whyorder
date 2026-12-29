#!/usr/bin/env node
'use strict';
const fs = require('fs'), { analyze, describe } = require('../whyorder.js');
const args = process.argv.slice(2), json = args.includes('--json'), tr = args.includes('--tr'), file = args.find(a => !a.startsWith('--')) || (process.stdin.isTTY ? null : '-');
if (!file || args.includes('--help')) { console.log('usage: whyorder list.csv [--json] [--tr]     (or pipe the table in)'); process.exit(file ? 0 : 2); }
main().catch(e => { console.error('whyorder: ' + e.message); process.exit(2); });
async function main() {
let text = '';
if (file === '-') { process.stdin.setEncoding('utf8'); for await (const part of process.stdin) text += part; }
else text = fs.readFileSync(file, 'utf8');
const lang = tr ? 'tr' : 'en', r = analyze(text, { lang }), say = (e, t) => console.log(tr ? t : e);
const name = i => { const c = r.columns.find(c => c.type === 'text') || r.columns[0]; return c.cells[i]; };
const moved = r.verdict === 'none' ? [] : r.rows.filter(x => !x.kept);
if (json) {
  console.log(JSON.stringify({ verdict: r.verdict, rule: r.verdict === 'none' ? null : describe(r.best, lang), chance: r.verdict === 'none' ? null : 2 ** -r.gain, alternatives: r.alternatives.map(a => describe(a, lang)), equivalent: r.verdict === 'none' ? [] : r.best.same.map(a => describe(a, lang)), misplaced: moved.map(x => ({ row: x.index + 1, name: name(x.index), shift: x.shift, certain: x.state === 'out' })), cause: r.cause }, null, 2));
} else if (r.verdict === 'none') say('No rule found that beats coincidence.', 'Rastlantıdan ayırt edilebilen bir kural bulunamadı.');
else {
  say('Rule:  ' + describe(r.best, lang), 'Kural: ' + describe(r.best, lang));
  for (const a of r.best.same) say('       same order: ' + describe(a, lang), '       aynı sıra: ' + describe(a, lang));
  for (const a of r.alternatives) say('       also plausible: ' + describe(a, lang), '       bu da olabilir: ' + describe(a, lang));
  say(`Odds of such a match in a random order: at most 1 in 2^${Math.floor(r.gain)}`, `Rastgele bir sırada böyle bir uyumun olasılığı: en çok 1 / 2^${Math.floor(r.gain)}`);
  for (const x of moved) { const d = Math.abs(x.shift), up = x.shift > 0; say(`  row ${x.index + 1}  ${name(x.index)}: ${d} too ${up ? 'high' : 'low'}${x.state === 'maybe' ? ' (or a neighbour moved)' : ''}`, `  ${x.index + 1}. satır  ${name(x.index)}: ${d} sıra ${up ? 'yukarıda' : 'aşağıda'}${x.state === 'maybe' ? ' (ya da komşusu kaymış)' : ''}`); }
  if (r.cause) say(`  ${r.cause.hit} of ${r.cause.of} have ${r.cause.column} = ${r.cause.value}`, `  ${r.cause.of} satırın ${r.cause.hit} tanesinde ${r.cause.column} = ${r.cause.value}`);
}
}
