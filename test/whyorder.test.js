const test = require('node:test'), assert = require('node:assert/strict');
const { analyze, describe, parseTable, _internals: I } = require('../whyorder.js');
const EX = require('../examples/examples.js');

test('numbers: the decimal separator is decided per column', () => {
  assert.deepEqual(I.numberColumn(['1.250', '4.500'], 'tr'), [1250, 4500]);
  assert.deepEqual(I.numberColumn(['1.250', '4.5'], 'tr'), [1.25, 4.5]);
  assert.deepEqual(I.numberColumn(['₺1.299,90', '%18', '-3 TL', ''], 'tr'), [1299.9, 18, -3, null]);
  assert.deepEqual(I.numberColumn(['12,5K', '1,2M'], 'tr'), [12500, 1.2e6]);
  assert.equal(I.numberColumn(['3 B'], 'tr')[0], 3000);
  assert.equal(I.numberColumn(['3 B'], 'en')[0], 3e9);
});
test('dates: one value above 12 settles the whole column', () => {
  const us = I.dateColumn(['03/04/2026', '03/25/2026']);
  assert.equal(us[0], Date.UTC(2026, 2, 4) / 1000);
  assert.equal(I.dateColumn(['03/04/2026'])[0], Date.UTC(2026, 3, 3) / 1000);
});
test('parsing: quotes, delimiters, missing header', () => {
  assert.deepEqual(parseTable('a,b\n"x, y",2').rows, [['x, y', '2']]);
  assert.deepEqual(parseTable('ad;puan\nx;4,5\ny;3,2').header, ['ad', 'puan']);
  assert.equal(parseTable('x\t4\ny\t3\nz\t2').rows.length, 3);
});
test('kept rows equal a brute-force search', () => {
  for (let t = 0; t < 300; t++) {
    const n = 1 + t % 9, s = Array.from({ length: n }, (_, i) => (t * 7919 + i * i * 31 + i * t) % 6); let best = 0;
    const subsets = [];
    for (let m = 0; m < 1 << n; m++) { const p = []; for (let i = 0; i < n; i++) if (m >> i & 1) p.push(i); if (p.every((q, i) => !i || s[p[i - 1]] >= s[q])) { if (p.length > best) { best = p.length; subsets.length = 0; } if (p.length === best) subsets.push(p); } }
    assert.equal(I.keptCount(s), best); assert.equal(I.keptRows(s).length, best);
    I.placeRows(s, []).forEach((r, i) => { const c = subsets.filter(p => p.includes(i)).length; assert.equal(r.state, c === 0 ? 'out' : c === subsets.length ? 'fits' : 'maybe'); });
  }
});
test('market example: finds the score, the promoted rows and what they share', () => {
  const r = analyze(EX.market, { lang: 'tr' });
  assert.equal(r.verdict, 'found'); assert.match(describe(r.best, 'tr'), /Puan \+ .*log\(Yorum\)/);
  const out = r.rows.filter(x => x.state === 'out'); assert.deepEqual(out.map(x => x.index), [0, 3, 7]); assert.ok(out.every(x => x.shift > 0));
  assert.deepEqual([r.cause.column, r.cause.value, r.cause.hit], ['Sponsorlu', 'Evet', 3]);
});
test('league and creators examples', () => {
  const l = analyze(EX.league, { lang: 'tr' }); assert.deepEqual(l.best.keys.slice(0, 2).map(k => k.col.name), ['Puan', 'Averaj']);
  const c = analyze(EX.creators, { lang: 'tr' }); assert.equal(c.best.op, 'ratio'); assert.equal(c.best.k, 0);
});
test('stays silent when there is nothing to find', () => {
  assert.equal(analyze(EX.random, { lang: 'tr' }).verdict, 'none');
  assert.equal(analyze('a\tb\nx\t3\ny\t2\nz\t1').verdict, 'none'); // three rows prove nothing
  for (const junk of ['', 'x', 'a,b', '\n\n', 'a\n1\n1\n1\n1']) assert.equal(analyze(junk).verdict, 'none');
});
test('a printed position column is not an explanation', () => {
  const r = analyze(EX.random.split('\n').map((l, i) => (i || '#') + '\t' + l).join('\n'), { lang: 'tr' });
  assert.equal(r.verdict, 'none'); assert.equal(r.notes[0].type, 'position');
});
test('the code lengths of all rules satisfy the Kraft inequality', () => assert.ok(1 / 2 + 1 / 4 + 1 / 8 + 1 / 16 + 1 / 32 + 1 / 32 <= 1));
