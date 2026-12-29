// How often is the hidden rule recovered, and how often is one invented? `npm run bench`
const { analyze } = require('../whyorder.js');
let seed = 7; const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const H = ['name', 'price', 'rating', 'reviews', 'stock'];
const row = () => ({ name: Array.from({ length: 6 }, () => String.fromCharCode(97 + R() * 26)).join(''), price: Math.round(50 + R() * 950), rating: Math.round((3 + 2 * R()) * 10) / 10, reviews: Math.round(Math.exp(R() * 8)), stock: R() < .7 ? 'yes' : 'no' });
const RULES = {
  'price low to high': [r => -r.price, b => b.family === 'single' && b.keys[0].col.name === 'price'],
  'in stock, then price': [r => (r.stock === 'yes' ? 1e6 : 0) - r.price, b => b.keys && b.keys[0].col.name === 'stock' && b.keys[1]?.col.name === 'price'],
  'rating, then reviews': [r => r.rating * 1e6 + r.reviews, b => b.keys && b.keys[0].col.name === 'rating' && b.keys[1]?.col.name === 'reviews'],
  'reviews / price': [r => r.reviews / r.price, b => b.family === 'pair' && b.op === 'ratio' && b.a.name === 'price' && b.b.name === 'reviews'],
  'rating + 0.3 log(reviews)': [r => r.rating + .3 * Math.log(r.reviews + (0)), b => b.family === 'weighted' && !b.la && b.lb && b.a.name === 'rating' && b.b.name === 'reviews'],
  'shrunken rating (m=50)': [r => (r.reviews * r.rating + 50 * 4) / (r.reviews + 50), b => b.family === 'bayes' && b.a.name === 'rating'],
};
const T = +process.argv[2] || 100;
const pct = x => (100 * x / T).toFixed(0).padStart(4) + '%';
console.log(`${T} lists per cell. "right" = correct rule ranked first; "listed" = first or among the alternatives; "moved" = planted rows flagged\n`);
console.log('hidden rule'.padEnd(28), 'rows', 'moved', ' right', 'listed', 'silent', ' moved-found', 'false-flags/list');
for (const n of [12, 25, 50]) for (const moved of [0, 2]) for (const name in RULES) {
  let right = 0, listed = 0, silent = 0, hit = 0, fp = 0;
  for (let t = 0; t < T; t++) {
    const [score, is] = RULES[name];
    const a = Array.from({ length: n }, row).sort((x, y) => score(y) - score(x));
    const planted = [];
    for (let m = 0; m < moved; m++) { const i = Math.floor(n * (.55 + .4 * R())); const [r] = a.splice(i, 1); a.splice(Math.floor(R() * n * .15), 0, r); planted.push(r); }
    const res = analyze({ header: H, rows: a.map(r => H.map(h => String(r[h]))) });
    if (res.verdict === 'none') { silent++; continue; }
    const m = r => is(r) || r.same.some(is);
    if (m(res.best)) right++;
    if (m(res.best) || res.alternatives.some(m)) listed++;
    res.rows.forEach(r => { if (r.state === 'out') planted.includes(a[r.index]) ? hit++ : fp++; });
  }
  console.log(name.padEnd(28), String(n).padStart(4), String(moved).padStart(5), ' ' + pct(right), ' ' + pct(listed), ' ' + pct(silent), '   ' + (moved ? pct(hit / moved * 1) : '   -'), '      ' + (fp / T).toFixed(2));
}
let bad = 0; const N = T * 20;
for (let t = 0; t < N; t++) { const n = 5 + Math.floor(R() * 30); const res = analyze({ header: H, rows: shuffle(Array.from({ length: n }, row)).map(r => H.map(h => String(r[h]))) }); if (res.verdict !== 'none') bad++; }
console.log(`\nshuffled lists: a rule was claimed for ${bad} of ${N} (guaranteed bound: 1 %)`);
