/*!
 * whyorder — works out why a list is in the order it is in.
 * No dependencies. Runs in the browser (global `whyorder`) and in Node (require).
 * MIT licence.
 *
 * The idea, in short: a sorting rule is a way to *compress* the order of a list.
 * Writing down an arbitrary order of n rows costs log2(n!) bits. If "sort by
 * rating, except these two rows" costs far fewer bits, the rule is real; if it
 * does not, the match is a coincidence. No order drawn at random can be
 * compressed by g bits with probability above 2^-g, however many rules we try,
 * because the code lengths of all rules together satisfy the Kraft inequality.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.whyorder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MIN_GAIN = Math.log2(100); // evidence needed before we claim a rule (<= 1 % by luck)
  const MAX_ROWS = 300;
  const MAX_FORMULA_COLS = 12;     // two-column formulas are skipped on wider tables
  const MAX_ANGLES = 720;

  // ---------- small maths ----------
  const LF = [0]; // LF[n] = log2(n!)
  const lfact = n => { for (let i = LF.length; i <= n; i++) LF[i] = LF[i - 1] + Math.log2(i); return LF[n]; };
  const lchoose = (n, k) => lfact(n) - lfact(k) - lfact(n - k);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

  // ---------- reading a table ----------
  function parseTable(text) {
    text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    // Pick the delimiter that splits the lines most consistently.
    const lines = text.split('\n').filter(l => l.trim()).slice(0, 30);
    let delim = '\t', best = 0;
    for (const d of ['\t', ';', '|', ',']) {
      const counts = lines.map(l => splitLine(l, d).length);
      const typical = counts.slice().sort((a, b) => a - b)[counts.length >> 1] || 1;
      const agree = counts.filter(c => c === typical).length / (counts.length || 1);
      const score = typical > 1 ? agree : 0;
      if (score > best + 1e-9) { best = score; delim = d; }
    }
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += ch;
      } else if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; }
      else if (ch === delim) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    row.push(cell.trim()); rows.push(row);
    const full = rows.filter(r => r.some(c => c !== ''));
    if (!full.length) return { header: [], rows: [] };
    const width = Math.max(...full.map(r => r.length));
    for (const r of full) while (r.length < width) r.push('');
    // The first line is a header unless it has a number where the column below is numeric.
    const body = full.slice(1);
    const isHeader = body.length > 0 && !full[0].some((c, j) =>
      c !== '' && readNumber(c) !== null && body.filter(r => readNumber(r[j]) !== null).length > body.length / 2);
    const header = (isHeader ? full[0] : full[0].map((_, j) => '')).map((h, j) => h || `#${j + 1}`);
    return { header, rows: isHeader ? body : full };
  }
  function splitLine(line, d) {
    const out = []; let cell = '', q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === d && !q) { out.push(cell); cell = ''; } else cell += ch; }
    out.push(cell); return out;
  }

  // "₺1.299,90", "4,7", "12.5K", "%18", "(3)" …  Returns {digits, mult, neg} or null.
  function readNumber(s) {
    let t = String(s).trim().replace(/[\u00a0\u202f\s]/g, '').replace(/[−–]/g, '-');
    t = t.replace(/^(₺|\$|€|£|TL|TRY|USD|EUR|GBP|%)/i, '').replace(/(₺|\$|€|£|TL|TRY|USD|EUR|GBP|%)$/i, '');
    const m = /^([+-]?)(\d[\d.,']*)(k|bin|b|mn|m|mr|bn)?$/i.exec(t) || /^([+-]?)([.,]\d+)()$/.exec(t);
    return m ? { neg: m[1] === '-', digits: m[2].replace(/'/g, ''), unit: (m[3] || '').toLowerCase() } : null;
  }
  // The decimal separator is a property of the column, never of one cell:
  // "1.250" alone is undecidable, next to "4.5" it is not.
  function numberColumn(cells, lang) {
    const raw = cells.map(c => (c === '' || /^(-|–|n\/?a|yok)$/i.test(c)) ? undefined : readNumber(c));
    const some = raw.filter(Boolean).map(r => r.digits);
    let dec = '.';
    const both = some.find(d => d.includes('.') && d.includes(','));
    if (both) dec = both.lastIndexOf('.') > both.lastIndexOf(',') ? '.' : ',';
    else for (const sep of [',', '.']) {
      const used = some.filter(d => d.includes(sep));
      if (!used.length) continue;
      const thousands = used.every(d => /^[1-9]\d{0,2}([.,]\d{3})+$/.test(d));
      dec = thousands ? (sep === '.' ? ',' : '.') : sep;
    }
    const unit = { '': 1, k: 1e3, bin: 1e3, b: lang === 'tr' ? 1e3 : 1e9, m: 1e6, mn: 1e6, mr: 1e9, bn: 1e9 };
    return raw.map(r => {
      if (r === undefined) return null;
      if (r === null) return NaN;
      const v = Number(r.digits.split(dec === '.' ? ',' : '.').join('').replace(',', '.')) * unit[r.unit];
      return r.neg ? -v : v;
    });
  }
  function dateColumn(cells) {
    const parts = cells.map(c => {
      if (c === '') return null;
      let m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[T ](\d\d):(\d\d)(?::(\d\d))?.*)?$/.exec(c);
      if (m) return { y: +m[1], a: +m[3], b: +m[2], t: (+m[4] || 0) * 3600 + (+m[5] || 0) * 60 + (+m[6] || 0) };
      m = /^(\d\d?)[./-](\d\d?)[./-](\d{4})(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?$/.exec(c);
      return m ? { y: +m[3], a: +m[1], b: +m[2], local: true, t: (+m[4] || 0) * 3600 + (+m[5] || 0) * 60 + (+m[6] || 0) } : NaN;
    });
    const monthFirst = parts.some(p => p && p.local && p.b > 12);
    return parts.map(p => {
      if (p === null || typeof p === 'number') return p;
      const [d, mo] = p.local && monthFirst ? [p.b, p.a] : [p.a, p.b];
      return mo < 1 || mo > 12 || d < 1 || d > 31 ? NaN : Date.UTC(p.y, mo - 1, d) / 1000 + p.t;
    });
  }

  // Turns raw cells into typed columns: { name, type, v: number[]|null, cells }.
  function typeColumns(header, rows, lang) {
    const collator = new Intl.Collator(lang === 'tr' ? 'tr' : 'en', { sensitivity: 'base', numeric: true });
    return header.map((name, j) => {
      const cells = rows.map(r => String(r[j] ?? '').trim());
      const filled = cells.filter(c => c !== '').length;
      const good = v => v.filter(x => x !== null && !Number.isNaN(x)).length;
      const clean = v => v.map(x => (Number.isNaN(x) ? null : x));
      const d = dateColumn(cells), x = numberColumn(cells, lang);
      if (filled && good(d) >= 0.8 * filled) return { name, j, cells, type: 'date', v: clean(d) };
      if (filled && good(x) >= 0.8 * filled) return { name, j, cells, type: 'number', v: clean(x) };
      const uniq = [...new Set(cells.filter(c => c !== ''))].sort(collator.compare);
      const rank = new Map(); let r = 0;
      uniq.forEach((u, i) => { if (i && collator.compare(uniq[i - 1], u)) r++; rank.set(u, r); });
      return { name, j, cells, type: 'text', levels: uniq.length, v: cells.map(c => (c === '' ? null : rank.get(c))) };
    });
  }

  // ---------- comparing an order with a rule ----------
  // Every rule is reduced to a score per row; the rule sorts scores from high to low.
  // Rows with no usable score go last, as they do in practice.
  const settle = s => s.map(x => (x === null || !Number.isFinite(x) ? -Infinity : x));
  function denseRank(s) { // 0 = lowest; scores that differ only by rounding noise count as tied
    const idx = s.map((_, i) => i).sort((a, b) => s[a] - s[b]);
    const out = new Array(s.length); let r = 0;
    idx.forEach((i, p) => {
      if (p) { const a = s[idx[p - 1]], b = s[i]; if (a !== b && !(Math.abs(b - a) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)))) r++; }
      out[i] = r;
    });
    return out;
  }
  // Longest run of rows (not necessarily adjacent) already in non-increasing order.
  function keptCount(s) {
    const tails = [];
    for (let i = 0; i < s.length; i++) {
      const x = -s[i]; let lo = 0, hi = tails.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (tails[m] <= x) lo = m + 1; else hi = m; }
      tails[lo] = x;
    }
    return tails.length;
  }
  function keptRows(s) {
    const n = s.length, up = new Array(n).fill(1), prev = new Array(n).fill(-1);
    let end = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) if (s[j] >= s[i] && up[j] + 1 > up[i]) { up[i] = up[j] + 1; prev[i] = j; }
      if (up[i] > up[end]) end = i;
    }
    const keep = new Array(n).fill(false);
    for (let i = end; i >= 0; i = prev[i]) keep[i] = true;
    return { keep, up, length: n ? up[end] : 0 };
  }
  const exceptionBits = (n, k) => (k ? 1 + Math.log2(n) + lchoose(n, k) + lfact(n) - lfact(n - k) : 1);
  function tieBits(s, keep) { // order inside a tie is not explained by the rule, so it is paid for
    const size = new Map();
    s.forEach((x, i) => { if (keep[i]) size.set(x, (size.get(x) || 0) + 1); });
    let b = 0; for (const t of size.values()) b += lfact(t);
    return b;
  }

  // ---------- the search ----------
  // Prior: each family owns a slice of probability; the slices sum to 1.
  const FAMILY_BITS = { single: 1, tiebreak: 2, pair: 3, weighted: 4, tiebreak3: 5, bayes: 5 };

  function analyze(input, options = {}) {
    const lang = options.lang === 'tr' ? 'tr' : 'en';
    const table = typeof input === 'string' ? parseTable(input) : input;
    const truncated = table.rows.length > MAX_ROWS;
    const rows = table.rows.slice(0, MAX_ROWS), n = rows.length;
    const all = typeColumns(table.header, rows, lang);
    const notes = [];
    const cols = all.filter(c => {
      const known = c.v.filter(x => x !== null);
      if (new Set(c.v).size < 2) { c.skipped = 'constant'; return false; }
      // A printed position (1, 2, 3 …) would "explain" every list. Ignore it and say so.
      if (c.type === 'number' && known.length === n && n > 2 && c.v.every((x, i) => !i || x === c.v[i - 1] + 1) && (c.v[0] === 1 || c.v[0] === 0)) {
        c.skipped = 'position'; notes.push({ type: 'position', column: c.name }); return false;
      }
      return true;
    });
    const total = lfact(n);
    const result = { n, columns: all, notes, truncated, totalBits: total, lang };
    if (n < 3 || !cols.length) return Object.assign(result, { verdict: 'none', best: null, gain: 0, alternatives: [] });

    const found = [];
    let bar = Infinity;
    const consider = (family, count, make, s, tag) => {
      const rule = FAMILY_BITS[family] + Math.log2(count), k = n - keptCount(s);
      const floor = rule + exceptionBits(n, k);
      if (floor > bar + 12) return null;
      const { keep } = keptRows(s);
      const cost = floor + tieBits(s, keep);
      if (cost < bar) bar = cost;
      const r = { family, ...make, s, k, cost, ruleBits: rule, tag };
      found.push(r); return r;
    };

    // 1. one column, either direction
    const c = cols.length, dirs = [];
    for (const col of cols) for (const dir of [-1, 1]) {
      const s = denseRank(settle(col.v.map(x => (x === null ? null : x * -dir))));
      dirs.push({ col, dir, s });
      consider('single', 2 * c, { keys: [{ col, dir }] }, s);
    }
    // 2. a column, ties broken by a second (and third) one
    if (c > 1) {
      const count2 = 4 * c * (c - 1), two = [];
      for (const a of dirs) {
        if (new Set(a.s).size === n) continue; // no ties to break
        for (const b of dirs) {
          if (a.col === b.col) continue;
          const s = denseRank(a.s.map((x, i) => x * (n + 1) + b.s[i]));
          const r = consider('tiebreak', count2, { keys: [a, b].map(({ col, dir }) => ({ col, dir })) }, s);
          if (r) two.push(r);
        }
      }
      if (c > 2) {
        const count3 = 8 * c * (c - 1) * (c - 2);
        for (const a of two.sort((x, y) => x.cost - y.cost).slice(0, 12)) {
          if (new Set(a.s).size === n) continue;
          for (const b of dirs) {
            if (a.keys.some(q => q.col === b.col)) continue;
            consider('tiebreak3', count3, { keys: [...a.keys, { col: b.col, dir: b.dir }] }, denseRank(a.s.map((x, i) => x * (n + 1) + b.s[i])));
          }
        }
      }
    }
    // 3. formulas over two number columns
    const nums = cols.filter(q => q.type === 'number');
    if (nums.length > 1 && nums.length <= MAX_FORMULA_COLS) {
      const pairs = nums.length * (nums.length - 1) / 2;
      const calc = (a, b, f) => settle(a.v.map((x, i) => (x === null || b.v[i] === null ? null : f(x, b.v[i]))));
      const OPS = { sum: (x, y) => x + y, diff: (x, y) => x - y, product: (x, y) => x * y, ratio: (x, y) => x / y };
      nums.forEach((a, i) => nums.slice(i + 1).forEach(b => {
        for (const op in OPS) for (const dir of [-1, 1])
          consider('pair', 8 * pairs, { op, a, b, dir }, denseRank(calc(a, b, OPS[op]).map(x => (x === -Infinity ? x : x * -dir))));
        for (const [la, lb] of [[0, 0], [0, 1], [1, 0], [1, 1]]) weighted(a, b, la, lb, pairs);
      }));
      // Shrunken average: a rating pulled towards a typical value until it has enough votes.
      for (const r of nums) for (const v of nums) {
        if (r === v || v.v.some(x => x !== null && x < 0)) continue;
        const rk = r.v.filter(x => x !== null), known = v.v.filter(x => x !== null);
        const lo = Math.max(1, Math.min(...known)) / 4, hi = Math.max(2, Math.max(...known)) * 4;
        // The value ratings are pulled to is usually a site-wide average we cannot see, so it is searched too.
        const M = 192, U = 41, r0 = Math.min(...rk), r1 = Math.max(...rk), tried = new Map();
        const probe = (g, u) => {
          if (g < 0 || u < 0 || g >= M || u >= U || tried.has(g * U + u)) return;
          const m = lo * Math.pow(hi / lo, g / (M - 1)), mu = r0 + (r1 - r0) * u / (U - 1);
          tried.set(g * U + u, { g, u, m, mu, k: keptCount(settleShrunk(m, mu)) });
        };
        const settleShrunk = (m, mu) => denseRank(calc(r, v, (x, y) => (y * x + m * mu) / (y + m)));
        const leaders = () => { const k = Math.max(...[...tried.values()].map(t => t.k)); return [...tried.values()].filter(t => t.k === k); };
        for (let g = 0; g < M; g += 8) for (let u = 0; u < U; u += 4) probe(g, u);
        for (const w of [4, 2, 1]) for (const t of leaders().slice(0, 40)) for (const dg of [-w, 0, w]) for (const du of [-w, 0, w]) probe(t.g + dg, t.u + du);
        const same = leaders(), cg = mean(same.map(t => t.g)), cu = mean(same.map(t => t.u));
        const mid = same.reduce((p, q) => (Math.hypot(q.g - cg, q.u - cu) < Math.hypot(p.g - cg, p.u - cu) ? q : p));
        consider('bayes', nums.length * (nums.length - 1) * M * U, { a: r, b: v, m: mid.m, mu: mid.mu }, settleShrunk(mid.m, mid.mu));
      }
    }

    // a + w·b for every weight that matters. As w turns, the order only changes at
    // angles where two rows swap, so testing one angle between swaps is exhaustive.
    function weighted(a, b, la, lb, pairs) {
      const lift = (q, l) => q.v.map(x => (x === null ? null : l ? (x < 0 ? NaN : Math.log(minOf(q) > 0 ? x : x + 1)) : x));
      const A = lift(a, la), B = lift(b, lb);
      if (A.some(Number.isNaN) || B.some(Number.isNaN)) return;
      const ok = A.map((x, i) => x !== null && B[i] !== null);
      const sd = V => { const w = V.filter((_, i) => ok[i]), m = mean(w); return Math.sqrt(mean(w.map(x => (x - m) ** 2))); };
      const sa = sd(A), sb = sd(B); if (!sa || !sb) return;
      const x = A.map((q, i) => (ok[i] ? q / sa : null)), y = B.map((q, i) => (ok[i] ? q / sb : null));
      const at = t => { const cs = Math.cos(t), sn = Math.sin(t); return settle(x.map((q, i) => (ok[i] ? q * cs + y[i] * sn : null))); };
      let cuts = [0, Math.PI / 2, Math.PI, 1.5 * Math.PI];
      for (let i = 0; i < n; i++) if (ok[i]) for (let j = i + 1; j < n; j++) if (ok[j]) {
        const dx = x[i] - x[j], dy = y[i] - y[j];
        if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) continue;
        let t = Math.atan2(-dx, dy); if (t < 0) t += Math.PI; if (t >= Math.PI) t -= Math.PI;
        cuts.push(t, t + Math.PI);
      }
      cuts.sort((p, q) => p - q);
      cuts = cuts.filter((t, i) => !i || t - cuts[i - 1] > 1e-10);
      const cells = cuts.map((t, i) => [t, i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + 2 * Math.PI]);
      const budget = MAX_ANGLES * Math.min(1, 80 / n); // longer lists: fewer coarse angles, same zoom
      const step = Math.max(1, cells.length / budget), scan = [];
      let top = 0;
      const test = i => { const [p, q] = cells[i]; const k = keptCount(at((p + q) / 2)); if (k > top) top = k; return { i, k }; };
      for (let f = 0; f < cells.length; f += step) scan.push(test(Math.floor(f)));
      let pool = scan;
      if (step > 1) { // zoom in around the best coarse angles
        const near = new Set();
        for (const z of scan.filter(q => q.k === top).slice(0, 6)) for (let i = Math.floor(z.i - step); i <= z.i + step; i++) near.add((i + cells.length) % cells.length);
        pool = [...near].slice(0, 3 * Math.ceil(budget)).map(test);
        pool.push(...scan);
      }
      const width = i => cells[i][1] - cells[i][0];
      const win = pool.filter(q => q.k === top).reduce((p, q) => (width(q.i) > width(p.i) ? q : p));
      // Report the whole span of weights that fits equally well, and the roundest one in it.
      let lo = win.i, hi = win.i;
      const fits = i => { const [p, q] = cells[i]; return keptCount(at((p + q) / 2)) === top; };
      const axis = t => Math.abs(Math.sin(2 * t)) < 1e-9; // never cross an axis: a sign would flip
      while (lo > 0 && win.i - lo < 200 && !axis(cells[lo][0]) && fits(lo - 1)) lo--;
      while (hi < cells.length - 1 && hi - win.i < 200 && !axis(cells[hi][1]) && fits(hi + 1)) hi++;
      const w = t => Math.abs(Math.tan(t)) * sa / sb;
      const mid = (cells[win.i][0] + cells[win.i][1]) / 2;
      const span = [w(cells[lo][0]), w(cells[hi][1])].sort((p, q) => p - q);
      const exact = [w(cells[win.i][0]), w(cells[win.i][1])].sort((p, q) => p - q);
      const weight = roundest(exact[0], exact[1]);
      const sgn = [Math.sign(Math.cos(mid)), Math.sign(Math.sin(mid))];
      const s = denseRank(settle(A.map((q, i) => (ok[i] ? sgn[0] * q + sgn[1] * weight * B[i] : null))));
      consider('weighted', 4 * pairs * (n * (n - 1) + 4), { a, b, la, lb, sgn, weight, range: span, plusOne: [la && minOf(a) <= 0, lb && minOf(b) <= 0] }, s);
    }

    // ---------- what survived ----------
    found.sort((p, q) => p.cost - q.cost);
    const seen = new Map(), distinct = [];
    for (const r of found) { // rules that sort this list identically cannot be told apart
      const key = r.s.join();
      if (seen.has(key)) { const f = seen.get(key); if (f.same.length < 4) f.same.push(r); continue; }
      r.same = []; seen.set(key, r); distinct.push(r);
    }
    const z = distinct.reduce((t, r) => t + 2 ** -(r.cost - distinct[0].cost), 0);
    for (const r of distinct) { r.gain = total - r.cost; r.share = 2 ** -(r.cost - distinct[0].cost) / z; }
    const best = distinct[0];
    const alternatives = distinct.slice(1).filter(r => r.gain > MIN_GAIN && r.cost - best.cost < Math.log2(20)).slice(0, 3);
    const verdict = best.gain < MIN_GAIN ? 'none' : alternatives.length && best.share < 0.6 ? 'several' : 'found';
    Object.assign(result, { verdict, best, gain: best.gain, alternatives, rows: placeRows(best.s, all) });
    result.cause = verdict === 'none' ? null : explainExceptions(result.rows, all);
    return result;
  }
  const minOf = q => Math.min(...q.v.filter(x => x !== null));

  // The number with the fewest digits inside (lo, hi).
  function roundest(lo, hi) {
    if (!(hi > lo)) return lo;
    if (!Number.isFinite(hi) || hi > 1e12) return lo > 0 ? lo * 2 : 1;
    const pad = (hi - lo) * 0.02, a = lo + pad, b = hi - pad;
    for (let e = Math.ceil(Math.log10(b)); e > -15; e--) for (const m of [10, 5, 2, 1]) {
      const u = m * 10 ** (e - 1), q = Math.ceil(a / u) * u;
      if (q > 0 && q <= b) return Number(q.toPrecision(12));
    }
    return (a + b) / 2;
  }

  // Which rows are out of place? There is often more than one smallest set of rows to
  // blame (in "B, A" either could be the one that moved), so each row gets one of three states.
  function placeRows(s, all) {
    const n = s.length, { keep, up, length } = keptRows(s), down = new Array(n).fill(1);
    for (let i = n - 1; i >= 0; i--) for (let j = i + 1; j < n; j++) if (s[i] >= s[j]) down[i] = Math.max(down[i], down[j] + 1);
    const on = s.map((_, i) => up[i] + down[i] - 1 === length), level = {};
    on.forEach((o, i) => { if (o) level[up[i]] = (level[up[i]] || 0) + 1; });
    return s.map((x, i) => {
      const state = !on[i] ? 'out' : level[up[i]] === 1 ? 'fits' : 'maybe';
      let above = 0, higher = 0, equal = 0;
      for (let j = 0; j < n; j++) if (keep[j] && j !== i) { if (j < i) above++; if (s[j] > x) higher++; else if (s[j] === x) equal++; }
      const shift = above < higher ? higher - above : above > higher + equal ? higher + equal - above : 0;
      return { index: i, state, kept: keep[i], shift }; // shift > 0: shown higher than the rule puts it
    });
  }

  // Do the misplaced rows have something in common that the others lack?
  function explainExceptions(rows, all) {
    const n = rows.length, out = rows.filter(r => !r.kept).map(r => r.index), k = out.length;
    if (k < 2) return null;
    let best = null, tests = 0;
    for (const c of all) {
      const values = [...new Set(c.cells)];
      if (c.skipped || values.length > Math.max(2, n / 3)) continue;
      for (const v of values) {
        const has = c.cells.filter(x => x === v).length, hit = out.filter(i => c.cells[i] === v).length;
        if (has === n || v === '') continue;
        tests++;
        let p = 0; for (let h = hit; h <= Math.min(k, has); h++) if (k - h <= n - has) p += 2 ** (lchoose(has, h) + lchoose(n - has, k - h) - lchoose(n, k));
        if (!best || p < best.p) best = { column: c.name, value: v, hit, of: k, has, p };
      }
    }
    if (!best) return null;
    best.p = Math.min(1, best.p * tests);
    return best.p < 0.02 ? best : null;
  }

  // ---------- words ----------
  const fmt = (x, lang) => {
    const a = Math.abs(x);
    return a !== 0 && (a < 1e-6 || a >= 1e15) ? x.toExponential(2) : x.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US', { maximumSignificantDigits: a >= 1000 ? 6 : 3 });
  };
  function describe(rule, lang = 'en') {
    const tr = lang === 'tr', f = x => fmt(x, lang);
    const way = (type, dir) => type === 'text' ? (dir > 0 ? 'A → Z' : 'Z → A')
      : type === 'date' ? (tr ? (dir > 0 ? 'eskiden yeniye' : 'yeniden eskiye') : (dir > 0 ? 'oldest first' : 'newest first'))
      : tr ? (dir > 0 ? 'küçükten büyüğe' : 'büyükten küçüğe') : (dir > 0 ? 'low to high' : 'high to low');
    if (rule.keys) return rule.keys.map(({ col, dir }, i) => (i ? (tr ? 'eşitlikte ' : 'ties by ') : '') + `${col.name} (${way(col.type, dir)})`).join(', ');
    if (rule.family === 'pair') return `${rule.a.name} ${{ sum: '+', diff: '−', product: '×', ratio: '÷' }[rule.op]} ${rule.b.name} (${way('number', rule.dir)})`;
    if (rule.family === 'bayes') return tr
      ? `${rule.a.name}, ${rule.b.name} azsa ${f(rule.mu)} değerine doğru çekilerek; ağırlık ≈ ${f(rule.m)} ${rule.b.name}`
      : `${rule.a.name}, pulled towards ${f(rule.mu)} when ${rule.b.name} is low; prior weight ≈ ${f(rule.m)} ${rule.b.name}`;
    const term = (q, l, p) => (l ? `log(${p ? '1 + ' : ''}${q.name})` : q.name);
    const A = term(rule.a, rule.la, rule.plusOne[0]), B = `${f(rule.weight)} × ${term(rule.b, rule.lb, rule.plusOne[1])}`;
    const body = rule.sgn[0] > 0 ? `${A} ${rule.sgn[1] > 0 ? '+' : '−'} ${B}` : rule.sgn[1] > 0 ? `${B} − ${A}` : `−${A} − ${B}`;
    return `${body} (${way('number', -1)})`;
  }

  return { analyze, describe, parseTable, format: fmt, MIN_GAIN, _internals: { keptCount, keptRows, placeRows, numberColumn, dateColumn, roundest, exceptionBits, lfact } };
});
