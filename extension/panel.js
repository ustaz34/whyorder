/*! The panel and the marks on the page. Lives in a shadow root; the page's own elements are never changed. */
(() => {
  'use strict';
  const old = document.getElementById('whyorder-root');
  if (old) { old.dispatchEvent(new Event('whyorder-close')); return; } // the button toggles
  const W = whyorder, R = whyorderRead;
  const ui = /^tr/i.test(navigator.language) ? 'tr' : 'en';
  // "3B" is three thousand on a Turkish page and three billion on an English one.
  const pageLang = /^tr/i.test(document.documentElement.lang || (/\.tr$/.test(location.hostname) ? 'tr' : ui)) ? 'tr' : 'en';
  const T = {
    tr: { title: 'Neden bu sıra?', close: 'Kapat', again: 'Yeniden oku', copy: 'Tabloyu kopyala', copied: 'Kopyalandı', list: 'Liste', items: n => `${n} satır`, reading: 'Liste okunuyor…',
      empty: 'Bu sayfada sıralı liste bulamadım', emptyt: 'En az altı ürünlü bir arama sayfasında ya da bir tabloda dene. Sayfa hâlâ yükleniyorsa biraz aşağı kaydırıp yeniden oku.',
      found: 'Bu listenin kuralı', several: 'En olası kural', none: 'Görünen bilgilere uyan bir kural yok', nonet: 'Site, sayfada yazmayan bir şeye bakıyor olabilir. Aşağıdan kendi ölçünü seçip sırayı karşılaştırabilirsin.',
      odds: x => `Rastlantı olma olasılığı en çok ${x}`, also: 'Bu da olabilir: ', moved: n => `${n} satır kuralın dışında`, clean: 'Bütün satırlar kurala uyuyor',
      cause: c => `${c.of} satırın ${c.hit === c.of ? 'hepsinde' : c.hit + ' tanesinde'} ${c.column}: ${c.value}`, ads: (n, t) => `Listede ${n} reklam var; ${t} tanesi ilk 10’da.`,
      compare: 'Şuna göre diz', rule: 'Bulunan kural', fair: 'Güvenilir puan', fairt: 'Az yorumlu yüksek puanları ortalamaya çeker.', reviews: 'En çok yorum', cheap: 'En ucuz', off: 'En büyük indirim', sold: 'En çok satan',
      left: 'Sayfada', right: 'Dizilince', at: n => `sayfada ${n}.`, up: n => `${n} sıra yukarı alınmış`, down: n => `${n} sıra aşağı itilmiş`, ad: 'Reklam', cols: 'Okunan bilgiler: ' },
    en: { title: 'Why this order?', close: 'Close', again: 'Read again', copy: 'Copy table', copied: 'Copied', list: 'List', items: n => `${n} rows`, reading: 'Reading the list…',
      empty: 'No ordered list found on this page', emptyt: 'Try a search page with six or more products, or a table. If the page is still loading, scroll down a little and read again.',
      found: 'The rule of this list', several: 'The likeliest rule', none: 'No rule fits what is shown', nonet: 'The site may be using something it does not print. Pick your own measure below and compare.',
      odds: x => `Chance of a coincidence: at most ${x}`, also: 'Also possible: ', moved: n => `${n} row${n > 1 ? 's' : ''} outside the rule`, clean: 'Every row follows the rule',
      cause: c => `${c.hit === c.of ? 'All' : c.hit + ' of'} ${c.of} have ${c.column}: ${c.value}`, ads: (n, t) => `${n} ads in the list; ${t} in the first 10.`,
      compare: 'Order by', rule: 'The rule found', fair: 'Trustworthy rating', fairt: 'Pulls high ratings with few reviews towards the average.', reviews: 'Most reviews', cheap: 'Cheapest', off: 'Biggest discount', sold: 'Best selling',
      left: 'On the page', right: 'Reordered', at: n => `no. ${n} on page`, up: n => `moved up ${n}`, down: n => `pushed down ${n}`, ad: 'Ad', cols: 'Read: ' }
  }[ui];

  const root = document.createElement('div'); root.id = 'whyorder-root';
  root.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const sh = root.attachShadow({ mode: 'open' });
  sh.innerHTML = `<style>
*{box-sizing:border-box;margin:0;padding:0;font:inherit;color:inherit}
#p,#marks{color-scheme:light dark;--bg:light-dark(#fff,#10191b);--ink:light-dark(#14161a,#eaf0f0);--soft:light-dark(#56616a,#a5b3b6);--line:light-dark(#dde3e4,#2a383b);--field:light-dark(#0b4f55,#0c3b40);--thread:#7fc3c4;--hot:light-dark(#c2370a,#ff8f63);--glow:#ff9a6b}
#p{position:fixed;top:12px;right:12px;bottom:12px;width:min(392px,calc(100vw - 24px));display:flex;flex-direction:column;overflow:hidden;border-radius:14px;background:var(--bg);color:var(--ink);font:400 15px/1.45 "Segoe UI Variable Text","SF Pro Text",Inter,system-ui,sans-serif;box-shadow:0 0 0 1px #0002,0 18px 50px #0006;pointer-events:auto}
header{background:var(--field);color:#fff;padding:12px 16px 0;flex:none}
.bar{display:flex;align-items:center;gap:8px;justify-content:space-between}.bar b{font-weight:600}
button,select{min-height:36px;border-radius:8px;border:1px solid transparent;background:none;cursor:pointer}
.bar button{width:36px;font-size:22px;line-height:1}.bar button:hover{background:#ffffff22}
#p:focus{outline:none}button:focus-visible,select:focus-visible{outline:3px solid var(--glow);outline-offset:1px}
#k{color:#cfe6e6;margin-top:8px;font-size:14px}h1{font-size:23px;font-weight:650;line-height:1.2;letter-spacing:-.01em;text-wrap:balance;overflow-wrap:anywhere}
#why{margin-top:6px;color:#cfe6e6;font-size:14px}
#map{position:relative;height:172px;margin-top:12px}#map svg{position:absolute;inset:0;width:100%;height:100%}
.ends{display:flex;justify-content:space-between;color:#cfe6e6;font-size:13px;padding:4px 0 10px}
path{fill:none;stroke:var(--thread);stroke-width:1.2;opacity:.6}path.hot{stroke:var(--glow);stroke-width:3;opacity:1}path.on{stroke:#fff;stroke-width:3;opacity:1}
#tools{padding:12px 16px;border-bottom:1px solid var(--line);flex:none;display:grid;gap:8px}
#tools label{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:center;font-size:14px;color:var(--soft)}
select{width:100%;border-color:var(--line);background:var(--bg);color:var(--ink);padding:0 8px;font-size:15px}
.note{font-size:14px;color:var(--soft)}.note.hot{color:var(--hot);font-weight:600}.note:empty{display:none}
ol{list-style:none;overflow:auto;flex:1;overscroll-behavior:contain}
li button{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:8px;align-items:center;width:100%;min-height:52px;padding:6px 16px;border-radius:0;border:0;border-bottom:1px solid var(--line);text-align:start}
li button:hover,li button.on{background:light-dark(#eef5f5,#18272a)}
.n{color:var(--soft);font-variant-numeric:tabular-nums}.t{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;line-height:1.3}
.d{font-size:13px;color:var(--soft);text-align:end;max-width:104px}.hot .d{color:var(--hot);font-weight:600}.tag{font-size:13px;color:var(--hot)}
footer{display:flex;gap:8px;padding:10px 16px;border-top:1px solid var(--line);flex:none}footer button{flex:1;border-color:var(--line)}footer button:hover{border-color:var(--ink)}
#empty{padding:20px 16px;color:var(--soft)}[hidden]{display:none!important}
.mark{position:fixed;border:3px solid var(--hot);border-radius:10px;pointer-events:none}.mark span{position:absolute;top:-3px;left:-3px;background:light-dark(#c2370a,#c2370a);color:#fff;font:600 13px/1.3 system-ui,sans-serif;padding:5px 9px;border-radius:10px 0 10px 0;max-width:100%}
.mark.pick{border-color:#0b7a82}.mark.pick span{background:#0b7a82}
@media(max-width:560px){#p{top:auto;height:62vh}#map{height:110px}}
</style><div id="marks"></div><section id="p" role="dialog" tabindex="-1"><header><div class="bar"><b id="ttl"></b><button id="x">×</button></div><p id="k"></p><h1></h1><p id="why"></p><div id="map"><svg aria-hidden="true"></svg></div><div class="ends"><span></span><span></span></div></header>
<div id="tools"><label id="lw"><span id="ll"></span><select id="which"></select></label><label><span id="cl"></span><select id="by"></select></label><p class="note hot" id="sum"></p><p class="note" id="hint"></p></div><p id="empty" hidden></p><ol></ol><footer><button id="again"></button><button id="copy"></button></footer></section>`;
  const $ = s => sh.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  $('#ttl').textContent = T.title; $('#p').setAttribute('aria-label', T.title); $('#x').setAttribute('aria-label', T.close); $('#ll').textContent = T.list; $('#cl').textContent = T.compare; $('#again').textContent = T.again; $('#copy').textContent = T.copy;
  $('.ends').children[0].textContent = T.left; $('.ends').children[1].textContent = T.right;

  let lists = [], list, res, order = [], picked = null, marks = [], frame = 0;
  const chance = g => { const p = Math.floor(g * Math.log10(2)); return p < 6 ? '1 / ' + Math.floor(2 ** g).toLocaleString(ui) : '1 / 10' + String(p).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]); };
  const say = r => W.describe(r, ui).replace(/ \((büyükten küçüğe|küçükten büyüğe|high to low|low to high)\)/g, (_, d) => ', ' + d);

  function scan() {
    lists = R.findLists(pageLang); $('#which').replaceChildren(...lists.map((l, i) => { const o = el('option', '', `${l.kind === 'table' ? l.header.slice(0, 2).join(', ') : l.rows[0][0].slice(0, 26) + '…'} (${T.items(l.rows.length)})`); o.value = i; return o; }));
    $('#lw').hidden = lists.length < 2; const none = !lists.length;
    for (const s of ['#tools', 'ol', '#map', '.ends', '#copy']) $(s).hidden = none;
    $('#empty').hidden = !none; $('#k').textContent = '';
    if (none) { $('h1').textContent = T.empty; $('#empty').textContent = T.emptyt; $('#why').textContent = ''; list = res = null; order = []; draw(); return; }
    choose(0);
  }
  function choose(i) {
    list = lists[i]; $('h1').textContent = T.reading; $('#why').textContent = '';
    setTimeout(() => { // let the panel paint first
      if (list.rows.length > 300) for (const k of ['rows', 'items', 'records']) if (list[k]) list[k] = list[k].slice(0, 300);
      res = W.analyze({ header: list.header, rows: list.rows }, { lang: pageLang });
      const ok = res.verdict !== 'none', out = ok ? res.rows.filter(r => !r.kept) : [];
      $('#k').textContent = ok ? T[res.verdict] : ''; $('h1').textContent = ok ? say(res.best) : T.none;
      $('#why').textContent = ok ? T.odds(chance(res.gain)) + (res.alternatives.length ? '. ' + T.also + say(res.alternatives[0]) : '') : T.nonet;
      const has = k => list.keys.includes(k), by = [];
      if (ok) by.push(['rule', T.rule]);
      if (has('rating') && has('reviews')) by.push(['fair', T.fair]);
      if (has('reviews')) by.push(['reviews', T.reviews]); if (has('sold')) by.push(['sold', T.sold]); if (has('price')) by.push(['cheap', T.cheap]); if (has('off')) by.push(['off', T.off]);
      if (list.kind === 'table') res.columns.forEach((c, j) => { if (c.type !== 'text' && !c.skipped) by.push(['col' + j, c.name]); });
      $('#by').replaceChildren(...by.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; })); $('#by').parentElement.hidden = by.length < 2;
      $('#sum').textContent = ok ? (out.length ? T.moved(out.length) + (res.cause ? '. ' + T.cause(res.cause) : '') : '') : '';
      const ads = list.records ? list.records.map((r, q) => (r.ad ? q : -1)).filter(q => q >= 0) : [];
      const hint = [ok && !out.length ? T.clean + '.' : '', ads.length ? T.ads(ads.length, ads.filter(q => q < 10).length) : '', T.cols + list.header.slice(1).join(', ') + '.'];
      $('#hint').dataset.base = hint.filter(Boolean).join(' ');
      arrange();
    }, 30);
  }
  // Scores for "order by …": higher first, rows without the value last.
  function scores(by) {
    if (by === 'rule') return res.best.s;
    const col = k => res.columns[list.keys.indexOf(k)].v, last = (v, sign) => v.map(x => (x === null ? -Infinity : x * sign));
    if (by.startsWith('col')) return last(res.columns[+by.slice(3)].v, -1).map(x => (x === -Infinity ? x : -x));
    if (by === 'cheap') return last(col('price'), -1); if (by === 'reviews') return last(col('reviews'), 1); if (by === 'sold') return last(col('sold'), 1); if (by === 'off') return last(col('off'), 1);
    if (by !== 'fair') return res.rows.map((_, i) => -i);
    const r = col('rating'), v = col('reviews'), known = r.filter(x => x !== null), mu = known.reduce((a, b) => a + b, 0) / known.length, sorted = v.filter(x => x !== null).sort((a, b) => a - b), m = Math.max(5, sorted[sorted.length >> 1]);
    return r.map((x, i) => (x === null ? -Infinity : ((v[i] || 0) * x + m * mu) / ((v[i] || 0) + m)));
  }
  function arrange() {
    const by = $('#by').value || 'none', n = list.rows.length, s = by === 'none' ? list.rows.map((_, i) => -i) : scores(by);
    order = list.rows.map((_, i) => i).sort((a, b) => (s[b] === s[a] ? a - b : s[b] - s[a]));
    const moved = new Map(by === 'rule' ? res.rows.filter(r => !r.kept).map(r => [r.index, r]) : []), nameAt = Math.max(0, res.columns.findIndex(c => c.type === 'text' && c.levels > n / 2));
    $('#hint').textContent = (by === 'fair' ? T.fairt + ' ' : '') + $('#hint').dataset.base;
    const rank = new Map(order.map((i, to) => [i, to])), listed = [...order].sort((a, b) => moved.has(b) - moved.has(a)); // the odd ones out come first
    $('ol').replaceChildren(...listed.map(i => {
      const li = el('li'), b = el('button', moved.has(i) ? 'hot' : ''), t = el('span', 't', list.rows[i][nameAt] || '–'), x = moved.get(i);
      b.dataset.i = i; if (list.records && list.records[i].ad) t.prepend(el('span', 'tag', T.ad + ' · '));
      b.append(el('span', 'n', rank.get(i) + 1), t, el('span', 'd', x ? (x.shift >= 0 ? T.up : T.down)(Math.abs(x.shift)) : T.at(i + 1)));
      b.onclick = () => { picked = i; list.items[i].scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); mark(); light(i); };
      b.onmouseenter = b.onfocus = () => light(i); b.onmouseleave = () => light(picked);
      li.append(b); return li;
    }));
    $('ol').scrollTop = 0; picked = null; marks = [...moved.values()].map(r => ({ i: r.index, text: (r.shift >= 0 ? T.up : T.down)(Math.abs(r.shift)) }));
    draw(moved); mark();
  }
  function draw(moved = new Map()) {
    const svg = $('#map svg'), w = $('#map').clientWidth, h = $('#map').clientHeight, n = order.length, y = i => 4 + (h - 8) * (n > 1 ? i / (n - 1) : 0.5);
    svg.replaceChildren(...order.map((i, to) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', `M0 ${y(i)}C${w * 0.45} ${y(i)} ${w * 0.55} ${y(to)} ${w} ${y(to)}`); p.dataset.i = i; if (moved.has(i)) p.setAttribute('class', 'hot'); return p; }).sort((a, b) => moved.has(+a.dataset.i) - moved.has(+b.dataset.i)));
  }
  function light(i) { sh.querySelectorAll('path,li button').forEach(e => e.classList.toggle('on', i !== null && +e.dataset.i === i)); }
  function mark() {
    const all = marks.filter(m => m.i !== picked).concat(picked === null ? [] : [{ i: picked, pick: !marks.some(m => m.i === picked), text: marks.find(m => m.i === picked)?.text || `${order.indexOf(picked) + 1}. ${$('#by').selectedOptions[0]?.text || ''}` }]);
    $('#marks').replaceChildren(...all.map(m => { const d = el('div', 'mark' + (m.pick ? ' pick' : '')); d.append(el('span', '', m.text)); d.target = list.items[m.i]; return d; })); place();
  }
  function place() {
    frame = 0;
    for (const d of $('#marks').children) { const b = d.target.getBoundingClientRect(), seen = d.target.isConnected && b.width && b.bottom > 0 && b.top < innerHeight; d.hidden = !seen; if (seen) d.style.cssText = `left:${b.left - 3}px;top:${b.top - 3}px;width:${b.width + 6}px;height:${b.height + 6}px`; }
  }
  const later = () => { frame ||= requestAnimationFrame(place); };
  const key = e => { if (e.key === 'Escape') close(); };
  function close() { removeEventListener('scroll', later, true); removeEventListener('resize', later); removeEventListener('keydown', key, true); watch.disconnect(); root.remove(); }
  const watch = new ResizeObserver(() => { later(); if (res && $('#by').value === 'rule') draw(new Map(res.rows.filter(r => !r.kept).map(r => [r.index, r]))); else if (order.length) draw(); });
  addEventListener('scroll', later, true); addEventListener('resize', later); addEventListener('keydown', key, true);
  root.addEventListener('whyorder-close', close);
  $('#x').onclick = close; $('#again').onclick = scan; $('#which').onchange = e => choose(+e.target.value); $('#by').onchange = arrange;
  $('#copy').onclick = async () => { const t = [list.header, ...list.rows].map(r => r.map(c => c.replace(/[\t\n]/g, ' ')).join('\t')).join('\n'); try { await navigator.clipboard.writeText(t); $('#copy').textContent = T.copied; setTimeout(() => { $('#copy').textContent = T.copy; }, 1500); } catch { /* the page forbids the clipboard */ } };
  document.documentElement.append(root); watch.observe($('#p')); scan(); $('#p').focus({ preventScroll: true });
})();
